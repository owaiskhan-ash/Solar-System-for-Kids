import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Billboard, Html, Line, OrbitControls, Stars, useTexture } from "@react-three/drei";
import { SRGBColorSpace, type Mesh } from "three";
const publicTex = (file: string) => `${import.meta.env.BASE_URL}textures/${file}`;
const Earth = publicTex("earth_day.webp");
const Sun = publicTex("sun.webp");
const Mars = publicTex("mars.webp");
const Jupiter = publicTex("jupiter.webp");
import { advance, initial, planet, predict, radius, STEP, SUN, type Body } from "@/lib/sandbox";
import { Preferences, usePreferences } from "./Preferences";

const maps = { Earth, Sun, Mars, Jupiter };
const inks = { Earth:"#76defa", Mars:"#ff9779", Sun:"#ffcf71", Jupiter:"#f2c39e" };
type Point = [number,number,number];
const position = (b:Body, sun:Body):Point => [b.x-sun.x,0,b.z-sun.z];

function Globe({ body, active, select }: {body:Body; active:boolean; select:()=>void}) {
  const texture=useTexture(maps[body.skin]);
  texture.colorSpace=SRGBColorSpace;
  const mesh=useRef<Mesh>(null!);
  useFrame((_,dt) => { mesh.current.rotation.y += dt*0.18; });
  const r=radius(body);
  return <>
    <mesh ref={mesh} onClick={e=>{e.stopPropagation();select();}}>
      <sphereGeometry args={[r,48,32]}/>
      {body.id===0 ? <meshBasicMaterial map={texture} toneMapped={false}/> :
        <meshStandardMaterial map={texture} roughness={0.8}/>}
    </mesh>
    <Billboard>
      {active && <mesh><ringGeometry args={[r*1.38,r*1.38+0.006,80]}/>
        <meshBasicMaterial color="#8af5ed" toneMapped={false}/></mesh>}
      <Html center position={[0,r+0.105,0]} zIndexRange={[2,1]}>
        <button className="lab-label" aria-pressed={active} onClick={select}>
          {body.name}
        </button>
      </Html>
    </Billboard>
  </>;
}

function fresh() {
  return { bodies:initial(), day:0, selected:1, next:4, message:"", trails:{} as Record<number,Point[]> };
}
type Model=ReturnType<typeof fresh>;
function tick(m:Model, count:number) {
  const bodies=m.bodies.map(b=>({...b}));
  const trails={...m.trails};
  let {day,message,selected}=m;
  for(let i=0;i<count;i++){
    const impact=advance(bodies);
    day+=STEP;
    if(impact){
      message=impact;
      if(!bodies.some(b=>b.id===selected)) selected=0;
    }
    if(Number.isInteger(day)) for(const b of bodies){
      if(b.id) trails[b.id]=[...(trails[b.id]??[]).slice(-239),position(b,bodies[0])];
    }
  }
  return {...m,bodies,trails,day,message,selected};
}

export function Sandbox(){
  const [m,set]=useState(fresh);
  const [playing,play]=useState(true);
  const [rate,speed]=useState(20);
  const [panel,open]=useState<"Edit"|"Add"|"Settings"|null>(null);
  const [skin,choose]=useState<"Earth"|"Mars"|"Jupiter">("Earth");
  const [distance,place]=useState(1.3);
  const [angle,turn]=useState(305);
  const [trails,show]=useState(true);
  const [history,save]=useState<Model[]>([]);
  const star=m.bodies[0];
  const current=m.bodies.find(b=>b.id===m.selected)!;
  const pending=planet(m.next,skin,distance,angle*Math.PI/180,star);
  const blocked=m.bodies.some(b=>Math.hypot(b.x-pending.x,b.z-pending.z)<=radius(b)+radius(pending));
  const adding=panel==="Add";
  const running=playing && !panel;
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if(e.key==="Escape") open(null);
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[]);
  const preview=useMemo(()=>{
    if(panel==="Add"){
      const extra=planet(m.next,skin,distance,angle*Math.PI/180,m.bodies[0]);
      return predict([...m.bodies,extra],extra.id);
    }
    return panel==="Edit" && m.selected ? predict(m.bodies,m.selected) : null;
  },[panel,m,skin,distance,angle]);

  useEffect(()=>{
    if(!running) return;
    let last=performance.now(), debt=0, frame=0;
    function loop(now:number){
      debt+=Math.min(0.1,Math.max(0,(now-last)/1000))*rate;
      last=now;
      const steps=Math.floor(debt/STEP);
      debt-=steps*STEP;
      if(steps) set(old=>tick(old,steps));
      frame=requestAnimationFrame(loop);
    }
    frame=requestAnimationFrame(loop);
    return ()=>cancelAnimationFrame(frame);
  },[running,rate]);

  function checkpoint(){save(old=>[...old.slice(-19),m]);}
  function select(id:number){set({...m,selected:id});open("Edit");}
  function change(values:Partial<Body>){
    set({...m,message:"",bodies:m.bodies.map(b=>b.id===current.id?{...b,...values}:b)});
  }
  function undo(){
    if(!history.length)return;
    set(history[history.length-1]);save(history.slice(0,-1));play(false);open(null);
  }
  const v=Math.hypot(current.vx-star.vx,current.vz-star.vz);
  const massUnit=current.id ? 1 : SUN;
  return <main className="lab">
    <Canvas camera={{position:[0,4.8,5.4],fov:44,near:0.01,far:500}} dpr={[1,1.5]}>
      <Stars radius={60} depth={40} count={4300} factor={3} fade speed={0.35}/>
      <ambientLight intensity={0.65}/>
      <pointLight intensity={10} decay={2}/>
      <Suspense fallback={null}>
        {m.bodies.map(b=><group key={b.id}>
          <group position={position(b,star)}>
            <Globe body={b} active={m.selected===b.id && !adding} select={()=>select(b.id)}/>
          </group>
          {trails && m.trails[b.id]?.length>1 && <Line points={m.trails[b.id]} color={inks[b.skin]}
            transparent opacity={0.46} lineWidth={1.25}/>}
        </group>)}
      </Suspense>
      {adding && <mesh position={position(pending,star)}>
        <sphereGeometry args={[radius(pending),24,16]}/>
        <meshBasicMaterial color={blocked?"#ff856d":"#85f6de"} wireframe/>
      </mesh>}
      {preview && preview.points.length>1 && <Line points={preview.points} dashed dashSize={0.04}
        gapSize={0.022} color={preview.impact?"#ff856d":"#85f6de"}/>}
      <OrbitControls makeDefault enablePan={false} minDistance={0.45} maxDistance={100}
        maxPolarAngle={Math.PI*0.49}/>
    </Canvas>
    <header><div><b>Orbit Lab</b><small>Day {Math.floor(m.day)} · {m.bodies.length} bodies</small></div>
      <button onClick={()=>open(panel==="Settings"?null:"Settings")}>Settings</button>
      <button onClick={()=>usePreferences.setState({sandbox:false})}>Exit</button>
    </header>
    {panel && <section className="lab-panel">
      <div className="lab-row"><b>{adding?"Add planet":panel==="Edit"?"Edit body":"Settings"}</b>
        <button onClick={()=>open(null)}>Done</button></div>
      {panel==="Settings" ? <>
        <Preferences/>
        <button aria-pressed={trails} onClick={()=>show(!trails)}>Orbit trails · {trails?"On":"Off"}</button>
        <p>Drag to rotate. Pinch or scroll to zoom. Sizes and collision distances are enlarged. Exiting clears the experiment.</p>
      </> : adding ? <>
        <div className="lab-row">{(["Earth","Mars","Jupiter"] as const).map(k=>
          <button key={k} aria-pressed={skin===k} onClick={()=>choose(k)}>{k}</button>)}</div>
        <label>Distance · {distance.toFixed(2)} AU<input type="range" min=".3" max="3" step=".05"
          value={distance} onChange={e=>place(+e.target.value)}/></label>
        <label>Angle · {angle}°<input type="range" min="0" max="359" value={angle} onChange={e=>turn(+e.target.value)}/></label>
        <button className="primary" disabled={blocked||m.bodies.length>=20} onClick={()=>{
          checkpoint();set({...m,bodies:[...m.bodies,pending],selected:pending.id,next:m.next+1,message:""});open(null);
        }}>{blocked?"Move clear of another body":m.bodies.length>=20?"20 body limit":"Place in orbit"}</button>
      </> : <>
        <select aria-label="Selected body" value={current.id} onChange={e=>select(+e.target.value)}>
          {m.bodies.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <label>Mass · {(current.mass/massUnit).toPrecision(3)} × {current.id?"Earth":"Sun"}
          <input type="range" min={current.id?-2:-0.7} max={current.id?4:0.7} step=".01"
            value={Math.log10(current.mass/massUnit)} onPointerDown={checkpoint} onKeyDown={checkpoint}
            onChange={e=>change({mass:massUnit*10**Number(e.target.value)})}/></label>
        {current.id!==0 ? <>
          <label>Speed · {(v*1731.46).toFixed(1)} km/s<input type="range" min="0" max={Math.max(100,v*1731.46)}
            step=".1" value={v*1731.46} onPointerDown={checkpoint} onKeyDown={checkpoint}
            onChange={e=>{
              const theta=v?Math.atan2(current.vz-star.vz,current.vx-star.vx):
                Math.atan2(current.z-star.z,current.x-star.x)+Math.PI/2;
              const next=+e.target.value/1731.46;
              change({vx:star.vx+Math.cos(theta)*next,vz:star.vz+Math.sin(theta)*next});
            }}/></label>
          <button onClick={()=>{checkpoint();set({...m,selected:0,bodies:m.bodies.filter(b=>b.id!==current.id),message:""});open(null);}}>Remove planet</button>
        </>:<p>Changing the Sun’s mass affects all orbits. Try doubling it.</p>}
      </>}
      {preview && <p>{preview.impact?"Predicted collision · "+preview.impact.replace(" merged",""):"Dashed line · next 180 days"}</p>}
      <small>Paused while editing</small>
    </section>}
    <footer>
      {!panel && <p role="status">{m.message || "Select a planet to edit it, or add one to the system."}</p>}
      <nav aria-label="Sandbox controls">
        <button className="primary" onClick={()=>{play(!running);open(null);}}>{running?"Pause":"Play"}</button>
        <select aria-label="Days per second" value={rate} onChange={e=>speed(+e.target.value)}>
          {[1,5,20,60].map(r=><option key={r} value={r}>{r} d/s</option>)}
        </select>
        <button aria-pressed={adding} onClick={()=>open("Add")}>+ Add</button>
        <button aria-pressed={panel==="Edit"} onClick={()=>open("Edit")}>Edit</button>
        <button disabled={!history.length} onClick={undo}>Undo</button>
        <button onClick={()=>{checkpoint();set(fresh());open(null);play(false);}}>Reset</button>
      </nav>
    </footer>
  </main>;
}
