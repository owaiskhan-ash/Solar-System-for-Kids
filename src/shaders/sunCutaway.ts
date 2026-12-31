import { SIMPLEX_NOISE_3D } from "./noise";

/**
 * SUN 3D PHOTOREALISTIC SOLAR INTERIOR CROSS-SECTION SHADERS
 * Exact NASA Marshall / Standard Solar Model radial proportions:
 *   0.000 - 0.250 : Thermonuclear Fusion Core (15M C blue-white plasma sphere + fusion corona)
 *   0.250 - 0.688 : Radiative Zone (7M -> 2M C stratified golden photon-diffusion rays)
 *   0.688 - 0.715 : Tachocline (2M C braided toroidal magnetic shear dynamo ribbon)
 *   0.715 - 0.978 : Convective Zone (2M -> 5,500 C boiling 3D buoyant plasma columns)
 *   0.978 - 1.003 : Photosphere Rim (5,500 C granular surface lip + chromospheric edge)
 */

export const SUN_CUTAWAY_VERT = /* glsl */ `
varying vec2 vXY;varying vec3 vWorldPos;varying vec3 vWorldNormal;varying vec3 vCoreOriginW;void main(){vXY=position.xy;vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;vWorldNormal=normalize(mat3(modelMatrix)*normal);vCoreOriginW=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;

export const SUN_CUTAWAY_FRAG = /* glsl */ `
precision highp float;uniform float uTime;uniform float uFaceId;uniform float uCutaway;uniform float uHighlightLayer;varying vec2 vXY;varying vec3 vWorldPos;varying vec3 vWorldNormal;varying vec3 vCoreOriginW;
${SIMPLEX_NOISE_3D}
float fbm4(vec3 p){float v=0.0;float a=0.54;for(int i=0;i<4;i++){v+=a*snoise(p);p=p*2.08+vec3(11.3,-6.7,4.9);a*=0.5;}return v;}float ridged4(vec3 p){float v=0.0;float a=0.56;for(int i=0;i<4;i++){float n=1.0 - abs(snoise(p));v+=a*n*n;p=p*2.12+vec3(-8.4,5.9,-4.1);a*=0.5;}return v;}void main(){float r=length(vXY);if(r>1.003||r<0.246||uCutaway<0.005)discard;float azMax=uCutaway*1.57079633;if(uFaceId>1.5){float floorAz=atan(vXY.y,vXY.x);if(floorAz>azMax+0.004)discard;}vec3 P;if(uFaceId<0.5){P=vec3(vXY.x,vXY.y,0.0);}else if(uFaceId<1.5){P=vec3(vXY.x*cos(azMax),vXY.y,vXY.x*sin(azMax));}else{P=vec3(vXY.x,0.0,vXY.y);}vec3 dir=normalize(P+vec3(1e-5));float t=uTime;vec3 col=vec3(0.0);float height=0.0;float layerId=1.0;const float R_CORE=0.250;const float R_TACHO_IN=0.686;const float R_TACHO_OUT=0.716;const float R_PHOTO=0.976;float bWave=snoise(dir*11.0+vec3(0.0,t*0.04,0.0))*0.004;float rTachoIn=R_TACHO_IN+bWave*0.8;float rTachoOut=R_TACHO_OUT+bWave*1.1;float rPhoto=R_PHOTO+snoise(dir*26.0)*0.003;if(r<rTachoIn){layerId=1.0;float f=clamp((r - R_CORE)/(rTachoIn - R_CORE),0.0,1.0);float rays=fbm4(dir*10.5+vec3(0.0,-t*0.06,0.0)+P*1.6);float strata=snoise(vec3(r*28.0 - t*0.14,dir.y*6.0,dir.x*6.0));float shimmer=ridged4(dir*15.0+P*3.2 - vec3(t*0.08));vec3 innerBlueGold=vec3(1.78,1.68,1.48);vec3 midSolar=vec3(1.42,0.96,0.30);vec3 outerAmber=vec3(1.06,0.44,0.08);col=mix(innerBlueGold,mix(midSolar,outerAmber,smoothstep(0.28,1.0,f)),smoothstep(0.0,0.56,f));col*=0.84+0.22*(rays*0.5+0.5)+0.08*strata;col+=vec3(0.55,0.44,0.24)*pow(clamp(shimmer,0.0,1.0),2.8)*(0.65 - 0.35*f);float coreHalo=exp(-pow(f/0.12,2.0));col+=vec3(0.68,0.82,0.98)*coreHalo*0.72;height=rays*0.28+shimmer*0.32;}else if(r<rTachoOut){layerId=2.0;float f=clamp((r - rTachoIn)/(rTachoOut - rTachoIn),0.0,1.0);float bandCenter=exp(-pow((f - 0.5)/0.36,2.0));float shear=ridged4(vec3(dir.x*24.0+t*0.42,dir.y*26.0,dir.z*24.0 - t*0.38));float braid=snoise(P*38.0+vec3(t*0.55,-t*0.22,t*0.34));vec3 shearBase=vec3(1.22,0.52,0.10);vec3 dynamoCyanGold=vec3(1.55,1.42,1.15);vec3 magBlue=vec3(0.42,0.86,1.28);col=mix(shearBase,dynamoCyanGold,bandCenter*(0.55+0.45*shear));col+=magBlue*pow(clamp(shear,0.0,1.0),3.0)*bandCenter*0.65;col*=0.85+0.30*(braid*0.5+0.5);height=shear*0.85+braid*0.35;}else if(r<rPhoto){layerId=3.0;float f=clamp((r - rTachoOut)/(rPhoto - rTachoOut),0.0,1.0);vec3 flow=dir*(-t*0.22);vec3 q=vec3( fbm4(dir*7.5+P*4.5+flow), fbm4(dir*7.5+P*4.5+vec3(4.1,-2.9,3.3)+flow*0.8), fbm4(dir*7.5+P*4.5+vec3(-3.4,5.2,-1.9)+flow*0.7) );float cells=fbm4(dir*11.5+P*8.2+q*1.35+flow);float ridges=ridged4(dir*14.0+P*10.5+q*1.1+flow*0.65);float fineBoil=snoise(P*34.0+flow*2.0);float plumeMask=smoothstep(-0.22,0.62,cells);vec3 coolLane=vec3(0.32,0.032,0.006);vec3 midPlume=vec3(1.18,0.32,0.025);vec3 hotCrest=vec3(1.68,1.02,0.22);col=mix(coolLane,midPlume,plumeMask);col=mix(col,hotCrest,smoothstep(0.38,0.88,ridges)*(0.85 - 0.15*f));col*=0.82+0.26*(fineBoil*0.5+0.5);float tachoLeak=exp(-pow(f/0.09,2.0));col+=vec3(0.95,0.62,0.24)*tachoLeak*0.55;height=plumeMask*0.85+ridges*0.55+fineBoil*0.18;}else{layerId=4.0;float f=clamp((r - rPhoto)/(1.003 - rPhoto),0.0,1.0);float gran=ridged4(P*54.0 - dir*t*0.35);float micro=snoise(P*110.0+vec3(t*0.2));vec3 photoHot=vec3(1.75,1.08,0.28);vec3 photoEdge=vec3(1.32,0.26,0.015);vec3 chromoLip=vec3(1.45,0.14,0.02);col=mix(photoHot,photoEdge,smoothstep(0.15,0.82,f));col=mix(col,chromoLip,smoothstep(0.82,1.0,f));col*=0.72+0.48*gran+0.12*micro;height=gran*0.75+micro*0.25;}vec3 Ng=normalize(vWorldNormal);if(!gl_FrontFacing)Ng=-Ng;vec3 dpdx=dFdx(vWorldPos);vec3 dpdy=dFdy(vWorldPos);float dhdx=dFdx(height);float dhdy=dFdy(height);vec3 r1=cross(dpdy,Ng);vec3 r2=cross(Ng,dpdx);float det=dot(dpdx,r1);vec3 surfGrad=sign(det)*(dhdx*r1+dhdy*r2);vec3 N=normalize(abs(det)>1e-8?(Ng -(surfGrad/(abs(det)+1e-6))*0.042):Ng);vec3 coreDirW=normalize(vCoreOriginW - vWorldPos+vec3(1e-5));float ndlCore=max(dot(N,coreDirW),0.0)*0.55+0.45;float coreAtten=1.0/(1.0+3.2*(r - R_CORE)*(r - R_CORE));float cornerDist=min(abs(vXY.x),abs(vXY.y));float cornerAO=mix(0.82,1.0,smoothstep(0.0,0.06,cornerDist));float coreContact=mix(0.86,1.0,smoothstep(0.0,0.035,r - R_CORE));float faceShade=uFaceId<0.5?1.0:(uFaceId<1.5?0.92:0.84);vec3 litCol=col*(0.78+0.28*ndlCore)*faceShade*cornerAO*coreContact;litCol+=vec3(0.45,0.52,0.65)*coreAtten*0.18*ndlCore;if(uHighlightLayer>=-0.5){float isSel=1.0 - step(0.5,abs(layerId - uHighlightLayer));float pulse=0.5+0.5*sin(t*4.5);litCol=mix(litCol*0.56,litCol*(1.26+0.22*pulse)+vec3(0.10,0.09,0.06)*pulse,isSel);}litCol=min(litCol,vec3(2.15));gl_FragColor=vec4(litCol,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}
`;

export const SUN_FUSION_CORE_VERT = /* glsl */ `
varying vec3 vLocalPos;varying vec3 vNormalW;varying vec3 vWorldPos;void main(){vLocalPos=normalize(position);vNormalW=normalize(mat3(modelMatrix)*normal);vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;

export const SUN_FUSION_CORE_FRAG = /* glsl */ `
precision highp float;uniform float uTime;uniform float uHighlightLayer;varying vec3 vLocalPos;varying vec3 vNormalW;varying vec3 vWorldPos;
${SIMPLEX_NOISE_3D}
float plasma(vec3 p){float a=1.0 - abs(snoise(p));float b=1.0 - abs(snoise(p*2.2+vec3(3.7,-5.1,2.9)));return a*a*0.6+b*b*0.4;}void main(){vec3 Ng=normalize(vNormalW);vec3 V=normalize(cameraPosition - vWorldPos);float t=uTime;float p1=plasma(vLocalPos*5.8+vec3(t*0.16,-t*0.12,t*0.09));float p2=plasma(vLocalPos*14.5 - vec3(t*0.18,t*0.14,-t*0.11));float h=p1*0.62+p2*0.38;vec3 dpdx=dFdx(vWorldPos);vec3 dpdy=dFdy(vWorldPos);vec3 r1=cross(dpdy,Ng);vec3 r2=cross(Ng,dpdx);float det=dot(dpdx,r1);vec3 grad=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);vec3 N=normalize(abs(det)>1e-8?(Ng -(grad/(abs(det)+1e-6))*0.04):Ng);float ndvGeo=max(dot(Ng,V),0.0);float ndv=max(dot(N,V),0.0);vec3 nuclearWhite=vec3(2.05,2.08,2.15);vec3 cyanHot=vec3(1.42,1.82,2.05);vec3 goldLimb=vec3(1.65,1.24,0.52);vec3 col=mix(goldLimb,mix(cyanHot,nuclearWhite,pow(ndvGeo,0.55)),smoothstep(0.0,0.78,ndvGeo));col*=0.90+0.22*h;float rim=pow(1.0 - ndvGeo,2.1);col+=vec3(0.72,0.95,1.35)*rim*0.65+vec3(0.9,0.96,1.0)*pow(ndv,18.0)*p2*0.28;if(uHighlightLayer>=-0.5){float isSel=1.0 - step(0.5,abs(0.0 - uHighlightLayer));float pulse=0.5+0.5*sin(t*4.5);col=mix(col*0.68,col*(1.16+0.16*pulse),isSel);}col=min(col,vec3(2.2));gl_FragColor=vec4(col,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}
`;

export const SUN_CORE_CORONA_VERT = /* glsl */ `
varying vec3 vNormalW;varying vec3 vWorldPos;void main(){vNormalW=normalize(mat3(modelMatrix)*normal);vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;

export const SUN_CORE_CORONA_FRAG = /* glsl */ `
precision highp float;uniform float uTime;uniform float uOpacity;varying vec3 vNormalW;varying vec3 vWorldPos;void main(){vec3 N=normalize(vNormalW);vec3 V=normalize(cameraPosition - vWorldPos);float ndv=abs(dot(N,V));float glow=pow(ndv,2.5)*(0.88+0.12*sin(uTime*2.6));vec3 col=mix(vec3(1.55,1.05,0.35),vec3(1.35,1.82,2.15),pow(ndv,1.6));float alpha=glow*0.48*uOpacity;gl_FragColor=vec4(col*alpha,alpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}
`;
