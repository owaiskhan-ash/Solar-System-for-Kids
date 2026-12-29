import {
  spin,
  horizon,
  isco,
  diskFluxMax,
  BLACKBODY_LUT_MIN,
  BLACKBODY_LUT_MAX,
} from "./kerrPhysics.mjs";

const R_IN = isco(spin);
const FLUX_MAX = diskFluxMax(R_IN);
const LUT_LOG_MIN = Math.log2(BLACKBODY_LUT_MIN);
const LUT_LOG_SPAN = Math.log2(BLACKBODY_LUT_MAX) - Math.log2(BLACKBODY_LUT_MIN);

// Backward null rays in Mino time, G=M=c=E=1. Observer at infinity.
// Gralla & Lupsasca (1910.12881), separated potentials. Integrate the
// angular unit vector in a frame with the radial frame-drag term removed.
// This avoids dividing by sin(theta)^2 when crossing the polar axis.
//
// PHYSICAL MODE ONLY — tuned for speed and a light GPU footprint:
//  * One shading path (no cinematic branch, no map modes, no layer masks).
//  * No supersampling pass: a single trace per pixel. The photon ring is
//    softened by the bloom pass instead of 8 extra full ray traces.
//  * Two stellar depth layers instead of three.
//  * The post pass runs one bloom pyramid and skips the wide lens scatter.
//  * True blackbody colour from a 256x1 log-spaced LUT (Planck x CIE 1931),
//    Shakura-Sunyaev / Novikov-Thorne temperature profile, g^4 beaming, and a
//    Blandford-Znajek jet accumulated along the same geodesics.
export const rayShader = `
uniform vec2 resolution;
uniform float shadowX;
uniform float elevation, azimuth, scale, time;
uniform sampler2D uBlackbody; // 256x1 log-spaced blackbody chromaticity LUT
uniform float uTempPeak;      // disk peak blackbody temperature (K)
uniform float uJet;           // Blandford-Znajek jet strength
uniform float uBeaming;       // relativistic beaming exponent
uniform float uDiskOuter;     // outer disk radius (r_g)

const float a=${spin.toFixed(9)};
const float horizonRadius=${horizon(spin).toFixed(9)};
const float innerRadius=${R_IN.toFixed(9)};
const float fluxMax=${FLUX_MAX.toExponential(12)};
const float lutLogMin=${LUT_LOG_MIN.toFixed(9)};
const float lutLogSpan=${LUT_LOG_SPAN.toFixed(9)};
const float TAU=6.28318530718;

float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}

// Sample a stationary 3D population along the outgoing geodesic.
// Each cubic cell contains a candidate point, confined away from its edges.
// Angular star profiles vary continuously across the sky without a UV seam.
vec3 stars(vec3 direction,float depth,float seed){
  vec3 p=direction*depth+seed;
  vec3 cell=floor(p);
  vec2 id=cell.xy+vec2(47.,137.)*cell.z;
  float mag=hash(id);
  if(mag<.72)return vec3(0.);
  vec3 center=.25+.5*vec3(hash(id+11.),hash(id+31.),hash(id+71.));
  vec3 offset=fract(p)-center;
  float d2=dot(offset,offset);
  float power=pow((mag-.72)/.28,5.);
  vec3 tint=mix(vec3(.47,.66,1.),vec3(1.,.81,.57),hash(id+43.));
  return tint*(.12+power)*(exp(-d2*230.)+.036*exp(-d2*85.))*(1.-smoothstep(.036,.0625,d2));
}

// Faint galactic plane with dark dust lanes, tilted relative to the spin axis.
vec3 galaxy(vec3 n){
  const vec3 bandN=vec3(0.3053,0.8391,-0.4503);
  float d=dot(n,bandN);
  float band=exp(-d*d*11.0);
  float ang=atan(n.z,n.x);
  // Seamless 2-D noise around the great circle (no atan wrap seam).
  float ca=cos(ang), sa=sin(ang);
  float dust=noise(vec2(ca*4.2+10.,sa*4.2+10.))*.62+noise(vec2(ca*11.+4.,sa*11.+4.))*.38;
  float lane=smoothstep(.44,.78,dust);
  vec3 warm=vec3(.062,.049,.035);
  vec3 cool=vec3(.030,.036,.058);
  vec3 c=mix(cool,warm,.5+.5*sin(ang*2.3));
  return c*band*(.55+.95*dust)*(1.-.60*lane);
}
vec3 space(vec3 n){
  return vec3(.00024,.00045,.0011)+stars(n,60.,12.)+.52*stars(n,104.,6.)+galaxy(n);
}

// ---------- Blackbody colour from the GPU LUT ----------
vec3 blackbody(float T){
  float t=clamp((log2(max(T,1000.))-lutLogMin)/lutLogSpan,0.,1.);
  return texture2D(uBlackbody,vec2(t,.5)).rgb;
}

// ---------- Shakura-Sunyaev / Novikov-Thorne emitted temperature ----------
float diskTemp(float r){
  if(r<=innerRadius)return 0.;
  float f=(1.-sqrt(innerRadius/r))/(r*r*r);
  return uTempPeak*pow(max(f,0.)/fluxMax,.25);
}

// ---------- Relativistic frequency-shift factor g = nu_obs / nu_em ----------
float shiftG(float r,float l){
  float R=r*sqrt(r);
  return sqrt(max(1.-3./r+2.*a/R,0.))/(1.+(a-l)/R);
}

// x = (1/r, n.x, n.y, cos(theta)), D = Q + lambda^2
vec4 force(vec4 x,float D,float K,float Q){
  float u=x.x, m=x.w;
  vec3 angular=-(D+2.*a*a*m*m)*x.yzw+vec3(0.,0.,a*a*m);
  return vec4((a*a-D)*u+u*u*(3.*K-2.*a*a*Q*u),angular);
}
float drag(float u,float l){
  return a*u*(2.-a*l*u)/max(1.-2.*u+a*a*u*u,.00001);
}

// Visible knots of emitting gas at fixed guiding radii. Track each
// orbit in coordinate time, independent of the turbulence crossfade.
float tracers(float r,float phi,float pixel){
  float sum=0.;
  // Invert the quadratic spacing and evaluate only nearby annuli.
  float nearest=floor((sqrt(max(.09,.09+.368*(r-innerRadius-.24)))-.30)/.184);
  for(int i=-1;i<=1;i++){
    float j=nearest+float(i);
    if(j<0.||j>=14.)continue;
    float orbit=innerRadius+.24+.30*j+.092*j*j;
    float width=.019+.005*orbit;
    float sigma=sqrt(width*width+.18*pixel*pixel);
    float dr=(r-orbit)/sigma;
    if(abs(dr)>3.)continue;
    float phase=phi-time/(orbit*sqrt(orbit)+a);
    float count=10.+2.*j;
    float pos=phase*count/TAU+j*2.47;
    float idx=mod(floor(pos),count);
    float seed=hash(vec2(idx,j));
    float arc=(fract(pos)-.25-.5*seed)*orbit*TAU/count;
    float along=arc/(sigma*2.4);
    sum+=exp(-.5*(dr*dr+along*along))*width/sigma*(.4+2.*seed);
  }
  return sum;
}
// Two finite-lived pattern layers prevent unbounded Keplerian shear.
float gas(float r,float phi,float t,float footprint){
  float phase=phi-t/(r*sqrt(r)+a);
  vec2 p=vec2(cos(phase),sin(phase))*r;
  float eddy=noise(p*1.4)+.48*noise(p*3.1);
  float x=r+.18*eddy+.07*sin(phase*6.+r*1.2);
  float bands=noise(vec2(x*3.,eddy))-.5;
  float threads=noise(vec2(x*14.,eddy*2.))-.5;
  return .52+.46*eddy+.65*bands*(1.-smoothstep(.05,.4,footprint))
         +.42*threads*(1.-smoothstep(.012,.09,footprint));
}

// ---------- Accretion disk: blackbody colour + relativistic beaming ----------
vec3 disk(float r,float phi,float l,float pixel){
  float g=shiftG(r,l);
  float Tem=diskTemp(r);
  float Tobs=max(Tem*g,700.);
  vec3 chroma=blackbody(Tobs);
  float t=mod(time,180.);
  float f=mix(gas(r,phi,t,pixel),gas(r,phi,t-180.,pixel),smoothstep(0.,180.,t));
  float knots=tracers(r,phi,pixel);
  float heat=pow(6./r,.75)*pow(max(0.,1.-sqrt(innerRadius/r)),.25)*(1.-smoothstep(18.,uDiskOuter,r));
  // Bolometric intensity transforms as g^4 (relativistic beaming).
  float intensity=pow(g,4.*uBeaming)*heat*heat*(f*f+knots)*2.45;
  // Saturated cores bleach toward white, as a real photosphere does.
  chroma=mix(chroma,vec3(1.,.97,.93),smoothstep(.9,2.1,intensity)*.55);
  // Compress highlights after computing the bolometric shift.
  return chroma*(intensity/(1.+.28*intensity));
}

// ---------- Blandford-Znajek relativistic jet ----------
// Magnetically collimated Poynting flux in a funnel about the spin axis.
// Collimation is parabolic near the horizon and conical further out.
float jetCone(float r){
  float t=clamp((r-1.30)/26.0,0.,1.);
  return mix(.022,.105,pow(t,.60));
}
float jetDensity(float r,float m,float phi){
  float sinT=sqrt(max(0.,1.-m*m));
  float rho=r*sinT;              // perpendicular distance from the spin axis
  float Rj=r*jetCone(r);         // funnel radius at this r
  if(rho>Rj)return 0.;
  // Soft Gaussian spine with a faint sheath.
  float u=rho/Rj;
  float core=exp(-2.4*u*u)*.92+.16*exp(-.55*u*u);
  // Frame dragging winds the poloidal field lines into a tight helix.
  float twist=.60+.40*sin(phi*2.+log(max(r,1.02))*4.2-time*.30);
  // Shock knots travelling down the jet.
  float knot=.66+.34*sin(log(max(r,1.02))*7.5-time*.75);
  // Relativistic beaming, normalised to the transverse (unboosted) value.
  float beta=.985;
  float gamma=1./sqrt(1.-beta*beta);
  float delta=1./(gamma*(1.-beta*abs(m)));
  float beam=pow(min(delta*gamma,3.0),2.6)*(.55+1.45*uBeaming);
  return core*twist*knot*beam*pow(2.2/r,1.65);
}

vec3 trace(vec2 xy,float pixel){
  float m=sin(elevation),c=cos(elevation),l=-xy.x*c;
  float Q=xy.y*xy.y+(xy.x*xy.x-a*a)*m*m;
  float K=Q+(l-a)*(l-a),D=Q+l*l;
  float h=.085/max(3.,length(xy));
  vec4 x=vec4(0.,c,0.,m),v=vec4(1.,-xy.y*m,xy.x,xy.y*c);
  float phi=azimuth,through=1.;
  vec3 light=vec3(0.);
  float jetAcc=0.;
  for(int i=0;i<480;i++){
    // Fourth-order Runge-Kutta-Nystrom for x''=force(x).
    vec4 prev=x;
    vec4 f0=force(x,D,K,Q);
    vec4 mid=x+.5*h*v+h*h*.125*f0;
    vec4 fm=force(mid,D,K,Q);
    vec4 end=x+h*v+.5*h*h*fm;
    vec4 fe=force(end,D,K,Q);
    x+=h*v+h*h/6.*(f0+2.*fm);
    v+=h/6.*(f0+4.*fm+fe);
    float turn=-h/6.*(drag(prev.x,l)+4.*drag(mid.x,l)+drag(x.x,l));

    // Relativistic jet: optically-thin emission accumulated along the geodesic.
    if(uJet>.001){
      float rj=1./max(x.x,1e-4);
      if(rj>1.45&&rj<520.){
        jetAcc+=jetDensity(rj,x.w,phi)*uJet*h*rj*rj*.0069;
      }
    }

    if(prev.w*x.w<0.){
      float w=prev.w/(prev.w-x.w);
      // Refine the equatorial crossing using the same curvature as the hit.
      float bend=.5*h*h*fm.w;
      w=clamp(w-(mix(prev.w,x.w,w)+bend*w*(w-1.))/(x.w-prev.w+bend*(2.*w-1.)),0.,1.);
      vec4 hit=mix(prev,x,w)+.5*h*h*w*(w-1.)*fm;
      if(hit.x>1./32. && hit.x<1./innerRadius){
        float r=1./hit.x;
        float angle=phi+w*turn+atan(hit.z,hit.y);
        float footprint=pixel*r/max(1.,length(xy));
        light+=through*disk(r,angle,l,footprint);
        through*=1.-.84*smoothstep(innerRadius,innerRadius+.35,r)*(1.-smoothstep(18.,uDiskOuter,r));
      }
    }
    if(x.x>=1./horizonRadius)break;
    if(x.x<0.){
      float w=prev.x/(prev.x-x.x);
      vec3 n=normalize(mix(prev.yzw,x.yzw,w));
      float angle=phi+w*turn;
      float ca=cos(angle),sa=sin(angle);
      light+=through*space(vec3(mat2(ca,sa,-sa,ca)*n.xy,n.z));
      break;
    }
    phi+=turn;
  }
  // Jet emission sits in front of the shadow.
  light+=vec3(.865,.650,.510)*jetAcc;
  return light;
}
void main(){
  float pixel=scale/min(resolution.x,resolution.y);
  vec2 plane=(gl_FragCoord.xy-.5*resolution)*pixel;
  vec3 color=trace(plane+vec2(shadowX,0.),pixel);
  gl_FragColor=vec4(sqrt(clamp(color/6.,0.,1.)),1.);
}`;

export const finishShader = `
uniform sampler2D frame;
uniform vec2 resolution;
uniform float uBloom;
uniform float uAberration;
uniform float uGrain;
uniform float uExposure;

vec3 sampleLight(vec2 uv,float level){
  vec3 t=textureLod(frame,uv,level).rgb;
  return t*t*6.;
}
// ACES filmic tone mapping (Narkowicz 2015) — smooth highlight roll-off.
vec3 aces(vec3 x){
  const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14;
  return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.,1.);
}
void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  vec2 px=1./resolution;
  vec2 dirc=uv-.5;
  float r2=dot(dirc,dirc);

  // Lateral chromatic aberration grows toward the frame edge (2 extra fetches).
  float ca=uAberration*r2;
  vec3 color;
  color.r=sampleLight(uv+dirc*ca,0.).r;
  color.g=sampleLight(uv,0.).g;
  color.b=sampleLight(uv-dirc*ca,0.).b;

  // Soft optical scatter at several angular scales, in linear light.
  vec3 bloom=vec3(0.);
  for(int i=0;i<6;i++){
    float a=float(i)*1.04719755;
    vec2 d=vec2(cos(a),sin(a))*px;
    bloom+=.013*sampleLight(uv+d*3.,2.)+.014*sampleLight(uv+d*12.,4.)+.006*sampleLight(uv+d*45.,6.);
  }
  color+=bloom*uBloom;

  color*=uExposure;
  color*=1.-.58*r2;
  color=aces(color);
  color=pow(max(color,0.),vec3(.454545));

  // Gentle filmic saturation lift.
  float lum=dot(color,vec3(.299,.587,.114));
  color=clamp(mix(vec3(lum),color,1.07),0.,1.);

  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  color+=(grain-.5)*uGrain/255.;
  gl_FragColor=vec4(color,1.);
}`;
