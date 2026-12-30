import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { usePhoton } from "@/lib/photon";

// The camera is an outside observer. The luminous marker and streaks
// illustrate the path and playback rate, not a photon's rest frame.
const haloVertex = `
varying vec2 p;
void main() {
  p = uv * 2. - 1.;
  vec4 center = modelViewMatrix * vec4(0.,0.,0.,1.);
  center.xy += position.xy;
  gl_Position = projectionMatrix * center;
}`;
const haloFragment = `
varying vec2 p;
void main() {
  float r = length(p);
  float core = 1. - smoothstep(.024,.047,r);
  float flare = exp(-abs(p.y)*220.-abs(p.x)*4.);
  vec3 light = vec3(6.,5.,3.4)*core + vec3(1.,.54,.12) *
    (2.8*exp(-r*16.) + .36*exp(-r*4.) + .85*flare);
  gl_FragColor = vec4(light * (1.-smoothstep(.75,1.,r)), 1.);
}`;

// One draw call for the golden wake and the cooler peripheral streaks.
// Expand each ribbon perpendicular to its projected track in camera space.
const ribbonsVertex = `
uniform float phase, speed;
attribute vec3 seed;
varying vec2 p;
varying vec3 light;
void main() {
  p = position.xy;
  bool wake = seed.z < 0.;
  float t = fract(seed.z + phase);
  vec3 axis = mat3(modelViewMatrix) * vec3(0.,0.,1.);
  vec2 normal = normalize(vec2(-axis.y,axis.x) + vec2(.00001));
  float span = wake ? 3.4 : (.15 + speed * 2.3) * (.45 + fract(seed.z*77.));
  vec3 origin = wake ? vec3(0.) : vec3(seed.xy, 17.-t*26.);
  vec4 v = modelViewMatrix * vec4(origin,1.);
  v.xyz -= axis * p.x * span;
  v.xy += normal * p.y * (wake ? .052 : .0012 * max(1.,-v.z));
  gl_Position = projectionMatrix * v;
  float fade = smoothstep(0.,.2,t) * (1.-smoothstep(.75,1.,t));
  light = wake ? vec3(4.,1.75,.34) :
    mix(vec3(.18,.48,1.),vec3(.94,.85,.68),fract(seed.z*31.)) *
    fade * speed * smoothstep(.4,3.,-v.z);
}`;
const ribbonsFragment = `
varying vec2 p;
varying vec3 light;
void main() {
  float profile = pow(max(0.,1.-abs(p.y)),3.);
  gl_FragColor = vec4(light * profile * (1.-p.x)*(1.-p.x),1.);
}`;

function makeRibbons() {
  const vertices: number[] = [], seeds: number[] = [];
  for (let i = 0; i <= 240; i++) {
    const angle = i * 2.399963;
    const radius = 2.65 + 9 * ((i * .75487766) % 1);
    const phase = i ? (i * .56984029) % 1 : -1;
    for (const [x,y] of [[0,-1],[1,-1],[0,1],[0,1],[1,-1],[1,1]]) {
      vertices.push(x,y,0);
      seeds.push(Math.sin(angle)*radius, Math.cos(angle)*radius, phase);
    }
  }
  return {vertices: new Float32Array(vertices), seeds: new Float32Array(seeds)};
}

export function PhotonFlight() {
  const group = useRef<T.Group>(null!);
  const ribbons = useRef<T.ShaderMaterial>(null!);
  const buffers = useMemo(makeRibbons, []);
  const uniforms = useMemo(() => ({ phase:{value:0}, speed:{value:0} }), []);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [side, up, aim] = useMemo(() => [new T.Vector3(), new T.Vector3(0,1,0), new T.Vector3()], []);

  useFrame(({camera}, dt) => {
    const {direction, position, distance, elapsed, earthTime, speed, paused} = usePhoton.getState();
    const lens = camera as T.PerspectiveCamera;
    const smooth = T.MathUtils.smoothstep;
    const launch = 1 - smooth(distance, 12, 32);
    const time = elapsed / earthTime;
    const pass = smooth(time,.82,1.13) * (1 - smooth(time,1.21,1.7));
    const angle = reduced ? .43 : .35 + launch * 1.48 + pass * 2.2;
    const reach = 5.4 + launch * 1.2;
    side.crossVectors(direction,up).normalize();
    lens.position.copy(position)
      .addScaledVector(direction,-reach*Math.cos(angle))
      .addScaledVector(side,reach*Math.sin(angle))
      .addScaledVector(up, 1.4 + .65*pass);
    aim.copy(position).addScaledVector(side,-.6).addScaledVector(direction,.5 - .9*pass);
    lens.up.copy(up);
    lens.lookAt(aim);
    const fov = T.MathUtils.radToDeg(2*Math.atan(.46 / Math.min(1,lens.aspect)));
    if (lens.fov !== fov || lens.near !== .035 || lens.far !== 4000) {
      lens.fov = fov;
      lens.near = .035;
      lens.far = 4000;
      lens.updateProjectionMatrix();
    }
    group.current.position.copy(position);
    group.current.quaternion.setFromUnitVectors(forward,direction);
    const fx = ribbons.current.uniforms;
    const rate = reduced ? 0 : Math.min(1,Math.log2(1 + speed)/7);
    if (!paused) fx.phase.value = (fx.phase.value + Math.min(dt,.08) * rate * .85) % 1;
    fx.speed.value = rate;
  }, 0);

  return <group ref={group}>
    <mesh frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[2.6,2.6]} />
      <shaderMaterial vertexShader={haloVertex} fragmentShader={haloFragment}
        transparent depthWrite={false} blending={T.AdditiveBlending} />
    </mesh>
    <mesh frustumCulled={false} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[buffers.vertices,3]} />
        <bufferAttribute attach="attributes-seed" args={[buffers.seeds,3]} />
      </bufferGeometry>
      <shaderMaterial ref={ribbons} uniforms={uniforms} vertexShader={ribbonsVertex}
        fragmentShader={ribbonsFragment} side={T.DoubleSide} forceSinglePass
        transparent depthWrite={false} blending={T.AdditiveBlending} />
    </mesh>
  </group>;
}

const forward = new T.Vector3(0,0,1);
