import { SIMPLEX_NOISE_3D } from "./noise";

/**
 * UNIVERSAL PHOTOREALISTIC 3D PLANETARY CUTAWAY SHADER ENGINE (FAST SINGLE-PASS)
 * Evaluates 3D Simplex fbm4 + ridged4 ONCE per fragment (zero function inlining bloat)
 * while supporting all 8 geological / ocean / cryo-ice / superionic / metallic-H / 4K-rim archetypes.
 */

export const UNIVERSAL_CUTAWAY_VERT = /* glsl */ `
varying vec2 vXY;varying vec3 vWorldPos;varying vec3 vWorldNormal;varying vec3 vCoreOriginW;void main(){vXY=position.xy;vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;vWorldNormal=normalize(mat3(modelMatrix)*normal);vCoreOriginW=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;

export const UNIVERSAL_CUTAWAY_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;uniform float uFaceId;uniform float uCutaway;uniform float uHighlightLayer;uniform vec3 sunPos;uniform sampler2D map;uniform float uHasMap;
uniform vec4 uRadii;
uniform vec3 uColA1;uniform vec3 uColB1;uniform vec4 uSty1;
uniform vec3 uColA2;uniform vec3 uColB2;uniform vec4 uSty2;
uniform vec3 uColA3;uniform vec3 uColB3;uniform vec4 uSty3;
uniform vec3 uCoreBounce;
varying vec2 vXY;varying vec3 vWorldPos;varying vec3 vWorldNormal;varying vec3 vCoreOriginW;
${SIMPLEX_NOISE_3D}
float fbm3(vec3 p){float v=0.0;float a=0.56;for(int i=0;i<3;i++){v+=a*snoise(p);p=p*2.09+vec3(11.3,-6.9,5.1);a*=0.5;}return v;}
float ridged3(vec3 p){float v=0.0;float a=0.58;for(int i=0;i<3;i++){float n=1.0-abs(snoise(p));v+=a*n*n;p=p*2.14+vec3(-8.4,5.3,-4.7);a*=0.5;}return v;}
vec2 dirToUV(vec3 d){float phi=atan(d.z,-d.x);return vec2(fract(phi/6.28318531+1.0),1.0-acos(clamp(d.y,-1.0,1.0))/3.14159265);}

void main(){
  float r=length(vXY);float r0=uRadii.x;float r1=uRadii.y;float r2=uRadii.z;float r3=uRadii.w;
  if(r>1.003||r<r0-0.004||uCutaway<0.005)discard;
  float azMax=uCutaway*1.57079633;
  if(uFaceId>1.5){float floorAz=atan(vXY.y,vXY.x);if(floorAz>azMax+0.004)discard;}
  vec3 P;
  if(uFaceId<0.5){P=vec3(vXY.x,vXY.y,0.0);}
  else if(uFaceId<1.5){P=vec3(vXY.x*cos(azMax),vXY.y,vXY.x*sin(azMax));}
  else{P=vec3(vXY.x,0.0,vXY.y);}
  vec3 dir=normalize(P+vec3(1e-5));
  vec3 surfAlb=uHasMap>0.5?texture2D(map,dirToUV(dir)).rgb:uColB3;
  float t=uTime;
  float bN=snoise(dir*15.0)*0.0028+snoise(dir*31.0)*0.0011;
  float rb1=r1+bN;float rb2=r2+bN*0.9;

  // Select shell parameters ONCE (no duplicated noise calls!)
  float layerId;float f;float rIn;vec3 cA;vec3 cB;vec4 sty;
  if(r<rb1){
    layerId=1.0;rIn=r0;f=clamp((r-r0)/max(rb1-r0,0.005),0.0,1.0);cA=uColA1;cB=uColB1;sty=uSty1;
  }else if(r<rb2&&(r2-r1)>0.002){
    layerId=2.0;rIn=rb1;f=clamp((r-rb1)/max(rb2-rb1,0.005),0.0,1.0);cA=uColA2;cB=uColB2;sty=uSty2;
  }else{
    layerId=(r2-r1)<=0.002?2.0:3.0;
    rIn=(r2-r1)<=0.002?rb1:rb2;
    f=clamp((r-rIn)/max(1.003-rIn,0.005),0.0,1.0);cA=uColA3;cB=uColB3;sty=uSty3;
  }

  float arch=sty.x;
  float spd=arch<0.5?0.065:(arch<1.5?0.006:(arch<2.5?0.038:(arch<3.5?0.0:(arch<4.5?0.05:(arch<5.5?0.08:(arch<6.5?0.028:0.0))))));
  float freq=arch<0.5?14.0:(arch<1.5?18.0:(arch<2.5?17.0:(arch<3.5?22.0:(arch<4.5?13.0:(arch<5.5?15.0:(arch<6.5?11.0:42.0))))));
  vec3 flow=vec3(t*spd,-t*spd*0.65,t*spd*0.8);

  // Single noise evaluation per fragment!
  float nMain=fbm3(P*freq+flow);
  float nRidge=ridged3(P*(freq*1.35)-flow*0.85);
  float nFine=snoise(P*68.0+flow)*0.5+0.5;

  vec3 col=mix(cA,cB,smoothstep(0.0,1.0,f));
  float height=0.0;float emArch=0.1;

  if(arch<0.5){
    // 0: Molten metal / magma ocean
    col*=0.74+0.42*(nMain*0.5+0.5);
    col+=cA*0.65*pow(clamp(nRidge,0.0,1.0),2.2)*(1.0-f*0.3);
    col+=cA*0.48*exp(-pow(f/0.20,2.0));
    height=nMain*0.45+nRidge*0.55;emArch=0.88-0.18*f;
  }else if(arch<1.5){
    // 1: Fractured silicate mantle / rock
    col*=0.68+0.52*(nMain*0.5+0.5);
    float vein=pow(clamp(nRidge,0.0,1.0),3.8)*smoothstep(-0.15,0.65,nMain);
    col+=mix(cA,vec3(1.15,0.42,0.08),0.55)*vein*(1.0-f*0.5);
    float edge=exp(-pow((r-rIn)/0.008,2.0));col+=cA*0.45*edge;
    height=nMain*0.80-vein*0.60;emArch=clamp(0.14+vein*0.48+edge*0.32,0.08,0.72);
  }else if(arch<2.5){
    // 2: Deep subsurface saltwater ocean
    col*=0.78+0.34*(nMain*0.5+0.5);
    col+=vec3(0.32,0.78,1.0)*pow(clamp(nRidge,0.0,1.0),3.0)*0.48;
    col+=vec3(0.45,0.85,1.0)*exp(-pow((1.0-f)/0.14,2.0))*0.28;
    height=nMain*0.32+nRidge*0.48;emArch=0.22+pow(clamp(nRidge,0.0,1.0),3.0)*0.22;
  }else if(arch<3.5){
    // 3: Fractured cryo-ice / Ice VI / clathrate shell
    col*=0.78+0.38*(nMain*0.5+0.5);
    float fissure=pow(clamp(nRidge,0.0,1.0),3.4);
    col=mix(col,cA*1.38+vec3(0.16,0.22,0.28),fissure*0.52);
    float strata=exp(-pow((f-0.5)/0.07,2.0));col*=1.0-0.16*strata;
    height=nMain*0.58-fissure*0.72-strata*0.25;emArch=0.10+fissure*0.14;
  }else if(arch<4.5){
    // 4: Superionic ice mantle & diamond rain
    float sparkle=pow(nFine,10.0);
    col*=0.76+0.42*(nMain*0.5+0.5);
    col+=vec3(0.28,0.82,1.18)*pow(clamp(nRidge,0.0,1.0),2.6)*0.44+vec3(0.95,0.98,1.25)*sparkle*0.95;
    height=nMain*0.48+nRidge*0.42+sparkle*0.35;emArch=0.38+sparkle*0.45;
  }else if(arch<5.5){
    // 5: Liquid metallic hydrogen dynamo & helium rain
    col*=0.78+0.36*(nMain*0.5+0.5);
    col+=vec3(0.55,0.85,1.25)*pow(clamp(nRidge,0.0,1.0),2.6)*0.56;
    height=nMain*0.44+nRidge*0.52;emArch=0.58+pow(clamp(nRidge,0.0,1.0),2.6)*0.28;
  }else if(arch<6.5){
    // 6: Supercritical molecular H2-He envelope
    float zonal=sin(dir.y*22.0+nMain*2.8)*0.5+0.5;
    col=mix(cA,cB,smoothstep(0.0,1.0,f*0.78+zonal*0.22));
    col*=0.82+0.30*(nMain*0.5+0.5);
    height=nMain*0.35+zonal*0.18;emArch=0.22*(1.0-f*0.55);
  }else{
    // 7: 4K-matched outer crust / cloud deck
    vec3 innerCol=mix(cA,cB,smoothstep(0.15,0.62,f))*(0.80+0.38*(nMain*0.5+0.5));
    vec3 outerCol=uHasMap>0.5?surfAlb*1.10:cB*(0.84+0.32*nFine);
    col=mix(innerCol,outerCol,smoothstep(0.42,0.92,f));
    float moho=exp(-pow((r-rIn)/0.0035,2.0));col*=1.0-0.48*moho;
    height=(nMain*0.5+0.5)*0.58+nFine*0.26-moho*0.80;emArch=0.06;
  }

  float emissive=mix(emArch,sty.y,0.45);
  float roughness=sty.z;float specStr=sty.w;

  vec3 Ng=normalize(vWorldNormal);if(!gl_FrontFacing)Ng=-Ng;
  vec3 dpdx=dFdx(vWorldPos);vec3 dpdy=dFdy(vWorldPos);
  float dhdx=dFdx(height);float dhdy=dFdy(height);
  vec3 r1v=cross(dpdy,Ng);vec3 r2v=cross(Ng,dpdx);float det=dot(dpdx,r1v);
  vec3 surfGrad=sign(det)*(dhdx*r1v+dhdy*r2v);
  vec3 N=normalize(abs(det)>1e-8?(Ng-(surfGrad/(abs(det)+1e-6))*0.036):Ng);
  vec3 V=normalize(cameraPosition-vWorldPos);
  vec3 Lsun=normalize(sunPos-vWorldPos);float ndlSun=max(dot(N,Lsun),0.0);
  vec3 coreDirW=normalize(vCoreOriginW-vWorldPos+vec3(1e-5));
  float coreDist=max(r-r0,0.02);float coreAtten=1.0/(1.0+5.0*coreDist*coreDist);
  float ndlCore=max(dot(N,coreDirW),0.0)*0.65+0.35;
  vec3 Hsun=normalize(Lsun+V);float shininess=mix(96.0,12.0,roughness);
  float specSun=pow(max(dot(N,Hsun),0.0),shininess)*specStr*(0.35+0.65*ndlSun);
  vec3 Hcore=normalize(coreDirW+V);
  float specCore=pow(max(dot(N,Hcore),0.0),shininess*0.55)*specStr*coreAtten*0.40;
  float cornerDist=min(abs(vXY.x),abs(vXY.y));
  float cornerAO=mix(0.76,1.0,smoothstep(0.0,0.065,cornerDist));
  float coreContact=mix(0.84,1.0,smoothstep(0.0,0.032,r-r0));
  float faceShade=uFaceId<0.5?1.0:(uFaceId<1.5?0.91:0.83);
  float diffuseTerm=mix(0.32+0.68*ndlSun,1.0,emissive);
  vec3 litCol=col*diffuseTerm*faceShade*mix(cornerAO*coreContact,1.0,emissive*0.52);
  litCol+=uCoreBounce*coreAtten*ndlCore*(1.0-emissive*0.58)*col*1.25;
  litCol+=vec3(1.0,0.95,0.88)*specSun*faceShade;
  litCol+=uCoreBounce*specCore;
  if(uHighlightLayer>=-0.5){
    float isSel=1.0-step(0.5,abs(layerId-uHighlightLayer));
    float pulse=0.5+0.5*sin(t*4.5);
    litCol=mix(litCol*0.55,litCol*(1.28+0.22*pulse)+vec3(0.10,0.08,0.06)*pulse,isSel);
  }
  litCol=min(litCol,vec3(2.15));
  gl_FragColor=vec4(litCol,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const UNIVERSAL_CORE_VERT = /* glsl */ `
varying vec3 vLocalPos;varying vec3 vNormalW;varying vec3 vWorldPos;void main(){vLocalPos=normalize(position);vNormalW=normalize(mat3(modelMatrix)*normal);vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;

export const UNIVERSAL_CORE_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;uniform float uHighlightLayer;uniform vec3 uCoreColA;uniform vec3 uCoreColB;uniform vec3 uCoreRim;uniform float uCoreStyle;
varying vec3 vLocalPos;varying vec3 vNormalW;varying vec3 vWorldPos;
${SIMPLEX_NOISE_3D}
float grain(vec3 p){float a=1.0-abs(snoise(p));float b=1.0-abs(snoise(p*2.18+vec3(4.1,-3.7,5.2)));return a*a*0.58+b*b*0.42;}
void main(){
  vec3 Ng=normalize(vNormalW);vec3 V=normalize(cameraPosition-vWorldPos);float t=uTime;
  float spd=uCoreStyle<0.5?0.065:(uCoreStyle<1.5?0.012:0.05);
  float g1=grain(vLocalPos*5.4+vec3(t*spd,-t*spd*0.7,t*spd*0.8));
  float g2=grain(vLocalPos*13.0-vec3(t*spd*0.6,t*spd*0.9,-t*spd*0.5));
  float h=g1*0.62+g2*0.38;
  vec3 dpdx=dFdx(vWorldPos);vec3 dpdy=dFdy(vWorldPos);
  vec3 r1=cross(dpdy,Ng);vec3 r2=cross(Ng,dpdx);float det=dot(dpdx,r1);
  vec3 grad=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
  vec3 N=normalize(abs(det)>1e-8?(Ng-(grad/(abs(det)+1e-6))*0.04):Ng);
  float ndvGeo=max(dot(Ng,V),0.0);float ndv=max(dot(N,V),0.0);
  vec3 col=mix(uCoreColB,uCoreColA,smoothstep(0.0,0.82,pow(ndvGeo,0.68)));
  col*=0.82+0.34*h;
  float glint=pow(max(ndv,0.0),28.0)*g2*(uCoreStyle<0.5?0.42:0.20);
  float rim=pow(1.0-ndvGeo,2.2);
  col+=uCoreRim*rim*0.56+uCoreColA*glint;
  if(uHighlightLayer>=-0.5){
    float isSel=1.0-step(0.5,abs(0.0-uHighlightLayer));
    float pulse=0.5+0.5*sin(t*4.5);
    col=mix(col*0.64,col*(1.20+0.18*pulse),isSel);
  }
  col=min(col,vec3(2.15));
  gl_FragColor=vec4(col,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const UNIVERSAL_CORONA_VERT = /* glsl */ `
varying vec3 vNormalW;varying vec3 vWorldPos;void main(){vNormalW=normalize(mat3(modelMatrix)*normal);vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;

export const UNIVERSAL_CORONA_FRAG = /* glsl */ `
precision highp float;uniform float uTime;uniform float uOpacity;uniform vec3 uCoronaA;uniform vec3 uCoronaB;uniform float uCoronaStr;
varying vec3 vNormalW;varying vec3 vWorldPos;
void main(){
  vec3 N=normalize(vNormalW);vec3 V=normalize(cameraPosition-vWorldPos);
  float ndv=abs(dot(N,V));
  float glow=pow(ndv,2.8)*(0.88+0.12*sin(uTime*2.1));
  vec3 col=mix(uCoronaB,uCoronaA,pow(ndv,1.8));
  float alpha=glow*uCoronaStr*uOpacity;
  gl_FragColor=vec4(col*alpha,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
