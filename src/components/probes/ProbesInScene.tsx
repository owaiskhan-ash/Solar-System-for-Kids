import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import { BODY_BY_ID } from "@/data/bodies";
import { PROBES, type ProbeData, type ProbeId } from "@/data/probes";
import { clock } from "@/lib/clock";
import { helioPosition, sceneOrigin } from "@/lib/orbit";
import {
  SPACECRAFT_CFG,
  computeSpacecraftQuaternion,
  getSpacecraftOrbitPoints,
  leoSunlightFactor,
  probeHelioPosition,
  probeRadiusUnits,
} from "@/lib/spacecraftOrbit";
import { alignedProbePosition, usePhoton } from "@/lib/photon";
import { registry, useStore } from "@/store";
import { SPHERE_LOW } from "../shared";
import { createStudioEnv, useMatKit, type MatKit } from "./materials";
import { SpacecraftModel } from "./ProbeModels";

export { probeHelioPosition, probeRadiusUnits };

const _helioPos = new THREE.Vector3();
const _parentHelio = new THREE.Vector3();
const _sunDir = new THREE.Vector3();
const _parentDir = new THREE.Vector3();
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
  const cfg = SPACECRAFT_CFG[probe.id];
  const [epochBucket, setEpochBucket] = useState(() => Math.round(clock.days * 2));
  const [nearParent, setNearParent] = useState(false);
  const nearRef = useRef(false);

  useFrame(() => {
    const st = useStore.getState();
    const days = clock.days;
    const bucket =
      cfg.kind === "helio" || cfg.kind === "escape"
        ? Math.round(days / 15)
        : cfg.kind === "planetOrbit"
          ? Math.round(days / 30)
          : Math.round(days * 2);
    if (bucket !== epochBucket) setEpochBucket(bucket);

    if (cfg.nearBody) {
      const parent = BODY_BY_ID.get(cfg.nearBody)!;
      if (parent.orbit.kind === "helio") helioPosition(parent.orbit, days, _parentHelio, st.trueScale);
      if (groupRef.current) {
        groupRef.current.position.copy(_parentHelio).sub(sceneOrigin);
        const dist = groupRef.current.position.distanceTo(camera.position);
        const enterD = st.trueScale ? 45 : 130;
        const exitD = st.trueScale ? 70 : 195;
        const isNear = nearRef.current ? dist < exitD : dist < enterD;
        if (isNear !== nearRef.current) {
          nearRef.current = isNear;
          setNearParent(isNear);
        }
      }
    } else if (groupRef.current) {
      groupRef.current.position.copy(sceneOrigin).negate();
    }
  }, -19);

  const localPoints = useMemo(() => {
    const days = clock.days;
    const raw = getSpacecraftOrbitPoints(probe.id, days, trueScale, planetScale);
    if (cfg.nearBody) {
      const parent = BODY_BY_ID.get(cfg.nearBody)!;
      const ph = new THREE.Vector3();
      if (parent.orbit.kind === "helio") helioPosition(parent.orbit, days, ph, trueScale);
      return raw.map((p) => p.sub(ph));
    }
    return raw;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probe.id, cfg.nearBody, trueScale, planetScale, epochBucket]);

  if (!showOrbits || localPoints.length < 2) return null;

  const isActive = focus === probe.id || hovered === probe.id;
  const focusCfg = focus ? SPACECRAFT_CFG[focus as ProbeId] : undefined;
  const sameParentFocused =
    Boolean(cfg.nearBody) &&
    (focus === cfg.nearBody ||
      (cfg.nearBody === "earth" && focus === "moon") ||
      focusCfg?.nearBody === cfg.nearBody);

  // Keep planet-centric orbit rings neat from far solar-system overview unless near or focused
  if (cfg.nearBody && !isActive && !sameParentFocused && !nearParent) {
    return null;
  }

  const baseOpacity = cfg.kind === "helio" || cfg.kind === "escape" ? 0.28 : 0.42;

  return (
    <group ref={groupRef}>
      <Line
        points={localPoints}
        color={probe.accent}
        lineWidth={isActive ? 1.5 : 0.9}
        transparent
        opacity={isActive ? 0.75 : baseOpacity}
      />
    </group>
  );
}

/**
 * Shared 3-light physical orbital lighting rig (Solar Key + Planet-shine Bounce + Rim).
 * Applies real Earth-umbra eclipse attenuation to ALL LEO & HEO spacecraft (ISS, Hubble, Fermi, Chandra, TESS).
 */
function SharedSpacecraftRig() {
  const sunRef = useRef<THREE.DirectionalLight>(null!);
  const bounceRef = useRef<THREE.DirectionalLight>(null!);
  const rimRef = useRef<THREE.DirectionalLight>(null!);

  useFrame(({ camera }) => {
    const st = useStore.getState();
    const days = clock.days;
    const activeProbe = PROBES.find((p) => p.id === st.focus) ?? PROBES[2];
    const activeCfg = SPACECRAFT_CFG[activeProbe.id];

    if (!alignedProbePosition(activeProbe.id, _helioPos)) probeHelioPosition(activeProbe.id, days, st.trueScale, st.planetScale, _helioPos);
    _sunDir.copy(_helioPos).negate();
    if (_sunDir.lengthSq() < 1e-12) _sunDir.set(-1, 0.25, 0.2);
    else _sunDir.normalize();

    const sunFactor =
      activeCfg.kind === "leo" || activeCfg.kind === "heo"
        ? leoSunlightFactor(activeProbe.id, days)
        : 1.0;

    if (sunRef.current) {
      sunRef.current.position.copy(_sunDir).multiplyScalar(100);
      sunRef.current.intensity = 0.45 + 3.55 * sunFactor;
      if (sunFactor > 0.05 && sunFactor < 0.85) {
        sunRef.current.color.setRGB(1.0, 0.74 + 0.22 * sunFactor, 0.5 + 0.44 * sunFactor);
      } else {
        sunRef.current.color.setHex(0xfff8ee);
      }
    }

    if (bounceRef.current) {
      if (activeCfg.nearBody) {
        const parent = BODY_BY_ID.get(activeCfg.nearBody)!;
        if (parent.orbit.kind === "helio") helioPosition(parent.orbit, days, _parentHelio, st.trueScale);
        _parentDir.copy(_parentHelio).sub(_helioPos);
        if (_parentDir.lengthSq() > 1e-14) _parentDir.normalize();
        else _parentDir.set(0, -1, 0);
        bounceRef.current.position.copy(_parentDir).multiplyScalar(100);
        bounceRef.current.color.setHex(
          activeCfg.nearBody === "earth" ? 0x66b0ff : activeCfg.nearBody === "jupiter" ? 0xd8a878 : 0xe5cf9b,
        );
        bounceRef.current.intensity = 0.5 + 0.85 * sunFactor;
      } else {
        bounceRef.current.intensity = 0.2;
      }
    }

    if (rimRef.current) {
      rimRef.current.position.copy(camera.position).addScaledVector(camera.up, 6).normalize().multiplyScalar(100);
      rimRef.current.intensity = st.focus === "jwst" ? 2.15 : activeCfg.kind === "escape" ? 1.45 : 0.9;
    }
  }, -18);

  return (
    <>
      <directionalLight ref={sunRef} intensity={3.8} color="#fff8ee" />
      <directionalLight ref={bounceRef} intensity={0.95} color="#66b0ff" />
      <directionalLight ref={rimRef} intensity={1.1} color="#ffe9c4" />
    </>
  );
}

function ProbeUnit({
  nearEarth,
  probe,
  kit,
  envMap,
}: {
  nearEarth: boolean;
  probe: ProbeData;
  kit: MatKit;
  envMap: THREE.Texture;
}) {
  const outer = useRef<THREE.Group>(null!);
  const inner = useRef<THREE.Group>(null!);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const showLabels = useStore((s) => s.showLabels);
  const photonActive = usePhoton((s) => s.active);
  const recentBodyId = usePhoton((s) => s.recentBodyId);
  const viewMode = useStore((s) => s.viewMode);
  const focus = useStore((s) => s.focus);
  const hovered = useStore((s) => s.hovered);
  const planetScale = useStore((s) => s.planetScale);
  const trueScale = useStore((s) => s.trueScale);
  const camera = useThree((s) => s.camera);

  const cfg = SPACECRAFT_CFG[probe.id];
  const [nearParent, setNearParent] = useState(false);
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
        alignedProbePosition(probe.id, out) ? out : probeHelioPosition(probe.id, clock.days, useStore.getState().trueScale, useStore.getState().planetScale, out),
      getPosition: (out) => {
        if (!alignedProbePosition(probe.id, out)) probeHelioPosition(probe.id, clock.days, useStore.getState().trueScale, useStore.getState().planetScale, out);
        return out.sub(sceneOrigin);
      },
      data: null,
    });
    if (outer.current) {
      const st = useStore.getState();
      if (!alignedProbePosition(probe.id, _helioPos)) probeHelioPosition(probe.id, clock.days, st.trueScale, st.planetScale, _helioPos);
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

    if (!alignedProbePosition(probe.id, _helioPos)) probeHelioPosition(probe.id, days, st.trueScale, st.planetScale, _helioPos);
    outer.current.position.copy(_helioPos).sub(sceneOrigin);
    inner.current.scale.setScalar(modelScale);

    computeSpacecraftQuaternion(probe.id, days, _helioPos, _quat);
    inner.current.quaternion.copy(_quat);

    const d = outer.current.getWorldPosition(_worldTmp).distanceTo(camera.position);
    const angularSize = r / Math.max(d, 1e-6);
    const wantDetail =
      st.focus === probe.id ||
      st.hovered === probe.id ||
      (detailRef.current ? angularSize > 0.0018 : angularSize > 0.0028);
    if (wantDetail !== detailRef.current) {
      detailRef.current = wantDetail;
      setShowHighDetail(wantDetail);
    }

    if (probe.category !== "telescope" && cfg.nearBody) {
      const enterD = st.trueScale ? 45 : 130;
      const exitD = st.trueScale ? 70 : 195;
      const want = nearRef.current ? d < exitD : d < enterD;
      if (want !== nearRef.current) {
        nearRef.current = want;
        setNearParent(want);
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
  const focusCfg = focus ? SPACECRAFT_CFG[focus as ProbeId] : undefined;
  const sameParentFocused =
    Boolean(cfg.nearBody) &&
    (focus === cfg.nearBody ||
      (cfg.nearBody === "earth" && focus === "moon") ||
      focusCfg?.nearBody === cfg.nearBody);

  // The ISS and telescope group includes SOHO and the L2 observatories.
  // Neither hover nor a selected destination should reveal them mid-flight.
  const labelWanted = probe.category === "telescope"
    ? nearEarth
    : !cfg.nearBody || isHovered || nearParent || sameParentFocused;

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

      {viewMode === "orbit" && showLabels && (photonActive ? probe.id === "voyager" && recentBodyId === "outer" : !isFocused && labelWanted) ? (
        <Html center zIndexRange={[6, 0]} style={{ pointerEvents: "none" }} position={[0, radius * 1.45, 0]}>
          <button
            type="button"
            onClick={() => setFocus(probe.id)}
            onMouseEnter={() => setHovered(probe.id)}
            onMouseLeave={() => setHovered(null)}
            className="pointer-events-auto group flex -translate-y-5 flex-col items-center gap-1"
          >
            <span
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-none border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] backdrop-blur-sm transition ${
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

// Distances in rendered Earth radii work in both scale modes. Separate
// thresholds prevent flickering as the orbit camera settles near the cutoff.
export function nearEarthForLabels(distance: number, radius: number, visible: boolean) {
  return radius > 0 && distance < radius * (visible ? 15 : 12);
}

export function ProbesInScene() {
  const [nearEarth, setNearEarth] = useState(false);
  const earthPosition = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const earth = registry.get("earth");
    const near = !!earth && nearEarthForLabels(
      camera.position.distanceTo(earth.getPosition(earthPosition)),
      earth.getRadius(),
      nearEarth,
    );
    if (near !== nearEarth) setNearEarth(near);
  });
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
        <ProbeUnit nearEarth={nearEarth} key={p.id} probe={p} kit={kit} envMap={envMap} />
      ))}
    </>
  );
}
