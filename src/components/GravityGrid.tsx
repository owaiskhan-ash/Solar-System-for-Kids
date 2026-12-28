import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { BODY_BY_ID } from "@/data/bodies";
import { SUN_RADIUS, TRUE_SUN_RADIUS, bodyRadiusUnits } from "@/lib/orbit";
import { registry, useStore } from "@/store";

/**
 * GRAVITY GRID — the classic "bowling ball on a trampoline", zoom-adaptive edition.
 *
 * Purely cosmetic, but the bends are perfectly smooth: the sheet is displaced
 * per-vertex by the sum of soft pseudo-Newtonian funnels
 *     dip_i(d) = depth_i * r_i / sqrt(d^2 + r_i^2)
 * which has zero gradient at the centre and a long 1/d tail — no cusps, no
 * faceting beyond the vertex lattice.
 *
 * HONEST GRAVITY: each well is derived from the body's REAL surface gravity g
 * (m/s², NASA/NSSDCA values):
 *     depth = 0.18 + 0.62 * sqrt(g)      → Sun 10.4 · Jupiter 3.3 · Earth 2.1 · Moon 1.0 · Phobos 0.23
 *     width = 2.0 + 2.85 * radius        → the funnel mouth matches the body's size
 *     heat  = clamp((log10(g) + 1) / 3.4) → warm lines = strong gravity, cool = weak
 *
 * ZOOM-ADAPTIVE: every frame the camera distance drives the plane extent, the
 * 1-2-5 snapped grid spacing and the radial fade, so the lattice stays crisp
 * and the funnels stay smooth from a close-up of a moon to the full-system
 * overview — in Sightseeing mode and in 1:1 True scale alike.
 */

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

/** Well depth from real surface gravity: depth ∝ √g (perceptual, honest ordering). */
const depthFor = (g: number) => 0.18 + 0.62 * Math.sqrt(g);
/** Well mouth width from the body's rendered radius. */
const widthFor = (radiusScene: number) => 2.0 + 2.85 * radiusScene;
/** Colour heat 0..1 from log g (warm = strong gravity). */
const heatFor = (g: number) => THREE.MathUtils.clamp((Math.log10(g) + 1) / 3.4, 0, 1);

/** True-scale mode stretches every well by this factor so they stay visible at 1 AU = 1000 units. */
const TRUE_WELL_SCALE = 136;
/** Fade-disc radius limits per mode (scene units). */
const MODE_FADE = {
  sightseeing: { min: 80, max: 640 },
  trueScale: { min: 2600, max: 56000 },
} as const;

const GRID_VERT = /* glsl */ `
uniform vec4 uWells[${WELL_COUNT}]; // xz = world centre, z = depth, w = width
uniform float uWellHeat[${WELL_COUNT}];
varying vec2 vWorld;
varying float vWell;
varying float vHeat;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xz;

  float dip = 0.0;
  float glow = 0.0;
  float heat = 0.0;
  for (int i = 0; i < ${WELL_COUNT}; i++) {
    vec4 w = uWells[i];
    vec2 d = wp.xz - w.xy;
    float f = w.w / sqrt(dot(d, d) + w.w * w.w); // 1 at centre → 1/d tail
    dip += w.z * f;
    glow += f;
    heat += f * uWellHeat[i];
  }
  wp.y -= dip;
  // Compress well glow into 0..1 (the Sun alone contributes ~1)
  vWell = clamp(glow / (glow + 2.2), 0.0, 1.0);
  // Gravity-weighted colour: warm near heavy wells, cool in the far field
  vHeat = clamp(heat / (glow + 1e-4), 0.0, 1.0);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const GRID_FRAG = /* glsl */ `
precision highp float;

uniform float uSpacing;   // minor cell size (scene units, zoom-snapped)
uniform float uFadeR;     // radial fade radius (follows the camera distance)
uniform vec2 uCenter;     // fade centre (world XZ, under the camera target)
uniform float uOpacity;   // master line strength
uniform float uTime;
varying vec2 vWorld;
varying float vWell;
varying float vHeat;

// Antialiased grid line mask. Returns ~1 on the line, ~0 off it.
float lineMask(vec2 p, float spacing, float thickness) {
  vec2 c = p / spacing;
  vec2 g = abs(fract(c - 0.5) - 0.5) / fwidth(c);
  float d = min(g.x, g.y);
  return 1.0 - smoothstep(thickness - 1.0, thickness, d);
}

void main() {
  float rC = length(vWorld - uCenter);

  // Radial fade: lines dissolve into the void at the rim (follows the zoom)
  float fade = 1.0 - smoothstep(uFadeR * 0.62, uFadeR, rC);
  if (fade <= 0.003) discard;

  // Minor + major (every 5th) grid lines, crisp at any zoom
  float minor = lineMask(vWorld, uSpacing, 1.15);
  float major = lineMask(vWorld, uSpacing * 5.0, 1.9);

  // Deep wells glow brighter — curvature sells the "trampoline"
  float glow = 1.0 + 2.6 * vWell;

  // Slow shimmer that radiates outward (very subtle)
  float shimmer = 0.88 + 0.12 * sin(uTime * 0.6 - rC * 0.045);

  // Gravity heat: warm gold near heavy wells, cool violet in the far field
  vec3 lineCol = mix(vec3(0.52, 0.48, 1.0), vec3(1.0, 0.82, 0.58), vHeat);
  lineCol = mix(lineCol, vec3(1.0), major * 0.35);

  float alpha = (minor * 0.30 + major * 0.55) * fade * uOpacity * glow * shimmer;
  if (alpha <= 0.004) discard;

  gl_FragColor = vec4(lineCol * alpha, alpha); // premultiplied-ish, additive blend
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const _p = new THREE.Vector3();
const _zero = new THREE.Vector3(0, 0, 0);

export function GravityGrid() {
  const trueScale = useStore((s) => s.trueScale);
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
    const wells = WELL_G.map(() => new THREE.Vector4(0, 0, 1, 1));
    const heat = new Float32Array(WELL_G.map((w) => heatFor(w.g)));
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
        uWellHeat: { value: heat },
        uCenter: { value: new THREE.Vector2(0, 0) },
        uFadeR: { value: 300 },
        uSpacing: { value: 16 },
        uOpacity: { value: 1.0 },
        uTime: { value: 0 },
      },
    });
    mat.name = "gravity-grid";
    return mat;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  /** Recompute well depths/widths from real gravity + real radii whenever the scale mode flips. */
  useEffect(() => {
    const wells = material.uniforms.uWells.value as THREE.Vector4[];
    const scale = trueScale ? TRUE_WELL_SCALE : 1;
    for (let i = 0; i < WELL_COUNT; i++) {
      const { id, g } = WELL_G[i];
      const data = BODY_BY_ID.get(id);
      const radiusScene =
        id === "sun"
          ? trueScale
            ? TRUE_SUN_RADIUS
            : SUN_RADIUS
          : data
            ? bodyRadiusUnits(data, trueScale, 1)
            : 1;
      wells[i].z = depthFor(g) * scale;
      wells[i].w = widthFor(radiusScene) * scale;
    }
  }, [trueScale, material]);

  useFrame(() => {
    if (!showGrid) return;
    const mesh = meshRef.current;
    const target = controls?.target ?? _zero;

    // --- zoom-adaptive extent / spacing / fade (smoothed so nothing swims) ---
    const camDist = camera.position.distanceTo(target);
    if (smoothDist.current <= 0) smoothDist.current = camDist;
    smoothDist.current += (camDist - smoothDist.current) * 0.07;
    const d = Math.max(smoothDist.current, 0.05);

    const fade = MODE_FADE[trueScale ? "trueScale" : "sightseeing"];
    const fadeR = THREE.MathUtils.clamp(d * 1.5, fade.min, fade.max);

    mesh.scale.setScalar(fadeR * 2);
    mesh.position.set(target.x, 0, target.z);

    const u = material.uniforms;
    u.uCenter.value.set(target.x, target.z);
    u.uFadeR.value = fadeR;

    // 1-2-5 snapped spacing: ~14 cells across the view height, no swimming
    const raw = d * 0.055;
    const exp = Math.floor(Math.log10(raw));
    const frac = raw / Math.pow(10, exp);
    u.uSpacing.value = (frac < 1.5 ? 1 : frac < 3.5 ? 2 : 5) * Math.pow(10, exp);

    // --- live well centres (scene coordinates, tracked every frame) ---
    const wells = u.uWells.value as THREE.Vector4[];
    for (let i = 0; i < WELL_COUNT; i++) {
      const entry = registry.get(WELL_G[i].id);
      if (entry) {
        entry.getPosition(_p);
        wells[i].x = _p.x;
        wells[i].y = _p.z;
      } else {
        wells[i].x = 0;
        wells[i].y = 0;
      }
    }
    u.uTime.value = performance.now() / 1000;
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
