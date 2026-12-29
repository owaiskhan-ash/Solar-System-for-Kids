import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { shadowCenter, spin, horizon, isco, period, massSeconds } from "./kerrPhysics.mjs";
import { usePreferences } from "./Preferences";

import {rayShader,finishShader} from "./kerr";

export function DeepSpace(){
 const host=useRef<HTMLDivElement>(null);
 const camera=useRef({tilt:.102,angle:0,zoom:1,paused:false});
 const pointers=useRef(new Map<number,T.Vector2>()).current;
 const settings=useRef({cinema:true,layers:new T.Vector3(1,1,1)});
 const [cinema,setCinema]=useState(true);
 const [clean,setClean]=useState(false);
 const [paused,pause]=useState(false);
 const exit=()=>usePreferences.setState({deepSpace:false});
 useEffect(()=>{
   const el=host.current!, state=camera.current;
   const renderer=new T.WebGLRenderer();
   el.appendChild(renderer.domElement);
   let dirty=true;
   const scene=new T.Scene(), view=new T.Camera();
   const uniforms={shadowX:{value:0},cinema:{value:1},layers:{value:new T.Vector3()},resolution:{value:new T.Vector2()},time:{value:0},
     elevation:{value:0},azimuth:{value:0},scale:{value:0}};
   const mat=new T.ShaderMaterial({uniforms,fragmentShader:rayShader,
     vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}'});
   const frame=new T.WebGLRenderTarget(1,1,{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
   const finish=new T.ShaderMaterial({vertexShader:mat.vertexShader,fragmentShader:finishShader,
     uniforms:{cinema:uniforms.cinema,resolution:uniforms.resolution,frame:{value:frame.texture}}});
   const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);
   quad.frustumCulled=false;
   scene.add(quad);
   function resize(){
     renderer.setPixelRatio(Math.min(devicePixelRatio,renderer.capabilities.maxTextureSize/Math.max(innerWidth,innerHeight)));
     renderer.setSize(innerWidth,innerHeight);
     const size=renderer.getDrawingBufferSize(uniforms.resolution.value);
     dirty=true;
     frame.setSize(size.x,size.y);
   }
   resize();
   const key=(e:KeyboardEvent)=>{if(e.key==='Escape')exit(); if(e.key.toLowerCase()==='h')setClean(v=>!v)};
   window.addEventListener('resize',resize);
   window.addEventListener('keydown',key);
   let last=performance.now(), t=0;
   // Wheel and pinch change the field of view only, never inclination.
   function wheel(e:WheelEvent){
     e.preventDefault();
     const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
     zoom(Math.exp(-T.MathUtils.clamp(dy,-180,180)*.0015));
   }
   el.addEventListener("wheel",wheel,{passive:false});
   renderer.setAnimationLoop(now=>{
     if(!state.paused)t+=Math.min(.5,Math.max(0,(now-last)/1000));
     last=now;
     const mode=Number(settings.current.cinema);
     const width=mode ? 14.6 : 26;
     const scale=width/state.zoom;
     if(state.paused && uniforms.cinema.value===mode && uniforms.layers.value.equals(settings.current.layers) && !dirty && uniforms.elevation.value===state.tilt &&
       uniforms.azimuth.value===state.angle &&
       uniforms.scale.value===scale)return;
     uniforms.layers.value.copy(settings.current.layers);
     uniforms.cinema.value=mode;
     dirty=false;
     uniforms.time.value=t*12.;
     uniforms.azimuth.value=state.angle;
     if(uniforms.elevation.value!==state.tilt) uniforms.shadowX.value=shadowCenter(state.tilt);
     uniforms.elevation.value=state.tilt;
     uniforms.scale.value=scale;
     quad.material=mat;
     renderer.setRenderTarget(frame);
     renderer.render(scene,view);
     quad.material=finish;
     renderer.setRenderTarget(null);
     renderer.render(scene,view);
   });
   return ()=>{
     renderer.setAnimationLoop(null);
     el.removeEventListener("wheel",wheel);
     window.removeEventListener('resize',resize);
     window.removeEventListener('keydown',key);
     frame.dispose();finish.dispose();quad.geometry.dispose();mat.dispose();renderer.dispose();renderer.domElement.remove();
   };
 },[]);
 const zoom=(factor:number)=>camera.current.zoom=T.MathUtils.clamp(camera.current.zoom*factor,.4,2.6);
 return <main className="fixed inset-0 bg-black font-mono text-xs text-white">
   <div ref={host} className="absolute inset-0 touch-none cursor-grab"
     onPointerDown={e=>{
       if(e.button!==0)return;
       e.currentTarget.setPointerCapture(e.pointerId);
       pointers.set(e.pointerId,new T.Vector2(e.clientX,e.clientY));
     }}
     onLostPointerCapture={e=>pointers.delete(e.pointerId)}
     onPointerCancel={e=>pointers.delete(e.pointerId)}
     onPointerUp={e=>pointers.delete(e.pointerId)}
     onPointerMove={e=>{
       const prev=pointers.get(e.pointerId);
       if(!prev)return;
       const next=new T.Vector2(e.clientX,e.clientY);
       pointers.set(e.pointerId,next);
       if(pointers.size>1){
         const other=Array.from(pointers.values()).find(p=>p!==next)!;
         const distance=prev.distanceTo(other);
         if(distance>5)zoom(next.distanceTo(other)/distance);
         return;
       }
       const s=camera.current;
       s.angle-=(next.x-prev.x)*.006;
       s.tilt=T.MathUtils.clamp(s.tilt+(next.y-prev.y)*.005,.012,1.48);
     }}/>
   {clean ? <button className="absolute left-4 top-4 opacity-30 hover:opacity-100" onClick={()=>setClean(false)}>Show HUD</button> : <>
   <header className="absolute inset-x-0 top-0 flex justify-between items-start p-4 bg-gradient-to-b from-black/80 to-transparent">
    <div><div className="text-amber-200 tracking-widest">DEEP SPACE</div>
    <h1 className="text-lg">Kerr black hole</h1>100 million ly · Fictional</div>
    <button className="border border-white/30 bg-black/60 p-3" onClick={exit}>← Solar system</button>
   </header>
   <footer className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black to-transparent">
    <details className="mb-3 max-h-[52vh] overflow-y-auto max-w-md bg-black/75 p-3 border-l border-amber-200">
     <summary className="cursor-pointer">Light layers · 100M solar masses · Spin 0.999</summary>
     {cinema && <div className="mt-3 flex flex-wrap gap-3">
       {["Gas","Orbital bands","Lensed rings"].map((name,i)=>
         <label key={name}><input type="checkbox" defaultChecked={!!settings.current.layers.getComponent(i)}
           onChange={e=>settings.current.layers.setComponent(i,Number(e.target.checked))}/> {name}</label>)}
     </div>}
     <p className="mt-2 text-amber-100">Cinematic framing emphasizes selected emitting bands and lensed images. Their glow and color are artistic.</p>
     <p className="mt-2 leading-relaxed">The dark shadow appears larger than the horizon. Its boundary traces bent light. The horizon radius is {(horizon(spin)*.98699).toFixed(2)} AU in Kerr coordinates. Gravity bends light from the far side of the disk above and below the shadow. The approaching gas looks brighter.</p>
     <p className="mt-2 leading-relaxed">Numerical ray tracing from a distant viewpoint. In the centered model view the disk begins at the innermost stable prograde orbit ({isco(spin).toFixed(3)} gravitational radii). One orbit there takes {(period(isco(spin),spin)*massSeconds/3600).toFixed(2)} hours as measured from afar. Gas tracers and stars are simulated. Gas motion targets 5,900× speed. Light travel delays are omitted.</p>
    </details>
    <div className="flex items-center gap-1 flex-wrap [&_button]:border [&_button]:border-white/30 [&_button]:bg-black/70 [&_button]:p-3">
     <button onClick={()=>{camera.current.paused=!paused;pause(!paused)}}>{paused?'Play':'Pause'}</button>
     <button aria-label="Zoom out" onClick={()=>zoom(.8)}>−</button>
     <button aria-label="Zoom in" onClick={()=>zoom(1.25)}>+</button>
     <button onClick={()=>Object.assign(camera.current,{angle:0,tilt:.102,zoom:1})}>Reset</button>
     <button onClick={()=>{settings.current.cinema=!cinema;setCinema(!cinema)}}>{cinema?'Model view':'Cinematic'}</button>
     <button onClick={()=>setClean(true)}>Hide HUD</button>
     <span className="hidden md:inline">Drag to orbit · Scroll to zoom</span>
    </div>
   </footer></>}
 </main>
}
