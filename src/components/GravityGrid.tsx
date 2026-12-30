import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from "three";
import { usePhoton } from "@/lib/photon";
import { registry, useStore } from "@/store";

// Rounded GM (km³/s²), Sun, planets, Moon, and major dwarf planets.
// https://ssd.jpl.nasa.gov/astro_par.html
const gm = {
  sun: 132712440041,
  mercury: 22031.87,
  venus: 324858.59,
  earth: 398600.44,
  moon: 4902.8,
  mars: 42828.38,
  ceres: 62.63,
  jupiter: 126712764,
  saturn: 37940585,
  uranus: 5794556,
  neptune: 6836527,
  pluto: 869.6,
  haumea: 267.4,
  makemake: 207.0,
  eris: 1108.0,
} as const;

const worlds = Object.keys(gm) as (keyof typeof gm)[];
const WELL_COUNT = worlds.length;

// Fixed reference well depths so color AND funnel depth stay strictly relative to the Sun
// across both overview and zoomed-in local views (no per-planet auto-normalization).
const OVERVIEW_SUN_DEPTH = 0.214;
const LOCAL_SUN_DEPTH = 0.38;

function relativeOverviewWeight(id: keyof typeof gm): number {
  return Math.pow(gm[id] / gm.sun, 0.22);
}

function relativeLocalWeight(id: keyof typeof gm): number {
  return Math.pow(gm[id] / gm.sun, 0.2);
}

// Softened gravitational potential field: -GM / sqrt(r² + ε²), with analytic gradient
// for true 3D surface normals (Fresnel + slope lighting) inside a single shader pass.
const vertexShader = /* glsl */ `
uniform vec4 wells[${WELL_COUNT}]; // projected x, z, softening radius, central depth
uniform vec3 uPhoton; // x, z (normalized plane coords), active weight [0..1]
uniform float cells;
uniform float uTime;
uniform float uLocal;
varying vec2 vPlane;
varying vec2 vGrid;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vDepth;
varying float vSlope;
varying float vStrength;
varying float vRadius;
varying float vPhotonGlow;

void main() {
  vec2 p = position.xy;
  float depth = 0.0;
  vec2 grad = vec2(0.0);
  vStrength = 0.0;

  for (int i = 0; i < ${WELL_COUNT}; ++i) {
    vec4 w = wells[i];
    if (w.w <= 0.0) continue;
    vec2 diff = p - w.xy;
    float invW = 1.0 / w.z;
    vec2 delta = diff * invW;
    float r2 = dot(delta, delta);
    float invSqrt = inversesqrt(1.0 + r2);
    float inv3 = invSqrt * invSqrt * invSqrt;
    float inv4 = inv3 * invSqrt;

    // Sculpted funnel profile: mixes softened 1/r with a tighter core pinch.
    float shaped = mix(invSqrt, invSqrt * invSqrt, 0.24);
    depth += w.w * shaped;

    // Exact analytic derivative d(shaped)/dp for crisp surface normals.
    float dProfile = mix(-inv3, -2.0 * inv4, 0.24);
    grad += w.w * dProfile * delta * invW;

    vStrength = max(vStrength, invSqrt * (w.w / ${OVERVIEW_SUN_DEPTH}));
  }

  // Subtle outgoing spacetime ripple in overview mode.
  float r = length(p);
  float rippleAmp = 0.00055 * (1.0 - uLocal) * (1.0 - smoothstep(0.12, 0.92, r));
  float ripple = sin(r * 36.0 - uTime * 1.1) * rippleAmp;

  // Gentle golden gravitational wake when Light Travel mode flies over the sheet.
  float photonGlow = 0.0;
  if (uPhoton.z > 0.01) {
    float pd = length(p - uPhoton.xy);
    photonGlow = exp(-pd * pd * 1600.0) * uPhoton.z;
    ripple -= photonGlow * 0.003;
  }

  // Surface normal from heightfield h(x,z) = -depth + ripple.
  vNormal = normalize(vec3(grad.x, 1.0, grad.y));
  vSlope = clamp(length(grad) * 0.45, 0.0, 1.0);

  vec4 localPos = vec4(p.x, -depth + ripple, p.y, 1.0);
  vec4 worldPos = modelMatrix * localPos;
  vWorldPos = worldPos.xyz;
  vPlane = p;
  vGrid = p * cells;
  vDepth = depth;
  vRadius = r;
  vPhotonGlow = photonGlow;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}`;

const fragmentShader = /* glsl */ `
uniform float cells;
uniform float intensity;
uniform float uLocal;
uniform float uTime;
uniform float uColorRef;
varying vec2 vPlane;
varying vec2 vGrid;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vDepth;
varying float vSlope;
varying float vStrength;
varying float vRadius;
varying float vPhotonGlow;

float gridLines(vec2 uv, float width) {
  vec2 footprint = max(fwidth(uv), vec2(0.0001));
  vec2 dist = abs(fract(uv + 0.5) - 0.5) / footprint;
  vec2 ink = (1.0 - smoothstep(vec2(0.0), vec2(width), dist)) *
    (1.0 - smoothstep(vec2(0.28), vec2(0.88), footprint));
  return max(ink.x, ink.y);
}

float contourLines(float val, float width) {
  float fp = max(fwidth(val), 0.0001);
  float d = abs(fract(val + 0.5) - 0.5) / fp;
  return (1.0 - smoothstep(0.0, width, d)) * (1.0 - smoothstep(0.32, 0.94, fp));
}

void main() {
  // Smooth radial horizon fade with zero hard edges.
  float fade = 1.0 - smoothstep(0.45, 0.97, vRadius);
  if (fade <= 0.001) discard;

  // True relative potential depth against the Sun's reference well depth.
  // Small moons/dwarf planets stay cool blue; gas giants reach cyan/mint; the Sun reaches amber-gold.
  float normDepth = clamp(vDepth / max(uColorRef, 0.001), 0.0, 1.0);
  float heat = smoothstep(0.0, 1.0, pow(normDepth, 0.62));

  // View-dependent Fresnel + subtle overhead key specular on curved funnel walls.
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndotv = abs(dot(N, V));
  float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.4);
  vec3 L = normalize(vec3(0.35, 0.92, 0.25));
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 28.0) * (0.14 + 0.86 * vSlope);

  // Three-tier anti-aliased Cartesian grid.
  float fine = gridLines(vGrid, 0.85);
  float major = gridLines(vGrid / 5.0, 1.35);
  float halo = gridLines(vGrid / 5.0, 3.0);

  // Subtle geodesic polar spokes & rings when zoomed into a single world.
  float polar = 0.0;
  if (uLocal > 0.5) {
    float r = length(vPlane);
    float ang = atan(vPlane.y, vPlane.x);
    float spokes = contourLines(ang * (12.0 / 6.2831853), 1.05) * smoothstep(0.03, 0.12, r);
    float rings = contourLines(log(max(r, 0.015)) * 4.2, 1.1) * (1.0 - smoothstep(0.42, 0.85, r));
    polar = max(spokes * 0.55, rings * 0.65);
  }

  // Equipotential contour rings spaced identically relative to potential depth.
  // Deeper wells naturally contain many more rings than shallow wells.
  float contourFreq = (uLocal > 0.5 ? 20.0 : 18.0) / max(uColorRef, 0.001);
  float contourVal = vDepth * contourFreq;
  float contour = contourLines(contourVal, 1.2) * smoothstep(0.012, 0.06, normDepth);

  // Animated inward energy pulse flowing down into wells, scaled by relative gravity strength.
  float flow = 0.5 + 0.5 * sin(contourVal * 2.2 - uTime * 2.4);
  float flowMask = smoothstep(0.06, 0.65, normDepth) * flow * contour;

  // Fixed relative color ramp: deep cosmic indigo -> sapphire -> electric cyan -> mint -> amber-gold.
  vec3 cFlat = vec3(0.09, 0.27, 0.76);
  vec3 cMid = vec3(0.12, 0.78, 0.98);
  vec3 cDeep = vec3(0.46, 0.98, 0.86);
  vec3 cCore = vec3(1.00, 0.66, 0.24);

  vec3 tint = mix(cFlat, cMid, smoothstep(0.0, 0.36, heat));
  tint = mix(tint, cDeep, smoothstep(0.35, 0.68, heat));
  tint = mix(tint, cCore, smoothstep(0.66, 1.0, heat));

  vec3 contourTint = mix(vec3(0.34, 0.92, 1.0), vec3(1.0, 0.84, 0.44), smoothstep(0.42, 0.95, heat));

  // Translucent curved glass membrane shading driven by relative depth, slope, and Fresnel.
  float membrane =
    pow(normDepth, 1.15) * 0.20 +
    clamp(vStrength, 0.0, 1.0) * 0.06 +
    vSlope * 0.14 * (0.4 + 0.6 * fresnel) +
    spec * 0.24;

  float gridLight = max(0.28 * fine, 0.70 * major) + 0.08 * halo + polar * 0.38;
  float alpha = fade * intensity * (
    gridLight * (0.52 + 0.78 * heat) +
    contour * 0.60 +
    flowMask * 0.24 +
    membrane +
    vPhotonGlow * 0.55
  );

  vec3 color = mix(tint, contourTint, contour * 0.70 + flowMask * 0.24);
  color += vec3(0.42, 0.78, 1.0) * spec * 0.65;
  color = mix(color, vec3(1.0, 0.88, 0.52), clamp(vPhotonGlow * 1.1, 0.0, 0.85));

  gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.94));
  #include <colorspace_fragment>
}`;

export function GravityGrid() {
  const mesh = useRef<Mesh<PlaneGeometry, ShaderMaterial>>(null!);
  const quality = useStore((s) => s.quality);
  const point = useMemo(() => new Vector3(), []);
  const photonTmp = useMemo(() => new Vector3(), []);
  const initialUniforms = useMemo(
    () => ({
      wells: { value: worlds.map(() => new Vector4(0, 0, 1, 0)) },
      uPhoton: { value: new Vector3(0, 0, 0) },
      cells: { value: 60 },
      intensity: { value: 0 },
      uTime: { value: 0 },
      uLocal: { value: 0 },
      uColorRef: { value: OVERVIEW_SUN_DEPTH },
    }),
    [],
  );

  useFrame(({ camera, clock: threeClock }, dt) => {
    const { focus, trueScale } = useStore.getState();
    const selected = focus && Object.prototype.hasOwnProperty.call(gm, focus) ? registry.get(focus) : undefined;
    const radius = selected?.getRadius() ?? 0;
    const selectedPos = selected ? selected.getPosition(point) : null;
    const local = Boolean(selectedPos && camera.position.distanceTo(selectedPos) < radius * 34);

    const extent = local ? radius * 11 : trueScale ? 46000 : 660;
    const surface = mesh.current;
    const uniforms = surface.material.uniforms as typeof initialUniforms;

    surface.scale.setScalar(extent);
    if (local && selectedPos) {
      surface.position.copy(selectedPos);
      // Cup the funnel smoothly underneath the globe instead of slicing through its equator.
      surface.position.y -= radius * 1.02;
    } else {
      const sun = registry.get("sun");
      if (sun) {
        sun.getPosition(surface.position);
        surface.position.y -= sun.getRadius() * (trueScale ? 0.3 : 0.45);
      }
    }

    uniforms.cells.value = local ? 38 : 60;
    uniforms.uLocal.value = local ? 1 : 0;
    uniforms.uTime.value = threeClock.elapsedTime;
    uniforms.uColorRef.value = local ? LOCAL_SUN_DEPTH : OVERVIEW_SUN_DEPTH;
    uniforms.intensity.value = Math.min(1, uniforms.intensity.value + dt * 2.8);

    // Light-travel wake interaction when both Gravity Grid & Photon Flight are active.
    const photon = usePhoton.getState();
    if (!local && photon.active) {
      const sun = registry.get("sun");
      if (sun) {
        sun.getPosition(photonTmp).add(photon.position).sub(surface.position).divideScalar(extent);
        const inside = Math.hypot(photonTmp.x, photonTmp.z) < 0.96 ? 1 : 0;
        uniforms.uPhoton.value.set(photonTmp.x, photonTmp.z, inside);
      } else {
        uniforms.uPhoton.value.z = 0;
      }
    } else {
      uniforms.uPhoton.value.z = 0;
    }

    worlds.forEach((id, i) => {
      const well = uniforms.wells.value[i];
      well.w = 0;
      const body = registry.get(id);
      if (!body || (local ? id !== focus : id === "moon")) return;

      if (local) {
        // Relative local depth & width so Moon/Ceres look genuinely shallow compared to Jupiter/Sun.
        const rel = relativeLocalWeight(id);
        const localDepth = 0.04 + (LOCAL_SUN_DEPTH - 0.04) * rel;
        const localWidth = 0.055 + 0.065 * rel;
        well.set(0, 0, localWidth, localDepth);
        return;
      }

      body.getPosition(point).sub(surface.position).divideScalar(extent);
      const rel = relativeOverviewWeight(id);
      const width = Math.max((body.getRadius() / extent) * 1.15, 0.006 + 0.036 * rel);
      const depth = 0.004 + (OVERVIEW_SUN_DEPTH - 0.004) * rel;
      well.set(point.x, point.z, width, depth);
    });
  });

  const segments = quality === "balanced" ? 180 : quality === "high" ? 320 : 384;
  return (
    <mesh ref={mesh} frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[2, 2, segments, segments]} />
      <shaderMaterial
        uniforms={initialUniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
        depthWrite={false}
        side={DoubleSide}
        forceSinglePass
        blending={AdditiveBlending}
      />
    </mesh>
  );
}
