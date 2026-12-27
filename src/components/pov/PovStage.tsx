import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getPovEnv, povHeightAt, type PovEnv } from "@/data/pov";
import { POV_ORIGIN, povTelemetry, refreshPov } from "@/lib/pov";
import { POV_SKY_FRAG, POV_SKY_VERT, POV_TERRAIN_FRAG, POV_TERRAIN_VERT } from "@/shaders/pov";
import { useStore } from "@/store";

/**
 * Build a radial terrain/cloud mesh with planet curvature baked in.
 * Rings get exponentially denser toward the camera so near-field detail and
 * a clean horizon silhouette are both available without a huge triangle count.
 */
function buildTerrainGeometry(env: PovEnv): THREE.BufferGeometry {
  const { rings, sectors, extent, terrainRadius } = env;
  const row = sectors + 1;
  const count = (rings + 1) * row;
  const positions = new Float32Array(count * 3);

  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const r = extent * t * t;
    for (let i = 0; i <= sectors; i++) {
      const a = (i / sectors) * Math.PI * 2;
      const x = r * Math.cos(a);
      const z = r * Math.sin(a);
      const y = povHeightAt(env, x, z) - (r * r) / (2 * terrainRadius);
      const k = (j * row + i) * 3;
      positions[k] = x;
      positions[k + 1] = y;
      positions[k + 2] = z;
    }
  }

  const indices: number[] = [];
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < sectors; i++) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      // Winding chosen so normals point up (+Y) from the camera's side.
      indices.push(a, d, c, a, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function drawColor(hex: string, out: THREE.Color): THREE.Color {
  return out.set(hex);
}

function PovStageInner({ env, bodyId }: { env: PovEnv; bodyId: string }) {
  const geometry = useMemo(() => buildTerrainGeometry(env), [env]);

  const materials = useMemo(() => {
    const sunDir = new THREE.Vector3(0.3, 0.8, -0.4).normalize();
    const zenithDay = drawColor(env.skyZenith, new THREE.Color());
    const zenithNight = drawColor(env.skyZenithNight, new THREE.Color());
    const horizonDay = drawColor(env.skyHorizon, new THREE.Color());
    const horizonNight = drawColor(env.skyHorizonNight, new THREE.Color());
    const sunset = drawColor(env.sunset, new THREE.Color());
    const sunColor = drawColor(env.sunColor, new THREE.Color());

    const sky = new THREE.ShaderMaterial({
      vertexShader: POV_SKY_VERT,
      fragmentShader: POV_SKY_FRAG,
      uniforms: {
        uSunDir: { value: sunDir },
        uZenithDay: { value: zenithDay },
        uZenithNight: { value: zenithNight },
        uHorizonDay: { value: horizonDay },
        uHorizonNight: { value: horizonNight },
        uSunset: { value: sunset },
        uSunColor: { value: sunColor.clone().multiplyScalar(env.sunIntensity * 0.9) },
        uSunSize: { value: env.sunSize },
        uSunGlow: { value: env.sunGlow },
        uDisc: { value: env.sunDisc },
        uStars: { value: env.stars },
        uDay: { value: 1 },
        uTime: { value: 0 },
        uGradientPower: { value: env.gradientPower },
      },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      toneMapped: true,
    });
    sky.name = "pov-sky";

    const palette = new Float32Array(9);
    env.palette.forEach((hex, i) => {
      const c = new THREE.Color(hex);
      palette[i * 3] = c.r;
      palette[i * 3 + 1] = c.g;
      palette[i * 3 + 2] = c.b;
    });

    const terrain = new THREE.ShaderMaterial({
      vertexShader: POV_TERRAIN_VERT,
      fragmentShader: POV_TERRAIN_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: sunDir },
        uSunColor: { value: sunColor.clone().multiplyScalar(env.sunIntensity) },
        uPalette: { value: palette },
        uHorizonDay: { value: horizonDay },
        uHorizonNight: { value: horizonNight },
        uSunsetColor: { value: sunset },
        uDay: { value: 1 },
        uCloudDeck: { value: env.kind === "cloud" ? 1 : 0 },
        uAmbient: { value: env.ambient },
        uBump: { value: env.bump },
        uCrater: { value: env.crater },
        uGloss: { value: env.gloss },
        uFogDensity: { value: env.fogDensity },
        uCloudScale: { value: env.cloudScale },
      },
      side: THREE.FrontSide,
      toneMapped: true,
    });
    terrain.name = "pov-terrain";

    return { sky, terrain };
  }, [env]);

  useEffect(
    () => () => {
      geometry.dispose();
      materials.sky.dispose();
      materials.terrain.dispose();
    },
    [geometry, materials],
  );

  useFrame((state) => {
    refreshPov(bodyId);
    const sun = povTelemetry.sunStage;
    const day = povTelemetry.day;
    for (const mat of [materials.sky, materials.terrain]) {
      mat.uniforms.uSunDir.value.copy(sun);
      mat.uniforms.uDay.value = day;
    }
    materials.sky.uniforms.uTime.value = state.clock.elapsedTime;
    materials.terrain.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <group position={POV_ORIGIN}>
      <mesh geometry={geometry} material={materials.terrain} renderOrder={0} frustumCulled={false} />
      <mesh material={materials.sky} renderOrder={-50} frustumCulled={false}>
        <sphereGeometry args={[3500, 48, 32]} />
      </mesh>
    </group>
  );
}

/**
 * Mounted inside the main Canvas at all times. While the system is in POV mode
 * it renders a complete local horizon scene at POV_ORIGIN; otherwise it renders
 * nothing (and the main orrery is visible again).
 */
export function PovStage() {
  const viewMode = useStore((s) => s.viewMode);
  const povBody = useStore((s) => s.povBody);
  const env = povBody ? getPovEnv(povBody) : null;
  if (viewMode !== "pov" || !povBody || !env) return null;
  return <PovStageInner key={`${povBody}-${env.kind}`} env={env} bodyId={povBody} />;
}
