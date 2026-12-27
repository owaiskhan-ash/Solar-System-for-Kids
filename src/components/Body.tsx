import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, Line, useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { BodyData } from "@/data/bodies";
import { helioPath, helioPosition, moonPath, moonPosition, spinAngle } from "@/lib/orbit";
import { clock } from "@/lib/clock";
import { registry, useStore } from "@/store";
import { PLANET_FRAG, PLANET_VERT } from "@/shaders/planet";
import { ATMOSPHERE_FRAG, ATMOSPHERE_VERT } from "@/shaders/atmosphere";
import { RING_FRAG, RING_VERT } from "@/shaders/ring";
import { SPHERE, SPHERE_LOW, SUN_COLOR, createRingGeometry, prepTexture } from "./shared";

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;

interface Props {
  data: BodyData;
  parent?: BodyData; // set for moons
}

export function Body({ data, parent }: Props) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  const groupRef = useRef<THREE.Group>(null!);
  const tiltRef = useRef<THREE.Group>(null!);
  const spinRef = useRef<THREE.Mesh>(null!);
  const cloudsRef = useRef<THREE.Mesh>(null!);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const focus = useStore((s) => s.focus);
  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const planetScale = useStore((s) => s.planetScale);
  const [near, setNear] = useState(false); // camera is close enough to show moon labels

  /* ---------- textures ---------- */
  const texList = useMemo(() => {
    const list: { key: string; url: string; srgb: boolean }[] = [{ key: "map", url: data.map, srgb: true }];
    if (data.nightMap) list.push({ key: "night", url: data.nightMap, srgb: true });
    if (data.normalMap) list.push({ key: "normal", url: data.normalMap, srgb: false });
    if (data.specularMap) list.push({ key: "spec", url: data.specularMap, srgb: false });
    if (data.clouds) list.push({ key: "clouds", url: data.clouds.map, srgb: true });
    if (data.ring?.map) list.push({ key: "ring", url: data.ring.map, srgb: true });
    return list;
  }, [data]);
  const loaded = useTexture(texList.map((t) => t.url));
  const tex = useMemo(() => {
    const o: Record<string, THREE.Texture> = {};
    texList.forEach((t, i) => {
      o[t.key] = prepTexture(loaded[i], t.srgb, maxAniso);
    });
    return o;
  }, [loaded, texList, maxAniso]);

  /* ---------- materials ---------- */
  const atm = data.atmosphere;
  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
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
          hasRing: { value: data.ring?.map ? 1 : 0 },
          isCloudLayer: { value: 0 },
          cloudAlphaMode: { value: 0 },
          cloudOpacity: { value: 1 },
          cloudShift: { value: 0 },
          normalScale: { value: data.normalScale ?? 1 },
          nightIntensity: { value: data.nightIntensity ?? 1 },
          ambient: { value: data.ambient ?? 0.02 },
          atmRim: { value: atm?.rim ?? 0 },
          atmColor: { value: new THREE.Color(...(atm?.color ?? [0.5, 0.5, 0.5])) },
          tint: { value: new THREE.Color(...(data.tint ?? [1, 1, 1])) },
          sunPos: { value: new THREE.Vector3() },
          sunColor: { value: SUN_COLOR },
          ringRadii: { value: new THREE.Vector2(data.ring?.inner ?? 0, data.ring?.outer ?? 0) },
          ringMatrixInv: { value: new THREE.Matrix4() },
          time: { value: 0 },
        },
      }),
    [tex, data, atm],
  );

  const cloudMat = useMemo(() => {
    if (!data.clouds) return null;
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
        ambient: { value: data.ambient ?? 0.02 },
        atmRim: { value: 0 },
        atmColor: { value: new THREE.Color(1, 1, 1) },
        tint: { value: new THREE.Color(...(c.tint ?? [1, 1, 1])) },
        sunPos: { value: new THREE.Vector3() },
        sunColor: { value: SUN_COLOR },
        ringRadii: { value: new THREE.Vector2() },
        ringMatrixInv: { value: new THREE.Matrix4() },
        time: { value: 0 },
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
        sunPos: { value: new THREE.Vector3() },
        planetCenter: { value: new THREE.Vector3() },
        planetRadius: { value: data.radius },
        shellR: { value: 1 + atm.thickness },
        atmColor: { value: new THREE.Color(...atm.color) },
        sunsetColor: { value: new THREE.Color(...atm.sunset) },
        intensity: { value: atm.intensity },
        falloff: { value: atm.falloff },
      },
    });
  }, [atm, data.radius]);

  const ringGeo = useMemo(() => (data.ring ? createRingGeometry(data.ring.inner, data.ring.outer) : null), [data.ring]);
  const ringMat = useMemo(() => {
    if (!data.ring) return null;
    return new THREE.ShaderMaterial({
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        ringMap: { value: tex.ring ?? null },
        hasMap: { value: tex.ring ? 1 : 0 },
        sunPos: { value: new THREE.Vector3() },
        sunColor: { value: SUN_COLOR },
        tint: { value: new THREE.Color(...data.ring.tint) },
        ambient: { value: 0.02 },
        opacity: { value: data.ring.opacity },
        ringRadii: { value: new THREE.Vector2(data.ring.inner, data.ring.outer) },
        ringMatrixInv: { value: new THREE.Matrix4() },
      },
    });
  }, [data.ring, tex]);

  /* ---------- orbit path ---------- */
  const pathPoints = useMemo(() => {
    if (data.orbit.kind === "helio") return helioPath(data.orbit, 512);
    return moonPath(data.orbit, (parent?.radius ?? 1) * planetScale, 160);
  }, [data.orbit, parent, planetScale]);

  /* ---------- registry ---------- */
  useEffect(() => {
    const d = data;
    const p = parent;
    registry.set(d.id, {
      object: groupRef.current,
      getRadius: () => d.radius * useStore.getState().planetScale,
      getPosition: (out: THREE.Vector3) => {
        const days = clock.days;
        if (d.orbit.kind === "helio") return helioPosition(d.orbit, days, out);
        const ps = useStore.getState().planetScale;
        moonPosition(d.orbit, (p?.radius ?? 1) * ps, days, out);
        if (p && p.orbit.kind === "helio") out.add(helioPosition(p.orbit, days, _v));
        return out;
      },
      data: d,
    });
    return () => {
      registry.delete(d.id);
    };
  }, [data, parent]);

  /* ---------- per-frame update ---------- */
  const nearRef = useRef(false);
  useFrame(() => {
    const days = clock.days;
    const ps = useStore.getState().planetScale;
    const g = groupRef.current;
    if (data.orbit.kind === "helio") helioPosition(data.orbit, days, g.position);
    else moonPosition(data.orbit, (parent?.radius ?? 1) * ps, days, g.position);

    const r = data.radius * ps;
    tiltRef.current.scale.setScalar(r);
    const spin = spinAngle(data.rotationHours, days) % TWO_PI;
    spinRef.current.rotation.y = spin;

    if (data.clouds && cloudsRef.current && cloudMat) {
      const delta = data.clouds.speed * days;
      cloudsRef.current.rotation.y = (spin + delta) % TWO_PI;
      const shift = (((-delta / TWO_PI) % 1) + 1) % 1;
      surfaceMat.uniforms.cloudShift.value = shift;
    }

    if (data.ring && ringMat) {
      tiltRef.current.updateWorldMatrix(true, false);
      _m.copy(tiltRef.current.matrixWorld).invert();
      surfaceMat.uniforms.ringMatrixInv.value.copy(_m);
      ringMat.uniforms.ringMatrixInv.value.copy(_m);
    }

    if (atmMat) {
      g.updateWorldMatrix(true, false);
      g.getWorldPosition(atmMat.uniforms.planetCenter.value);
      atmMat.uniforms.planetRadius.value = r;
    }

    if (data.moons?.length) {
      g.getWorldPosition(_v);
      const dist = camera.position.distanceTo(_v);
      const isNear = dist < r * 60;
      if (isNear !== nearRef.current) {
        nearRef.current = isNear;
        setNear(isNear);
      }
    }
  });

  /* ---------- events ---------- */
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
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

  const isMoon = data.kind === "moon";
  const labelVisible = showLabels && focus !== data.id && (!isMoon || near);
  const orbitVisible = showOrbits && (!isMoon || near);
  const sphereGeo = isMoon || data.kind === "dwarf" ? SPHERE_LOW : SPHERE;

  return (
    <group ref={groupRef}>
      <group ref={tiltRef} rotation={[0, 0, data.tilt * DEG]}>
        <mesh
          ref={spinRef}
          geometry={sphereGeo}
          material={surfaceMat}
          onClick={onClick}
          onPointerOver={onOver}
          onPointerOut={onOut}
        />
        {data.clouds && cloudMat && (
          <mesh ref={cloudsRef} geometry={sphereGeo} material={cloudMat} scale={data.clouds.height} renderOrder={1} />
        )}
        {atm && atmMat && <mesh geometry={sphereGeo} material={atmMat} scale={1 + atm.thickness} renderOrder={2} />}
        {data.ring && ringGeo && ringMat && (
          <mesh geometry={ringGeo} material={ringMat} renderOrder={3} onClick={onClick} />
        )}
      </group>

      {orbitVisible && isMoon && (
        <Line points={pathPoints} color={data.color} transparent opacity={0.28} lineWidth={1} />
      )}

      {labelVisible && (
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <button
            type="button"
            onClick={() => setFocus(data.id)}
            className={`pointer-events-auto group flex -translate-y-5 flex-col items-center gap-1 ${isMoon ? "opacity-75" : ""}`}
          >
            <span
              className={`whitespace-nowrap rounded-full border border-white/10 bg-black/40 px-2 py-0.5 font-mono uppercase tracking-[0.2em] text-white/80 backdrop-blur-sm transition group-hover:border-white/40 group-hover:text-white ${isMoon ? "text-[9px]" : "text-[10px]"}`}
            >
              {data.name}
            </span>
            <span className="h-2 w-px bg-white/30" />
          </button>
        </Html>
      )}

      {data.moons?.map((m) => (
        <Body key={m.id} data={m} parent={data} />
      ))}
    </group>
  );
}

/** Heliocentric orbit path – rendered at scene root so it never inherits transforms. */
export function HelioOrbitPath({ data }: { data: BodyData }) {
  const showOrbits = useStore((s) => s.showOrbits);
  const focus = useStore((s) => s.focus);
  const hovered = useStore((s) => s.hovered);
  const points = useMemo(() => (data.orbit.kind === "helio" ? helioPath(data.orbit, 720) : []), [data.orbit]);
  if (!showOrbits || points.length === 0) return null;
  // hide the orbit of the body we're parked at (or one of its moons) – it would slice through the view
  const focusedHere = focus === data.id || (data.moons?.some((m) => m.id === focus) ?? false);
  if (focusedHere) return null;
  const active = hovered === data.id;
  return (
    <Line
      points={points}
      color={data.color}
      transparent
      opacity={active ? 0.75 : data.kind === "dwarf" ? 0.16 : 0.3}
      lineWidth={active ? 1.6 : 1}
    />
  );
}
