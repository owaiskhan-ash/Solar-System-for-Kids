import { spin, horizon, isco } from "./kerrPhysics.mjs";
// Backward null rays in Mino time, G=M=c=E=1. Observer at infinity.
// Gralla & Lupsasca (1910.12881), separated potentials. Integrate the
// angular unit vector in a frame with the radial frame-drag term removed.
// This avoids dividing by sin(theta)^2 when crossing the polar axis.
export const rayShader = `
uniform vec2 resolution;
uniform vec3 layers;
uniform float cinema;
uniform float shadowX;
uniform float elevation, azimuth, scale, time;
const float a=${spin.toFixed(9)};
const float horizonRadius=${horizon(spin).toFixed(9)};
const float innerRadius=${isco(spin).toFixed(9)};
const float tau=6.28318530718;

float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}

// x = (1/r, n.x, n.y, cos(theta)), D = Q + lambda²
vec4 force(vec4 x,float D,float K,float Q){
 float u=x.x, m=x.w;
 vec3 angular=-(D+2.*a*a*m*m)*x.yzw+vec3(0.,0.,a*a*m);
 return vec4((a*a-D)*u+u*u*(3.*K-2.*a*a*Q*u),angular);
}
float drag(float u,float l){
 return a*u*(2.-a*l*u)/max(1.-2.*u+a*a*u*u,.00001);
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
vec3 space(vec3 n){
 return vec3(.00024,.00045,.0011)+stars(n,60.,12.)+
        .52*stars(n,104.,6.)+.21*stars(n,158.,23.);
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
   float pos=phase*count/tau+j*2.47;
   float idx=mod(floor(pos),count);
   float seed=hash(vec2(idx,j));
   float arc=(fract(pos)-.25-.5*seed)*orbit*tau/count;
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
vec3 disk(float r,float phi,float l,float pixel){
 float R=r*sqrt(r);
 // Prograde circular emitters, frequency shift g=1/[u^t (1-Omega lambda)].
 float g=sqrt(1.-3./r+2.*a/R)/(1.+(a-l)/R);
 float t=mod(time,180.);
 float f=mix(gas(r,phi,t,pixel),gas(r,phi,t-180.,pixel),smoothstep(0.,180.,t));
 float heat=pow(6./r,.75)*pow(max(0.,1.-sqrt(innerRadius/r)),.25)*(1.-smoothstep(18.,32.,r));
 float knots=tracers(r,phi,pixel);
 float temp=heat*g*(f+.36*knots);
 vec3 tint=mix(vec3(1.,.16,.025),vec3(1.,.57,.22),smoothstep(.08,.65,temp));
 tint=mix(tint,vec3(1.,.94,.8),smoothstep(.55,1.34,temp));
 // Bolometric intensity transforms as g^4. Emissivity and palette are artistic.
 float intensity=pow(g,4.)*heat*heat*(f*f+knots)*2.45;
 // Compress highlights after computing the bolometric shift.
 return tint*(intensity/(1.+.28*intensity));
}

// Independent emitting annuli in disk coordinates. Their images are
// projected by the same Kerr rays as the gas, never painted on the screen.
float annulus(float r,float center,float width,float footprint){
 float sigma=length(vec2(width,footprint*.28));
 float d=(r-center)/sigma;
 return exp(-.5*d*d)*width/sigma;
}
vec3 cinematicDisk(float r,float phi,float l,float pixel,int order){
 float R=r*sqrt(r);
 float g=sqrt(1.-3./r+2.*a/R)/(1.+(a-l)/R);
 float t=mod(time,180.);
 float f=mix(gas(r,phi,t,pixel),gas(r,phi,t-180.,pixel),smoothstep(0.,180.,t));
 float knots=tracers(r,phi,pixel);
 float phase=phi-time/(R+a);
 vec2 orbit=vec2(cos(phase),sin(phase));
 float cloud=noise(orbit*4.+r*.72);
 float streak=noise(vec2(r*4.+cloud,orbit.y*7.+orbit.x*3.));
 float dust=pow(max(.02,.47*f+.8*cloud+.52*streak-.43),3.);
 float clumps=noise(orbit*11.+vec2(r*2.,r*.7));
 dust*=.18+1.68*clumps;
 float hot=annulus(r,7.0,.52,pixel)+.52*annulus(r,8.25,.28,pixel)
           +.22*annulus(r,9.45,.48,pixel);
 float envelope=smoothstep(5.8,7.,r)*(1.-smoothstep(11.,26.,r));
 float boost=pow(g,4.);
 vec3 orange=mix(vec3(.58,.13,.033),vec3(1.,.55,.29),clamp(dust,0.,1.));
 vec3 pearl=vec3(1.,.845,.89);
 float nearSide=smoothstep(.05,.95,cos(phi-azimuth));
 vec3 body=orange*(dust+.45*knots)*envelope*pow(9./r,1.7)*layers.x*(.65+nearSide*2.4);
 vec3 arcs=pearl*hot*(.72+.43*f)*layers.y;
 // Higher-order equatorial crossings produce the thin, nested images.
 if(order>0) return layers.z*boost*pearl*(hot*2.7+envelope*(.32+.49*f))*(order==1?1.:.28);
 return boost*(body+arcs*4.2*(1.-.87*nearSide));
}
vec3 trace(vec2 xy,float pixel){
 float m=sin(elevation),c=cos(elevation),l=-xy.x*c;
 float Q=xy.y*xy.y+(xy.x*xy.x-a*a)*m*m;
 float K=Q+(l-a)*(l-a),D=Q+l*l;
 float h=.085/max(3.,length(xy));
 vec4 x=vec4(0.,c,0.,m),v=vec4(1.,-xy.y*m,xy.x,xy.y*c);
 float phi=azimuth,through=1.;
 int order=0;
 vec3 light=vec3(0.);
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
       if(cinema>.5){
         light+=through*cinematicDisk(r,angle,l,footprint,order);
         through*=1.-.68*layers.x*smoothstep(5.8,7.,r)*(1.-smoothstep(18.,32.,r));
       }else{
         light+=through*disk(r,angle,l,footprint);
         through*=1.-.84*smoothstep(innerRadius,innerRadius+.35,r)*(1.-smoothstep(18.,32.,r));
       }
     }
     order++;
   }
   if(x.x>=1./horizonRadius)break;
   if(x.x<0.){
     float w=prev.x/(prev.x-x.x);
     vec3 n=normalize(mix(prev.yzw,x.yzw,w));
     float angle=phi+w*turn;
     float ca=cos(angle),sa=sin(angle);
     light+=mix(1.,.055,cinema)*through*space(vec3(mat2(ca,sa,-sa,ca)*n.xy,n.z));
     break;
   }
   phi+=turn;
 }
 return light;
}
void main(){
 float pixel=scale/min(resolution.x,resolution.y);

 float roll=.235*cinema;
 vec2 center=vec2(.5);
 vec2 plane=(gl_FragCoord.xy-center*resolution)*pixel;
 vec2 xy=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*plane+vec2(shadowX,0.);
 vec3 color=trace(xy,pixel);
 // Supersample the narrow critical curves and high-order disk images.
 if(abs(length(xy-vec2(shadowX,0.))-4.9)<.94){
   // Rotated subpixel pattern covers both horizontal and vertical edges.
   int samples=cinema>.5 ? 4 : 8;
   for(int j=0;j<samples;j++){
     vec2 offset=vec2(float(j),mod(3.*float(j)+1.,float(samples)))/float(samples)-.5+.5/float(samples);
     color+=trace(xy+pixel*offset,pixel);
   }
   color/=float(samples+1);
 }
 gl_FragColor=vec4(sqrt(clamp(color/6.,0.,1.)),1.);
}`;

export const finishShader = `
uniform sampler2D frame;
uniform float cinema;
uniform vec2 resolution;
vec3 sampleLight(vec2 uv,float level){
 vec3 t=textureLod(frame,uv,level).rgb;
 return t*t*6.;
}
void main(){
 vec2 uv=gl_FragCoord.xy/resolution;
 vec3 color=sampleLight(uv,0.);
 // Soft optical scatter at several angular scales, in linear light.
 vec2 px=1./resolution;
 vec3 adjacent=sampleLight(uv+vec2(px.x,0.),0.)+sampleLight(uv-vec2(px.x,0.),0.)
              +sampleLight(uv+vec2(0.,px.y),0.)+sampleLight(uv-vec2(0.,px.y),0.);
 color=mix(color,adjacent*.25,.24);
 for(int i=0;i<6;i++){
   float a=float(i)*1.04719755;
   vec2 d=vec2(cos(a),sin(a))*px;
   color+=.013*sampleLight(uv+d*3.,2.)+.014*sampleLight(uv+d*12.,4.)+.006*sampleLight(uv+d*45.,6.);
 // Wider, resolution-independent lens scatter for the close-up.
   float spread=min(resolution.x,resolution.y);
   float level=max(1.,log2(spread)-4.);
   color+=cinema*(.033*sampleLight(uv+d*spread*.04,level)
                  +.028*sampleLight(uv+d*spread*.105,level+1.));
 }
 color*=1.-.58*dot(uv-.5,uv-.5);
 color=1.-exp(-color*1.45);
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 gl_FragColor=vec4(pow(color,vec3(.45455))+(grain-.5)/255.,1.);
}`;
