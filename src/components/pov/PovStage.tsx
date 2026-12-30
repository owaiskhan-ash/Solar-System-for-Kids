import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ALL_BODIES, BODY_BY_ID, milkyWayTex, type BodyData } from "@/data/bodies";
import { getPovEnv, povHeightAt, type PovEnv } from "@/data/pov";
import { clock } from "@/lib/clock";
import {
  apparentAngularRadius,
  bodyQuaternion,
  bodyTrueHelio,
  clearPovSite,
  ensurePovSite,
  observerWorldPos,
  PARENT_BY_MOON_ID,
  POV_ORIGIN,
  povTelemetry,
  refreshPov,
  worldDirToStage,
  worldToStageQuaternion,
} from "@/lib/pov";
import { POV_SKY_FRAG, POV_SKY_VERT, POV_TERRAIN_FRAG, POV_TERRAIN_VERT } from "@/shaders/pov";
import { RING_FRAG, RING_VERT } from "@/shaders/ring";
import { createRingGeometry, prepTexture, SPHERE_LOW, SUN_COLOR } from "@/components/shared";
import { useStore } from "@/store";
import {
  halleyActivity,
  halleyHelioPosition,
  halleyHelioVelocityKmS,
  halleyIonTailDir,
  halleyTailLengthsAu,
} from "@/data/halley";

const GALACTIC_TILT = (60.2 * Math.PI) / 180;
const DEG = Math.PI / 180;
const SKY_BODY_DIST = 2200;
const OWN_RING_PLANET_SCALE = 450; // scales the observer's planet & rings to sky-dome coordinates

const _qWorldToStage = new THREE.Quaternion();
const _qTilt = new THREE.Quaternion();
const _qBody = new THREE.Quaternion();
const _qGal = new THREE.Quaternion().setFromEuler(new THREE.Euler(GALACTIC_TILT, 0.6, 0));
const _obsPos = new THREE.Vector3();
const _tgtPos = new THREE.Vector3();
const _dirW = new THREE.Vector3();
const _dirS = new THREE.Vector3();
const _sunWorld = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _matInv = new THREE.Matrix4();

/**
 * Build a radial terrain / cloud-deck mesh with planet curvature baked in and
 * smooth analytic finite-difference normals (no degenerate zero normals at r = 0).
 */
function buildTerrainGeometry(env: PovEnv): THREE.BufferGeometry {
  const { rings, sectors, extent, terrainRadius } = env;
  const row = sectors + 1;
  const count = (rings + 1) * row;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const eps = 0.3;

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

      // Central-difference analytic gradient for clean normals everywhere, including r = 0.
      const hx1 = povHeightAt(env, x + eps, z) - ((x + eps) * (x + eps) + z * z) / (2 * terrainRadius);
      const hx0 = povHeightAt(env, x - eps, z) - ((x - eps) * (x - eps) + z * z) / (2 * terrainRadius);
      const hz1 = povHeightAt(env, x, z + eps) - (x * x + (z + eps) * (z + eps)) / (2 * terrainRadius);
      const hz0 = povHeightAt(env, x, z - eps) - (x * x + (z - eps) * (z - eps)) / (2 * terrainRadius);
      const nx = -(hx1 - hx0) / (2 * eps);
      const ny = 1;
      const nz = -(hz1 - hz0) / (2 * eps);
      const invLen = 1 / Math.hypot(nx, ny, nz);
      normals[k] = nx * invLen;
      normals[k + 1] = ny * invLen;
      normals[k + 2] = nz * invLen;
    }
  }

  const indices: number[] = [];
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < sectors; i++) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, d, c, a, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/** Lightweight lit-phase sky-body shader so moons/planets show realistic crescents & blend into daytime skies. */
const SKY_BODY_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_BODY_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D map;
uniform vec3 tint;
uniform vec3 sunDir;
uniform vec3 skyColor;
uniform float hazeMix;
uniform float ambient;
varying vec2 vUv;
varying vec3 vNormalW;
void main() {
  vec3 tex = texture2D(map, vUv).rgb * tint;
  float ndl = max(dot(normalize(vNormalW), normalize(sunDir)), 0.0);
  vec3 lit = tex * (ndl * 1.15 + ambient);
  // Subtle daytime atmospheric veil blends planets/moons organically into Earth/Mars/Titan skies
  vec3 col = mix(lit, skyColor, hazeMix * (1.0 - ndl * 0.45));
  float alpha = clamp(1.0 - hazeMix * 0.55 * (1.0 - ndl * 0.5), 0.12, 1.0);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** One real celestial body rendered in the POV sky at its live ephemeris direction & angular diameter. */
function SkyBody({
  target,
  observerId,
  haze,
  daySkyColor,
}: {
  target: BodyData;
  observerId: string;
  haze: number;
  daySkyColor: THREE.Color;
}) {
  const gl = useThree((s) => s.gl);
  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  // For haze/cloud-shrouded worlds like Titan, show the outer photochemical haze disc in the sky.
  const [rawTex, ringTexRaw] = useMaps("pov", [target.id === "titan" && target.clouds ? target.clouds.map : target.map, ...(target.ring?.map ? [target.ring.map] : [])]);
  const tex = useMemo(() => prepTexture(rawTex, true, maxAniso), [rawTex, maxAniso]);
  const ringTex = useMemo(
    () => (target.ring?.map ? prepTexture(ringTexRaw, true, maxAniso) : null),
    [ringTexRaw, target.ring, maxAniso],
  );

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_BODY_VERT,
        fragmentShader: SKY_BODY_FRAG,
        transparent: true,
        depthWrite: true,
        depthTest: true,
        uniforms: {
          map: { value: tex },
          tint: { value: new THREE.Color(...(target.tint ?? [1, 1, 1])) },
          sunDir: { value: new THREE.Vector3(0, 1, 0) },
          skyColor: { value: daySkyColor.clone() },
          hazeMix: { value: 0 },
          ambient: { value: 0.04 },
        },
      }),
    [tex, target.tint, daySkyColor],
  );

  const ringGeo = useMemo(
    () => (target.ring ? createRingGeometry(target.ring.inner, target.ring.outer, 192, 4) : null),
    [target.ring],
  );
  const ringMat = useMemo(() => {
    if (!target.ring) return null;
    return new THREE.ShaderMaterial({
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      uniforms: {
        ringMap: { value: ringTex },
        hasMap: { value: ringTex ? 1 : 0 },
        sunPos: { value: new THREE.Vector3() },
        sunColor: { value: SUN_COLOR },
        tint: { value: new THREE.Color(...target.ring.tint) },
        ambient: { value: 0.05 },
        opacity: { value: target.ring.opacity },
        ringRadii: { value: new THREE.Vector2(target.ring.inner, target.ring.outer) },
        ringMatrixInv: { value: new THREE.Matrix4() },
      },
    });
  }, [target.ring, ringTex]);

  useEffect(
    () => () => {
      mat.dispose();
      ringGeo?.dispose();
      ringMat?.dispose();
    },
    [mat, ringGeo, ringMat],
  );

  useFrame(() => {
    const site = ensurePovSite(observerId);
    const g = groupRef.current;
    if (!site || !g) return;
    const days = clock.days;

    observerWorldPos(observerId, site, days, _obsPos);
    bodyTrueHelio(target.id, days, _tgtPos);
    _dirW.copy(_tgtPos).sub(_obsPos);
    const dist = _dirW.length();
    if (dist < 1e-9) {
      g.visible = false;
      return;
    }

    const angR = apparentAngularRadius(target.info.radiusKm, dist);
    // Only show bodies with a visible disc; tiny moonlets (Deimos) get a minimum point-disc size.
    if (angR < 0.00012) {
      g.visible = false;
      return;
    }

    g.visible = true;
    _dirW.divideScalar(dist);
    worldDirToStage(_dirW, observerId, site, days, _dirS);
    g.position.copy(_dirS).multiplyScalar(SKY_BODY_DIST);

    const minSin = SKY_BODY_DIST * 0.00038; // ~2–3 px minimum apparent size so tiny moonlets stay visible
    const rSky = Math.min(Math.max(SKY_BODY_DIST * Math.sin(angR), minSin), SKY_BODY_DIST * 0.52);
    const shape = target.shape;
    if (shape) meshRef.current.scale.set(rSky * shape[0], rSky * shape[1], rSky * shape[2]);
    else meshRef.current.scale.setScalar(rSky);

    worldToStageQuaternion(observerId, site, days, _qWorldToStage);
    bodyQuaternion(target.id, days, _qBody);
    meshRef.current.quaternion.copy(_qWorldToStage).multiply(_qBody);

    mat.uniforms.sunDir.value.copy(povTelemetry.sunStage);
    mat.uniforms.hazeMix.value = haze * povTelemetry.day;

    if (ringRef.current && ringMat) {
      _qTilt.setFromAxisAngle(_zAxis, target.tilt * DEG);
      ringRef.current.scale.setScalar(rSky);
      ringRef.current.quaternion.copy(_qWorldToStage).multiply(_qTilt);
      ringRef.current.updateWorldMatrix(true, false);
      _matInv.copy(ringRef.current.matrixWorld).invert();
      ringMat.uniforms.ringMatrixInv.value.copy(_matInv);
      _sunWorld.copy(povTelemetry.sunStage).multiplyScalar(100_000).add(POV_ORIGIN);
      ringMat.uniforms.sunPos.value.copy(_sunWorld);
      ringMat.uniforms.opacity.value = target.ring!.opacity * (1 - haze * 0.4 * povTelemetry.day);
    }
  }, -12);

  return (
    <group ref={groupRef} visible={false}>
      <mesh ref={meshRef} geometry={SPHERE_LOW} material={mat} renderOrder={4} frustumCulled={false} />
      {ringGeo && ringMat ? (
        <mesh ref={ringRef} geometry={ringGeo} material={ringMat} renderOrder={5} frustumCulled={false} />
      ) : null}
    </group>
  );
}

/** Observer's OWN planetary rings sweeping overhead (Saturn & Uranus surface/cloud-top POV). */
function OwnSkyRings({ body, observerId, haze }: { body: BodyData; observerId: string; haze: number }) {
  const gl = useThree((s) => s.gl);
  const ringRef = useRef<THREE.Mesh>(null!);
  const ring = body.ring!;
  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);
  const rawTex = useMaps("rings", [ring.map ?? milkyWayTex])[0];
  const ringTex = useMemo(() => (ring.map ? prepTexture(rawTex, true, maxAniso) : null), [rawTex, ring.map, maxAniso]);

  const geo = useMemo(() => createRingGeometry(ring.inner, ring.outer, 256, 6), [ring.inner, ring.outer]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        uniforms: {
          ringMap: { value: ringTex },
          hasMap: { value: ringTex ? 1 : 0 },
          sunPos: { value: new THREE.Vector3() },
          sunColor: { value: SUN_COLOR },
          tint: { value: new THREE.Color(...ring.tint) },
          ambient: { value: 0.08 },
          opacity: { value: ring.opacity },
          ringRadii: { value: new THREE.Vector2(ring.inner, ring.outer) },
          ringMatrixInv: { value: new THREE.Matrix4() },
        },
      }),
    [ring, ringTex],
  );

  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );

  useFrame(() => {
    const site = ensurePovSite(observerId);
    const m = ringRef.current;
    if (!site || !m) return;
    const days = clock.days;

    // Place the planet's center directly below the observer at -OWN_RING_PLANET_SCALE on stage Y.
    // Its equatorial ring plane is rotated from world space into stage ENU axes.
    worldToStageQuaternion(observerId, site, days, _qWorldToStage);
    _qTilt.setFromAxisAngle(_zAxis, body.tilt * DEG);
    m.quaternion.copy(_qWorldToStage).multiply(_qTilt);
    m.position.set(0, -OWN_RING_PLANET_SCALE, 0);
    m.scale.setScalar(OWN_RING_PLANET_SCALE);
    m.updateWorldMatrix(true, false);

    _matInv.copy(m.matrixWorld).invert();
    mat.uniforms.ringMatrixInv.value.copy(_matInv);
    _sunWorld.copy(povTelemetry.sunStage).multiplyScalar(100_000).add(POV_ORIGIN);
    mat.uniforms.sunPos.value.copy(_sunWorld);
    mat.uniforms.opacity.value = ring.opacity * (1 - haze * 0.35 * povTelemetry.day);
  }, -12);

  return <mesh ref={ringRef} geometry={geo} material={mat} renderOrder={3} frustumCulled={false} />;
}

/** Real Milky Way band rotated into the observer's live ENU frame (visible on dark/airless/twilight skies). */
function PovMilkyWay({ observerId, strength }: { observerId: string; strength: number }) {
  const gl = useThree((s) => s.gl);
  const meshRef = useRef<THREE.Mesh>(null!);
  const raw = useMaps("sky", [milkyWayTex])[0];
  const tex = useMemo(() => {
    raw.colorSpace = THREE.SRGBColorSpace;
    raw.anisotropy = gl.capabilities.getMaxAnisotropy();
    raw.minFilter = THREE.LinearMipmapLinearFilter;
    raw.needsUpdate = true;
    return raw;
  }, [raw, gl]);

  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: tex,
        side: THREE.BackSide,
        color: "#b8c2d8",
        transparent: true,
        opacity: strength * 0.45,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      }),
    [tex, strength],
  );

  useEffect(() => () => mat.dispose(), [mat]);

  useFrame(() => {
    const site = ensurePovSite(observerId);
    if (!site || !meshRef.current) return;
    worldToStageQuaternion(observerId, site, clock.days, _qWorldToStage);
    meshRef.current.quaternion.copy(_qWorldToStage).multiply(_qGal);
    mat.opacity = strength * 0.42 * (1 - povTelemetry.day * 0.85);
  }, -12);

  if (strength <= 0.02) return null;
  return (
    <mesh ref={meshRef} material={mat} renderOrder={-90} frustumCulled={false}>
      <sphereGeometry args={[3200, 64, 40]} />
    </mesh>
  );
}

/** 1P/Halley rendered across the observer's sky dome with perspective-projected dual tails. */
const POV_COMET_RADIUS = 2600;
const _cPos = new THREE.Vector3();
const _cVel = new THREE.Vector3();
const _cIonDir = new THREE.Vector3();
const _cDustDir = new THREE.Vector3();
const _cEndWorld = new THREE.Vector3();
const _cEndStage = new THREE.Vector3();
const _cTailVec = new THREE.Vector3();
const _cUp = new THREE.Vector3(0, 1, 0);

const POV_COMA_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const POV_COMA_FRAG = /* glsl */ `
precision highp float;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float core = exp(-d * d * 18.0);
  float halo = exp(-d * d * 3.8);
  vec3 col = mix(vec3(0.45, 0.90, 0.88), vec3(1.0, 0.96, 0.84), smoothstep(0.0, 1.0, core));
  float a = (core * 1.25 + halo * 0.45) * uAlpha;
  gl_FragColor = vec4(col * a, a);
}
`;

const POV_TAIL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const POV_TAIL_FRAG = /* glsl */ `
precision highp float;
uniform float uAlpha;
uniform vec3 uColorRoot;
uniform vec3 uColorTip;
varying vec2 vUv;
void main() {
  float dist = vUv.y;
  float across = abs(vUv.x - 0.5) * 2.0;
  float widthMask = exp(-across * across * mix(5.0, 2.1, dist));
  float lenMask = smoothstep(0.0, 0.06, dist) * pow(1.0 - dist, 1.7);
  vec3 col = mix(uColorRoot, uColorTip, smoothstep(0.0, 0.85, dist));
  float a = widthMask * lenMask * uAlpha;
  gl_FragColor = vec4(col * a, a);
}
`;

function buildPovTailRibbon(widthRoot: number, widthTip: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 1, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + 0.5;
    const w = widthRoot + (widthTip - widthRoot) * Math.pow(y, 0.78);
    pos.setXYZ(i, x * w, y, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

function PovComet({ observerId }: { observerId: string }) {
  const rootRef = useRef<THREE.Group>(null!);
  const comaRef = useRef<THREE.Mesh>(null!);
  const ionRef = useRef<THREE.Mesh>(null!);
  const dustRef = useRef<THREE.Mesh>(null!);

  const comaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: POV_COMA_VERT,
        fragmentShader: POV_COMA_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        uniforms: { uAlpha: { value: 0 } },
      }),
    [],
  );

  const ionGeo = useMemo(() => buildPovTailRibbon(0.06, 0.22), []);
  const ionMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: POV_TAIL_VERT,
        fragmentShader: POV_TAIL_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uAlpha: { value: 0 },
          uColorRoot: { value: new THREE.Color("#a8e8ff") },
          uColorTip: { value: new THREE.Color("#3b8cff") },
        },
      }),
    [],
  );

  const dustGeo = useMemo(() => buildPovTailRibbon(0.08, 0.34), []);
  const dustMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: POV_TAIL_VERT,
        fragmentShader: POV_TAIL_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uAlpha: { value: 0 },
          uColorRoot: { value: new THREE.Color("#fff4dc") },
          uColorTip: { value: new THREE.Color("#c9a875") },
        },
      }),
    [],
  );

  useEffect(
    () => () => {
      comaMat.dispose();
      ionGeo.dispose();
      ionMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
    },
    [comaMat, ionGeo, ionMat, dustGeo, dustMat],
  );

  useFrame(({ camera }) => {
    const g = rootRef.current;
    const site = ensurePovSite(observerId);
    if (!g || !site) return;

    const days = clock.days;
    halleyHelioPosition(days, _cPos, true);
    const rAu = _cPos.length() / 1000;
    const act = halleyActivity(rAu);

    // Hide cleanly when dormant far past 6 AU
    if (rAu > 6.5 || act < 0.01) {
      g.visible = false;
      return;
    }

    observerWorldPos(observerId, site, days, _obsPos);
    _dirW.copy(_cPos).sub(_obsPos);
    const distAu = _dirW.length() / 1000;
    if (distAu < 1e-4) {
      g.visible = false;
      return;
    }
    _dirW.normalize();
    worldDirToStage(_dirW, observerId, site, days, _dirS);

    // Horizon extinction (smooth fade below horizon)
    const horizonFade = THREE.MathUtils.smoothstep(_dirS.y, -0.02, 0.14);
    const dayFade = 1 - povTelemetry.day * 0.92;
    const closeBoost = Math.min(1.4, Math.pow(0.85 / Math.max(distAu, 0.35), 0.75));
    const totalVis = Math.min(1, act * closeBoost * horizonFade * dayFade * 1.15);

    if (totalVis < 0.01) {
      g.visible = false;
      return;
    }
    g.visible = true;

    // Position coma on the sky dome
    g.position.copy(_dirS).multiplyScalar(POV_COMET_RADIUS);

    // Coma billboard faces camera
    const comaSize = THREE.MathUtils.clamp(90 / Math.max(distAu, 0.3), 48, 220) * (0.55 + 0.55 * act);
    if (comaRef.current) {
      comaRef.current.scale.setScalar(comaSize);
      comaRef.current.quaternion.copy(camera.quaternion);
      comaMat.uniforms.uAlpha.value = totalVis;
    }

    // Perspective-projected tail endpoints in stage ENU frame
    const { ionAu, dustAu } = halleyTailLengthsAu(rAu);

    // Type I Ion tail
    halleyIonTailDir(days, _cPos, _cIonDir);
    _cEndWorld.copy(_cPos).addScaledVector(_cIonDir, ionAu * 1000).sub(_obsPos).normalize();
    worldDirToStage(_cEndWorld, observerId, site, days, _cEndStage);
    _cTailVec.copy(_cEndStage).sub(_dirS).multiplyScalar(POV_COMET_RADIUS);
    const ionSkyLen = Math.min(Math.max(_cTailVec.length(), comaSize * 1.4), 1600);
    if (ionRef.current && _cTailVec.lengthSq() > 1e-4) {
      _cTailVec.normalize();
      ionRef.current.quaternion.setFromUnitVectors(_cUp, _cTailVec);
      ionRef.current.scale.set(ionSkyLen * 0.55, ionSkyLen, 1);
      ionMat.uniforms.uAlpha.value = totalVis * 0.78;
    }

    // Type II Dust tail (curved slightly toward -vHat)
    halleyHelioVelocityKmS(days, _cVel);
    if (_cVel.lengthSq() > 1e-6) _cVel.normalize().negate();
    else _cVel.set(0, 0, -1);
    _cDustDir.copy(_cPos).normalize().lerp(_cVel, 0.36).normalize();
    _cEndWorld.copy(_cPos).addScaledVector(_cDustDir, dustAu * 1000 * 1.45).sub(_obsPos).normalize();
    worldDirToStage(_cEndWorld, observerId, site, days, _cEndStage);
    _cTailVec.copy(_cEndStage).sub(_dirS).multiplyScalar(POV_COMET_RADIUS);
    const dustSkyLen = Math.min(Math.max(_cTailVec.length(), comaSize * 1.1), 1100);
    if (dustRef.current && _cTailVec.lengthSq() > 1e-4) {
      _cTailVec.normalize();
      dustRef.current.quaternion.setFromUnitVectors(_cUp, _cTailVec);
      dustRef.current.scale.set(dustSkyLen * 0.65, dustSkyLen, 1);
      dustMat.uniforms.uAlpha.value = totalVis * 0.55;
    }
  }, -11);

  return (
    <group ref={rootRef} visible={false}>
      <mesh ref={comaRef} material={comaMat} renderOrder={2} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={ionRef} geometry={ionGeo} material={ionMat} renderOrder={2} frustumCulled={false} />
      <mesh ref={dustRef} geometry={dustGeo} material={dustMat} renderOrder={2} frustumCulled={false} />
    </group>
  );
}

function PovStageInner({ env, bodyId }: { env: PovEnv; bodyId: string }) {
  const body = BODY_BY_ID.get(bodyId)!;
  const geometry = useMemo(() => buildTerrainGeometry(env), [env]);
  const daySkyColor = useMemo(() => new THREE.Color(env.skyHorizon), [env.skyHorizon]);
  const haze = env.skyHaze ?? (env.kind === "cloud" ? 0.35 : 0.12);

  // Neighboring bodies that could show a visible disc from this world:
  // parent planet, sibling moons, own moons, and Pluto↔Charon binary partner.
  const skyTargets = useMemo(() => {
    const parent = PARENT_BY_MOON_ID.get(bodyId);
    const list: BodyData[] = [];
    const pushUnique = (b: BodyData | undefined) => {
      if (b && b.id !== bodyId && !list.some((x) => x.id === b.id)) list.push(b);
    };
    if (parent) {
      pushUnique(parent);
      for (const m of parent.moons ?? []) pushUnique(m);
    } else {
      for (const m of body.moons ?? []) pushUnique(m);
    }
    // Safety cap: keep draw calls super lean while showing every real nearby body
    return list.slice(0, 6);
  }, [bodyId, body.moons]);

  const materials = useMemo(() => {
    ensurePovSite(bodyId);
    const sunDir = povTelemetry.sunStage.clone();
    const zenithDay = new THREE.Color(env.skyZenith);
    const zenithNight = new THREE.Color(env.skyZenithNight);
    const horizonDay = new THREE.Color(env.skyHorizon);
    const horizonNight = new THREE.Color(env.skyHorizonNight);
    const sunset = new THREE.Color(env.sunset);
    const sunColor = new THREE.Color(env.sunColor);

    const sky = new THREE.ShaderMaterial({
      vertexShader: POV_SKY_VERT,
      fragmentShader: POV_SKY_FRAG,
      uniforms: {
        uSunDir: { value: sunDir.clone() },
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
        uDay: { value: povTelemetry.day },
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
        uSunDir: { value: sunDir.clone() },
        uSunColor: { value: sunColor.clone().multiplyScalar(env.sunIntensity) },
        uPalette: { value: palette },
        uHorizonDay: { value: horizonDay },
        uHorizonNight: { value: horizonNight },
        uSunsetColor: { value: sunset },
        uDay: { value: povTelemetry.day },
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
  }, [env, bodyId]);

  useEffect(
    () => () => {
      geometry.dispose();
      materials.sky.dispose();
      materials.terrain.dispose();
    },
    [geometry, materials],
  );

  // Run at priority -15 (after clock -100, before CameraRig -10) so camera & sky match on the same frame.
  useFrame((state) => {
    refreshPov(bodyId);
    const sun = povTelemetry.sunStage;
    const day = povTelemetry.day;
    for (const mat of [materials.sky, materials.terrain]) {
      mat.uniforms.uSunDir.value.copy(sun);
      mat.uniforms.uDay.value = day;
    }
    materials.sky.uniforms.uTime.value = state.clock.elapsedTime; // star twinkle runs in real time
    materials.terrain.uniforms.uTime.value = clock.days * 40; // cloud flow follows simulation clock (freezes on Pause)
  }, -15);

  // Ensure ALL_BODIES tree-shake safety (unused import avoided via reference)
  void ALL_BODIES;

  return (
    <group position={POV_ORIGIN}>
      <mesh material={materials.sky} renderOrder={-100} frustumCulled={false}>
        <sphereGeometry args={[3500, 48, 32]} />
      </mesh>
      <PovMilkyWay observerId={bodyId} strength={env.stars} />
      <mesh geometry={geometry} material={materials.terrain} renderOrder={0} frustumCulled={false} />
      {body.ring ? <OwnSkyRings body={body} observerId={bodyId} haze={haze} /> : null}
      <PovComet observerId={bodyId} />
      {skyTargets.map((t) => (
        <SkyBody key={t.id} target={t} observerId={bodyId} haze={haze} daySkyColor={daySkyColor} />
      ))}
    </group>
  );
}

/**
 * Mounted inside the main Canvas at all times. While the system is in POV mode
 * it renders a complete local horizon scene at POV_ORIGIN with the real Sun,
 * rings, parent planet, moons and Milky Way derived from the live ephemeris.
 */
export function PovStage() {
  const viewMode = useStore((s) => s.viewMode);
  const povBody = useStore((s) => s.povBody);

  useEffect(() => {
    if (viewMode !== "pov") clearPovSite();
  }, [viewMode]);

  const env = povBody ? getPovEnv(povBody) : null;
  if (viewMode !== "pov" || !povBody || !env) return null;
  return <PovStageInner key={`${povBody}-${env.kind}`} env={env} bodyId={povBody} />;
}
