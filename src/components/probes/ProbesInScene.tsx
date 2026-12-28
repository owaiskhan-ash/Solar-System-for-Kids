import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import { BODY_BY_ID } from "@/data/bodies";
import { PROBES, type ProbeData } from "@/data/probes";
import { SPACECRAFT_CFG } from "@/lib/spacecraftOrbit";
import { clock } from "@/lib/clock";
import { helioPosition, sceneOrigin } from "@/lib/orbit";
import {
  computeSpacecraftQuaternion,
  getSpacecraftOrbitPoints,
  leoSunlightFactor,
  probeHelioPosition,
  probeRadiusUnits,
} from "@/lib/spacecraftOrbit";
import { registry, useStore } from "@/store";
import { SPHERE_LOW } from "../shared";
import { createStudioEnv, useMatKit, type MatKit } from "./materials";
import { SpacecraftModel } from "./ProbeModels";

export { probeHelioPosition, probeRadiusUnits };

const _helioPos = new THREE.Vector3();
const _earthHelio = new THREE.Vector3();
const _sunDir = new THREE.Vector3();
const _earthDir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _worldTmp = new THREE.Vector3();

function ProbeOrbitLine({ probe }: { probe: ProbeData }) {
  const groupRef = useRef<THREE.Group>(null!);
  const showOrbits = useStore((s) => s.showOrbits);
  const focus = useStore((s) => s.focus);
  const hovered = useStore((s) => s.hovered);
  const trueScale = useStore((s) => s.trueScale);
  const planetScale = useStore((s) => s.planetScale);
  const camera = useThree((s) => s.camera);
  const [epochBucket, setEpochBucket] = useState(() => Math.round(clock.days * 4));
  const [nearEarth, setNearEarth] = useState(false);
  const nearRef = useRef(false);

  useFrame(() => {
    const st = useStore.getState();
    const days = clock.days;
    const bucket = probe.id === "kepler" ? Math.round(days / 15) : Math.round(days * 2);
    if (bucket !== epochBucket) setEpochBucket(bucket);

    if (SPACECRAFT_CFG[probe.id].nearBody === "earth") {
      const earth = BODY_BY_ID.get("earth")!;
      if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, _earthHelio, st.trueScale);
      if (groupRef.current) {
        groupRef.current.position.copy(_earthHelio).sub(sceneOrigin);
        const dist = groupRef.current.position.distanceTo(camera.position);
        const enterD = st.trueScale ? 35 : 95;
        const exitD = st.trueScale ? 55 : 145;
        const isNear = nearRef.current ? dist < exitD : dist < enterD;
        if (isNear !== nearRef.current) {
          nearRef.current = isNear;
          setNearEarth(isNear);
        }
      }
    } else if (groupRef.current) {
      groupRef.current.position.copy(sceneOrigin).negate();
    }
  }, -19);

  const localPoints = useMemo(() => {
    const days = clock.days;
    const raw = getSpacecraftOrbitPoints(probe.id, days, trueScale, planetScale);
    if (SPACECRAFT_CFG[probe.id].nearBody === "earth") {
      const earth = BODY_BY_ID.get("earth")!;
      const eh = new THREE.Vector3();
      if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, eh, trueScale);
      return raw.map((p) => p.sub(eh));
    }
    return raw;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probe.id, probe.nearBody, trueScale, planetScale, epochBucket]);

  if (!showOrbits || localPoints.length < 2) return null;

  const isActive = focus === probe.id || hovered === probe.id;
  const earthNeighborhoodFocused =
    focus === "earth" || focus === "moon" || (focus ? SPACECRAFT_CFG[focus as keyof typeof SPACECRAFT_CFG]?.nearBody === "earth" : false);

  if (SPACECRAFT_CFG[probe.id].nearBody === "earth" && !isActive && !earthNeighborhoodFocused && !nearEarth) {
    return null;
  }

  return (
    <group ref={groupRef}>
      <Line
        points={localPoints}
        color={probe.accent}
        lineWidth={isActive ? 1.5 : 0.9}
        transparent
        opacity={isActive ? 0.72 : probe.id === "kepler" ? 0.3 : 0.42}
      />
    </group>
  );
}

/**
 * Shared 3-light physical orbital lighting rig (1 Directional Sun + 1 Earthshine + 1 Rim).
 * Using DirectionalLights instead of 12 PointLights keeps Three.js shader compilation fast
 * and illuminates all spacecraft cleanly with zero planet/ring leakage (planets use custom ShaderMaterials).
 */
function SharedSpacecraftRig() {
  const sunRef = useRef<THREE.DirectionalLight>(null!);
  const earthRef = useRef<THREE.DirectionalLight>(null!);
  const rimRef = useRef<THREE.DirectionalLight>(null!);

  useFrame(({ camera }) => {
    const st = useStore.getState();
    const days = clock.days;
    const activeProbe = PROBES.find((p) => p.id === st.focus) ?? PROBES[2]; // default reference: JWST/Earth sector

    probeHelioPosition(activeProbe.id, days, st.trueScale, st.planetScale, _helioPos);
    _sunDir.copy(_helioPos).negate();
    if (_sunDir.lengthSq() < 1e-12) _sunDir.set(-1, 0.25, 0.2);
    else _sunDir.normalize();

    const sunFactor = st.focus === "iss" || st.focus === "hubble" ? leoSunlightFactor(st.focus, days) : 1.0;

    if (sunRef.current) {
      sunRef.current.position.copy(_sunDir).multiplyScalar(100);
      sunRef.current.intensity = 0.45 + 3.55 * sunFactor;
      if (sunFactor > 0.05 && sunFactor < 0.85) {
        sunRef.current.color.setRGB(1.0, 0.74 + 0.22 * sunFactor, 0.5 + 0.44 * sunFactor);
      } else {
        sunRef.current.color.setHex(0xfff8ee);
      }
    }

    if (earthRef.current) {
      const earth = BODY_BY_ID.get("earth")!;
      if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, _earthHelio, st.trueScale);
      _earthDir.copy(_earthHelio).sub(_helioPos);
      if (_earthDir.lengthSq() > 1e-14) _earthDir.normalize();
      else _earthDir.set(0, -1, 0);
      earthRef.current.position.copy(_earthDir).multiplyScalar(100);
      earthRef.current.intensity = activeProbe.nearBody === "earth" ? 0.55 + 0.85 * sunFactor : 0.15;
    }

    if (rimRef.current) {
      // Aim starlight/fill from the viewer's upper-right hemisphere so cold-side optics (JWST's 18 gold hexes) catch crisp highlights
      rimRef.current.position.copy(camera.position).addScaledVector(camera.up, 6).normalize().multiplyScalar(100);
      rimRef.current.intensity = st.focus === "jwst" ? 2.15 : 0.85;
    }
  }, -18);

  return (
    <>
      <directionalLight ref={sunRef} intensity={3.8} color="#fff8ee" />
      <directionalLight ref={earthRef} intensity={0.95} color="#66b0ff" />
      <directionalLight ref={rimRef} intensity={1.1} color="#ffe9c4" />
    </>
  );
}

function ProbeUnit({
  probe,
  kit,
  envMap,
}: {
  probe: ProbeData;
  kit: MatKit;
  envMap: THREE.Texture;
}) {
  const outer = useRef<THREE.Group>(null!);
  const inner = useRef<THREE.Group>(null!);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const showLabels = useStore((s) => s.showLabels);
  const viewMode = useStore((s) => s.viewMode);
  const focus = useStore((s) => s.focus);
  const hovered = useStore((s) => s.hovered);
  const planetScale = useStore((s) => s.planetScale);
  const trueScale = useStore((s) => s.trueScale);
  const camera = useThree((s) => s.camera);

  const [nearEarth, setNearEarth] = useState(false);
  const nearRef = useRef(false);
  const [showHighDetail, setShowHighDetail] = useState(false);
  const detailRef = useRef(false);

  const radius = probeRadiusUnits(probe.id, trueScale, planetScale);

  const beaconMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(probe.accent),
        toneMapped: false,
      }),
    [probe.accent],
  );
  useEffect(() => () => beaconMat.dispose(), [beaconMat]);

  useEffect(() => {
    registry.set(probe.id, {
      object: outer.current,
      getRadius: () => probeRadiusUnits(probe.id, useStore.getState().trueScale, useStore.getState().planetScale),
      getHelioPosition: (out) =>
        probeHelioPosition(probe.id, clock.days, useStore.getState().trueScale, useStore.getState().planetScale, out),
      getPosition: (out) => {
        probeHelioPosition(probe.id, clock.days, useStore.getState().trueScale, useStore.getState().planetScale, out);
        return out.sub(sceneOrigin);
      },
      data: null,
    });
    if (outer.current) {
      const st = useStore.getState();
      probeHelioPosition(probe.id, clock.days, st.trueScale, st.planetScale, _helioPos);
      outer.current.position.copy(_helioPos).sub(sceneOrigin);
    }
    return () => {
      registry.delete(probe.id);
    };
  }, [probe.id]);

  useFrame(() => {
    const st = useStore.getState();
    const days = clock.days;
    const r = probeRadiusUnits(probe.id, st.trueScale, st.planetScale);
    const modelScale = r / probe.portrait.radius;

    probeHelioPosition(probe.id, days, st.trueScale, st.planetScale, _helioPos);
    outer.current.position.copy(_helioPos).sub(sceneOrigin);
    inner.current.scale.setScalar(modelScale);

    computeSpacecraftQuaternion(probe.id, days, _helioPos, _quat);
    inner.current.quaternion.copy(_quat);

    const d = outer.current.getWorldPosition(_worldTmp).distanceTo(camera.position);
    // Mount full 3D GLB mesh when focused, hovered, or large enough on screen (> ~2 px)
    const angularSize = r / Math.max(d, 1e-6);
    const wantDetail =
      st.focus === probe.id ||
      st.hovered === probe.id ||
      (detailRef.current ? angularSize > 0.0018 : angularSize > 0.0028);
    if (wantDetail !== detailRef.current) {
      detailRef.current = wantDetail;
      setShowHighDetail(wantDetail);
    }

    if (SPACECRAFT_CFG[probe.id].nearBody === "earth") {
      const enterD = st.trueScale ? 38 : 115;
      const exitD = st.trueScale ? 60 : 165;
      const want = nearRef.current ? d < exitD : d < enterD;
      if (want !== nearRef.current) {
        nearRef.current = want;
        setNearEarth(want);
      }
    }
  }, -20);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setFocus(probe.id);
  };
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(probe.id);
    document.body.style.cursor = "pointer";
  };
  const onOut = () => {
    setHovered(null);
    document.body.style.cursor = "auto";
  };

  const isHovered = hovered === probe.id;
  const isFocused = focus === probe.id;
  const earthNeighborhoodFocused =
    focus === "earth" || focus === "moon" || (focus ? SPACECRAFT_CFG[focus as keyof typeof SPACECRAFT_CFG]?.nearBody === "earth" : false);

  const cfg = SPACECRAFT_CFG[probe.id];
  const labelWanted =
    cfg.nearBody === null || cfg.kind === "l2"
      ? true
      : Boolean(isHovered || nearEarth || earthNeighborhoodFocused);

  const labelTranslateClass = "-translate-y-5";

  return (
    <group ref={outer}>
      <group
        ref={inner}
        scale={radius / probe.portrait.radius}
        onClick={onClick}
        onPointerOver={onOver}
        onPointerOut={onOut}
      >
        {showHighDetail || isFocused || isHovered ? (
          <SpacecraftModel id={probe.id} kit={kit} envMap={envMap} />
        ) : (
          <mesh geometry={SPHERE_LOW} material={beaconMat} scale={probe.portrait.radius * 0.25} />
        )}
      </group>

      {viewMode === "orbit" && showLabels && !isFocused && labelWanted ? (
        <Html center zIndexRange={[6, 0]} style={{ pointerEvents: "none" }} position={[0, radius * 1.45, 0]}>
          <button
            type="button"
            onClick={() => setFocus(probe.id)}
            onMouseEnter={() => setHovered(probe.id)}
            onMouseLeave={() => setHovered(null)}
            className={`pointer-events-auto group flex ${labelTranslateClass} flex-col items-center gap-1`}
          >
            <span
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] backdrop-blur-sm transition ${
                isHovered
                  ? "border-white/60 bg-black/75 text-white shadow-[0_0_14px_rgba(255,255,255,0.22)]"
                  : "border-white/15 bg-black/55 text-white/85 group-hover:border-white/45 group-hover:text-white"
              }`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: probe.accent, boxShadow: `0 0 8px ${probe.accent}` }}
              />
              {probe.shortName}
            </span>
            <span className="h-2 w-px bg-white/35" />
          </button>
        </Html>
      ) : null}
    </group>
  );
}

export function ProbesInScene() {
  const gl = useThree((s) => s.gl);
  const kit = useMatKit();
  const envMap = useMemo(() => createStudioEnv(gl), [gl]);

  useEffect(() => () => envMap.dispose(), [envMap]);

  return (
    <>
      <SharedSpacecraftRig />
      {PROBES.map((p) => (
        <ProbeOrbitLine key={`orbit-${p.id}`} probe={p} />
      ))}
      {PROBES.map((p) => (
        <ProbeUnit key={p.id} probe={p} kit={kit} envMap={envMap} />
      ))}
    </>
  );
}
