import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import type { BodyData } from "@/data/bodies";
import {
  bodyRadiusUnits,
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
  SATURN_ATMO_FRAG,
  SATURN_ATMO_VERT,
  SATURN_FRAG,
  SATURN_RING_FRAG,
  SATURN_RING_VERT,
  SATURN_VERT,
} from "@/shaders/saturn";
import { Body } from "../Body";
import { createRingGeometry, prepTexture } from "../shared";
import { InteriorCutaway } from "../InteriorCutaway";

const _sunScene = new THREE.Vector3();
const _saturnWorld = new THREE.Vector3();
const _sunLocal = new THREE.Vector3();
const _ringInv = new THREE.Matrix4();
const _tiltQuatInv = new THREE.Quaternion();
const _tiltEuler = new THREE.Euler();
const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;
/** Exact NASA Saturn polar flattening: R_pol / R_eq = 54,364 / 60,268 ≈ 0.9020 */
const SATURN_OBLATENESS = 0.902;

function SaturnMoonOrbitLine({ moon, parent, visible }: { moon: BodyData; parent: BodyData; visible: boolean }) {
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
 * SATURN HYPER-REAL RENDERER
 * - True oblate spheroid (9.8% polar flattening from 10.66 h rotation)
 * - Unwrapped continuous UVs with fast equatorial jet & subtle north polar hexagon
 * - Accurate translucent ring shadow projected onto Saturn's cloud tops
 * - Smooth BackSide golden horizon-hugging atmospheric halo
 * - High-detail icy rings with fine ringlet shimmer, oblate planet shadow & phase scattering
 */
export function SaturnHyperBody({ data }: Props) {
  const gl = useThree((s) => s.gl);
  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  const groupRef = useRef<THREE.Group>(null!);
  const oblateRef = useRef<THREE.Group>(null!);
  const ringScaleRef = useRef<THREE.Group>(null!);
  const spinRef = useRef<THREE.Mesh>(null!);
  const ringMeshRef = useRef<THREE.Mesh>(null!);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const focus = useStore((s) => s.focus);
  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const photonActive = usePhoton((s) => s.active);
  const recentBodyId = usePhoton((s) => s.recentBodyId);
  const viewMode = useStore((s) => s.viewMode);
  const [hoveredLocal, setHoveredLocal] = useState(false);

  const ringSpec = data.ring;
  const ringInner = ringSpec?.inner ?? 1.24;
  const ringOuter = ringSpec?.outer ?? 2.32;

  const maps = useMaps("saturn", ringSpec?.map ? [data.map, ringSpec.map] : [data.map]);
  const colorMap = useMemo(() => {
    const t = prepTexture(maps[0], true, maxAniso);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }, [maps, maxAniso]);

  const ringMap = useMemo(() => {
    const raw = maps[1];
    if (!raw) return null;
    const t = prepTexture(raw, true, maxAniso);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }, [maps, maxAniso]);

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 128, 96), []);
  const ringGeo = useMemo(() => createRingGeometry(ringInner, ringOuter, 256), [ringInner, ringOuter]);

  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SATURN_VERT,
        fragmentShader: SATURN_FRAG,
        uniforms: {
          uMap: { value: colorMap },
          uRingMap: { value: ringMap ?? colorMap },
          uSunPos: { value: new THREE.Vector3(0, 0, 0) },
          uSunLocal: { value: new THREE.Vector3(100, 0, 0) },
          uTime: { value: 0 },
          uOblateness: { value: SATURN_OBLATENESS },
          uRingInner: { value: ringInner },
          uRingOuter: { value: ringOuter },
          uCutaway: { value: 0 },
        },
      }),
    [colorMap, ringMap, ringInner, ringOuter],
  );

  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SATURN_ATMO_VERT,
        fragmentShader: SATURN_ATMO_FRAG,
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

  const ringMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SATURN_RING_VERT,
        fragmentShader: SATURN_RING_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uRingMap: { value: ringMap ?? colorMap },
          uSunPos: { value: new THREE.Vector3(0, 0, 0) },
          uOblateness: { value: SATURN_OBLATENESS },
          uRingMatrixInv: { value: new THREE.Matrix4() },
        },
      }),
    [ringMap, colorMap],
  );

  useEffect(
    () => () => {
      sphereGeo.dispose();
      ringGeo.dispose();
      surfaceMat.dispose();
      atmoMat.dispose();
      ringMat.dispose();
    },
    [sphereGeo, ringGeo, surfaceMat, atmoMat, ringMat],
  );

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
      oblateRef.current.scale.set(initialRadius, initialRadius * SATURN_OBLATENESS, initialRadius);
      ringScaleRef.current.scale.setScalar(initialRadius);
    }
    return () => {
      registry.delete(d.id);
    };
  }, [data]);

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
    oblateRef.current.scale.set(r, r * SATURN_OBLATENESS, r);
    ringScaleRef.current.scale.setScalar(r);

    const spin = spinAngle(data.rotationHours, days, data.spinOffsetDeg) % TWO_PI;
    spinRef.current.rotation.y = spin;

    _sunScene.copy(sceneOrigin).negate();
    g.getWorldPosition(_saturnWorld);

    // Sun position in Saturn's tilted non-oblate equatorial frame (in units of R_eq)
    _tiltEuler.set(0, 0, data.tilt * DEG);
    _tiltQuatInv.setFromEuler(_tiltEuler).invert();
    _sunLocal.copy(_sunScene).sub(_saturnWorld).applyQuaternion(_tiltQuatInv).divideScalar(Math.max(r, 1e-5));

    surfaceMat.uniforms.uSunPos.value.copy(_sunScene);
    surfaceMat.uniforms.uSunLocal.value.copy(_sunLocal);
    surfaceMat.uniforms.uTime.value = state.clock.elapsedTime;

    atmoMat.uniforms.uSunPos.value.copy(_sunScene);
    atmoMat.uniforms.uWorldCenter.value.copy(_saturnWorld);

    if (ringMeshRef.current) {
      ringMeshRef.current.updateMatrixWorld();
      _ringInv.copy(ringMeshRef.current.matrixWorld).invert();
      ringMat.uniforms.uSunPos.value.copy(_sunScene);
      ringMat.uniforms.uRingMatrixInv.value.copy(_ringInv);
    }
  }, -20);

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
        <group ref={oblateRef}>
          <mesh
            ref={spinRef}
            geometry={sphereGeo}
            material={surfaceMat}
            onClick={onClick}
            onPointerOver={onOver}
            onPointerOut={onOut}
          >
            <InteriorCutaway
              bodyId="saturn"
              groupRef={groupRef}
              spinRef={spinRef}
              getRadius={() => bodyRadiusUnits(data, useStore.getState().trueScale, useStore.getState().planetScale)}
              surfaceMap={colorMap}
              surfaceMat={surfaceMat}
            />
          </mesh>
          <mesh geometry={sphereGeo} material={atmoMat} scale={1.042} renderOrder={2} />
        </group>

        {/* Rings sit in the true non-oblate equatorial plane (units of R_eq) */}
        <group ref={ringScaleRef}>
          <mesh ref={ringMeshRef} geometry={ringGeo} material={ringMat} renderOrder={3} />
        </group>
      </group>

      {/* Moons & moon orbit rings */}
      <group rotation={[0, 0, moonTilt]}>
        {moons.map((m) => (
          <group key={m.id}>
            <SaturnMoonOrbitLine moon={m} parent={data} visible={showMoonOrbits} />
            <Body data={m} parent={data} />
          </group>
        ))}
      </group>

      {labelVisible && (
        <Html position={[0, data.radius * 1.45, 0]} center style={{ pointerEvents: "none" }}>
          <div
            className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.2em]"
            style={{
              color: focus === data.id || hoveredLocal ? "#ffe9be" : data.color,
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
