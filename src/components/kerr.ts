// Backward null rays in Mino time, G=M=c=E=1. Observer at infinity.
// Gralla & Lupsasca (1910.12881), separated potentials. Integrate the
// angular unit vector in a frame with the radial frame-drag term removed.
// This avoids dividing by sin(theta)^2 when crossing the polar axis.
export const rayShader = `
uniform vec2 resolution;
uniform float elevation, azimuth, scale, time;
uniform sampler2D sky;
const float a=.999;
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
 float heat=pow(6./r,.75)*smoothstep(6.,6.6,r)*(1.-smoothstep(18.,32.,r));
 float temp=heat*g*f;
 vec3 tint=mix(vec3(1.,.16,.025),vec3(1.,.57,.22),smoothstep(.08,.65,temp));
 tint=mix(tint,vec3(1.,.94,.8),smoothstep(.55,1.34,temp));
 // Bolometric intensity transforms as g^4. Emissivity and palette are artistic.
 return tint*pow(g,4.)*heat*heat*f*f*2.2;
}
vec3 trace(vec2 xy,float pixel){
 float m=sin(elevation),c=cos(elevation),l=-xy.x*c;
 float Q=xy.y*xy.y+(xy.x*xy.x-a*a)*m*m;
 float K=Q+(l-a)*(l-a),D=Q+l*l;
 float h=.085/max(3.,length(xy));
 vec4 x=vec4(0.,c,0.,m),v=vec4(1.,-xy.y*m,xy.x,xy.y*c);
 float phi=azimuth,through=1.;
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
     vec4 hit=mix(prev,x,w)+.5*h*h*w*(w-1.)*fm;
     if(hit.x>1./32. && hit.x<1./6.){
       float r=1./hit.x;
       float angle=phi+w*turn+atan(hit.z,hit.y);
       light+=through*disk(r,angle,l,pixel*r/max(1.,length(xy)));
       through*=1.-.84*smoothstep(6.,6.6,r)*(1.-smoothstep(18.,32.,r));
     }
   }
   if(x.x>=1./(1.+sqrt(1.-a*a)))break;
   if(x.x<0.){
     float w=prev.x/(prev.x-x.x);
     vec3 n=normalize(mix(prev.yzw,x.yzw,w));
     vec2 uv=vec2((phi+w*turn+atan(n.y,n.x))/tau,.5+asin(clamp(n.z,-1.,1.))/3.141593);
     vec3 bg=textureLod(sky,uv,0.).rgb;
     light+=through*(bg*bg*.32+vec3(.0005,.001,.002));
     break;
   }
   phi+=turn;
 }
 return light;
}
void main(){
 float pixel=scale/min(resolution.x,resolution.y);
 vec2 xy=(gl_FragCoord.xy-.5*resolution)*pixel+vec2(1.9,0.);
 vec3 color=trace(xy,pixel);
 // Supersample the narrow critical curves and high-order disk images.
 if(abs(length(xy-vec2(1.9,0.))-4.9)<.94){
   // Rotated eight-point pattern covers both horizontal and vertical edges.
   for(int j=0;j<8;j++){
     vec2 offset=vec2(float(j),mod(3.*float(j),8.))*.125-.4375;
     color+=trace(xy+pixel*offset,pixel);
   }
   color/=9.;
 }
 gl_FragColor=vec4(sqrt(clamp(color/6.,0.,1.)),1.);
}`;

export const finishShader = `
uniform sampler2D frame;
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
   color+=.013*sampleLight(uv+d*3.,2.)+.014*sampleLight(uv+d*12.,4.)+.012*sampleLight(uv+d*45.,6.);
 }
 color*=1.-.58*dot(uv-.5,uv-.5);
 color=1.-exp(-color*1.45);
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 gl_FragColor=vec4(pow(color,vec3(.45455))+(grain-.5)/255.,1.);
}`;
