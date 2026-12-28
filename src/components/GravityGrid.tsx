import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { BODY_BY_ID } from "@/data/bodies";
import { SUN_RADIUS, TRUE_SUN_RADIUS, bodyRadiusUnits } from "@/lib/orbit";
import { registry, useStore } from "@/store";

/** Real surface gravity (m/s²) for every modelled world. */
const WELL_G: { id: string; g: number }[] = [
  { id: "sun", g: 274 },
  { id: "jupiter", g: 24.79 },
  { id: "neptune", g: 11.15 },
  { id: "saturn", g: 10.44 },
  { id: "earth", g: 9.8 },
  { id: "uranus", g: 8.87 },
  { id: "venus", g: 8.87 },
  { id: "mars", g: 3.71 },
  { id: "mercury", g: 3.7 },
  { id: "io", g: 1.8 },
  { id: "moon", g: 1.62 },
  { id: "ganymede", g: 1.43 },
  { id: "titan", g: 1.35 },
  { id: "europa", g: 1.31 },
  { id: "callisto", g: 1.24 },
  { id: "eris", g: 0.82 },
  { id: "triton", g: 0.78 },
  { id: "pluto", g: 0.62 },
  { id: "haumea", g: 0.44 },
  { id: "makemake", g: 0.41 },
  { id: "charon", g: 0.29 },
  { id: "ceres", g: 0.28 },
  { id: "phobos", g: 0.006 },
  { id: "deimos", g: 0.003 },
];
const WELL_COUNT = WELL_G.length;

/** Exported for the HUD gravity comparison chart (already sorted by g, descending). */
export const GRAVITY_BODIES: { id: string; name: string; g: number }[] = WELL_G.map((w) => ({
  id: w.id,
  name: w.id === "sun" ? "Sun" : (BODY_BY_ID.get(w.id)?.name ?? w.id),
  g: w.g,
}));

// Compress four orders of magnitude without losing the ordering of tiny moons.
export const gravityStrength = (g: number) => Math.log1p(g / 0.1) / Math.log1p(2740);
export function gravityColor(g: number) {
  const t = gravityStrength(g);
  const mid = new THREE.Color("#65e4ff");
  return t < 0.45
    ? new THREE.Color("#b598ff").lerp(mid, t / 0.45)
    : mid.lerp(new THREE.Color("#ffb451"), (t - 0.45) / 0.55);
}

export function earthRatio(g: number) {
  const ratio = g / 9.8;
  return ratio < 0.01 ? (ratio * 100).toFixed(2) + "%" : Number(ratio.toPrecision(3)) + "×";
}

export function GravityReading({ id }: { id: string }) {
  const enabled = useStore((s) => s.showGravityGrid);
  const body = GRAVITY_BODIES.find((b) => b.id === id);
  if (!enabled || !body) return null;
  return (
    <span className="block text-center text-[10px] normal-case leading-tight tracking-normal tabular-nums"
      style={{ color: gravityColor(body.g).getStyle() }}
      title={body.g + " m/s² · " + earthRatio(body.g) + " Earth gravity"}>
      {earthRatio(body.g)} Earth
    </span>
  );
}

const parents = new Map<string, string>();
for (const body of BODY_BY_ID.values()) {
  for (const moon of body.moons ?? []) parents.set(moon.id, body.id);
}

const GRID_VERT = /* glsl */ `
uniform vec4 uWells[${WELL_COUNT}]; // centre XZ, depth, width
uniform vec3 uColors[${WELL_COUNT}];
uniform float uVisibility[${WELL_COUNT}];
uniform float uFadeR;
varying vec2 vWorld;
varying float vWell;
varying vec3 vTint;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xz;
  float dip = 0.0;
  float weight = 0.0;
  vec3 tint = vec3(0.0);
  vec2 pull = vec2(0.0);
  vWell = 0.0;
  for (int i = 0; i < ${WELL_COUNT}; i++) {
    if (uVisibility[i] <= 0.0) continue;
    vec4 w = uWells[i];
    vec2 offset = wp.xz - w.xy;
    float r2 = dot(offset, offset) / (w.w * w.w);
    float field = uVisibility[i] * exp2(-1.65 * r2);
    // Add local slopes so a moon still dimples the side of a planet's well.
    dip += w.z * field;
    pull += offset * field;
    float influence = field * field;
    tint += uColors[i] * influence;
    weight += influence;
    vWell = max(vWell, field);
  }
  vTint = tint / max(weight, 0.000001);
  // Bend the lattice in plan view too. Limit displacement in crowded systems.
  vWorld += 0.32 * pull / max(1.0, weight);
  wp.y -= 0.006 * uFadeR + dip / sqrt(1.0 + pow(dip / (0.17 * uFadeR), 2.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const GRID_FRAG = /* glsl */ `
precision highp float;

uniform float uSpacing;
uniform float uBlend;
uniform float uFadeR;
uniform vec2 uCenter;
varying vec2 vWorld;
varying float vWell;
varying vec3 vTint;

// Filter each axis separately so receding rows fade before they alias.
float lattice(vec2 cell) {
  vec2 px = max(fwidth(cell), vec2(0.00001));
  vec2 dist = abs(fract(cell + 0.5) - 0.5) / px;
  vec2 visible = 1.0 - smoothstep(vec2(0.14), vec2(0.46), px);
  vec2 core = 1.0 - smoothstep(vec2(0.12), vec2(1.05), dist);
  vec2 halo = 1.0 - smoothstep(vec2(0.0), vec2(2.4), dist);
  vec2 coverage = visible * (0.84 * core + 0.16 * halo);
  return max(coverage.x, coverage.y);
}

void main() {
  vec2 cell = vWorld / uSpacing;
  float lines = mix(lattice(cell), lattice(cell * 0.5), uBlend);
  float radius = length(vWorld - uCenter) / uFadeR;
  float fade = 1.0 - smoothstep(0.44, 1.0, radius);
  // Trace the shoulder of each well with a thin, pixel-filtered contour.
  float slope = max(fwidth(vWell), 0.0001);
  float rim = 1.0 - smoothstep(0.18, 1.28, abs(vWell - 0.38) / slope);
  rim *= 1.0 - smoothstep(0.12, 0.36, slope);
  float intensity = smoothstep(0.015, 0.68, vWell);
  vec3 color = mix(vec3(0.105, 0.45, 0.72), vTint, max(intensity, rim));
  float alpha = fade * (lines * (0.34 + 0.44 * intensity)
                       + 0.36 * rim + 0.045 * intensity);
  alpha = min(alpha, 0.92);
  if (alpha < 0.003) discard;
  // Three's additive blend already weights RGB by source alpha.
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const _p = new THREE.Vector3();
const _parent = new THREE.Vector3();
const _zero = new THREE.Vector3(0, 0, 0);

export function GravityGrid() {
  const trueScale = useStore((s) => s.trueScale);
  const planetScale = useStore((s) => s.planetScale);
  const quality = useStore((s) => s.quality);
  const showGrid = useStore((s) => s.showGravityGrid);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null;
  const meshRef = useRef<THREE.Mesh>(null!);
  const smoothDist = useRef(0);

  const segments = quality === "balanced" ? 176 : 288;

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1, segments, segments);
    geo.rotateX(-Math.PI / 2); // lie in the ecliptic (XZ) plane, +Y normal
    return geo;
  }, [segments]);

  const material = useMemo(() => {
    const wells = WELL_G.map(() => new THREE.Vector4(0, 0, 0, 1));
    const colors = WELL_G.map((w) => gravityColor(w.g));
    const mat = new THREE.ShaderMaterial({
      vertexShader: GRID_VERT,
      fragmentShader: GRID_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uWells: { value: wells },
        uColors: { value: colors },
        uVisibility: { value: new Float32Array(WELL_COUNT) },
        uCenter: { value: new THREE.Vector2(0, 0) },
        uFadeR: { value: 300 },
        uSpacing: { value: 16 },
        uBlend: { value: 0 },
      },
    });
    mat.forceSinglePass = true;
    mat.name = "gravity-grid";
    return mat;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  const profiles = useMemo(() => WELL_G.map(({ id, g }) => {
    const body = BODY_BY_ID.get(id);
    const radius = id === "sun"
      ? (trueScale ? TRUE_SUN_RADIUS : SUN_RADIUS)
      : body ? bodyRadiusUnits(body, trueScale, planetScale) : 0;
    return { id, radius, strength: gravityStrength(g), parent: parents.get(id) };
  }), [trueScale, planetScale]);

  useFrame((_, dt) => {
    if (!showGrid) return;
    const mesh = meshRef.current;
    const target = controls?.target ?? _zero;
    const distance = Math.max(camera.position.distanceTo(target), 1e-6);
    // Reset on large camera jumps (e.g. switching to 1:1 scale).
    const ratio = smoothDist.current / distance;
    smoothDist.current = ratio < 0.5 || ratio > 2
      ? distance
      : THREE.MathUtils.damp(smoothDist.current, distance, 12, dt);
    const d = smoothDist.current;
    const fadeR = 1.35 * d;
    mesh.scale.setScalar(fadeR * 2);
    mesh.position.set(target.x, 0, target.z);

    const u = material.uniforms;
    u.uCenter.value.set(target.x, target.z);
    u.uFadeR.value = fadeR;

    // Nested levels share every other line. Fade only the intervening rows.
    const level = Math.log2(d / 64);
    const base = Math.floor(level);
    u.uSpacing.value = 2 ** base;
    u.uBlend.value = THREE.MathUtils.smoothstep(level - base, 0.15, 0.85);

    const wells = u.uWells.value as THREE.Vector4[];
    for (let i = 0; i < WELL_COUNT; i++) {
      const { id, radius, strength, parent } = profiles[i];
      const entry = registry.get(id);
      u.uVisibility.value[i] = 0;
      if (!entry) {
        wells[i].set(0, 0, 0, 1);
        continue;
      }
      entry.getPosition(_p);
      const x = _p.x, z = _p.z;
      let visibility = 1 - THREE.MathUtils.smoothstep(
        Math.hypot(x - target.x, z - target.z) / fadeR, 1.0, 1.3,
      );
      let width = THREE.MathUtils.clamp(2.8 * radius, d * (0.05 + 0.075 * strength), d * 0.29);
      const host = parent && registry.get(parent);
      if (host) {
        host.getPosition(_parent);
        const separation = Math.hypot(x - _parent.x, z - _parent.z);
        // Hide unresolved satellites instead of adding them to the parent.
        visibility *= THREE.MathUtils.smoothstep(separation / d, 0.025, 0.085);
        width = Math.min(width, Math.max(0.041 * d, separation * 0.42));
      }
      u.uVisibility.value[i] = visibility;
      wells[i].set(x, z, d * (0.013 + 0.144 * strength), width);
    }
  });

  if (!showGrid) return null;

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      position={[0, 0, 0]}
      renderOrder={-1}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
