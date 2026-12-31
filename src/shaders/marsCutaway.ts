import { SIMPLEX_NOISE_3D } from "./noise";

/**
 * MARS 3D PHOTOREALISTIC GEOLOGICAL CROSS-SECTION SHADERS (NASA INSIGHT MODEL)
 *   0.000 - 0.487 : Giant Liquid Fe-Ni-S Core (1,650 km protruding molten iron-amber sphere + corona)
 *   0.487 - 0.540 : Molten Silicate Basal Layer (~150 km radioactive glowing magma blanket)
 *   0.540 - 0.968 : Iron-Rich Silicate Mantle (fractured dark rust-olivine rock + stagnant lithosphere)
 *   0.968 - 1.003 : 4K-Matched Layered Basaltic Crust (thinner north, thicker south, 2-3 seismic sub-layers)
 */

export const MARS_CUTAWAY_VERT = /* glsl */ `
varying vec2 vXY;varying vec3 vWorldPos;varying vec3 vWorldNormal;varying vec3 vCoreOriginW;void main(){vXY=position.xy;vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;vWorldNormal=normalize(mat3(modelMatrix)*normal);vCoreOriginW=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;

export const MARS_CUTAWAY_FRAG = /* glsl */ `
precision highp float;uniform float uTime;uniform float uFaceId;uniform float uCutaway;uniform float uHighlightLayer;uniform vec3 sunPos;uniform sampler2D map;varying vec2 vXY;varying vec3 vWorldPos;varying vec3 vWorldNormal;varying vec3 vCoreOriginW;
${SIMPLEX_NOISE_3D}
float fbm4(vec3 p){float v=0.0;float a=0.54;for(int i=0;i<4;i++){v+=a*snoise(p);p=p*2.07+vec3(11.9,-7.1,4.8);a*=0.5;}return v;}float ridged4(vec3 p){float v=0.0;float a=0.56;for(int i=0;i<4;i++){float n=1.0-abs(snoise(p));v+=a*n*n;p=p*2.13+vec3(-8.2,5.7,-4.3);a*=0.5;}return v;}vec2 dirToMarsUV(vec3 d){float phi=atan(d.z,-d.x);float u=fract(phi/6.28318531+1.0);float v=1.0-acos(clamp(d.y,-1.0,1.0))/3.14159265;return vec2(u,v);}void main(){float r=length(vXY);if(r>1.003||r<0.483||uCutaway<0.005)discard;float azMax=uCutaway*1.57079633;if(uFaceId>1.5){float floorAz=atan(vXY.y,vXY.x);if(floorAz>azMax+0.004)discard;}vec3 P;if(uFaceId<0.5){P=vec3(vXY.x,vXY.y,0.0);}else if(uFaceId<1.5){P=vec3(vXY.x*cos(azMax),vXY.y,vXY.x*sin(azMax));}else{P=vec3(vXY.x,0.0,vXY.y);}vec3 dir=normalize(P+vec3(1e-5));vec3 surfAlbedo=texture2D(map,dirToMarsUV(dir)).rgb;float t=uTime;vec3 col=vec3(0.0);float emissive=0.0;float height=0.0;float roughness=0.68;float specStr=0.22;float layerId=1.0;const float R_CORE=0.487;const float R_BML=0.542;float crustInner=mix(0.964,0.974,smoothstep(-0.35,0.45,dir.y));float bNoise=snoise(dir*15.0)*0.003+snoise(dir*32.0)*0.0012;float rBml=R_BML+bNoise*1.1;float rCrust=crustInner+bNoise*0.9;if(r<rBml){layerId=1.0;float f=clamp((r-R_CORE)/(rBml-R_CORE),0.0,1.0);vec3 flow=vec3(t*0.07,-t*0.05,t*0.06);float magma=fbm4(P*14.0+flow);float veins=ridged4(P*22.0-flow*0.8);vec3 hotBase=vec3(1.58,0.82,0.16);vec3 midLava=vec3(1.25,0.34,0.05);vec3 partialMelt=vec3(0.76,0.16,0.04);col=mix(hotBase,mix(midLava,partialMelt,smoothstep(0.45,1.0,f)),smoothstep(0.0,0.58,f));col*=0.76+0.38*(magma*0.5+0.5);col+=vec3(0.85,0.42,0.08)*pow(clamp(veins,0.0,1.0),2.4)*(1.0-f*0.35);float cmbGlow=exp(-pow(f/0.18,2.0));col+=vec3(0.75,0.45,0.14)*cmbGlow;height=magma*0.42+veins*0.55;roughness=0.28;specStr=0.48;emissive=0.90-0.18*f;}else if(r<rCrust){layerId=2.0;float f=clamp((r-rBml)/(rCrust-rBml),0.0,1.0);float rock=fbm4(P*20.0);float crags=ridged4(P*13.0+vec3(0.0,-t*0.008,0.0));float plume=fbm4(dir*5.5+P*2.8);vec3 deepOlivine=vec3(0.36,0.105,0.048);vec3 midMantle=vec3(0.24,0.088,0.052);vec3 stagnantLid=vec3(0.17,0.082,0.058);col=mix(deepOlivine,mix(midMantle,stagnantLid,smoothstep(0.48,1.0,f)),smoothstep(0.0,0.52,f));col*=0.70+0.50*(rock*0.5+0.5);float hotVein=pow(clamp(crags,0.0,1.0),4.2)*smoothstep(0.05,0.68,plume);col+=vec3(0.88,0.28,0.05)*hotVein*(1.0-f*0.55);float bmlEdge=exp(-pow((r-rBml)/0.007,2.0));float phase680=exp(-pow((r-0.685)/0.0045,2.0));col+=vec3(0.75,0.28,0.06)*bmlEdge+vec3(0.22,0.10,0.05)*phase680;height=rock*0.82-hotVein*0.65-phase680*0.25;roughness=0.72;specStr=0.18;emissive=clamp(0.16+hotVein*0.55+bmlEdge*0.42,0.12,0.75);}else{layerId=3.0;float f=clamp((r-rCrust)/(1.003-rCrust),0.0,1.0);float strata=snoise(P*54.0)*0.5+0.5;float fine=snoise(P*110.0)*0.5+0.5;vec3 deepBasalt=vec3(0.18,0.12,0.10)*(0.80+0.40*strata);vec3 megaRegolith=vec3(0.38,0.20,0.14)*(0.82+0.36*fine);vec3 surfRust=surfAlbedo*1.12;col=mix(deepBasalt,megaRegolith,smoothstep(0.22,0.58,f));col=mix(col,surfRust,smoothstep(0.60,0.95,f));float moho=exp(-pow((r-rCrust)/0.003,2.0));float subLayer=exp(-pow((f-0.46)/0.06,2.0));col*=1.0-0.55*moho-0.22*subLayer;height=strata*0.62+fine*0.28-moho*0.85-subLayer*0.35;roughness=0.82;specStr=0.12;emissive=0.06;}vec3 Ng=normalize(vWorldNormal);if(!gl_FrontFacing)Ng=-Ng;vec3 dpdx=dFdx(vWorldPos);vec3 dpdy=dFdy(vWorldPos);float dhdx=dFdx(height);float dhdy=dFdy(height);vec3 r1=cross(dpdy,Ng);vec3 r2=cross(Ng,dpdx);float det=dot(dpdx,r1);vec3 surfGrad=sign(det)*(dhdx*r1+dhdy*r2);vec3 N=normalize(abs(det)>1e-8?(Ng-(surfGrad/(abs(det)+1e-6))*0.038):Ng);vec3 V=normalize(cameraPosition-vWorldPos);vec3 Lsun=normalize(sunPos-vWorldPos);float ndlSun=max(dot(N,Lsun),0.0);vec3 coreDirW=normalize(vCoreOriginW-vWorldPos+vec3(1e-5));float coreDist=max(r-R_CORE,0.02);float coreAtten=1.0/(1.0+5.2*coreDist*coreDist);float ndlCore=max(dot(N,coreDirW),0.0)*0.65+0.35;vec3 Hsun=normalize(Lsun+V);float shininess=mix(96.0,12.0,roughness);float specSun=pow(max(dot(N,Hsun),0.0),shininess)*specStr*(0.35+0.65*ndlSun);vec3 Hcore=normalize(coreDirW+V);float specCore=pow(max(dot(N,Hcore),0.0),shininess*0.55)*specStr*coreAtten*0.42;float cornerDist=min(abs(vXY.x),abs(vXY.y));float cornerAO=mix(0.76,1.0,smoothstep(0.0,0.065,cornerDist));float coreContact=mix(0.84,1.0,smoothstep(0.0,0.032,r-R_CORE));float faceShade=uFaceId<0.5?1.0:(uFaceId<1.5?0.91:0.83);float diffuseTerm=mix(0.30+0.70*ndlSun,1.0,emissive);vec3 litCol=col*diffuseTerm*faceShade*mix(cornerAO*coreContact,1.0,emissive*0.52);litCol+=vec3(1.08,0.48,0.12)*coreAtten*ndlCore*(1.0-emissive*0.62)*col*1.35;litCol+=vec3(1.0,0.92,0.84)*specSun*faceShade;litCol+=vec3(1.0,0.62,0.22)*specCore;if(uHighlightLayer>=-0.5){float isSel=1.0-step(0.5,abs(layerId-uHighlightLayer));float pulse=0.5+0.5*sin(t*4.5);litCol=mix(litCol*0.56,litCol*(1.28+0.22*pulse)+vec3(0.11,0.07,0.04)*pulse,isSel);}litCol=min(litCol,vec3(2.15));gl_FragColor=vec4(litCol,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}
`;

export const MARS_CORE_VERT = /* glsl */ `
varying vec3 vLocalPos;varying vec3 vNormalW;varying vec3 vWorldPos;void main(){vLocalPos=normalize(position);vNormalW=normalize(mat3(modelMatrix)*normal);vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;

export const MARS_CORE_FRAG = /* glsl */ `
precision highp float;uniform float uTime;uniform float uHighlightLayer;varying vec3 vLocalPos;varying vec3 vNormalW;varying vec3 vWorldPos;
${SIMPLEX_NOISE_3D}
float alloy(vec3 p){float a=1.0-abs(snoise(p));float b=1.0-abs(snoise(p*2.15+vec3(3.8,-4.2,5.1)));return a*a*0.6+b*b*0.4;}void main(){vec3 Ng=normalize(vNormalW);vec3 V=normalize(cameraPosition-vWorldPos);float t=uTime;float a1=alloy(vLocalPos*5.2+vec3(t*0.07,-t*0.05,t*0.06));float a2=alloy(vLocalPos*12.5-vec3(t*0.05,t*0.08,-t*0.04));float h=a1*0.62+a2*0.38;vec3 dpdx=dFdx(vWorldPos);vec3 dpdy=dFdy(vWorldPos);vec3 r1=cross(dpdy,Ng);vec3 r2=cross(Ng,dpdx);float det=dot(dpdx,r1);vec3 grad=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);vec3 N=normalize(abs(det)>1e-8?(Ng-(grad/(abs(det)+1e-6))*0.038):Ng);float ndvGeo=max(dot(Ng,V),0.0);float ndv=max(dot(N,V),0.0);vec3 coreGold=vec3(1.62,1.18,0.48);vec3 coreCopper=vec3(1.24,0.58,0.14);vec3 coreDeep=vec3(0.76,0.22,0.05);vec3 col=mix(coreDeep,mix(coreCopper,coreGold,pow(ndvGeo,0.62)),smoothstep(0.0,0.75,ndvGeo));col*=0.85+0.28*h;float glint=pow(max(ndv,0.0),28.0)*a2*0.38;float rim=pow(1.0-ndvGeo,2.2);col+=vec3(1.25,0.52,0.12)*rim*0.58+vec3(1.0,0.88,0.62)*glint;if(uHighlightLayer>=-0.5){float isSel=1.0-step(0.5,abs(0.0-uHighlightLayer));float pulse=0.5+0.5*sin(t*4.5);col=mix(col*0.66,col*(1.18+0.16*pulse),isSel);}col=min(col,vec3(2.15));gl_FragColor=vec4(col,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}
`;

export const MARS_CORE_CORONA_VERT = /* glsl */ `
varying vec3 vNormalW;varying vec3 vWorldPos;void main(){vNormalW=normalize(mat3(modelMatrix)*normal);vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;

export const MARS_CORE_CORONA_FRAG = /* glsl */ `
precision highp float;uniform float uTime;uniform float uOpacity;varying vec3 vNormalW;varying vec3 vWorldPos;void main(){vec3 N=normalize(vNormalW);vec3 V=normalize(cameraPosition-vWorldPos);float ndv=abs(dot(N,V));float glow=pow(ndv,2.8)*(0.88+0.12*sin(uTime*2.0));vec3 col=mix(vec3(1.18,0.38,0.06),vec3(1.62,1.05,0.38),pow(ndv,1.8));float alpha=glow*0.36*uOpacity;gl_FragColor=vec4(col*alpha,alpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}
`;
