import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import type { BodyData } from "@/data/bodies";
import { JUPITER_INTERIOR_LAYERS } from "@/data/jupiterInterior";
import {
  JUPITER_CORE_CORONA_FRAG,
  JUPITER_CORE_CORONA_VERT,
  JUPITER_CORE_FRAG,
  JUPITER_CORE_VERT,
  JUPITER_CUTAWAY_FRAG,
  JUPITER_CUTAWAY_VERT,
} from "@/shaders/jupiterCutaway";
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
  JUPITER_ATMO_FRAG,
  JUPITER_ATMO_VERT,
  JUPITER_FRAG,
  JUPITER_VERT,
} from "@/shaders/jupiter";
import { Body } from "../Body";
import { prepTexture } from "../shared";

const _sunScene = new THREE.Vector3();
const _jupWorld = new THREE.Vector3();
const _markerWorld = new THREE.Vector3();
const _flyDir = new THREE.Vector3();
const _fromPos = new THREE.Vector3();
const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;
/** Exact NASA Jupiter polar flattening: R_pol / R_eq = 66,854 / 71,492 ≈ 0.9351 */
const JUPITER_OBLATENESS = 0.9351;

function JupiterMoonOrbitLine({ moon, parent, visible }: { moon: BodyData; parent: BodyData; visible: boolean }) {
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
      opacity={0.28}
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
 * JUPITER 4K HYPER-REAL RENDERER
 * Replaces generic Body rendering for id === "jupiter" with:
 * - True oblate spheroid geometry (6.49% polar flattening from 9.925 h rotation)
 * - 4K NASA/Cassini/Juno cloud mosaic with differential zonal jet shear & eddy turbulence
 * - Stratified ammonia/hydrosulfide relief normal lighting
 * - Minnaert limb darkening, warm amber terminator, Juno blue-violet polar haze & auroral ovals
 * - Outer Rayleigh/ammonia atmospheric scattering halo
 */
export function JupiterHyperBody({ data }: Props) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as {
    enabled: boolean;
    target: THREE.Vector3;
    update: () => void;
  } | null;
  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  const groupRef = useRef<THREE.Group>(null!);
  const tiltRef = useRef<THREE.Group>(null!);
  const spinRef = useRef<THREE.Mesh>(null!);
  const atmoRef = useRef<THREE.Mesh>(null!);
  const cutawayProgRef = useRef(0);
  const cutGroupRef = useRef<THREE.Group>(null!);
  const cutZYRef = useRef<THREE.Mesh>(null!);
  const coreRef = useRef<THREE.Mesh>(null!);
  const flyAnim = useRef<{ t: number; dur: number; from: THREE.Vector3; dir: THREE.Vector3; dist: number } | null>(null);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const focus = useStore((s) => s.focus);
  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const photonActive = usePhoton((s) => s.active);
  const recentBodyId = usePhoton((s) => s.recentBodyId);
  const viewMode = useStore((s) => s.viewMode);
  const jupiterCutaway = useStore((s) => s.jupiterCutaway);
  const jupiterCutawayLayer = useStore((s) => s.jupiterCutawayLayer);
  const setJupiterCutawayLayer = useStore((s) => s.setJupiterCutawayLayer);
  const [hoveredLocal, setHoveredLocal] = useState(false);

  const rawMap = useMaps("jupiter", [data.map])[0];
  const colorMap = useMemo(() => {
    const t = prepTexture(rawMap, true, maxAniso);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }, [rawMap, maxAniso]);

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 128, 96), []);
  const cutFaceGeo = useMemo(() => new THREE.RingGeometry(0.236, 1.002, 128, 1, 0, Math.PI / 2), []);
  const coreGeo = useMemo(() => new THREE.SphereGeometry(0.240, 64, 48), []);
  const coreCoronaGeo = useMemo(() => new THREE.SphereGeometry(0.296, 36, 28), []);

  const cutMatXY = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: JUPITER_CUTAWAY_VERT,
        fragmentShader: JUPITER_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 0 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
          uSunPos: { value: new THREE.Vector3() },
          uMap: { value: colorMap },
        },
      }),
    [colorMap],
  );
  const cutMatZY = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: JUPITER_CUTAWAY_VERT,
        fragmentShader: JUPITER_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 1 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
          uSunPos: { value: new THREE.Vector3() },
          uMap: { value: colorMap },
        },
      }),
    [colorMap],
  );
  const cutMatXZ = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: JUPITER_CUTAWAY_VERT,
        fragmentShader: JUPITER_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 2 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
          uSunPos: { value: new THREE.Vector3() },
          uMap: { value: colorMap },
        },
      }),
    [colorMap],
  );
  const coreMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: JUPITER_CORE_VERT,
        fragmentShader: JUPITER_CORE_FRAG,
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
        vertexShader: JUPITER_CORE_CORONA_VERT,
        fragmentShader: JUPITER_CORE_CORONA_FRAG,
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

  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: JUPITER_VERT,
        fragmentShader: JUPITER_FRAG,
        uniforms: {
          uMap: { value: colorMap },
          uSunPos: { value: new THREE.Vector3(0, 0, 0) },
          uTime: { value: 0 },
          uCutaway: { value: 0 },
        },
      }),
    [colorMap],
  );

  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: JUPITER_ATMO_VERT,
        fragmentShader: JUPITER_ATMO_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        uniforms: {
          uSunPos: { value: new THREE.Vector3(0, 0, 0) },
          uWorldCenter: { value: new THREE.Vector3(0, 0, 0) },
        },
      }),
    [],
  );

  useEffect(
    () => () => {
      sphereGeo.dispose();
      cutFaceGeo.dispose();
      coreGeo.dispose();
      coreCoronaGeo.dispose();
      surfaceMat.dispose();
      atmoMat.dispose();
      cutMatXY.dispose();
      cutMatZY.dispose();
      cutMatXZ.dispose();
      coreMat.dispose();
      coreCoronaMat.dispose();
    },
    [sphereGeo, cutFaceGeo, coreGeo, coreCoronaGeo, surfaceMat, atmoMat, cutMatXY, cutMatZY, cutMatXZ, coreMat, coreCoronaMat],
  );

  /* ---------- registry ---------- */
  useEffect(() => {
    const d = data;
    const initialRadius = bodyRadiusUnits(d, useStore.getState().trueScale, useStore.getState().planetScale);
    registry.set(d.id, {
      object: groupRef.current,
      getRadius: () => bodyRadiusUnits(d, useStore.getState().trueScale, useStore.getState().planetScale),
      getHelioPosition: (out: THREE.Vector3) =>
        d.orbit.kind === "helio"
          ? alignedBodyPosition(d, clock.days, out)
            ? out
            : helioPosition(d.orbit, clock.days, out, useStore.getState().trueScale)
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
      tiltRef.current.scale.set(initialRadius, initialRadius * JUPITER_OBLATENESS, initialRadius);
    }
    return () => {
      registry.delete(d.id);
    };
  }, [data]);

  useEffect(() => {
    if (!jupiterCutaway || focus !== "jupiter" || viewMode !== "orbit") return;
    const spin = spinRef.current;
    if (!spin || !groupRef.current) return;
    spin.updateWorldMatrix(true, false);
    _markerWorld.set(0.66, 0.42, 0.62).normalize().applyMatrix4(spin.matrixWorld);
    groupRef.current.getWorldPosition(_jupWorld);
    _flyDir.copy(_markerWorld).sub(_jupWorld);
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
  }, [jupiterCutaway]);

  useFrame((state) => {
    const st = useStore.getState();
    const ts = st.trueScale;
    const ps = st.planetScale;
    const days = clock.days;
    const g = groupRef.current;

    if (data.orbit.kind === "helio" && !alignedBodyPosition(data, days, g.position)) {
      helioPosition(data.orbit, days, g.position, ts);
    }

    const r = bodyRadiusUnits(data, ts, ps);
    tiltRef.current.scale.set(r, r * JUPITER_OBLATENESS, r);

    const spin = spinAngle(data.rotationHours, days, data.spinOffsetDeg) % TWO_PI;
    spinRef.current.rotation.y = spin;

    _sunScene.copy(sceneOrigin).negate();
    surfaceMat.uniforms.uSunPos.value.copy(_sunScene);
    surfaceMat.uniforms.uTime.value = state.clock.elapsedTime;

    g.getWorldPosition(_jupWorld);
    atmoMat.uniforms.uSunPos.value.copy(_sunScene);
    atmoMat.uniforms.uWorldCenter.value.copy(_jupWorld);

    const t = state.clock.elapsedTime;
    const wantCut = st.jupiterCutaway && st.focus === "jupiter" && st.viewMode === "orbit" ? 1 : 0;
    cutawayProgRef.current += (wantCut - cutawayProgRef.current) * 0.12;
    if (Math.abs(wantCut - cutawayProgRef.current) < 0.002) cutawayProgRef.current = wantCut;
    const cutP = cutawayProgRef.current;
    surfaceMat.uniforms.uCutaway.value = cutP;
    if (cutGroupRef.current) cutGroupRef.current.visible = cutP > 0.005;
    if (cutP > 0.005) {
      const hl = st.jupiterCutawayLayer;
      cutMatXY.uniforms.uTime.value = t;
      cutMatXY.uniforms.uCutaway.value = cutP;
      cutMatXY.uniforms.uHighlightLayer.value = hl;
      cutMatXY.uniforms.uSunPos.value.copy(_sunScene);
      cutMatZY.uniforms.uTime.value = t;
      cutMatZY.uniforms.uCutaway.value = cutP;
      cutMatZY.uniforms.uHighlightLayer.value = hl;
      cutMatZY.uniforms.uSunPos.value.copy(_sunScene);
      cutMatXZ.uniforms.uTime.value = t;
      cutMatXZ.uniforms.uCutaway.value = cutP;
      cutMatXZ.uniforms.uHighlightLayer.value = hl;
      cutMatXZ.uniforms.uSunPos.value.copy(_sunScene);
      if (cutZYRef.current) cutZYRef.current.rotation.y = -cutP * (Math.PI / 2);
      coreMat.uniforms.uTime.value = t;
      coreMat.uniforms.uHighlightLayer.value = hl;
      coreCoronaMat.uniforms.uTime.value = t;
      coreCoronaMat.uniforms.uOpacity.value = Math.min(1, cutP * 1.4);
      if (coreRef.current) coreRef.current.rotation.y = t * 0.2;
    }
  }, -20);

  useFrame((_, rawDt) => {
    const a = flyAnim.current;
    if (!a || !controls) return;
    const dt = Math.min(rawDt, 0.05);
    a.t += dt;
    const k = easeInOutCubic(Math.min(a.t / a.dur, 1));
    groupRef.current.getWorldPosition(_jupWorld);
    const liveTo = _jupWorld.clone().addScaledVector(a.dir, a.dist);
    camera.position.lerpVectors(a.from, liveTo, k);
    controls.target.copy(_jupWorld);
    controls.update();
    if (a.t >= a.dur) flyAnim.current = null;
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setFocus(data.id);
  };
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHoveredLocal(true);
    setHovered(data.id);
    document.body.style.cursor = "pointer";
  };
  const onOut = () => {
    setHoveredLocal(false);
    setHovered(null);
    document.body.style.cursor = "auto";
  };

  const moons = data.moons ?? [];
  const moonTilt = moonPlaneTiltRad(data.tilt, false);
  const showMoonOrbits = showOrbits && (focus === data.id || moons.some((m) => m.id === focus));
  const labelVisible =
    viewMode === "orbit" &&
    (photonActive ? recentBodyId === data.id : showLabels || focus === data.id || hoveredLocal);

  return (
    <group ref={groupRef}>
      <group rotation={[0, 0, data.tilt * DEG]}>
        <group ref={tiltRef}>
          <mesh
            ref={spinRef}
            geometry={sphereGeo}
            material={surfaceMat}
            onClick={(e) => {
              flyAnim.current = null;
              onClick(e);
            }}
            onPointerOver={onOver}
            onPointerOut={onOut}
          >
            {/* 3D Quarter-Wedge Jupiter Interior Cutaway (NASA Juno oblate proportions) */}
            <group ref={cutGroupRef} visible={false}>
              <mesh geometry={cutFaceGeo} material={cutMatXY} />
              <mesh ref={cutZYRef} geometry={cutFaceGeo} material={cutMatZY} />
              <mesh geometry={cutFaceGeo} material={cutMatXZ} rotation={[Math.PI / 2, 0, 0]} />
              <mesh ref={coreRef} geometry={coreGeo} material={coreMat} />
              <mesh geometry={coreCoronaGeo} material={coreCoronaMat} renderOrder={2} />
              {jupiterCutaway && focus === "jupiter" && viewMode === "orbit"
                ? JUPITER_INTERIOR_LAYERS.map((layer) => {
                    const active = jupiterCutawayLayer === layer.index;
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
                            setJupiterCutawayLayer(active ? -1 : layer.index);
                          }}
                          onMouseEnter={() => setJupiterCutawayLayer(layer.index)}
                          onMouseLeave={() => setJupiterCutawayLayer(-1)}
                          className={`whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.14em] backdrop-blur-md transition ${
                            active
                              ? "border-sky-200/85 bg-black/85 text-white shadow-[0_0_14px_rgba(125,211,252,0.5)]"
                              : "border-white/18 bg-black/50 text-white/82 hover:border-white/45 hover:bg-black/75 hover:text-white"
                          }`}
                        >
                          <span
                            className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle"
                            style={{ background: layer.color, boxShadow: `0 0 6px ${layer.color}` }}
                          />
                          {layer.shortName}
                          {active ? <span className="ml-1.5 text-sky-200/90">{layer.tempC}</span> : null}
                        </button>
                      </Html>
                    );
                  })
                : null}
            </group>
          </mesh>
          <mesh ref={atmoRef} geometry={sphereGeo} material={atmoMat} scale={1.045} renderOrder={2} />
        </group>
      </group>

      {/* Moons & moon orbit rings */}
      <group rotation={[0, 0, moonTilt]}>
        {moons.map((m) => (
          <group key={m.id}>
            <JupiterMoonOrbitLine moon={m} parent={data} visible={showMoonOrbits} />
            <Body data={m} parent={data} />
          </group>
        ))}
      </group>

      {labelVisible && (
        <Html position={[0, data.radius * 1.45, 0]} center style={{ pointerEvents: "none" }}>
          <div
            className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.2em]"
            style={{
              color: focus === data.id || hoveredLocal ? "#ffe4c2" : data.color,
              textShadow: "0 1px 6px rgba(0,0,0,0.95)",
            }}
          >
            {data.name}
          </div>
        </Html>
      )}
    </group>
  );
}
