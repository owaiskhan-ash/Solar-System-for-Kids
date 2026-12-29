import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { milkyWayTex } from "@/data/bodies";
import { usePreferences } from "./Preferences";

// Separated Kerr null geodesics, G=M=c=E=1, observer at infinity.
// Bardeen screen coordinates, inverse radius and cos(theta) in Mino time.
// See Gralla & Lupsasca, arXiv:1910.12881. Disk emission is illustrative.
const fragmentShader = `
uniform vec2 resolution;
uniform float elevation, azimuth, scale, time;
uniform sampler2D sky;
const float a=0.999;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec2 accel(vec2 x,float b,float k,float q){
 return b*x+vec2(x.x*x.x*(3.*k-2.*a*a*q*x.x),-2.*a*a*x.y*x.y*x.y);
}
vec3 emission(float r,float phi,float l){
 float root=sqrt(r);
 float omega=1./(r*root+a);
 float g=sqrt(1.-3./r+2.*a/(r*root))/(1.+(a-l)/(r*root));
 float angle=phi-time*omega;
 vec2 p=vec2(r*3.,sin(angle)*2.);
 float f=noise(p+cos(angle))+0.5*noise(p*3.7)+.25*noise(p*11.);
 float heat=pow(7./r, .75)*smoothstep(5.99,7.,r)*(1.-smoothstep(21.,32.,r));
 float power=heat*(.24+f*f*1.5)*pow(g,3.);
 return mix(vec3(1.,.26,.045),vec3(1.,.85,.57),clamp(heat*g,0.,1.))*power;
}
void main(){
 vec2 screen=(gl_FragCoord.xy-.5*resolution)/min(resolution.x,resolution.y);
 vec2 xy=screen*scale+vec2(1.7,0.);
 float m=sin(elevation), l=-xy.x*cos(elevation);
 float q=xy.y*xy.y+(xy.x*xy.x-a*a)*m*m;
 float k=q+(l-a)*(l-a), b=a*a-l*l-q;
 float h=.064/max(3.,length(xy));
 vec2 x=vec2(0.,m), v=vec2(1.,xy.y*cos(elevation));
 float phi=azimuth;
 vec3 light=vec3(0.);
 float trans=1.;
 for(int i=0;i<205;i++){
   vec2 prev=x;
   v+=.5*h*accel(x,b,k,q);
   x+=h*v;
   v+=.5*h*accel(x,b,k,q);
   vec2 mid=.5*(x+prev);
   float delta=1.-2.*mid.x+a*a*mid.x*mid.x;
   float turn=-h*(l/max(.00001,1.-mid.y*mid.y)+a*(2.*mid.x-a*l*mid.x*mid.x)/max(.0001,delta));
   if(prev.y*x.y<0.){
     float w=prev.y/(prev.y-x.y);
     float u=mix(prev.x,x.x,w);
     if(u>1./32. && u<1./6.){
       light+=trans*emission(1./u,phi+w*turn,l);
       trans*=.3;
     }
   }
   phi+=turn;
   if(x.x>1./(1.+sqrt(1.-a*a))) break;
   if(x.x<0.){
     float overshoot=x.x/(x.x-prev.x);
     vec2 uv=vec2(fract((phi-turn*overshoot)/6.2831853),.5+asin(clamp(mix(x.y,prev.y,overshoot),-1.,1.))/3.141593);
     vec3 stars=textureLod(sky,uv,0.0).rgb;
     light+=trans*(stars*.42+vec3(.22,.32,.53)*smoothstep(.998,1.,hash(floor(uv*vec2(1800,900)))));
     break;
   }
 }
 gl_FragColor=vec4(pow(1.-exp(-light*1.65),vec3(.4545)),1.);
}`;

export function DeepSpace(){
 const host=useRef<HTMLDivElement>(null);
 const camera=useRef({tilt:.12,angle:0,zoom:1,paused:false});
 const [paused,pause]=useState(false);
 const exit=()=>usePreferences.setState({deepSpace:false});
 useEffect(()=>{
   const el=host.current!, state=camera.current;
   const renderer=new T.WebGLRenderer();
   el.appendChild(renderer.domElement);
   const sky=new T.TextureLoader().load(milkyWayTex);
   sky.wrapS=T.RepeatWrapping;
   const scene=new T.Scene(), view=new T.Camera();
   const uniforms={resolution:{value:new T.Vector2()},sky:{value:sky},time:{value:0},
     elevation:{value:0},azimuth:{value:0},scale:{value:0}};
   const mat=new T.ShaderMaterial({uniforms,fragmentShader,
     vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}'});
   const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);
   quad.frustumCulled=false;
   scene.add(quad);
   function resize(){
     renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(1150000/(innerWidth*innerHeight))));
     renderer.setSize(innerWidth,innerHeight);
     renderer.getDrawingBufferSize(uniforms.resolution.value);
   }
   resize();
   const key=(e:KeyboardEvent)=>{if(e.key==='Escape')exit()};
   window.addEventListener('resize',resize);
   window.addEventListener('keydown',key);
   let last=performance.now(), t=0;
   const intro=matchMedia('(prefers-reduced-motion: reduce)').matches?0:1;
   renderer.setAnimationLoop(now=>{
     if(!state.paused)t+=Math.min(.1,(now-last)/1000);
     last=now;
     uniforms.time.value=t*12.;
     uniforms.azimuth.value=state.angle+t*.015;
     uniforms.elevation.value=state.tilt;
     uniforms.scale.value=(28+intro*54*Math.exp(-t*1.2))/state.zoom;
     renderer.render(scene,view);
   });
   return ()=>{
     renderer.setAnimationLoop(null);
     window.removeEventListener('resize',resize);
     window.removeEventListener('keydown',key);
     quad.geometry.dispose();sky.dispose();mat.dispose();renderer.dispose();renderer.domElement.remove();
   };
 },[]);
 const zoom=(factor:number)=>camera.current.zoom=T.MathUtils.clamp(camera.current.zoom*factor,.4,2.6);
 return <main className="fixed inset-0 bg-black font-mono text-xs text-white">
   <div ref={host} className="absolute inset-0 touch-none cursor-grab"
     onWheel={e=>zoom(Math.exp(-e.deltaY*.001))}
     onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
     onPointerMove={e=>{
       if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
       const s=camera.current;
       s.angle-=e.movementX*.006;
       s.tilt=T.MathUtils.clamp(s.tilt+e.movementY*.005,-1.48,1.48);
       if(Math.abs(s.tilt)<.001)s.tilt=.001;
     }}/>
   <header className="absolute inset-x-0 top-0 flex justify-between items-start p-4 bg-gradient-to-b from-black/80 to-transparent">
    <div><div className="text-amber-200 tracking-widest">DEEP SPACE</div>
    <h1 className="text-lg">Kerr black hole</h1>100 million ly · Fictional</div>
    <button className="border border-white/30 bg-black/60 p-3" onClick={exit}>← Solar system</button>
   </header>
   <footer className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black to-transparent">
    <details className="mb-3 max-w-md bg-black/75 p-3 border-l border-amber-200">
     <summary className="cursor-pointer">100 million solar masses · Spin 0.999</summary>
     <p className="mt-2 leading-relaxed">The horizon radius is 1.03 AU in Kerr coordinates. Gravity bends light from the far side of the disk above and below the shadow. The approaching gas looks brighter.</p>
     <p className="mt-2 leading-relaxed">Numerical ray tracing from a distant viewpoint. The modeled disk spans 6–32 gravitational radii. Colors, opacity and background are illustrative. Motion is accelerated about 5,900×.</p>
    </details>
    <div className="flex items-center gap-2 [&_button]:border [&_button]:border-white/30 [&_button]:bg-black/70 [&_button]:p-3">
     <button onClick={()=>{camera.current.paused=!paused;pause(!paused)}}>{paused?'Play':'Pause'}</button>
     <button aria-label="Zoom out" onClick={()=>zoom(.8)}>−</button>
     <button aria-label="Zoom in" onClick={()=>zoom(1.25)}>+</button>
     <button onClick={()=>Object.assign(camera.current,{angle:0,tilt:.12,zoom:1})}>Reset</button>
     <span className="hidden sm:inline">Drag to orbit · Scroll to zoom</span>
    </div>
   </footer>
 </main>
}
