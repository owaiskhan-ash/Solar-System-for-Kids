import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import type { BodyData } from "@/data/bodies";
import { EARTH_LANDMARKS, EARTH_LAYER_INDEX, earthLatLonToLocal } from "@/data/earth";
import { EARTH_INTERIOR_LAYERS } from "@/data/earthInterior";
import {
  EARTH_CORE_CORONA_FRAG,
  EARTH_CORE_CORONA_VERT,
  EARTH_CUTAWAY_FRAG,
  EARTH_CUTAWAY_VERT,
  EARTH_INNER_CORE_FRAG,
  EARTH_INNER_CORE_VERT,
} from "@/shaders/earthCutaway";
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
  EARTH_ATMO_FRAG,
  EARTH_ATMO_VERT,
  EARTH_AURORA_FRAG,
  EARTH_AURORA_VERT,
  EARTH_CLOUD_FRAG,
  EARTH_CLOUD_VERT,
  EARTH_FRAG,
  EARTH_VERT,
} from "@/shaders/earth";
import { Body } from "../Body";
import { prepTexture, SUN_COLOR } from "../shared";

const _sunScene = new THREE.Vector3();
const _markerWorld = new THREE.Vector3();
const _earthWorld = new THREE.Vector3();
const _flyDir = new THREE.Vector3();
const _fromPos = new THREE.Vector3();
const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;

const EARTH_GEO_SEGMENTS = {
  ultra: [384, 256],
  high: [288, 192],
  balanced: [192, 128],
} as const;

const ATMO_SHELL_R = 1.048;

function EarthMoonOrbitLine({ moon, parent, visible }: { moon: BodyData; parent: BodyData; visible: boolean }) {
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
 * EARTH 4K HYPER-REAL RENDERER
 * Replaces BodyGeneric for id === "earth" with:
 * - High-density 384×256 topographically displaced sphere
 * - Bicubic 4K Blue Marble + 4K bathymetry/water/ice + 4K RGBA normal/elevation + 4K Black Marble
 * - Zoom-adaptive 3D spherical micro-detail (ZERO pixelation down to LEO)
 * - Self-shadowed 4K cloud deck with 3D procedural wisps
 * - Ray-marched Rayleigh + Mie + Ozone physical atmosphere shell (BackSide safe at close zoom)
 * - Animated thermospheric Aurora Borealis & Australis ovals
 * - Curated geographic landmarks + orbital fly-to
 */
export function EarthHyperBody({ data }: Props) {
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
  const earthLabels = useStore((s) => s.earthLabels);
  const earthGoto = useStore((s) => s.earthGoto);
  const earthCutaway = useStore((s) => s.earthCutaway);
  const earthCutawayLayer = useStore((s) => s.earthCutawayLayer);
  const setEarthCutawayLayer = useStore((s) => s.setEarthCutawayLayer);
  const cutawayProgRef = useRef(0);
  const cutGroupRef = useRef<THREE.Group>(null!);
  const cutZYRef = useRef<THREE.Mesh>(null!);
  const innerCoreRef = useRef<THREE.Mesh>(null!);
  const [near] = useState(false);

  /* ---------- 4K texture suite ---------- */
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
  const loaded = useMaps(data.id, texList.map((t) => t.url));
  const tex = useMemo(() => {
    const o: Record<string, THREE.Texture> = {};
    texList.forEach((t, i) => {
      o[t.key] = prepTexture(loaded[i], t.srgb, maxAniso);
    });
    return o;
  }, [loaded, texList, maxAniso]);

  /* ---------- high-density geometries ---------- */
  const geoKey = EARTH_GEO_SEGMENTS[quality].join("x");
  const surfaceGeo = useMemo(() => {
    const [w, h] = EARTH_GEO_SEGMENTS[quality];
    return new THREE.SphereGeometry(1, w, h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoKey]);

  const shellGeo = useMemo(() => new THREE.SphereGeometry(1, 192, 128), []);
  const cutFaceGeo = useMemo(() => new THREE.RingGeometry(0.189, 1.002, 128, 1, 0, Math.PI / 2), []);
  const innerCoreGeo = useMemo(() => new THREE.SphereGeometry(0.192, 64, 48), []);
  const coreCoronaGeo = useMemo(() => new THREE.SphereGeometry(0.244, 36, 28), []);

  const cutMatXY = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: EARTH_CUTAWAY_VERT,
        fragmentShader: EARTH_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 0 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
          sunPos: { value: new THREE.Vector3() },
          map: { value: tex.map },
          specMap: { value: tex.spec },
        },
      }),
    [tex],
  );
  const cutMatZY = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: EARTH_CUTAWAY_VERT,
        fragmentShader: EARTH_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 1 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
          sunPos: { value: new THREE.Vector3() },
          map: { value: tex.map },
          specMap: { value: tex.spec },
        },
      }),
    [tex],
  );
  const cutMatXZ = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: EARTH_CUTAWAY_VERT,
        fragmentShader: EARTH_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 2 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
          sunPos: { value: new THREE.Vector3() },
          map: { value: tex.map },
          specMap: { value: tex.spec },
        },
      }),
    [tex],
  );
  const innerCoreMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: EARTH_INNER_CORE_VERT,
        fragmentShader: EARTH_INNER_CORE_FRAG,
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
        vertexShader: EARTH_CORE_CORONA_VERT,
        fragmentShader: EARTH_CORE_CORONA_FRAG,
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
        vertexShader: EARTH_VERT,
        fragmentShader: EARTH_FRAG,
        uniforms: {
          map: { value: tex.map },
          nightMap: { value: tex.night },
          specMap: { value: tex.spec },
          normalMap: { value: tex.normal },
          cloudMap: { value: tex.clouds },
          sunPos: { value: new THREE.Vector3() },
          sunColor: { value: SUN_COLOR },
          planetCenter: { value: new THREE.Vector3() },
          planetRadius: { value: data.radius },
          uRelief: { value: 0.0055 },
          cloudShift: { value: 0 },
          cloudOpacity: { value: 1.0 },
          normalScale: { value: 1.15 },
          nightIntensity: { value: 1.15 },
          atmoIntensity: { value: 1.0 },
          ambient: { value: 0.018 },
          time: { value: 0 },
          uLayer: { value: 0 },
          uCompare: { value: 0 },
          uResolution: { value: new THREE.Vector2(1280, 720) },
          uCutaway: { value: 0 },
        },
      }),
    [tex],
  );

  const cloudMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: EARTH_CLOUD_VERT,
        fragmentShader: EARTH_CLOUD_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          cloudMap: { value: tex.clouds },
          sunPos: { value: new THREE.Vector3() },
          sunColor: { value: SUN_COLOR },
          planetCenter: { value: new THREE.Vector3() },
          planetRadius: { value: data.radius },
          cloudOpacity: { value: 1.0 },
          ambient: { value: 0.018 },
          time: { value: 0 },
          uLayer: { value: 0 },
          uCutaway: { value: 0 },
        },
      }),
    [tex],
  );

  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: EARTH_ATMO_VERT,
        fragmentShader: EARTH_ATMO_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide, // BackSide allows close LEO zoom without near-plane shell pop
        blending: THREE.AdditiveBlending,
        uniforms: {
          sunPos: { value: new THREE.Vector3() },
          planetCenter: { value: new THREE.Vector3() },
          planetRadius: { value: data.radius },
          shellR: { value: ATMO_SHELL_R },
          intensity: { value: 1.0 },
          uLayer: { value: 0 },
        },
      }),
    [data.radius],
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
          sunPos: { value: new THREE.Vector3() },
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
      surfaceGeo.dispose();
      shellGeo.dispose();
      surfaceMat.dispose();
      cloudMat.dispose();
      atmoMat.dispose();
      auroraMat.dispose();
      cutFaceGeo.dispose();
      innerCoreGeo.dispose();
      coreCoronaGeo.dispose();
      cutMatXY.dispose();
      cutMatZY.dispose();
      cutMatXZ.dispose();
      innerCoreMat.dispose();
      coreCoronaMat.dispose();
    },
    [surfaceGeo, shellGeo, surfaceMat, cloudMat, atmoMat, auroraMat, cutFaceGeo, innerCoreGeo, coreCoronaGeo, cutMatXY, cutMatZY, cutMatXZ, innerCoreMat, coreCoronaMat],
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
  const flyToLandmark = (lat: number, lon: number, zoomR = 1.6) => {
    const spin = spinRef.current;
    if (!spin) return;
    const st = useStore.getState();
    if (st.focus !== "earth") st.setFocus("earth");
    spin.updateWorldMatrix(true, false);
    const [lx, ly, lz] = earthLatLonToLocal(lat, lon, 1.0);
    _markerWorld.set(lx, ly, lz).applyMatrix4(spin.matrixWorld);
    groupRef.current.getWorldPosition(_earthWorld);
    _flyDir.copy(_markerWorld).sub(_earthWorld);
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
    if (earthGoto) flyToLandmark(earthGoto.lat, earthGoto.lon, earthGoto.zoomR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [earthGoto?.nonce]);

  // Smoothly frame the front-upper-right 3D cutaway wedge whenever "Slice Inside" is enabled
  useEffect(() => {
    if (!earthCutaway || focus !== "earth" || viewMode !== "orbit") return;
    const spin = spinRef.current;
    if (!spin || !groupRef.current) return;
    spin.updateWorldMatrix(true, false);
    _markerWorld.set(0.66, 0.42, 0.62).normalize().applyMatrix4(spin.matrixWorld);
    groupRef.current.getWorldPosition(_earthWorld);
    _flyDir.copy(_markerWorld).sub(_earthWorld);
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
  }, [earthCutaway]);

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
    if (auroraRef.current) auroraRef.current.rotation.y = spin;

    const wantCut = st.earthCutaway && st.focus === "earth" && st.viewMode === "orbit" ? 1 : 0;
    cutawayProgRef.current += (wantCut - cutawayProgRef.current) * 0.12;
    if (Math.abs(wantCut - cutawayProgRef.current) < 0.002) cutawayProgRef.current = wantCut;
    const cutP = cutawayProgRef.current;

    const delta = (data.clouds?.speed ?? 0.25) * days + t * 0.009;
    if (cloudsRef.current) cloudsRef.current.rotation.y = cutP > 0.01 ? spin : (spin + delta) % TWO_PI;
    const shift = cutP > 0.01 ? 0 : (((-delta / TWO_PI) % 1) + 1) % 1;

    _sunScene.copy(sceneOrigin).negate();
    const layerIdx = EARTH_LAYER_INDEX[st.earthLayer];

    const su = surfaceMat.uniforms;
    su.sunPos.value.copy(_sunScene);
    su.cloudShift.value = shift;
    su.cloudOpacity.value = st.earthClouds;
    su.uRelief.value = 0.0055 * st.earthRelief;
    su.normalScale.value = 1.15 * Math.max(st.earthRelief, 0.25);
    su.nightIntensity.value = st.earthNight;
    su.atmoIntensity.value = st.earthAtmo;
    su.time.value = t;
    su.uLayer.value = layerIdx;
    su.uCompare.value = st.earthCompare ? 1 : 0;

    const cu = cloudMat.uniforms;
    cu.sunPos.value.copy(_sunScene);
    cu.cloudOpacity.value = st.earthClouds;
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
    atmoMat.uniforms.intensity.value = st.earthAtmo;
    atmoMat.uniforms.uLayer.value = layerIdx;

    auroraMat.uniforms.sunPos.value.copy(_sunScene);
    auroraMat.uniforms.time.value = t;
    auroraMat.uniforms.uAurora.value = st.earthAurora;
    auroraMat.uniforms.uLayer.value = layerIdx;
    auroraMat.uniforms.uCutaway.value = cutP;
    su.uCutaway.value = cutP;
    cu.uCutaway.value = cutP;
    atmoMat.uniforms.intensity.value = st.earthAtmo * (1 - 0.55 * cutP);

    if (cutGroupRef.current) cutGroupRef.current.visible = cutP > 0.005;
    if (cutP > 0.005) {
      const hl = st.earthCutawayLayer;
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
      innerCoreMat.uniforms.uTime.value = t;
      innerCoreMat.uniforms.uHighlightLayer.value = hl;
      coreCoronaMat.uniforms.uTime.value = t;
      coreCoronaMat.uniforms.uOpacity.value = Math.min(1, cutP * 1.4);
      if (innerCoreRef.current) innerCoreRef.current.rotation.y = t * 0.22;
    }
  }, -20);

  // Landmark flight animation (runs after CameraRig -10)
  useFrame((_, rawDt) => {
    const a = flyAnim.current;
    if (!a || !controls) return;
    const dt = Math.min(rawDt, 0.05);
    a.t += dt;
    const k = easeInOutCubic(Math.min(a.t / a.dur, 1));
    groupRef.current.getWorldPosition(_earthWorld);
    const liveTo = _earthWorld.clone().addScaledVector(a.dir, a.dist);
    camera.position.lerpVectors(a.from, liveTo, k);
    controls.target.copy(_earthWorld);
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
  const showMarkers = viewMode === "orbit" && focus === "earth" && earthLabels;

  return (
    <group ref={groupRef}>
      <group ref={tiltRef} rotation={[0, 0, data.tilt * DEG]} scale={data.radius}>
        {/* 4K Topographically Displaced Earth Surface */}
        <mesh
          ref={spinRef}
          geometry={surfaceGeo}
          material={surfaceMat}
          onClick={onClick}
          onPointerOver={onOver}
          onPointerOut={onOut}
        >
          {/* Interactive 3D geographic landmark pins glued to exact lat/lon */}
          {EARTH_LANDMARKS.map((lm) => {
            const pos = earthLatLonToLocal(lm.lat, lm.lon, 1.016);
            return (
              <mesh
                key={lm.id}
                position={pos}
                visible={showMarkers}
                onClick={(e) => {
                  e.stopPropagation();
                  useStore.getState().gotoEarthLandmark(lm.lat, lm.lon, lm.zoomR);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = "pointer";
                }}
                onPointerOut={() => {
                  document.body.style.cursor = "auto";
                }}
              >
                <sphereGeometry args={[0.0055, 12, 12]} />
                <meshBasicMaterial
                  color={
                    lm.kind === "mountain"
                      ? "#fde68a"
                      : lm.kind === "coast"
                        ? "#2dd4bf"
                        : lm.kind === "polar"
                          ? "#67e8f9"
                          : lm.kind === "city"
                            ? "#fb923c"
                            : "#86efac"
                  }
                  toneMapped={false}
                />
              </mesh>
            );
          })}

          {/* 3D Quarter-Wedge Earth Cutaway (PREM / NASA / USGS exact proportions) */}
          <group ref={cutGroupRef} visible={false}>
            {/* XY Vertical Cut Face (z = 0, spans +X, +Y) */}
            <mesh geometry={cutFaceGeo} material={cutMatXY} />
            {/* Sweeping ZY Vertical Cut Face (rotates smoothly 0 -> -90 deg as wedge opens) */}
            <mesh ref={cutZYRef} geometry={cutFaceGeo} material={cutMatZY} />
            {/* XZ Equatorial Cut Face (y = 0, spans +X, +Z) */}
            <mesh geometry={cutFaceGeo} material={cutMatXZ} rotation={[Math.PI / 2, 0, 0]} />
            {/* Protruding Solid Crystalline Iron-Nickel Inner Core (r = 0.192 R_E = 1,221 km) */}
            <mesh ref={innerCoreRef} geometry={innerCoreGeo} material={innerCoreMat} />
            {/* Volumetric Incandescent Heat Corona Halo around Inner Core */}
            <mesh geometry={coreCoronaGeo} material={coreCoronaMat} renderOrder={2} />
            {/* Interactive 3D layer callouts pinned cleanly along the radial cutaway strata */}
            {earthCutaway && focus === "earth" && viewMode === "orbit"
              ? EARTH_INTERIOR_LAYERS.map((layer) => {
                  const active = earthCutawayLayer === layer.index;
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
                          setEarthCutawayLayer(active ? -1 : layer.index);
                        }}
                        onMouseEnter={() => setEarthCutawayLayer(layer.index)}
                        onMouseLeave={() => setEarthCutawayLayer(-1)}
                        className={`whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.14em] backdrop-blur-md transition ${
                          active
                            ? "border-amber-200/85 bg-black/85 text-white shadow-[0_0_14px_rgba(251,191,36,0.5)]"
                            : "border-white/18 bg-black/50 text-white/82 hover:border-white/45 hover:bg-black/75 hover:text-white"
                        }`}
                      >
                        <span
                          className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle"
                          style={{ background: layer.color, boxShadow: `0 0 6px ${layer.color}` }}
                        />
                        {layer.shortName}
                        {active ? <span className="ml-1.5 text-amber-200/90">{layer.tempC}</span> : null}
                      </button>
                    </Html>
                  );
                })
              : null}
          </group>
        </mesh>

        {/* 4K Volumetric-Feel Self-Shadowed Cloud Deck */}
        <mesh ref={cloudsRef} geometry={shellGeo} material={cloudMat} scale={1.0095} renderOrder={1} />

        {/* Thermospheric Aurora Borealis & Australis Ovals */}
        <mesh ref={auroraRef} geometry={shellGeo} material={auroraMat} scale={1.022} renderOrder={2} />

        {/* Physical Rayleigh + Mie + Ozone Atmospheric Scattering Shell */}
        <mesh geometry={shellGeo} material={atmoMat} scale={ATMO_SHELL_R} renderOrder={3} />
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
        <group rotation={[0, 0, moonPlaneTiltRad(data.tilt, true)]}>
          {showOrbits
            ? data.moons.map((m) => (
                <EarthMoonOrbitLine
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
