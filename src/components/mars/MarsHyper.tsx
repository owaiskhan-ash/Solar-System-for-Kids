import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import type { BodyData } from "@/data/bodies";
import { MARS_LANDMARKS, MARS_LAYER_INDEX, marsLatLonToLocal } from "@/data/mars";
import { MARS_INTERIOR_LAYERS } from "@/data/marsInterior";
import {
  MARS_CORE_CORONA_FRAG,
  MARS_CORE_CORONA_VERT,
  MARS_CORE_FRAG,
  MARS_CORE_VERT,
  MARS_CUTAWAY_FRAG,
  MARS_CUTAWAY_VERT,
} from "@/shaders/marsCutaway";
import {
  bodyRadiusUnits,
  easeInOutCubic,
  helioPosition,
  moonOrbitRadiusUnits,
  moonPath,
  moonPlaneTiltRad,
  sceneOrigin,
  spinAngle,
} from "@/lib/orbit";
import { clock } from "@/lib/clock";
import { alignedBodyPosition, usePhoton } from "@/lib/photon";
import { registry, useStore } from "@/store";
import {
  MARS_ATMO_FRAG,
  MARS_ATMO_VERT,
  MARS_AURORA_FRAG,
  MARS_AURORA_VERT,
  MARS_CLOUD_FRAG,
  MARS_CLOUD_VERT,
  MARS_FRAG,
  MARS_VERT,
} from "@/shaders/mars";
import { Body } from "../Body";
import { prepTexture, SUN_COLOR } from "../shared";

const _sunScene = new THREE.Vector3();
const _markerWorld = new THREE.Vector3();
const _marsWorld = new THREE.Vector3();
const _flyDir = new THREE.Vector3();
const _fromPos = new THREE.Vector3();
const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;

const MARS_GEO_SEGMENTS = {
  ultra: [384, 256],
  high: [288, 192],
  balanced: [192, 128],
} as const;

const RELIEF_BASE = 0.0125; // At 1.0×: Olympus Mons (+21.2 km) = +0.009 R, Hellas (−8.2 km) = −0.0035 R

function MarsMoonOrbitLine({ moon, parent, visible }: { moon: BodyData; parent: BodyData; visible: boolean }) {
  const trueScale = useStore((s) => s.trueScale);
  const planetScale = useStore((s) => s.planetScale);
  const orbitR =
    moon.orbit.kind === "moon" ? moonOrbitRadiusUnits(moon.orbit, parent.radius, trueScale, planetScale) : 1;
  const mOrbit = moon.orbit;
  const points = useMemo(() => (mOrbit.kind === "moon" ? moonPath(mOrbit, orbitR, 180) : []), [mOrbit, orbitR]);
  return (
    <Line
      points={points}
      color={moon.color}
      transparent
      opacity={0.3}
      lineWidth={1}
      visible={visible}
      depthWrite={false}
    />
  );
}

interface Props {
  data: BodyData;
}

/**
 * MARS 4K HYPER-REAL RENDERER
 * Replaces BodyGeneric for id === "mars" with:
 * - High-density 384×256 topographically displaced sphere driven by real NASA MGS MOLA 16-ppd altimetry
 * - Bicubic 4K NASA Viking/MRO global color mosaic + 4K MOLA tangent normals & elevation + 4K ice/basalt/AO map
 * - Zoom-adaptive 3D spherical micro-terrain (volcanic crags, canyon strata, dunes, zero pixelation down to LMO)
 * - Dynamic Martian dust storm engine & high-altitude water-ice/orographic mountain clouds
 * - Ray-marched Martian CO₂ + iron-oxide Mie dust atmosphere with authentic CERULEAN-BLUE SUNSETS
 * - MAVEN / Perseverance (2025) 557.7 nm green oxygen nightside discrete crustal aurora
 * - 12 curated real MOLA landmarks (Olympus Mons, Valles Marineris, Gale, Jezero, Hellas, Poles...) + fly-to
 */
export function MarsHyperBody({ data }: Props) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const viewportDpr = useThree((s) => s.viewport.dpr);
  const controls = useThree((s) => s.controls) as unknown as {
    enabled: boolean;
    target: THREE.Vector3;
    update: () => void;
  } | null;
  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  const groupRef = useRef<THREE.Group>(null!);
  const tiltRef = useRef<THREE.Group>(null!);
  const spinRef = useRef<THREE.Mesh>(null!);
  const cloudsRef = useRef<THREE.Mesh>(null!);
  const auroraRef = useRef<THREE.Mesh>(null!);
  const atmoRef = useRef<THREE.Mesh>(null!);
  const flyAnim = useRef<{ t: number; dur: number; from: THREE.Vector3; dir: THREE.Vector3; dist: number } | null>(null);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const focus = useStore((s) => s.focus);
  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const photonActive = usePhoton((s) => s.active);
  const recentBodyId = usePhoton((s) => s.recentBodyId);
  const viewMode = useStore((s) => s.viewMode);
  const quality = useStore((s) => s.quality);
  const marsLabels = useStore((s) => s.marsLabels);
  const marsRelief = useStore((s) => s.marsRelief);
  const marsGoto = useStore((s) => s.marsGoto);
  const marsCutaway = useStore((s) => s.marsCutaway);
  const marsCutawayLayer = useStore((s) => s.marsCutawayLayer);
  const setMarsCutawayLayer = useStore((s) => s.setMarsCutawayLayer);
  const cutawayProgRef = useRef(0);
  const cutGroupRef = useRef<THREE.Group>(null!);
  const cutZYRef = useRef<THREE.Mesh>(null!);
  const coreRef = useRef<THREE.Mesh>(null!);
  const [near] = useState(false);

  /* ---------- 4K MOLA + Viking/MRO texture suite ---------- */
  const texList = useMemo(
    () => [
      { key: "map", url: data.map, srgb: true },
      { key: "normal", url: data.normalMap!, srgb: false },
      { key: "surface", url: data.specularMap!, srgb: false },
    ],
    [data],
  );
  const loaded = useMaps(data.id, texList.map((t) => t.url));
  const tex = useMemo(() => {
    const o: Record<string, THREE.Texture> = {};
    texList.forEach((t, i) => {
      o[t.key] = prepTexture(loaded[i], t.srgb, maxAniso);
    });
    return o;
  }, [loaded, texList, maxAniso]);

  /* ---------- high-density geometries ---------- */
  const geoKey = MARS_GEO_SEGMENTS[quality].join("x");
  const surfaceGeo = useMemo(() => {
    const [w, h] = MARS_GEO_SEGMENTS[quality];
    return new THREE.SphereGeometry(1, w, h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoKey]);

  const shellGeo = useMemo(() => new THREE.SphereGeometry(1, 192, 128), []);
  const cutFaceGeo = useMemo(() => new THREE.RingGeometry(0.483, 1.002, 128, 1, 0, Math.PI / 2), []);
  const coreGeo = useMemo(() => new THREE.SphereGeometry(0.487, 64, 48), []);
  const coreCoronaGeo = useMemo(() => new THREE.SphereGeometry(0.528, 36, 28), []);

  const cutMatXY = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MARS_CUTAWAY_VERT,
        fragmentShader: MARS_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 0 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
          sunPos: { value: new THREE.Vector3() },
          map: { value: tex.map },
        },
      }),
    [tex],
  );
  const cutMatZY = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MARS_CUTAWAY_VERT,
        fragmentShader: MARS_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 1 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
          sunPos: { value: new THREE.Vector3() },
          map: { value: tex.map },
        },
      }),
    [tex],
  );
  const cutMatXZ = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MARS_CUTAWAY_VERT,
        fragmentShader: MARS_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 2 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
          sunPos: { value: new THREE.Vector3() },
          map: { value: tex.map },
        },
      }),
    [tex],
  );
  const coreMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MARS_CORE_VERT,
        fragmentShader: MARS_CORE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uHighlightLayer: { value: -1 },
        },
      }),
    [],
  );
  const coreCoronaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MARS_CORE_CORONA_VERT,
        fragmentShader: MARS_CORE_CORONA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
        },
      }),
    [],
  );

  /* ---------- materials ---------- */
  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MARS_VERT,
        fragmentShader: MARS_FRAG,
        uniforms: {
          map: { value: tex.map },
          normalMap: { value: tex.normal },
          surfaceMap: { value: tex.surface },
          sunPos: { value: new THREE.Vector3() },
          sunColor: { value: SUN_COLOR },
          planetCenter: { value: new THREE.Vector3() },
          planetRadius: { value: data.radius },
          uRelief: { value: RELIEF_BASE * 1.25 },
          normalScale: { value: 1.25 },
          dustIntensity: { value: 0.3 },
          cloudOpacity: { value: 0.8 },
          atmoIntensity: { value: 1.0 },
          ambient: { value: 0.016 },
          time: { value: 0 },
          uLayer: { value: 0 },
          uCompare: { value: 0 },
          uResolution: { value: new THREE.Vector2(1280, 720) },
          uCutaway: { value: 0 },
        },
      }),
    [tex, data.radius],
  );

  const cloudMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MARS_CLOUD_VERT,
        fragmentShader: MARS_CLOUD_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          sunPos: { value: new THREE.Vector3() },
          sunColor: { value: SUN_COLOR },
          planetCenter: { value: new THREE.Vector3() },
          planetRadius: { value: data.radius },
          cloudOpacity: { value: 0.8 },
          dustIntensity: { value: 0.3 },
          ambient: { value: 0.016 },
          time: { value: 0 },
          uLayer: { value: 0 },
          uCutaway: { value: 0 },
        },
      }),
    [data.radius],
  );

  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MARS_ATMO_VERT,
        fragmentShader: MARS_ATMO_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide, // BackSide allows close LMO zoom without near-plane shell pop
        blending: THREE.AdditiveBlending,
        uniforms: {
          sunPos: { value: new THREE.Vector3() },
          planetCenter: { value: new THREE.Vector3() },
          planetRadius: { value: data.radius },
          shellR: { value: 1.055 },
          intensity: { value: 1.0 },
          dustIntensity: { value: 0.3 },
          uLayer: { value: 0 },
        },
      }),
    [data.radius],
  );

  const auroraMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MARS_AURORA_VERT,
        fragmentShader: MARS_AURORA_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          sunPos: { value: new THREE.Vector3() },
          time: { value: 0 },
          uAurora: { value: 0.45 },
          uLayer: { value: 0 },
          uCutaway: { value: 0 },
        },
      }),
    [],
  );

  useEffect(() => () => surfaceGeo.dispose(), [surfaceGeo]);
  useEffect(
    () => () => {
      shellGeo.dispose();
      cutFaceGeo.dispose();
      coreGeo.dispose();
      coreCoronaGeo.dispose();
      surfaceMat.dispose();
      cloudMat.dispose();
      atmoMat.dispose();
      auroraMat.dispose();
      cutMatXY.dispose();
      cutMatZY.dispose();
      cutMatXZ.dispose();
      coreMat.dispose();
      coreCoronaMat.dispose();
    },
    [shellGeo, cutFaceGeo, coreGeo, coreCoronaGeo, surfaceMat, cloudMat, atmoMat, auroraMat, cutMatXY, cutMatZY, cutMatXZ, coreMat, coreCoronaMat],
  );

  useEffect(() => {
    surfaceMat.uniforms.uResolution.value.set(size.width * viewportDpr, size.height * viewportDpr);
  }, [size, viewportDpr, surfaceMat]);

  /* ---------- registry ---------- */
  useEffect(() => {
    const d = data;
    const initialRadius = bodyRadiusUnits(d, useStore.getState().trueScale, useStore.getState().planetScale);
    registry.set(d.id, {
      object: groupRef.current,
      getRadius: () => bodyRadiusUnits(d, useStore.getState().trueScale, useStore.getState().planetScale),
      getHelioPosition: (out: THREE.Vector3) =>
        d.orbit.kind === "helio"
          ? alignedBodyPosition(d, clock.days, out) ? out : helioPosition(d.orbit, clock.days, out, useStore.getState().trueScale)
          : out.set(0, 0, 0),
      getPosition: (out: THREE.Vector3) => {
        if (d.orbit.kind === "helio" && !alignedBodyPosition(d, clock.days, out)) {
          helioPosition(d.orbit, clock.days, out, useStore.getState().trueScale);
        }
        return out.sub(sceneOrigin);
      },
      data: d,
    });
    if (groupRef.current) {
      if (d.orbit.kind === "helio" && !alignedBodyPosition(d, clock.days, groupRef.current.position)) {
        helioPosition(d.orbit, clock.days, groupRef.current.position, useStore.getState().trueScale);
      }
      tiltRef.current.scale.setScalar(initialRadius);
    }
    return () => {
      registry.delete(d.id);
    };
  }, [data]);

  /* ---------- landmark orbital fly-to ---------- */
  const flyToLandmark = (lat: number, lon: number, zoomR = 1.55) => {
    const spin = spinRef.current;
    if (!spin) return;
    const st = useStore.getState();
    if (st.focus !== "mars") st.setFocus("mars");
    spin.updateWorldMatrix(true, false);
    const [lx, ly, lz] = marsLatLonToLocal(lat, lon, 1.0);
    _markerWorld.set(lx, ly, lz).applyMatrix4(spin.matrixWorld);
    groupRef.current.getWorldPosition(_marsWorld);
    _flyDir.copy(_markerWorld).sub(_marsWorld);
    if (_flyDir.lengthSq() < 1e-12) _flyDir.set(0.3, 0.35, 1);
    _flyDir.normalize();
    const r = bodyRadiusUnits(data, st.trueScale, st.planetScale);
    _fromPos.copy(camera.position);
    flyAnim.current = {
      t: 0,
      dur: 1.75,
      from: _fromPos.clone(),
      dir: _flyDir.clone(),
      dist: r * zoomR,
    };
  };

  useEffect(() => {
    if (marsGoto) flyToLandmark(marsGoto.lat, marsGoto.lon, marsGoto.zoomR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marsGoto?.nonce]);

  useEffect(() => {
    if (!marsCutaway || focus !== "mars" || viewMode !== "orbit") return;
    const spin = spinRef.current;
    if (!spin || !groupRef.current) return;
    spin.updateWorldMatrix(true, false);
    _markerWorld.set(0.66, 0.42, 0.62).normalize().applyMatrix4(spin.matrixWorld);
    groupRef.current.getWorldPosition(_marsWorld);
    _flyDir.copy(_markerWorld).sub(_marsWorld);
    if (_flyDir.lengthSq() < 1e-12) _flyDir.set(0.66, 0.42, 0.62);
    _flyDir.normalize();
    const st = useStore.getState();
    const r = bodyRadiusUnits(data, st.trueScale, st.planetScale);
    _fromPos.copy(camera.position);
    flyAnim.current = {
      t: 0,
      dur: 1.25,
      from: _fromPos.clone(),
      dir: _flyDir.clone(),
      dist: r * 2.38,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marsCutaway]);

  /* ---------- per-frame update (priority -20) ---------- */
  useFrame((state) => {
    const st = useStore.getState();
    const ts = st.trueScale;
    const ps = st.planetScale;
    const days = clock.days;
    const t = state.clock.elapsedTime;
    const g = groupRef.current;

    if (data.orbit.kind === "helio" && !alignedBodyPosition(data, days, g.position)) {
      helioPosition(data.orbit, days, g.position, ts);
    }

    const r = bodyRadiusUnits(data, ts, ps);
    tiltRef.current.scale.setScalar(r);

    const spin = spinAngle(data.rotationHours, days, data.spinOffsetDeg) % TWO_PI;
    spinRef.current.rotation.y = spin;
    if (cloudsRef.current) cloudsRef.current.rotation.y = spin;
    if (auroraRef.current) auroraRef.current.rotation.y = spin;

    // Keep atmospheric shells cleanly above Olympus Mons at any relief slider setting (0..2.5×)
    const cloudScale = 1.011 + 0.0095 * st.marsRelief;
    const auroraScale = cloudScale + 0.012;
    const atmoScale = Math.max(1.052, cloudScale + 0.036);
    if (cloudsRef.current) {
      cloudsRef.current.scale.setScalar(cloudScale);
      cloudsRef.current.visible = st.marsClouds > 0.01 || st.marsDust > 0.35;
    }
    if (auroraRef.current) auroraRef.current.scale.setScalar(auroraScale);
    if (atmoRef.current) atmoRef.current.scale.setScalar(atmoScale);

    _sunScene.copy(sceneOrigin).negate();
    const layerIdx = MARS_LAYER_INDEX[st.marsLayer];

    const su = surfaceMat.uniforms;
    su.sunPos.value.copy(_sunScene);
    su.uRelief.value = RELIEF_BASE * st.marsRelief;
    su.normalScale.value = 1.15 * Math.max(st.marsRelief, 0.25);
    su.dustIntensity.value = st.marsDust;
    su.cloudOpacity.value = st.marsClouds;
    su.atmoIntensity.value = st.marsAtmo;
    su.time.value = t;
    su.uLayer.value = layerIdx;
    su.uCompare.value = st.marsCompare ? 1 : 0;

    const cu = cloudMat.uniforms;
    cu.sunPos.value.copy(_sunScene);
    cu.cloudOpacity.value = st.marsClouds;
    cu.dustIntensity.value = st.marsDust;
    cu.time.value = t;
    cu.uLayer.value = layerIdx;

    g.updateWorldMatrix(true, false);
    g.getWorldPosition(atmoMat.uniforms.planetCenter.value);
    su.planetCenter.value.copy(atmoMat.uniforms.planetCenter.value);
    su.planetRadius.value = r;
    cu.planetCenter.value.copy(atmoMat.uniforms.planetCenter.value);
    cu.planetRadius.value = r;
    atmoMat.uniforms.sunPos.value.copy(_sunScene);
    atmoMat.uniforms.planetRadius.value = r;
    atmoMat.uniforms.shellR.value = atmoScale;
    atmoMat.uniforms.intensity.value = st.marsAtmo;
    atmoMat.uniforms.dustIntensity.value = st.marsDust;
    atmoMat.uniforms.uLayer.value = layerIdx;

    auroraMat.uniforms.sunPos.value.copy(_sunScene);
    auroraMat.uniforms.time.value = t;
    auroraMat.uniforms.uAurora.value = st.marsAurora;
    auroraMat.uniforms.uLayer.value = layerIdx;

    const wantCut = st.marsCutaway && st.focus === "mars" && st.viewMode === "orbit" ? 1 : 0;
    cutawayProgRef.current += (wantCut - cutawayProgRef.current) * 0.12;
    if (Math.abs(wantCut - cutawayProgRef.current) < 0.002) cutawayProgRef.current = wantCut;
    const cutP = cutawayProgRef.current;
    su.uCutaway.value = cutP;
    cu.uCutaway.value = cutP;
    auroraMat.uniforms.uCutaway.value = cutP;
    atmoMat.uniforms.intensity.value = st.marsAtmo * (1 - 0.50 * cutP);

    if (cutGroupRef.current) cutGroupRef.current.visible = cutP > 0.005;
    if (cutP > 0.005) {
      const hl = st.marsCutawayLayer;
      cutMatXY.uniforms.uTime.value = t;
      cutMatXY.uniforms.uCutaway.value = cutP;
      cutMatXY.uniforms.uHighlightLayer.value = hl;
      cutMatXY.uniforms.sunPos.value.copy(_sunScene);
      cutMatZY.uniforms.uTime.value = t;
      cutMatZY.uniforms.uCutaway.value = cutP;
      cutMatZY.uniforms.uHighlightLayer.value = hl;
      cutMatZY.uniforms.sunPos.value.copy(_sunScene);
      cutMatXZ.uniforms.uTime.value = t;
      cutMatXZ.uniforms.uCutaway.value = cutP;
      cutMatXZ.uniforms.uHighlightLayer.value = hl;
      cutMatXZ.uniforms.sunPos.value.copy(_sunScene);
      if (cutZYRef.current) cutZYRef.current.rotation.y = -cutP * (Math.PI / 2);
      coreMat.uniforms.uTime.value = t;
      coreMat.uniforms.uHighlightLayer.value = hl;
      coreCoronaMat.uniforms.uTime.value = t;
      coreCoronaMat.uniforms.uOpacity.value = Math.min(1, cutP * 1.4);
      if (coreRef.current) coreRef.current.rotation.y = t * 0.16;
    }
  }, -20);

  // Landmark flight animation (runs after CameraRig -10)
  useFrame((_, rawDt) => {
    const a = flyAnim.current;
    if (!a || !controls) return;
    const dt = Math.min(rawDt, 0.05);
    a.t += dt;
    const k = easeInOutCubic(Math.min(a.t / a.dur, 1));
    groupRef.current.getWorldPosition(_marsWorld);
    const liveTo = _marsWorld.clone().addScaledVector(a.dir, a.dist);
    camera.position.lerpVectors(a.from, liveTo, k);
    controls.target.copy(_marsWorld);
    controls.update();
    if (a.t >= a.dur) flyAnim.current = null;
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    flyAnim.current = null;
    setFocus(data.id);
  };
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(data.id);
    document.body.style.cursor = "pointer";
  };
  const onOut = () => {
    setHovered(null);
    document.body.style.cursor = "auto";
  };

  const labelVisible = photonActive
    ? viewMode === "orbit" && showLabels && recentBodyId === data.id
    : viewMode === "orbit" && showLabels && focus !== data.id;
  const showMarkers = viewMode === "orbit" && focus === "mars" && marsLabels;

  return (
    <group ref={groupRef}>
      <group ref={tiltRef} rotation={[0, 0, data.tilt * DEG]} scale={data.radius}>
        {/* 4K Real NASA MOLA Topographically Displaced Mars Surface */}
        <mesh
          ref={spinRef}
          geometry={surfaceGeo}
          material={surfaceMat}
          onClick={onClick}
          onPointerOver={onOver}
          onPointerOut={onOut}
        >
          {/* Interactive 3D Martian landmark pins anchored directly to displaced MOLA elevation */}
          {MARS_LANDMARKS.map((lm) => {
            const elevDisp = (lm.elevKm / 29.4) * RELIEF_BASE * marsRelief;
            const pos = marsLatLonToLocal(lm.lat, lm.lon, 1.01 + elevDisp);
            return (
              <mesh
                key={lm.id}
                position={pos}
                visible={showMarkers}
                onClick={(e) => {
                  e.stopPropagation();
                  useStore.getState().gotoMarsLandmark(lm.lat, lm.lon, lm.zoomR);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = "pointer";
                }}
                onPointerOut={() => {
                  document.body.style.cursor = "auto";
                }}
              >
                <sphereGeometry args={[0.0058, 12, 12]} />
                <meshBasicMaterial
                  color={
                    lm.kind === "volcano"
                      ? "#fb7185"
                      : lm.kind === "canyon"
                        ? "#fbbf24"
                        : lm.kind === "basin"
                          ? "#c084fc"
                          : lm.kind === "rover"
                            ? "#34d399"
                            : "#67e8f9"
                  }
                  toneMapped={false}
                />
              </mesh>
            );
          })}

          {/* 3D Quarter-Wedge Mars Interior Cutaway (NASA InSight seismic model) */}
          <group ref={cutGroupRef} visible={false}>
            <mesh geometry={cutFaceGeo} material={cutMatXY} />
            <mesh ref={cutZYRef} geometry={cutFaceGeo} material={cutMatZY} />
            <mesh geometry={cutFaceGeo} material={cutMatXZ} rotation={[Math.PI / 2, 0, 0]} />
            <mesh ref={coreRef} geometry={coreGeo} material={coreMat} />
            <mesh geometry={coreCoronaGeo} material={coreCoronaMat} renderOrder={2} />
            {marsCutaway && focus === "mars" && viewMode === "orbit"
              ? MARS_INTERIOR_LAYERS.map((layer) => {
                  const active = marsCutawayLayer === layer.index;
                  return (
                    <Html
                      key={layer.id}
                      position={layer.pinPos}
                      center
                      distanceFactor={3.9}
                      zIndexRange={[6, 0]}
                      style={{ pointerEvents: "auto" }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMarsCutawayLayer(active ? -1 : layer.index);
                        }}
                        onMouseEnter={() => setMarsCutawayLayer(layer.index)}
                        onMouseLeave={() => setMarsCutawayLayer(-1)}
                        className={`whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.14em] backdrop-blur-md transition ${
                          active
                            ? "border-orange-200/85 bg-black/85 text-white shadow-[0_0_14px_rgba(251,146,60,0.5)]"
                            : "border-white/18 bg-black/50 text-white/82 hover:border-white/45 hover:bg-black/75 hover:text-white"
                        }`}
                      >
                        <span
                          className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle"
                          style={{ background: layer.color, boxShadow: `0 0 6px ${layer.color}` }}
                        />
                        {layer.shortName}
                        {active ? <span className="ml-1.5 text-orange-200/90">{layer.tempC}</span> : null}
                      </button>
                    </Html>
                  );
                })
              : null}
          </group>
        </mesh>

        {/* High-Altitude Water-Ice Cirrus, Orographic Plumes & Dynamic Dust Storms */}
        <mesh ref={cloudsRef} geometry={shellGeo} material={cloudMat} scale={1.023} renderOrder={1} />

        {/* MAVEN / Perseverance (2025) 557.7 nm Southern-Highland Discrete Crustal Aurora */}
        <mesh ref={auroraRef} geometry={shellGeo} material={auroraMat} scale={1.035} renderOrder={2} />

        {/* Physical Martian Dusty CO₂ + Iron-Oxide Mie Atmosphere Shell (Blue Sunsets) */}
        <mesh ref={atmoRef} geometry={shellGeo} material={atmoMat} scale={1.059} renderOrder={3} />
      </group>

      {labelVisible ? (
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <button
            type="button"
            onClick={() => setFocus(data.id)}
            className="pointer-events-auto group flex -translate-y-5 flex-col items-center gap-1"
          >
            <span className="whitespace-nowrap rounded-none border border-white/10 bg-black/40 px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/80 backdrop-blur-sm transition group-hover:border-white/40 group-hover:text-white">
              {data.name}
            </span>
            <span className="h-2 w-px bg-white/30" />
          </button>
        </Html>
      ) : null}

      {data.moons?.length ? (
        <group rotation={[0, 0, moonPlaneTiltRad(data.tilt, false)]}>
          {showOrbits
            ? data.moons.map((m) => (
                <MarsMoonOrbitLine
                  key={`orbit-${m.id}`}
                  moon={m}
                  parent={data}
                  visible={Boolean(near || focus === data.id || (data.moons ?? []).some((mm) => mm.id === focus))}
                />
              ))
            : null}
          {data.moons.map((m) => (
            <Body key={m.id} data={m} parent={data} />
          ))}
        </group>
      ) : null}
    </group>
  );
}
