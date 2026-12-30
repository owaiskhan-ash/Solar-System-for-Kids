import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from "three";
import { registry, useStore } from "@/store";

// Rounded GM (km³/s²), Sun and planetary systems, plus the Moon.
// https://ssd.jpl.nasa.gov/astro_par.html
const gm = {
  sun: 132712440041, mercury: 22031.87, venus: 324858.59, earth: 398600.44,
  mars: 42828.38, jupiter: 126712764, saturn: 37940585, uranus: 5794556,
  neptune: 6836527, moon: 4902.8,
};
const worlds = Object.keys(gm) as (keyof typeof gm)[];

// A softened potential profile, -GM / sqrt(r² + epsilon²). Overview
// compresses the GM range for legibility. Local views normalize one well.
const vertexShader = /* glsl */ `
uniform vec4 wells[10]; // projected x,z, softening radius, central depth
uniform float cells;
varying vec2 grid;
varying float strength;
void main() {
  vec2 p = position.xy;
  float depth = 0.;
  strength = 0.;
  for(int i=0; i<10; ++i) {
    vec4 w = wells[i];
    if(w.w <= 0.) continue;
    vec2 delta = (p-w.xy)/w.z;
    float profile = inversesqrt(1. + dot(delta,delta));
    depth += w.w * profile;
    strength = max(strength, profile);
  }
  grid = p * cells;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x,-depth,p.y,1.);
}`;
const fragmentShader = /* glsl */ `
uniform float cells;
uniform float intensity;
varying vec2 grid;
varying float strength;
float lines(vec2 uv, float width) {
  vec2 footprint = max(fwidth(uv),vec2(.0001));
  vec2 dist = abs(fract(uv + .5) - .5) / footprint;
  vec2 ink = (1.-smoothstep(vec2(0.), vec2(width), dist)) *
    (1.-smoothstep(vec2(.25),vec2(.85),footprint));
  return max(ink.x,ink.y);
}
void main() {
  float fade = 1. - smoothstep(.54,1.,length(grid)/cells);
  float fine = lines(grid, .95);
  float major = lines(grid/5., 1.2);
  float halo = lines(grid, 3.);
  float light = max(.38*fine,.62*major) + .07*halo + .045*strength;
  vec3 tint = mix(vec3(.12,.54,1.),vec3(.42,1.,.98),smoothstep(.13,.85,strength));
  gl_FragColor = vec4(tint, fade * intensity * light * (.72 + strength));
  #include <colorspace_fragment>
}`;

export function GravityGrid() {
  const mesh = useRef<Mesh<PlaneGeometry, ShaderMaterial>>(null!);
  const quality = useStore(s => s.quality);
  const point = useMemo(() => new Vector3(), []);
  const initialUniforms = useMemo(() => ({
    wells: { value: worlds.map(() => new Vector4(0,0,1,0)) },
    cells: { value: 40 }, intensity: { value: 0 },
  }), []);
  useFrame(({camera}, dt) => {
    const {focus, trueScale} = useStore.getState();
    const selected = focus && Object.prototype.hasOwnProperty.call(gm, focus) ? registry.get(focus) : undefined;
    const radius = selected?.getRadius() ?? 0;
    const local = selected && camera.position.distanceTo(selected.getPosition(point)) < radius * 32;
    const extent = local ? radius * 10 : trueScale ? 46000 : 660;
    const surface = mesh.current;
    const uniforms = surface.material.uniforms as typeof initialUniforms;
    surface.scale.setScalar(extent);
    if (local) surface.position.copy(point);
    else registry.get("sun")?.getPosition(surface.position);
    uniforms.cells.value = local ? 36 : 55;
    uniforms.intensity.value = Math.min(1, uniforms.intensity.value + dt * 3);
    worlds.forEach((id, i) => {
      const well = uniforms.wells.value[i];
      well.w = 0;
      const body = registry.get(id);
      if (!body || (local ? id !== focus : id === "moon")) return;
      if (local) {
        well.set(0, 0, .071, .17);
        return;
      }
      body.getPosition(point).sub(surface.position).divideScalar(extent);
      const weight = Math.log1p(gm[id] / gm.mercury) / Math.log1p(gm.sun / gm.mercury);
      const width = Math.max(body.getRadius()/extent, .009 + .021 * weight);
      well.set(point.x, point.z, width, .009 + .085 * weight);
    });
  });
  const segments = quality === "balanced" ? 160 : 320;
  return (
    <mesh ref={mesh} frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[2,2,segments,segments]} />
      <shaderMaterial uniforms={initialUniforms} vertexShader={vertexShader} fragmentShader={fragmentShader}
        transparent depthWrite={false} side={DoubleSide} forceSinglePass blending={AdditiveBlending} />
    </mesh>
  );
}
