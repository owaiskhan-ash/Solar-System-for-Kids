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
// Upgraded physical + cinematic renderer:
//  * True blackbody colour from a 256x1 log-spaced LUT (Planck x CIE 1931),
//    Shakura-Sunyaev / Novikov-Thorne temperature profile, and g^4 beaming.
//  * Fixed outer disk clip (uses live uDiskOuter instead of hard-coded 32 r_g).
//  * Flared 3D volumetric plasma slab around the equatorial midplane so
//    edge-on views show real glowing thickness & translucent layered haze.
//  * Adaptive 4-tap supersampling exclusively around the critical curve /
//    photon ring for silky-sharp anti-aliasing with minimal GPU cost.
//  * Physically asymmetric Blandford-Znajek jet (signed Doppler beaming) with
//    a blue-white synchrotron spine and warm violet-amber sheath.
//  * Spiral-sheared disk turbulence, 3-layer lensed starfield, richer
//    galactic dust lanes, and a subtle horizontal anamorphic glint.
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
// Angular star profiles vary continuously across the sky without a UV seam.
vec3 stars(vec3 direction,float depth,float seed){
  vec3 p=direction*depth+seed;
  vec3 cell=floor(p);
  vec2 id=cell.xy+vec2(47.,137.)*cell.z;
  float mag=hash(id);
  if(mag<.70)return vec3(0.);
  vec3 center=.25+.5*vec3(hash(id+11.),hash(id+31.),hash(id+71.));
  vec3 offset=fract(p)-center;
  float d2=dot(offset,offset);
  float power=pow((mag-.70)/.30,5.);
  vec3 tint=mix(vec3(.46,.68,1.),vec3(1.,.82,.56),hash(id+43.));
  return tint*(.12+power)*(exp(-d2*235.)+.038*exp(-d2*85.))*(1.-smoothstep(.036,.0625,d2));
}

// Galactic plane with high-contrast dark dust lanes so Einstein-ring lensing pops.
vec3 galaxy(vec3 n){
  const vec3 bandN=vec3(0.3053,0.8391,-0.4503);
  float d=dot(n,bandN);
  float band=exp(-d*d*10.5);
  float ang=atan(n.z,n.x);
  float ca=cos(ang), sa=sin(ang);
  float dust=noise(vec2(ca*4.4+10.,sa*4.4+10.))*.56
            +noise(vec2(ca*11.5+4.,sa*11.5+4.))*.30
            +noise(vec2(ca*24.+1.,sa*24.+1.))*.14;
  float lane=smoothstep(.40,.74,dust);
  vec3 warm=vec3(.076,.056,.038);
  vec3 cool=vec3(.032,.042,.072);
  vec3 c=mix(cool,warm,.5+.5*sin(ang*2.3));
  return c*band*(.55+1.10*dust)*(1.-.74*lane);
}
vec3 space(vec3 n){
  return vec3(.00022,.00042,.00105)
    +stars(n,58.,12.)
    +.56*stars(n,102.,6.)
    +.32*stars(n,162.,29.)
    +galaxy(n);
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

// Visible knots of emitting gas at fixed guiding radii.
float tracers(float r,float phi,float pixel){
  float sum=0.;
  float nearest=floor((sqrt(max(.09,.09+.368*(r-innerRadius-.24)))-.30)/.184);
  for(int i=-1;i<=1;i++){
    float j=nearest+float(i);
    if(j<0.||j>=14.)continue;
    float orbit=innerRadius+.24+.30*j+.092*j*j;
    float width=.018+.005*orbit;
    float sigma=sqrt(width*width+.18*pixel*pixel);
    float dr=(r-orbit)/sigma;
    if(abs(dr)>3.)continue;
    float phase=phi-time/(orbit*sqrt(orbit)+a);
    float count=10.+2.*j;
    float pos=phase*count/TAU+j*2.47;
    float idx=mod(floor(pos),count);
    float seed=hash(vec2(idx,j));
    float arc=(fract(pos)-.25-.5*seed)*orbit*TAU/count;
    float along=arc/(sigma*4.6);
    sum+=exp(-.5*(dr*dr+along*along))*width/sigma*(.30+1.25*seed);
  }
  return sum;
}

// Spiral-sheared plasma turbulence with darker dust-lane contrast.
float gas(float r,float phi,float t,float footprint){
  float omega=1./(r*sqrt(r)+a);
  float phase=phi-t*omega;
  vec2 p=vec2(cos(phase),sin(phase))*r;
  float eddy=noise(p*1.45)+.48*noise(p*3.2);
  // Subtle two-arm logarithmic magneto-rotational spiral wave
  float spiral=.5+.5*sin(phase*2.+log(max(r,1.1))*5.2+.7*eddy);
  float x=r+.19*eddy+.07*sin(phase*6.+r*1.25);
  float bands=noise(vec2(x*3.2,eddy))-.5;
  float threads=noise(vec2(x*15.,eddy*2.1))-.5;
  float dustLane=smoothstep(.16,.58,abs(bands));
  float base=.48+.42*eddy+.24*spiral;
  base+=.68*bands*(1.-smoothstep(.05,.42,footprint));
  base+=.44*threads*(1.-smoothstep(.012,.095,footprint));
  return max(.06,base*(.76+.28*dustLane));
}

// ---------- Accretion disk midplane: blackbody colour + relativistic beaming ----------
vec3 disk(float r,float phi,float l,float pixel,float diskOuter){
  float g=shiftG(r,l);
  float Tem=diskTemp(r);
  float Tobs=max(Tem*g,700.);
  vec3 chroma=blackbody(Tobs);
  // Slight relativistic cyan-white boost on the approaching limb & deep amber tail on receding
  chroma=mix(chroma,vec3(.78,.90,1.),smoothstep(1.12,1.65,g)*.32);
  chroma=mix(chroma,vec3(1.,.44,.16),smoothstep(.76,.38,g)*.22);
  float t=mod(time,180.);
  float f=mix(gas(r,phi,t,pixel),gas(r,phi,t-180.,pixel),smoothstep(0.,180.,t));
  float knots=tracers(r,phi,pixel);
  float fadeStart=max(innerRadius+4.,diskOuter*.56);
  float heat=pow(6./r,.75)*pow(max(0.,1.-sqrt(innerRadius/r)),.25)*(1.-smoothstep(fadeStart,diskOuter,r));
  float intensity=pow(g,4.*uBeaming)*heat*heat*(f*f+knots)*2.65;
  chroma=mix(chroma,vec3(1.,.98,.95),smoothstep(1.0,2.4,intensity)*.52);
  return chroma*(intensity/(1.+.26*intensity));
}

// ---------- Flared 3D volumetric plasma slab around the equatorial plane ----------
vec3 diskVolume(float r,float absZ,float phi,float l,float diskOuter){
  float H=.125*pow(max(r/6.,.2),1.15);
  float zNorm=absZ/max(H,.02);
  if(zNorm>2.6)return vec3(0.);
  float vert=exp(-zNorm*zNorm*2.6);
  float g=shiftG(r,l);
  float Tobs=max(diskTemp(r)*g*.88,750.);
  vec3 chroma=blackbody(Tobs);
  float omega=1./(r*sqrt(r)+a);
  float phase=phi-time*omega;
  vec2 p=vec2(cos(phase),sin(phase))*r*.95;
  float turb=.48+.52*noise(p*1.6+vec2(0.,absZ*3.5));
  float fadeStart=max(innerRadius+4.,diskOuter*.56);
  float radial=pow(6./r,.85)*smoothstep(innerRadius,innerRadius+.6,r)*(1.-smoothstep(fadeStart,diskOuter,r));
  float density=vert*radial*turb*pow(g,3.2*uBeaming)*.55;
  return chroma*density;
}

// ---------- Asymmetric Blandford-Znajek relativistic jet ----------
float jetCone(float r){
  float t=clamp((r-1.30)/26.0,0.,1.);
  return mix(.024,.108,pow(t,.58));
}
// Returns vec2(spineDensity, sheathDensity) so spine glows cyan-white & sheath glows amber-violet.
vec2 jetDensity(float r,float m,float phi,float obsSin){
  float sinT=sqrt(max(0.,1.-m*m));
  float rho=r*sinT;
  float Rj=r*jetCone(r);
  if(rho>Rj)return vec2(0.);
  float u=rho/Rj;
  float core=exp(-3.2*u*u)*.96;
  float sheath=.30*exp(-.68*u*u);
  // Frame dragging winds the poloidal field lines into a tight helix.
  float twist=.58+.42*sin(phi*2.+log(max(r,1.02))*4.4-time*.34);
  // Moving shock knots travelling outward down the jet.
  float knot=.64+.36*sin(log(max(r,1.02))*7.8-time*.82);
  // Signed relativistic Doppler beaming (approaching jet blazes, counter-jet dims naturally).
  float beta=.94;
  float gamma=1./sqrt(1.-beta*beta);
  float cosView=clamp(sign(m)*obsSin,-1.,1.);
  float delta=1./(gamma*(1.-beta*cosView));
  float beam=pow(min(delta*gamma,3.2),2.4)*(.48+1.25*uBeaming);
  float falloff=pow(2.2/r,1.62);
  return vec2(core,sheath)*twist*knot*beam*falloff;
}

// Returns vec4(linearRGB, nearRingFlag) for adaptive photon-ring supersampling.
vec4 trace(vec2 xy,float pixel,float jitter){
  float diskOuter=max(uDiskOuter,innerRadius+2.0);
  float minU=1./diskOuter;
  float m=sin(elevation),c=cos(elevation),l=-xy.x*c;
  float Q=xy.y*xy.y+(xy.x*xy.x-a*a)*m*m;
  float K=Q+(l-a)*(l-a),D=Q+l*l;
  float h=.085/max(3.,length(xy));
  vec4 x=vec4(0.,c,0.,m),v=vec4(1.,-xy.y*m,xy.x,xy.y*c);
  float phi=azimuth,through=1.;
  vec3 light=vec3(0.);
  vec2 jetAcc=vec2(0.);
  float maxU=0.;
  int crossings=0;

  for(int i=0;i<480;i++){
    float stepH=(i==0)?h*(.70+.60*jitter):h;
    vec4 prev=x;
    vec4 f0=force(x,D,K,Q);
    vec4 mid=x+.5*stepH*v+stepH*stepH*.125*f0;
    vec4 fm=force(mid,D,K,Q);
    vec4 end=x+stepH*v+.5*stepH*stepH*fm;
    vec4 fe=force(end,D,K,Q);
    x+=stepH*v+stepH*stepH/6.*(f0+2.*fm);
    v+=stepH/6.*(f0+4.*fm+fe);
    float turn=-stepH/6.*(drag(prev.x,l)+4.*drag(mid.x,l)+drag(x.x,l));
    maxU=max(maxU,x.x);

    float rCur=1./max(x.x,1e-4);

    // Relativistic asymmetric jet accumulated along the geodesic.
    if(uJet>.001 && rCur>1.45 && rCur<520.){
      jetAcc+=jetDensity(rCur,x.w,phi,m)*uJet*stepH*rCur*rCur*.0072;
    }

    // Subtle 3D volumetric flared plasma slab around the midplane.
    if(x.x>minU && x.x<1./innerRadius && abs(x.w)<0.22){
      float absZ=abs(x.w)*rCur;
      float ds=stepH*rCur;
      vec3 vol=diskVolume(rCur,absZ,phi,l,diskOuter)*min(ds,1.4)*.38;
      light+=through*vol;
      through*=exp(-length(vol)*.22);
    }

    // Razor-sharp equatorial disk crossing (uses live diskOuter, fixing 32 r_g clip!).
    if(prev.w*x.w<0.){
      crossings+=1;
      float w=prev.w/(prev.w-x.w);
      float bend=.5*stepH*stepH*fm.w;
      w=clamp(w-(mix(prev.w,x.w,w)+bend*w*(w-1.))/(x.w-prev.w+bend*(2.*w-1.)),0.,1.);
      vec4 hit=mix(prev,x,w)+.5*stepH*stepH*w*(w-1.)*fm;
      if(hit.x>minU && hit.x<1./innerRadius){
        float r=1./hit.x;
        float angle=phi+w*turn+atan(hit.z,hit.y);
        float footprint=pixel*r/max(1.,length(xy));
        float fadeStart=max(innerRadius+4.,diskOuter*.56);
        light+=through*disk(r,angle,l,footprint,diskOuter);
        through*=1.-.84*smoothstep(innerRadius,innerRadius+.35,r)*(1.-smoothstep(fadeStart,diskOuter,r));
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

  // Dual-tone synchrotron jet: blazing blue-white inner spine + warm violet-amber sheath
  vec3 jetColor=vec3(.62,.84,1.)*jetAcc.x+vec3(.95,.54,.44)*jetAcc.y;
  light+=jetColor;

  // Flag rays hugging the critical curve / photon ring (multi-crossing or grazing photon sphere)
  float nearRing=(crossings>=2 || (maxU>0.28 && maxU<1./horizonRadius)) ? 1. : 0.;
  return vec4(light,nearRing);
}

void main(){
  float pixel=scale/min(resolution.x,resolution.y);
  vec2 center=gl_FragCoord.xy-.5*resolution;
  vec2 base=center*pixel+vec2(shadowX,0.);
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec4 primary=trace(base,pixel,jitter);
  vec3 color=primary.rgb;

  // Adaptive 4-tap rotated-grid supersampling strictly near the razor-thin photon ring
  if(primary.a>0.5){
    float o=.28*pixel;
    vec3 s1=trace(base+vec2( o, o*.5),pixel,fract(jitter+.25)).rgb;
    vec3 s2=trace(base+vec2(-o, o*.5),pixel,fract(jitter+.50)).rgb;
    vec3 s3=trace(base+vec2( o*.5,-o),pixel,fract(jitter+.75)).rgb;
    color=.25*(color+s1+s2+s3);
  }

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

  // Lateral chromatic aberration grows toward the frame edge.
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
    bloom+=.013*sampleLight(uv+d*3.,2.)+.015*sampleLight(uv+d*12.,4.)+.007*sampleLight(uv+d*46.,6.);
  }

  // Subtle horizontal anamorphic glint across bright approaching-limb plasma.
  vec3 streak=vec3(0.);
  for(int j=1;j<=4;j++){
    float f=float(j);
    float w=exp(-f*0.58)*.022;
    vec2 off=vec2(f*26.*px.x,0.);
    vec3 hl=max(sampleLight(uv+off,4.)+sampleLight(uv-off,4.)-vec3(1.1),vec3(0.));
    streak+=hl*w;
  }
  bloom+=streak*vec3(.88,.94,1.08);
  color+=bloom*uBloom;

  color*=uExposure;
  color*=1.-.56*r2;
  color=aces(color);
  color=pow(max(color,0.),vec3(.454545));

  // Gentle filmic saturation lift.
  float lum=dot(color,vec3(.299,.587,.114));
  color=clamp(mix(vec3(lum),color,1.09),0.,1.);

  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  color+=(grain-.5)*uGrain/255.;
  gl_FragColor=vec4(color,1.);
}`;
