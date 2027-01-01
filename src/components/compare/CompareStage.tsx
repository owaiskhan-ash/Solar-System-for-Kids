import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Billboard, Html, Line } from "@react-three/drei";
import * as THREE from "three";
import { sunTex } from "@/data/bodies";
import {
  COMPARE_PHYSICS,
  compareSpinRadPerSec,
  computeLineupLayout,
  generateFitInsideLattice,
  getCompareBodyData,
  type LineupPlacement,
} from "@/data/comparePhysics";
import { useCompareStore } from "@/lib/compareStore";
import { addOnNarrationCompleteListener, hasVoiceScript, triggerFocusNarration, unlockVoiceAudio, useVoice } from "@/lib/voice";
import { useMaps } from "@/components/textureStream";
import { PLANET_FRAG, PLANET_VERT } from "@/shaders/planet";
import {
  EARTH_ATMO_FRAG,
  EARTH_ATMO_VERT,
  EARTH_AURORA_FRAG,
  EARTH_AURORA_VERT,
  EARTH_CLOUD_FRAG,
  EARTH_CLOUD_VERT,
  EARTH_FRAG,
  EARTH_VERT,
} from "@/shaders/earth";
import { ATMOSPHERE_FRAG, ATMOSPHERE_VERT } from "@/shaders/atmosphere";
import { RING_FRAG, RING_VERT } from "@/shaders/ring";
import {
  CHROMOSPHERE_FRAG,
  CHROMOSPHERE_VERT,
  CORONA_FRAG,
  CORONA_VERT,
  SUN_FRAG,
  SUN_VERT,
} from "@/shaders/sun";
import { createRingGeometry, prepTexture, SPHERE, SUN_COLOR } from "@/components/shared";

/** Studio 3/4 key light position for crisp planet showcase shading. */
const STUDIO_SUN_POS = new THREE.Vector3(-280, 95, 195);
const ZERO_VEC3 = new THREE.Vector3(0, 0, 0);
const DEG = Math.PI / 180;
/** Shared medium-high sphere for Earth surface in Compare Mode (avoids 72k-tri mount stall). */
const EARTH_COMPARE_SPHERE = new THREE.SphereGeometry(1, 96, 64);

/** Default sunspot group placeholders for the live Sun shader. */
const DEFAULT_SUN_GROUPS = Array.from({ length: 12 }, (_, i) => {
  const lat = (i % 2 === 0 ? 1 : -1) * (0.22 + (i % 4) * 0.08);
  const lon = i * 1.15;
  return new THREE.Vector4(
    Math.cos(lat) * Math.cos(lon),
    Math.sin(lat),
    Math.cos(lat) * Math.sin(lon),
    0.045 + (i % 3) * 0.015,
  );
});

const HOLO_SHELL_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
void main() {
  vUv = uv;
  vLocalPos = position;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const HOLO_SHELL_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMap;
uniform vec3 uTint;
uniform float uTime;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndv = abs(dot(N, V));
  float fresnel = pow(1.0 - ndv, 2.35);

  vec3 texCol = texture2D(uMap, vUv).rgb;
  vec3 p = normalize(vLocalPos);

  // Subtle holographic latitude & equator grid lines
  float eqLine = smoothstep(0.014, 0.0, abs(p.y));
  float latLines = smoothstep(0.012, 0.0, abs(sin(p.y * 12.56637)));
  float scan = 0.5 + 0.5 * sin(p.y * 28.0 - uTime * 1.8);

  vec3 baseCol = mix(texCol, uTint, 0.32);
  vec3 rimCol = mix(uTint, vec3(0.75, 0.92, 1.0), 0.45);
  vec3 col = baseCol * (0.35 + 0.75 * fresnel) + rimCol * (fresnel * 1.15 + eqLine * 0.55 + latLines * 0.14);
  float alpha = clamp(0.11 + fresnel * 0.52 + eqLine * 0.32 + latLines * 0.06 + scan * 0.015, 0.0, 0.78);

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* ============================================================================
   Live Sun Replica (reuses SOL's exact SDO photosphere + corona shader)
   ============================================================================ */
function CompareSunMesh({
  radius,
  showAxis,
  onClick,
}: {
  radius: number;
  showAxis: boolean;
  onClick: () => void;
}) {
  const gl = useThree((s) => s.gl);
  const maxAniso = useMemo(() => Math.min(gl.capabilities.getMaxAnisotropy(), 4), [gl]);
  const meshRef = useRef<THREE.Mesh>(null!);
  const texture = useMaps("sun", [sunTex])[0];
  useMemo(() => prepTexture(texture, true, maxAniso), [texture, maxAniso]);

  const sunMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_VERT,
        fragmentShader: SUN_FRAG,
        uniforms: {
          map: { value: texture },
          time: { value: 0 },
          brightness: { value: 1.15 },
          uGranulation: { value: 1.0 },
          uSunspots: { value: 0.85 },
          uGroups: { value: DEFAULT_SUN_GROUPS },
          uFlare: { value: 0.18 },
          uDiffRot: { value: 0 },
          uBand: { value: 0 },
          uCompare: { value: 0 },
          uResolution: { value: new THREE.Vector2(1280, 720) },
          sunCenter: { value: new THREE.Vector3() },
          sunRadius: { value: radius },
          uCutaway: { value: 0 },
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [texture],
  );

  const chromoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CHROMOSPHERE_VERT,
        fragmentShader: CHROMOSPHERE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          time: { value: 0 },
          uBand: { value: 0 },
          uStrength: { value: 0.85 },
          uCutaway: { value: 0 },
        },
      }),
    [],
  );

  const coronaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORONA_VERT,
        fragmentShader: CORONA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          time: { value: 0 },
          discR: { value: 0.34 },
          colorInner: { value: new THREE.Vector3(1.0, 0.72, 0.32) },
          colorOuter: { value: new THREE.Vector3(1.0, 0.34, 0.06) },
          strength: { value: 0.88 },
          uBand: { value: 0 },
        },
      }),
    [],
  );

  useEffect(() => {
    return () => {
      sunMat.dispose();
      chromoMat.dispose();
      coronaMat.dispose();
    };
  }, [sunMat, chromoMat, coronaMat]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    sunMat.uniforms.time.value = t;
    sunMat.uniforms.uDiffRot.value = t * 0.4;
    sunMat.uniforms.sunRadius.value = radius;
    if (meshRef.current) {
      meshRef.current.rotation.y += dt * compareSpinRadPerSec(COMPARE_PHYSICS.sun);
      meshRef.current.getWorldPosition(sunMat.uniforms.sunCenter.value as THREE.Vector3);
    }
    chromoMat.uniforms.time.value = t;
    coronaMat.uniforms.time.value = t;
  });

  const coronaPlane = radius * 5.8;

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <group rotation={[0, 0, -COMPARE_PHYSICS.sun.tiltDeg * DEG]}>
        <mesh ref={meshRef} geometry={SPHERE} material={sunMat} scale={[radius, radius, radius]} />
        <mesh geometry={SPHERE} material={chromoMat} scale={[radius * 1.012, radius * 1.012, radius * 1.012]} />
        {showAxis && (
          <Line
            points={[
              [0, -radius * 1.16, 0],
              [0, radius * 1.16, 0],
            ]}
            color="#fde68a"
            transparent
            opacity={0.45}
            lineWidth={1.2}
          />
        )}
      </group>
      <Billboard>
        <mesh material={coronaMat}>
          <planeGeometry args={[coronaPlane, coronaPlane]} />
        </mesh>
      </Billboard>
    </group>
  );
}

/* ============================================================================
   Live Hyper-Real Earth Replica (exact EarthHyper 4K Rayleigh/Mie/Ozone + Aurora)
   ============================================================================ */
function CompareEarthMesh({
  placement,
  showAxis,
  onClick,
}: {
  placement: LineupPlacement;
  showAxis: boolean;
  onClick: () => void;
}) {
  const gl = useThree((s) => s.gl);
  const maxAniso = useMemo(() => Math.min(gl.capabilities.getMaxAnisotropy(), 4), [gl]);
  const data = useMemo(() => getCompareBodyData("earth")!, []);
  const groupRef = useRef<THREE.Group>(null!);
  const spinRef = useRef<THREE.Mesh>(null!);
  const cloudsRef = useRef<THREE.Mesh>(null!);
  const auroraRef = useRef<THREE.Mesh>(null!);

  const texList = useMemo(
    () => [
      { key: "map", url: data.map, srgb: true },
      { key: "night", url: data.nightMap!, srgb: true },
      { key: "normal", url: data.normalMap!, srgb: false },
      { key: "spec", url: data.specularMap!, srgb: false },
      { key: "clouds", url: data.clouds!.map, srgb: true },
    ],
    [data],
  );
  const loaded = useMaps("earth", texList.map((t) => t.url));
  const tex = useMemo(() => {
    const o: Record<string, THREE.Texture> = {};
    texList.forEach((t, i) => {
      if (loaded[i]) o[t.key] = prepTexture(loaded[i], t.srgb, maxAniso);
    });
    return o;
  }, [loaded, texList, maxAniso]);

  const surfaceGeo = EARTH_COMPARE_SPHERE;
  const shellGeo = SPHERE;

  const surfaceMat = useMemo(() => {
    if (!tex.map || !tex.night || !tex.spec || !tex.normal || !tex.clouds) return null;
    return new THREE.ShaderMaterial({
      vertexShader: EARTH_VERT,
      fragmentShader: EARTH_FRAG,
      uniforms: {
        map: { value: tex.map },
        nightMap: { value: tex.night },
        specMap: { value: tex.spec },
        normalMap: { value: tex.normal },
        cloudMap: { value: tex.clouds },
        sunPos: { value: STUDIO_SUN_POS.clone() },
        sunColor: { value: SUN_COLOR },
        planetCenter: { value: new THREE.Vector3() },
        planetRadius: { value: placement.radius },
        uRelief: { value: 0.0055 },
        cloudShift: { value: 0 },
        cloudOpacity: { value: 1.0 },
        normalScale: { value: 1.15 },
        nightIntensity: { value: 1.45 },
        atmoIntensity: { value: 1.0 },
        ambient: { value: 0.016 },
        time: { value: 0 },
        uLayer: { value: 0 },
        uCompare: { value: 0 },
        uResolution: { value: new THREE.Vector2(1280, 720) },
        uCutaway: { value: 0 },
      },
    });
  }, [tex, placement.radius]);

  const cloudMat = useMemo(() => {
    if (!tex.clouds) return null;
    return new THREE.ShaderMaterial({
      vertexShader: EARTH_CLOUD_VERT,
      fragmentShader: EARTH_CLOUD_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        cloudMap: { value: tex.clouds },
        sunPos: { value: STUDIO_SUN_POS.clone() },
        sunColor: { value: SUN_COLOR },
        planetCenter: { value: new THREE.Vector3() },
        planetRadius: { value: placement.radius },
        cloudOpacity: { value: 1.0 },
        ambient: { value: 0.016 },
        time: { value: 0 },
        uLayer: { value: 0 },
        uCutaway: { value: 0 },
      },
    });
  }, [tex.clouds, placement.radius]);

  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: EARTH_ATMO_VERT,
        fragmentShader: EARTH_ATMO_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          sunPos: { value: STUDIO_SUN_POS.clone() },
          planetCenter: { value: new THREE.Vector3() },
          planetRadius: { value: placement.radius },
          shellR: { value: 1.048 },
          intensity: { value: 1.0 },
          uLayer: { value: 0 },
        },
      }),
    [placement.radius],
  );

  const auroraMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: EARTH_AURORA_VERT,
        fragmentShader: EARTH_AURORA_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          sunPos: { value: STUDIO_SUN_POS.clone() },
          time: { value: 0 },
          uAurora: { value: 0.9 },
          uLayer: { value: 0 },
          uCutaway: { value: 0 },
        },
      }),
    [],
  );

  useEffect(
    () => () => {
      surfaceMat?.dispose();
      cloudMat?.dispose();
      atmoMat.dispose();
      auroraMat.dispose();
    },
    [surfaceGeo, shellGeo, surfaceMat, cloudMat, atmoMat, auroraMat],
  );

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const omega = compareSpinRadPerSec(placement.physics);
    if (spinRef.current) spinRef.current.rotation.y += dt * omega;
    if (cloudsRef.current) cloudsRef.current.rotation.y += dt * omega * 1.06;
    if (auroraRef.current) auroraRef.current.rotation.y += dt * omega;

    if (groupRef.current) {
      const wp = surfaceMat
        ? (surfaceMat.uniforms.planetCenter.value as THREE.Vector3)
        : (atmoMat.uniforms.planetCenter.value as THREE.Vector3);
      groupRef.current.getWorldPosition(wp);
      if (surfaceMat) {
        surfaceMat.uniforms.time.value = t;
        surfaceMat.uniforms.planetRadius.value = placement.radius;
        surfaceMat.uniforms.cloudShift.value = t * 0.004;
      }
      if (cloudMat) {
        (cloudMat.uniforms.planetCenter.value as THREE.Vector3).copy(wp);
        cloudMat.uniforms.planetRadius.value = placement.radius;
        cloudMat.uniforms.time.value = t;
      }
      (atmoMat.uniforms.planetCenter.value as THREE.Vector3).copy(wp);
      atmoMat.uniforms.planetRadius.value = placement.radius;
      auroraMat.uniforms.time.value = t;
    }
  });

  if (!surfaceMat || !cloudMat) return null;

  const r = placement.radius;
  const ry = placement.polarRadius;
  const tiltRad = placement.physics.tiltDeg * DEG;

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <group rotation={[0, 0, -tiltRad]}>
        <mesh ref={spinRef} geometry={surfaceGeo} material={surfaceMat} scale={[r, ry, r]} />
        <mesh ref={cloudsRef} geometry={shellGeo} material={cloudMat} scale={[r * 1.012, ry * 1.012, r * 1.012]} renderOrder={1} />
        <mesh ref={auroraRef} geometry={shellGeo} material={auroraMat} scale={[r * 1.022, ry * 1.022, r * 1.022]} renderOrder={2} />
        <mesh geometry={shellGeo} material={atmoMat} scale={[r * 1.048, ry * 1.048, r * 1.048]} renderOrder={3} />
        {showAxis && (
          <Line
            points={[
              [0, -ry * 1.24, 0],
              [0, ry * 1.24, 0],
            ]}
            color="#7dd3fc"
            transparent
            opacity={0.48}
            lineWidth={1}
          />
        )}
      </group>
    </group>
  );
}

/* ============================================================================
   Live Planet / Moon / Dwarf Replica (reuses exact cached 4K textures & shaders)
   ============================================================================ */
function CompareBodyMesh({
  placement,
  showRings,
  showAxis,
  onClick,
}: {
  placement: LineupPlacement;
  showRings: boolean;
  showAxis: boolean;
  onClick: () => void;
}) {
  const gl = useThree((s) => s.gl);
  const maxAniso = useMemo(() => Math.min(gl.capabilities.getMaxAnisotropy(), 4), [gl]);
  const data = useMemo(() => getCompareBodyData(placement.id), [placement.id]);

  const spinRef = useRef<THREE.Mesh>(null!);
  const cloudsRef = useRef<THREE.Mesh>(null!);
  const ringRef = useRef<THREE.Mesh>(null!);
  const groupRef = useRef<THREE.Group>(null!);

  const texList = useMemo(() => {
    if (!data) return [];
    const list: { key: string; url: string; srgb: boolean }[] = [
      { key: "map", url: data.map, srgb: true },
    ];
    if (data.nightMap) list.push({ key: "night", url: data.nightMap, srgb: true });
    if (data.normalMap) list.push({ key: "normal", url: data.normalMap, srgb: false });
    if (data.specularMap) list.push({ key: "spec", url: data.specularMap, srgb: false });
    if (data.clouds) list.push({ key: "clouds", url: data.clouds.map, srgb: true });
    if (data.ring?.map) list.push({ key: "ring", url: data.ring.map, srgb: true });
    return list;
  }, [data]);

  const loaded = useMaps(
    `compare-${placement.id}`,
    texList.map((t) => t.url),
  );

  const tex = useMemo(() => {
    const o: Record<string, THREE.Texture> = {};
    texList.forEach((t, i) => {
      if (loaded[i]) o[t.key] = prepTexture(loaded[i], t.srgb, maxAniso);
    });
    return o;
  }, [loaded, texList, maxAniso]);

  const atm = data?.atmosphere;
  const surfaceMat = useMemo(() => {
    if (!data || !tex.map) return null;
    return new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT,
      fragmentShader: PLANET_FRAG,
      uniforms: {
        map: { value: tex.map },
        nightMap: { value: tex.night ?? null },
        specMap: { value: tex.spec ?? null },
        normalMap: { value: tex.normal ?? null },
        cloudMap: { value: tex.clouds ?? null },
        ringMap: { value: tex.ring ?? null },
        hasNight: { value: tex.night ? 1 : 0 },
        hasSpec: { value: tex.spec ? 1 : 0 },
        hasNormal: { value: tex.normal ? 1 : 0 },
        hasCloudShadow: { value: data.clouds?.shadow ? 1 : 0 },
        hasRing: { value: showRings && data.ring?.map ? 1 : 0 },
        isCloudLayer: { value: 0 },
        cloudAlphaMode: { value: 0 },
        cloudOpacity: { value: 1 },
        cloudShift: { value: 0 },
        normalScale: { value: data.normalScale ?? 1 },
        nightIntensity: { value: data.nightIntensity ?? 0.85 },
        ambient: { value: Math.max(data.ambient ?? 0.018, 0.026) },
        atmRim: { value: atm?.rim ?? 0 },
        atmColor: { value: new THREE.Color(...(atm?.color ?? [0.5, 0.5, 0.5])) },
        tint: { value: new THREE.Color(...(data.tint ?? [1, 1, 1])) },
        sunPos: { value: STUDIO_SUN_POS.clone() },
        sunColor: { value: SUN_COLOR },
        ringRadii: { value: new THREE.Vector2(data.ring?.inner ?? 0, data.ring?.outer ?? 0) },
        ringMatrixInv: { value: new THREE.Matrix4() },
        time: { value: 0 },
        uCutaway: { value: 0 },
      },
    });
  }, [tex, data, atm, showRings]);

  const cloudMat = useMemo(() => {
    if (!data?.clouds || !tex.clouds) return null;
    const c = data.clouds;
    return new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT,
      fragmentShader: PLANET_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        map: { value: tex.clouds },
        nightMap: { value: null },
        specMap: { value: null },
        normalMap: { value: null },
        cloudMap: { value: null },
        ringMap: { value: null },
        hasNight: { value: 0 },
        hasSpec: { value: 0 },
        hasNormal: { value: 0 },
        hasCloudShadow: { value: 0 },
        hasRing: { value: 0 },
        isCloudLayer: { value: 1 },
        cloudAlphaMode: { value: c.alphaFromLuminance ? 1 : 0 },
        cloudOpacity: { value: c.opacity },
        cloudShift: { value: 0 },
        normalScale: { value: 1 },
        nightIntensity: { value: 0 },
        ambient: { value: 0.032 },
        atmRim: { value: 0 },
        atmColor: { value: new THREE.Color(1, 1, 1) },
        tint: { value: new THREE.Color(...(c.tint ?? [1, 1, 1])) },
        sunPos: { value: STUDIO_SUN_POS.clone() },
        sunColor: { value: SUN_COLOR },
        ringRadii: { value: new THREE.Vector2() },
        ringMatrixInv: { value: new THREE.Matrix4() },
        time: { value: 0 },
        uCutaway: { value: 0 },
      },
    });
  }, [tex, data]);

  const atmMat = useMemo(() => {
    if (!atm) return null;
    return new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERT,
      fragmentShader: ATMOSPHERE_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        sunPos: { value: STUDIO_SUN_POS.clone() },
        planetCenter: { value: new THREE.Vector3() },
        planetRadius: { value: placement.radius },
        shellR: { value: 1 + atm.thickness },
        atmColor: { value: new THREE.Color(...atm.color) },
        sunsetColor: { value: new THREE.Color(...atm.sunset) },
        intensity: { value: atm.intensity },
        falloff: { value: atm.falloff },
      },
    });
  }, [atm, placement.radius]);

  const ringGeo = useMemo(
    () => (data?.ring ? createRingGeometry(data.ring.inner, data.ring.outer) : null),
    [data?.ring],
  );
  const ringMat = useMemo(() => {
    if (!data?.ring) return null;
    return new THREE.ShaderMaterial({
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        ringMap: { value: tex.ring ?? null },
        hasMap: { value: tex.ring ? 1 : 0 },
        sunPos: { value: STUDIO_SUN_POS.clone() },
        sunColor: { value: SUN_COLOR },
        tint: { value: new THREE.Color(...data.ring.tint) },
        ambient: { value: 0.032 },
        opacity: { value: data.ring.opacity },
        ringRadii: { value: new THREE.Vector2(data.ring.inner, data.ring.outer) },
        ringMatrixInv: { value: new THREE.Matrix4() },
      },
    });
  }, [data?.ring, tex.ring]);

  useEffect(() => {
    return () => {
      surfaceMat?.dispose();
      cloudMat?.dispose();
      atmMat?.dispose();
      ringGeo?.dispose();
      ringMat?.dispose();
    };
  }, [surfaceMat, cloudMat, atmMat, ringGeo, ringMat]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const omega = compareSpinRadPerSec(placement.physics);
    if (spinRef.current) {
      spinRef.current.rotation.y += dt * omega;
    }
    if (cloudsRef.current) {
      // Venus super-rotation: upper clouds circle in ~4 Earth days vs 243-day surface!
      const cloudMult = placement.id === "venus" ? 6.0 : 1.08;
      cloudsRef.current.rotation.y += dt * omega * cloudMult;
    }
    if (atmMat && groupRef.current) {
      groupRef.current.getWorldPosition(atmMat.uniforms.planetCenter.value as THREE.Vector3);
      atmMat.uniforms.planetRadius.value = placement.radius;
    }
    if (ringRef.current && surfaceMat && ringMat) {
      ringRef.current.updateWorldMatrix(true, false);
      const inv = (surfaceMat.uniforms.ringMatrixInv.value as THREE.Matrix4)
        .copy(ringRef.current.matrixWorld)
        .invert();
      (ringMat.uniforms.ringMatrixInv.value as THREE.Matrix4).copy(inv);
    }
  });

  if (!data || !surfaceMat) return null;

  const r = placement.radius;
  const ry = placement.polarRadius;
  // Exact NASA IAU obliquity (0°–180°): Uranus 97.77° sideways, Venus 177.36° upside-down, Pluto 122.53°
  const tiltRad = placement.physics.tiltDeg * DEG;

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <group rotation={[0, 0, -tiltRad]}>
        <mesh ref={spinRef} geometry={SPHERE} material={surfaceMat} scale={[r, ry, r]} />
        {cloudMat && data.clouds && (
          <mesh
            ref={cloudsRef}
            geometry={SPHERE}
            material={cloudMat}
            scale={[r * data.clouds.height, ry * data.clouds.height, r * data.clouds.height]}
          />
        )}
        {atmMat && atm && (
          <mesh
            geometry={SPHERE}
            material={atmMat}
            scale={[r * (1 + atm.thickness), ry * (1 + atm.thickness), r * (1 + atm.thickness)]}
          />
        )}
        {showRings && ringGeo && ringMat && (
          <mesh ref={ringRef} geometry={ringGeo} material={ringMat} scale={[r, r, r]} />
        )}
        {showAxis && (
          <Line
            points={[
              [0, -ry * 1.24, 0],
              [0, ry * 1.24, 0],
            ]}
            color={placement.physics.rotationHours < 0 ? "#f59e0b" : "#94a3b8"}
            transparent
            opacity={0.45}
            lineWidth={1}
          />
        )}
      </group>
    </group>
  );
}

/* ============================================================================
   "How Many Fit Inside?" 3D Stage (Holographic Oblate Host + Instanced Guests)
   ============================================================================ */
function FitInsideScene() {
  const gl = useThree((s) => s.gl);
  const maxAniso = useMemo(() => Math.min(gl.capabilities.getMaxAnisotropy(), 4), [gl]);
  const fitHostId = useCompareStore((s) => s.fitHostId);
  const fitGuestId = useCompareStore((s) => s.fitGuestId);
  const fitStyle = useCompareStore((s) => s.fitStyle);
  const showRings = useCompareStore((s) => s.showRings);

  const lattice = useMemo(
    () => generateFitInsideLattice(fitHostId, fitGuestId, fitStyle),
    [fitHostId, fitGuestId, fitStyle],
  );

  const hostPhysics = COMPARE_PHYSICS[fitHostId] ?? COMPARE_PHYSICS.jupiter;
  const hostBody = useMemo(() => getCompareBodyData(fitHostId), [fitHostId]);
  const guestBody = useMemo(() => getCompareBodyData(fitGuestId), [fitGuestId]);

  const hostTexUrl = fitHostId === "sun" ? sunTex : (hostBody?.map ?? sunTex);
  const guestTexUrl = fitGuestId === "sun" ? sunTex : (guestBody?.map ?? sunTex);

  const [hostTexRaw, guestTexRaw, ringTexRaw] = useMaps(`fit-${fitHostId}-${fitGuestId}`, [
    hostTexUrl,
    guestTexUrl,
    ...(hostBody?.ring?.map ? [hostBody.ring.map] : []),
  ]);

  const hostTex = useMemo(
    () => (hostTexRaw ? prepTexture(hostTexRaw, true, maxAniso) : null),
    [hostTexRaw, maxAniso],
  );
  const guestTex = useMemo(
    () => (guestTexRaw ? prepTexture(guestTexRaw, true, maxAniso) : null),
    [guestTexRaw, maxAniso],
  );
  const ringTex = useMemo(
    () => (ringTexRaw ? prepTexture(ringTexRaw, true, maxAniso) : null),
    [ringTexRaw, maxAniso],
  );

  const holoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: HOLO_SHELL_VERT,
        fragmentShader: HOLO_SHELL_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: hostTex },
          uTint: { value: new THREE.Color(hostPhysics.color) },
          uTime: { value: 0 },
        },
      }),
    [hostTex, hostPhysics.color],
  );

  const guestGeo = useMemo(() => new THREE.SphereGeometry(1, 20, 14), []);
  const guestMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: guestTex ?? undefined,
        color: guestTex ? "#ffffff" : (COMPARE_PHYSICS[fitGuestId]?.color ?? "#56a8ff"),
        roughness: fitGuestId === "sun" ? 0.3 : 0.72,
        metalness: 0.04,
        emissive: fitGuestId === "sun" ? new THREE.Color("#ff9922") : new THREE.Color("#000000"),
        emissiveIntensity: fitGuestId === "sun" ? 0.75 : 0.0,
      }),
    [guestTex, fitGuestId],
  );

  const ringGeo = useMemo(
    () => (hostBody?.ring ? createRingGeometry(hostBody.ring.inner, hostBody.ring.outer) : null),
    [hostBody?.ring],
  );
  const ringMat = useMemo(() => {
    if (!hostBody?.ring) return null;
    return new THREE.ShaderMaterial({
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        ringMap: { value: ringTex ?? null },
        hasMap: { value: ringTex ? 1 : 0 },
        sunPos: { value: STUDIO_SUN_POS.clone() },
        sunColor: { value: SUN_COLOR },
        tint: { value: new THREE.Color(...hostBody.ring.tint) },
        ambient: { value: 0.16 },
        opacity: { value: hostBody.ring.opacity * 0.65 },
        ringRadii: { value: new THREE.Vector2(hostBody.ring.inner, hostBody.ring.outer) },
        ringMatrixInv: { value: new THREE.Matrix4() },
      },
    });
  }, [hostBody?.ring, ringTex]);

  useEffect(() => {
    return () => {
      holoMat.dispose();
      guestGeo.dispose();
      guestMat.dispose();
      ringGeo?.dispose();
      ringMat?.dispose();
    };
  }, [holoMat, guestGeo, guestMat, ringGeo, ringMat]);

  const instRef = useRef<THREE.InstancedMesh>(null!);
  const clusterRef = useRef<THREE.Group>(null!);
  const hostShellRef = useRef<THREE.Mesh>(null!);

  // Populate GPU InstancedMesh matrices whenever lattice updates
  useEffect(() => {
    const mesh = instRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const gR = lattice.guestRadius;
    const pos = lattice.positions;
    for (let i = 0; i < lattice.renderedCount; i++) {
      dummy.position.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      dummy.rotation.set(0, (i * 1.618) % (Math.PI * 2), 0);
      dummy.scale.set(gR, gR, gR);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [lattice]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    holoMat.uniforms.uTime.value = state.clock.elapsedTime;
    if (hostShellRef.current) hostShellRef.current.rotation.y += dt * 0.1;
    if (clusterRef.current && fitStyle === "packed") {
      clusterRef.current.rotation.y += dt * 0.12;
    } else if (clusterRef.current) {
      clusterRef.current.rotation.y = 0;
    }
  });

  // Diameter caliper line across the host equator in "diameter" style
  const caliperPts = useMemo<[number, number, number][]>(() => {
    const R = lattice.hostRadius;
    const y = -lattice.hostPolarRadius * 1.18;
    return [
      [-R, y, 0],
      [R, y, 0],
    ];
  }, [lattice.hostRadius, lattice.hostPolarRadius]);

  return (
    <group>
      {/* Studio lighting for the instanced inner guest spheres */}
      <hemisphereLight args={["#cfe5ff", "#1a2438", 0.55]} />
      <directionalLight position={[120, 80, 160]} intensity={2.2} color="#fff7eb" />
      <directionalLight position={[-100, -40, -90]} intensity={0.45} color="#7eb6ff" />

      {/* Inner guest spheres (single GPU InstancedMesh draw call) */}
      <group ref={clusterRef}>
        <instancedMesh
          key={`${fitHostId}-${fitGuestId}-${fitStyle}-${lattice.renderedCount}`}
          ref={instRef}
          args={[guestGeo, guestMat, lattice.renderedCount]}
        />
      </group>

      {/* Outer holographic translucent oblate host shell */}
      <mesh
        ref={hostShellRef}
        geometry={SPHERE}
        material={holoMat}
        scale={[lattice.hostRadius, lattice.hostPolarRadius, lattice.hostRadius]}
        renderOrder={2}
      />

      {/* Optional host rings (Saturn / Uranus) */}
      {showRings && ringGeo && ringMat && (
        <mesh
          geometry={ringGeo}
          material={ringMat}
          rotation={[0, 0, -Math.min(hostPhysics.tiltDeg, 97.77) * DEG]}
          scale={[lattice.hostRadius, lattice.hostRadius, lattice.hostRadius]}
        />
      )}

      {/* Equatorial diameter caliper line */}
      <Line points={caliperPts} color="#7dd3fc" transparent opacity={0.42} lineWidth={1.25} />
    </group>
  );
}

/* ============================================================================
   Main CompareStage Component
   ============================================================================ */
/** Subtle floating cosmic dust motes providing rich 3D depth parallax during camera glides. */
function CinemaDust({ spread }: { spread: number }) {
  const ptsRef = useRef<THREE.Points>(null!);
  const geo = useMemo(() => {
    const count = 240;
    const pos = new Float32Array(count * 3);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const r = Math.max(spread * 1.4, 140);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * r * 2.2;
      pos[i * 3 + 1] = (rand() - 0.5) * r * 0.9;
      pos[i * 3 + 2] = (rand() - 0.5) * r * 1.8 - r * 0.2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, [spread]);

  useEffect(() => () => geo.dispose(), [geo]);

  useFrame((_, rawDt) => {
    if (ptsRef.current) {
      ptsRef.current.rotation.y += Math.min(rawDt, 0.05) * 0.004;
    }
  });

  return (
    <points ref={ptsRef} geometry={geo}>
      <pointsMaterial
        color="#d8e9ff"
        size={0.55}
        sizeAttenuation
        transparent
        opacity={0.32}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/** Guided exponential scale flythrough: synced 1:1 to SOL AI voice narration (smallest -> largest -> overview)! */
function CompareTourDriver({ orderedIds }: { orderedIds: string[] }) {
  const cinemaTour = useCompareStore((s) => s.cinemaTour);
  const focusedId = useCompareStore((s) => s.focusedId);
  const tourSkipNonce = useCompareStore((s) => s.tourSkipNonce);
  const diveTo = useCompareStore((s) => s.diveTo);
  const setCinemaTour = useCompareStore((s) => s.setCinemaTour);
  const voiceEnabled = useVoice((s) => s.enabled);

  const sequenceRef = useRef<string[]>([]);
  const idxRef = useRef(0);
  const advanceTimerRef = useRef<number | null>(null);
  const skipNonceRef = useRef(tourSkipNonce);

  const clearAdvanceTimer = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  const goToStop = (idx: number) => {
    clearAdvanceTimer();
    const sequence = sequenceRef.current;
    if (!useCompareStore.getState().cinemaTour) return;
    idxRef.current = idx;
    if (idx < sequence.length) {
      const worldId = sequence[idx];
      diveTo(worldId);
      if (useVoice.getState().enabled && hasVoiceScript(`compare:${worldId}`)) {
        triggerFocusNarration(`compare:${worldId}`, 650);
      }
    } else {
      // Pull back to full cinematic overview at the end, then finish tour cleanly
      diveTo(null);
      advanceTimerRef.current = window.setTimeout(() => {
        advanceTimerRef.current = null;
        if (useCompareStore.getState().cinemaTour) {
          setCinemaTour(false);
        }
      }, 3200);
    }
  };

  // Start tour & advance strictly when each world's voice narration completes naturally
  useEffect(() => {
    if (!cinemaTour || orderedIds.length === 0) {
      clearAdvanceTimer();
      return;
    }
    // Order smallest -> largest so the scale jump builds like a Cosmos documentary!
    sequenceRef.current = [...orderedIds].reverse();
    skipNonceRef.current = useCompareStore.getState().tourSkipNonce;
    goToStop(0);

    const unsubscribe = addOnNarrationCompleteListener(() => {
      if (!useCompareStore.getState().cinemaTour) return;
      clearAdvanceTimer();
      // Brief admiration pause after narration & flashcards finish before gliding to the next world
      advanceTimerRef.current = window.setTimeout(() => {
        advanceTimerRef.current = null;
        if (!useCompareStore.getState().cinemaTour) return;
        goToStop(idxRef.current + 1);
      }, 900);
    });

    return () => {
      unsubscribe();
      clearAdvanceTimer();
    };
  }, [cinemaTour, orderedIds, diveTo, setCinemaTour]);

  // Allow instant "Next" skipping from the VoiceNarrator pill
  useEffect(() => {
    if (!cinemaTour) return;
    if (tourSkipNonce === skipNonceRef.current) return;
    skipNonceRef.current = tourSkipNonce;
    goToStop(idxRef.current + 1);
  }, [tourSkipNonce, cinemaTour]);

  // Silent fallback timer ONLY when voice is muted or a world has no narration script
  useEffect(() => {
    if (!cinemaTour) return;
    if (idxRef.current >= sequenceRef.current.length) return;
    const currentId = sequenceRef.current[idxRef.current];
    const hasNarration = voiceEnabled && Boolean(currentId) && hasVoiceScript(`compare:${currentId}`);
    if (hasNarration) return;

    const silentTimer = window.setTimeout(() => {
      if (!useCompareStore.getState().cinemaTour) return;
      goToStop(idxRef.current + 1);
    }, 5200);

    return () => window.clearTimeout(silentTimer);
  }, [cinemaTour, voiceEnabled, focusedId]);

  return null;
}


/* ============================================================================
   Cinematic 3D Scale Graph Backdrop (anti-aliased fwidth major/minor km grid)
   ============================================================================ */
const SCALE_GRAPH_VERT = /* glsl */ `
varying vec2 vWorldXY;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldXY = wp.xy;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SCALE_GRAPH_FRAG = /* glsl */ `
precision highp float;
uniform float uMajorStep;
uniform float uBaselineY;
uniform float uOriginX;
varying vec2 vWorldXY;
varying vec2 vUv;

float gridLine(float coord, float stepSize, float thickness) {
  float scaled = coord / stepSize;
  float dist = abs(fract(scaled - 0.5) - 0.5);
  float fw = max(fwidth(scaled), 1e-4);
  return 1.0 - smoothstep(thickness * fw * 0.5, thickness * fw * 1.5, dist);
}

void main() {
  vec2 p = vec2(vWorldXY.x - uOriginX, vWorldXY.y - uBaselineY);
  float minorStep = uMajorStep * 0.2;

  float minorX = gridLine(p.x, minorStep, 0.9);
  float minorY = gridLine(p.y, minorStep, 0.9);
  float minor = max(minorX, minorY);

  float majorX = gridLine(p.x, uMajorStep, 1.25);
  float majorY = gridLine(p.y, uMajorStep, 1.25);
  float major = max(majorX, majorY);

  // Highlighted baseline (y = uBaselineY)
  float baseFw = max(fwidth(p.y), 1e-4);
  float baseLine = 1.0 - smoothstep(0.9 * baseFw, 2.2 * baseFw, abs(p.y));

  // Crisp subtle plus-crosshair dots at major grid intersections
  float crossDot = majorX * majorY;

  // Soft edge vignette so the graph melts organically into deep space
  vec2 edge = abs(vUv * 2.0 - 1.0);
  float vigX = 1.0 - smoothstep(0.76, 1.0, edge.x);
  float vigY = 1.0 - smoothstep(0.72, 1.0, edge.y);
  float vig = vigX * vigY;

  // Ultra-subtle dark scientific backdrop tint behind the lines for crisp contrast
  vec3 tintCol = vec3(0.03, 0.06, 0.12);
  vec3 minorCol = vec3(0.42, 0.62, 0.88);
  vec3 majorCol = vec3(0.56, 0.80, 1.0);
  vec3 baseCol = vec3(0.48, 0.86, 1.0);

  float alpha = 0.04 * vig;
  vec3 col = tintCol;

  col = mix(col, minorCol, minor * 0.55);
  alpha = max(alpha, minor * 0.11 * vig);

  col = mix(col, majorCol, major * 0.85);
  alpha = max(alpha, major * 0.28 * vig);

  col = mix(col, vec3(0.82, 0.94, 1.0), crossDot * 0.75);
  alpha = max(alpha, crossDot * 0.45 * vig);

  col = mix(col, baseCol, baseLine);
  alpha = max(alpha, baseLine * 0.62 * vigX);

  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

function formatGraphKm(km: number): string {
  const sign = km > 0 ? "+" : km < 0 ? "−" : "";
  const abs = Math.abs(km);
  if (abs === 0) return "0 km";
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M km`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k km`;
  return `${sign}${Math.round(abs)} km`;
}

function ScaleGraphBackdrop({
  layout,
  align,
  focusedId,
}: {
  layout: ReturnType<typeof computeLineupLayout>;
  align: "center" | "baseline";
  focusedId: string | null;
}) {
  const majorStep = Math.max(layout.tickKm * layout.unitsPerKm, 0.5);
  const baselineY = align === "baseline" ? layout.floorY : 0;
  const centerY = align === "baseline" ? layout.floorY + layout.maxBodyRadius : 0;
  const width = Math.max(layout.totalWidth * 1.48, layout.maxBodyRadius * 3.6);
  const height = Math.max(layout.maxHeight * 1.72, layout.maxBodyRadius * 3.4);
  // Place cleanly behind the largest body (even the Sun) so there is zero clipping
  const backdropZ = -(layout.maxBodyRadius * 1.14 + 4);

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SCALE_GRAPH_VERT,
        fragmentShader: SCALE_GRAPH_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        extensions: { derivatives: true } as unknown as THREE.ShaderMaterialParameters["extensions"],
        uniforms: {
          uMajorStep: { value: majorStep },
          uBaselineY: { value: baselineY },
          uOriginX: { value: 0 },
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    mat.uniforms.uMajorStep.value = majorStep;
    mat.uniforms.uBaselineY.value = baselineY;
  }, [mat, majorStep, baselineY]);

  useEffect(() => () => mat.dispose(), [mat]);

  // Compute crisp Y-axis elevation labels along the right edge of the graph
  const yTicks = useMemo(() => {
    const halfH = height * 0.44;
    const minIdx = Math.ceil((centerY - halfH - baselineY) / majorStep);
    const maxIdx = Math.floor((centerY + halfH - baselineY) / majorStep);
    const ticks: { y: number; km: number; isZero: boolean }[] = [];
    for (let i = minIdx; i <= maxIdx; i++) {
      // Keep at most ~9 clean ticks so it reads like a NASA chart
      if (maxIdx - minIdx > 10 && i % 2 !== 0) continue;
      ticks.push({
        y: baselineY + i * majorStep,
        km: i * layout.tickKm,
        isZero: i === 0,
      });
    }
    return ticks;
  }, [height, centerY, baselineY, majorStep, layout.tickKm]);

  const labelX = layout.maxX + Math.max(layout.totalWidth * 0.065, layout.maxBodyRadius * 0.16);

  return (
    <group>
      <mesh position={[0, centerY, backdropZ]} material={mat} renderOrder={-2}>
        <planeGeometry args={[width, height]} />
      </mesh>

      {/* Right-edge km elevation tick labels (shown in Overview for instant scale reading) */}
      {!focusedId &&
        yTicks.map((t) => (
          <Html
            key={t.km}
            position={[labelX, t.y, 0]}
            center
            zIndexRange={[5, 0]}
          >
            <div
              className={`pointer-events-none whitespace-nowrap font-mono text-[9px] tracking-[0.12em] [text-shadow:0_1px_6px_rgba(0,0,0,0.95)] ${
                t.isZero ? "font-semibold text-sky-300/90" : "text-sky-100/45"
              }`}
            >
              {formatGraphKm(t.km)}
            </div>
          </Html>
        ))}

      {/* Subtle grid-scale legend in top-right of the graph plane */}
      {!focusedId && (
        <Html
          position={[labelX, centerY + height * 0.40, 0]}
          center
          zIndexRange={[5, 0]}
        >
          <div className="pointer-events-none whitespace-nowrap font-mono text-[8px] uppercase tracking-[0.2em] text-sky-200/55 [text-shadow:0_1px_6px_rgba(0,0,0,0.95)]">
            Grid: {formatGraphKm(layout.tickKm).replace("+", "")} / div
          </div>
        </Html>
      )}
    </group>
  );
}

export function CompareStage() {
  const mode = useCompareStore((s) => s.mode);
  const selectedIds = useCompareStore((s) => s.selectedIds);
  const showRuler = useCompareStore((s) => s.showRuler);
  const showRings = useCompareStore((s) => s.showRings);
  const align = useCompareStore((s) => s.align);
  const focusedId = useCompareStore((s) => s.focusedId);
  const diveTo = useCompareStore((s) => s.diveTo);
  const setCinemaTour = useCompareStore((s) => s.setCinemaTour);

  const layout = useMemo(
    () => computeLineupLayout(selectedIds, showRings, align),
    [selectedIds, showRings, align],
  );

  // Staggered progressive mount: spread shader compiles & texture uploads across ~4 frames
  // (2 worlds per frame) so clicking Size Compare opens instantaneously with zero main-thread freeze.
  const [mountedCount, setMountedCount] = useState(2);
  useEffect(() => {
    const total = layout.items.length;
    if (mountedCount >= total) return;
    let raf = 0;
    const step = () => {
      setMountedCount((c) => {
        const next = Math.min(total, c + 2);
        if (next < total) {
          raf = window.requestAnimationFrame(step);
        }
        return next;
      });
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [layout.items.length, mountedCount]);

  if (mode === "fit") {
    return (
      <group>
        <CinemaDust spread={45} />
        <FitInsideScene />
      </group>
    );
  }

  return (
    <group position={ZERO_VEC3}>
      <CinemaDust spread={layout.totalWidth} />
      <CompareTourDriver orderedIds={selectedIds} />

      {/* True-scale cinematic km graph backdrop (toggleable via Graph button) */}
      {showRuler && (
        <ScaleGraphBackdrop layout={layout} align={align} focusedId={focusedId} />
      )}

      {layout.items.slice(0, mountedCount).map((item) => {
        const isFocused = focusedId === item.id;
        const isStar = item.physics.kind === "star";
        const isAbove = !isStar && item.labelPlacement === "above";

        const tierStep = Math.max(3.2, layout.maxBodyRadius * 0.095);
        const minClear = Math.max(4.0, layout.maxBodyRadius * 0.075);
        const aboveLift = Math.max(item.polarRadius + 2.2, minClear) + item.labelTier * tierStep;
        const belowDrop = Math.max(item.polarRadius + 2.0, minClear) + item.labelTier * tierStep;

        const labelY = isStar
          ? item.y - item.polarRadius * 1.07
          : isAbove
            ? item.y + aboveLift
            : item.y - belowDrop;

        const handleSelect = () => {
          unlockVoiceAudio();
          setCinemaTour(false);
          diveTo(isFocused ? null : item.id);
        };

        return (
          <group key={item.id}>
            <group position={[item.x, item.y, item.z]}>
              {item.id === "sun" ? (
                <CompareSunMesh radius={item.radius} showAxis={showRuler} onClick={handleSelect} />
              ) : item.id === "earth" ? (
                <CompareEarthMesh placement={item} showAxis={showRuler} onClick={handleSelect} />
              ) : (
                <CompareBodyMesh
                  placement={item}
                  showRings={showRings}
                  showAxis={showRuler}
                  onClick={handleSelect}
                />
              )}
            </group>

            {/* Clean, minimal editorial space typography (no heavy pill boxes) */}
            {(!focusedId || isFocused) && (
              <Html
                position={[item.x, labelY, item.z]}
                center
                zIndexRange={[10, 0]}
              >
                <button
                  type="button"
                  onClick={handleSelect}
                  className={`pointer-events-auto whitespace-nowrap px-1.5 py-0.5 font-sans text-[10px] uppercase tracking-[0.22em] transition [text-shadow:0_1px_8px_rgba(0,0,0,0.95)] ${
                    isFocused
                      ? isStar
                        ? "font-medium text-amber-200"
                        : "font-medium text-sky-200"
                      : isStar
                        ? "font-light text-amber-100/75 hover:text-amber-100"
                        : "font-light text-white/65 hover:text-white"
                  }`}
                >
                  {item.physics.name}
                </button>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}
