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
  JUPITER_ATMO_FRAG,
  JUPITER_ATMO_VERT,
  JUPITER_FRAG,
  JUPITER_VERT,
} from "@/shaders/jupiter";
import { Body } from "../Body";
import { prepTexture } from "../shared";

const _sunScene = new THREE.Vector3();
const _jupWorld = new THREE.Vector3();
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
  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  const groupRef = useRef<THREE.Group>(null!);
  const tiltRef = useRef<THREE.Group>(null!);
  const spinRef = useRef<THREE.Mesh>(null!);
  const atmoRef = useRef<THREE.Mesh>(null!);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const focus = useStore((s) => s.focus);
  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const photonActive = usePhoton((s) => s.active);
  const recentBodyId = usePhoton((s) => s.recentBodyId);
  const viewMode = useStore((s) => s.viewMode);
  const [hoveredLocal, setHoveredLocal] = useState(false);

  const rawMap = useMaps("jupiter", [data.map])[0];
  const colorMap = useMemo(() => {
    const t = prepTexture(rawMap, true, maxAniso);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }, [rawMap, maxAniso]);

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 128, 96), []);

  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: JUPITER_VERT,
        fragmentShader: JUPITER_FRAG,
        uniforms: {
          uMap: { value: colorMap },
          uSunPos: { value: new THREE.Vector3(0, 0, 0) },
          uTime: { value: 0 },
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
      surfaceMat.dispose();
      atmoMat.dispose();
    },
    [sphereGeo, surfaceMat, atmoMat],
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
        <group ref={tiltRef}>
          <mesh
            ref={spinRef}
            geometry={sphereGeo}
            material={surfaceMat}
            onClick={onClick}
            onPointerOver={onOver}
            onPointerOut={onOut}
          />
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
