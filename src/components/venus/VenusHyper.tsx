import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { BodyData } from "@/data/bodies";
import { bodyRadiusUnits, helioPosition, sceneOrigin, spinAngle } from "@/lib/orbit";
import { clock } from "@/lib/clock";
import { alignedBodyPosition, usePhoton } from "@/lib/photon";
import { registry, useStore } from "@/store";
import { VENUS_ATMO_FRAG, VENUS_ATMO_VERT, VENUS_FRAG, VENUS_VERT } from "@/shaders/venus";
import { prepTexture } from "../shared";
import { InteriorCutaway } from "../InteriorCutaway";

const _sunScene = new THREE.Vector3();
const _venusWorld = new THREE.Vector3();
const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;

interface Props {
  data: BodyData;
}

/**
 * VENUS HYPER-REAL RENDERER
 * - Dual-layer super-rotating sulfuric-acid cloud deck (4-day retrograde flow)
 * - Unwrapped continuous UVs (zero mipmap seam) with soft velvety cloud relief
 * - High-albedo golden-cream Mie terminator scattering & cold polar hoods
 * - Subtle nightside volcanic infrared thermal shimmer in deep cloud troughs
 * - Thick golden BackSide horizon-hugging CO₂ atmosphere halo
 */
export function VenusHyperBody({ data }: Props) {
  const gl = useThree((s) => s.gl);
  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  const groupRef = useRef<THREE.Group>(null!);
  const scaleRef = useRef<THREE.Group>(null!);
  const spinRef = useRef<THREE.Mesh>(null!);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const focus = useStore((s) => s.focus);
  const showLabels = useStore((s) => s.showLabels);
  const photonActive = usePhoton((s) => s.active);
  const recentBodyId = usePhoton((s) => s.recentBodyId);
  const viewMode = useStore((s) => s.viewMode);
  const [hoveredLocal, setHoveredLocal] = useState(false);

  const cloudTexPath = data.clouds?.map ?? data.map;
  const maps = useMaps("venus", [cloudTexPath, data.map]);

  const cloudMap = useMemo(() => {
    const t = prepTexture(maps[0], true, maxAniso);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }, [maps, maxAniso]);

  const surfaceMap = useMemo(() => {
    const t = prepTexture(maps[1], true, maxAniso);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }, [maps, maxAniso]);

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 128, 96), []);

  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VENUS_VERT,
        fragmentShader: VENUS_FRAG,
        uniforms: {
          uCloudMap: { value: cloudMap },
          uSurfaceMap: { value: surfaceMap },
          uSunPos: { value: new THREE.Vector3(0, 0, 0) },
          uTime: { value: 0 },
          uCutaway: { value: 0 },
        },
      }),
    [cloudMap, surfaceMap],
  );

  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VENUS_ATMO_VERT,
        fragmentShader: VENUS_ATMO_FRAG,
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
      scaleRef.current.scale.setScalar(initialRadius);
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
    scaleRef.current.scale.setScalar(r);

    const spin = spinAngle(data.rotationHours, days, data.spinOffsetDeg) % TWO_PI;
    spinRef.current.rotation.y = spin;

    _sunScene.copy(sceneOrigin).negate();
    surfaceMat.uniforms.uSunPos.value.copy(_sunScene);
    surfaceMat.uniforms.uTime.value = state.clock.elapsedTime;

    g.getWorldPosition(_venusWorld);
    atmoMat.uniforms.uSunPos.value.copy(_sunScene);
    atmoMat.uniforms.uWorldCenter.value.copy(_venusWorld);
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

  const labelVisible =
    viewMode === "orbit" &&
    (photonActive ? recentBodyId === data.id : showLabels || focus === data.id || hoveredLocal);

  return (
    <group ref={groupRef}>
      <group rotation={[0, 0, data.tilt * DEG]}>
        <group ref={scaleRef}>
          <mesh
            ref={spinRef}
            geometry={sphereGeo}
            material={surfaceMat}
            onClick={onClick}
            onPointerOver={onOver}
            onPointerOut={onOut}
          >
            <InteriorCutaway
              bodyId="venus"
              groupRef={groupRef}
              spinRef={spinRef}
              getRadius={() => bodyRadiusUnits(data, useStore.getState().trueScale, useStore.getState().planetScale)}
              surfaceMap={cloudMap}
              surfaceMat={surfaceMat}
            />
          </mesh>
          <mesh geometry={sphereGeo} material={atmoMat} scale={1.055} renderOrder={2} />
        </group>
      </group>

      {labelVisible && (
        <Html position={[0, data.radius * 1.45, 0]} center style={{ pointerEvents: "none" }}>
          <div
            className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.2em]"
            style={{
              color: focus === data.id || hoveredLocal ? "#fff0c8" : data.color,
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
