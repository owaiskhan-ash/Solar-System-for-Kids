import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import type { BodyData } from "@/data/bodies";
import {
  bodyRadiusUnits,
  helioPath,
  helioPosition,
  moonOrbitRadiusUnits,
  moonPath,
  moonPlaneTiltRad,
  moonPosition,
  sceneOrigin,
  spinAngle,
} from "@/lib/orbit";
import { clock } from "@/lib/clock";
import { alignedBodyPosition, usePhoton } from "@/lib/photon";
import { registry, useStore } from "@/store";
import { PLANET_FRAG, PLANET_VERT } from "@/shaders/planet";
import { ATMOSPHERE_FRAG, ATMOSPHERE_VERT } from "@/shaders/atmosphere";
import { RING_FRAG, RING_VERT } from "@/shaders/ring";
import { SPHERE, SPHERE_LOW, SUN_COLOR, createAsteroidGeometry, createRingGeometry, prepTexture } from "./shared";
import { MoonHyperBody } from "./moon/MoonHyper";
import { EarthHyperBody } from "./earth/EarthHyper";
import { MarsHyperBody } from "./mars/MarsHyper";
import { JupiterHyperBody } from "./jupiter/JupiterHyper";
import { SaturnHyperBody } from "./saturn/SaturnHyper";
import { VenusHyperBody } from "./venus/VenusHyper";
import { MercuryHyperBody } from "./mercury/MercuryHyper";
import { InteriorCutaway } from "./InteriorCutaway";
import { hasPlanetCutaway } from "@/data/planetInteriors";

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _local = new THREE.Vector3();
const _sunScene = new THREE.Vector3();
const _axisZ = new THREE.Vector3(0, 0, 1);
const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;

/** Local position of a moon inside its parent's orbit-plane child group. */
function localMoonPos(moonData: BodyData, parent: BodyData, days: number, trueScale: boolean, ps: number, out: THREE.Vector3): THREE.Vector3 {
  if (moonData.orbit.kind !== "moon") return out.set(0, 0, 0);
  const orbitR = moonOrbitRadiusUnits(moonData.orbit, parent.radius, trueScale, ps);
  return moonPosition(moonData.orbit, orbitR, days, out);
}

/** Pure position inside the heliocentric group for a body (matches parent's group hierarchy). */
export function bodyInHelioGroup(
  data: BodyData,
  parent: BodyData | undefined,
  days: number,
  trueScale: boolean,
  ps: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  if (!parent || data.orbit.kind !== "moon") {
    return data.orbit.kind === "helio" ? (alignedBodyPosition(data, days, out) ? out : helioPosition(data.orbit, days, out, trueScale)) : out.set(0, 0, 0);
  }
  if (parent.orbit.kind === "helio" && !alignedBodyPosition(parent, days, out)) helioPosition(parent.orbit, days, out, trueScale);
  localMoonPos(data, parent, days, trueScale, ps, _local);
  const tilt = moonPlaneTiltRad(parent.tilt, parent.id === "earth");
  _local.applyAxisAngle(_axisZ, tilt);
  return out.add(_local);
}

/** Render an orbit circle for a moon — rendered on the PARENT so the circle is centred on the planet. */
function MoonOrbitLine({
  moon,
  parent,
  visible,
}: {
  moon: BodyData;
  parent: BodyData;
  visible: boolean;
}) {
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
  parent?: BodyData; // set for moons
}

export function Body(props: Props) {
  // Earth 4K hyper-real path (bicubic 4K + topographic displacement + Rayleigh/Mie/Ozone + aurora).
  if (props.data.id === "earth") return <EarthHyperBody data={props.data} />;
  // Mars 4K MOLA hyper-real path (NASA MGS MOLA 16ppd 3D relief + dusty CO₂ sky + blue sunsets + aurora).
  if (props.data.id === "mars") return <MarsHyperBody data={props.data} />;
  if (props.data.id === "jupiter") return <JupiterHyperBody data={props.data} />;
  if (props.data.id === "saturn") return <SaturnHyperBody data={props.data} />;
  if (props.data.id === "venus") return <VenusHyperBody data={props.data} />;
  if (props.data.id === "mercury") return <MercuryHyperBody data={props.data} />;
  // Moon-only hyper-real path (high-density mesh + Hapke lighting + landmarks).
  if (props.data.id === "moon") return <MoonHyperBody {...props} />;
  return <BodyGeneric {...props} />;
}

function BodyGeneric({ data, parent }: Props) {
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
  const viewMode = useStore((s) => s.viewMode);
  const photonActive = usePhoton((s) => s.active);
  const recentBodyId = usePhoton((s) => s.recentBodyId);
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
  const loaded = useMaps(data.id, texList.map((t) => t.url));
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
          uCutaway: { value: 0 },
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
        uCutaway: { value: 0 },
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

  /* ---------- registry ---------- */
  useEffect(() => {
    const d = data;
    const p = parent;
    const initialRadius = bodyRadiusUnits(d, useStore.getState().trueScale, useStore.getState().planetScale);
    registry.set(d.id, {
      object: groupRef.current,
      getRadius: () => bodyRadiusUnits(d, useStore.getState().trueScale, useStore.getState().planetScale),
      getHelioPosition: (out: THREE.Vector3) =>
        bodyInHelioGroup(d, p, clock.days, useStore.getState().trueScale, useStore.getState().planetScale, out),
      getPosition: (out: THREE.Vector3) => {
        bodyInHelioGroup(d, p, clock.days, useStore.getState().trueScale, useStore.getState().planetScale, out);
        return out.sub(sceneOrigin);
      },
      data: d,
    });
    // immediate position sync so fly-tos that happen on mount hit the exact place
    if (groupRef.current) {
      if (d.orbit.kind === "helio" && !alignedBodyPosition(d, clock.days, groupRef.current.position)) helioPosition(d.orbit, clock.days, groupRef.current.position, useStore.getState().trueScale);
      tiltRef.current.scale.setScalar(initialRadius);
    }
    return () => {
      registry.delete(d.id);
    };
  }, [data, parent]);

  /* ---------- per-frame update (priority -20: after clock, before CameraRig at -10) ---------- */
  const nearRef = useRef(false);
  const shape = data.shape;
  useFrame(() => {
    const st = useStore.getState();
    const ts = st.trueScale;
    const ps = st.planetScale;
    const days = clock.days;
    const g = groupRef.current;

    if (parent && data.orbit.kind === "moon") {
      localMoonPos(data, parent, days, ts, ps, g.position);
    } else if (data.orbit.kind === "helio") {
      if (!alignedBodyPosition(data, days, g.position)) helioPosition(data.orbit, days, g.position, ts);
    }

    const r = bodyRadiusUnits(data, ts, ps);
    tiltRef.current.scale.setScalar(r);
    if (shape) spinRef.current.scale.set(shape[0], shape[1], shape[2]);

    const spin = spinAngle(data.rotationHours, days, data.spinOffsetDeg) % TWO_PI;
    spinRef.current.rotation.y = spin;

    // Sun's position in scene coordinates — drives day/night lighting, clouds, ring shadows & atmospheres.
    _sunScene.copy(sceneOrigin).negate();
    surfaceMat.uniforms.sunPos.value.copy(_sunScene);
    if (cloudMat) cloudMat.uniforms.sunPos.value.copy(_sunScene);
    if (ringMat) ringMat.uniforms.sunPos.value.copy(_sunScene);
    if (atmMat) atmMat.uniforms.sunPos.value.copy(_sunScene);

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

    if (parent) {
      // Show moon labels / orbits when close, or when its parent is focused (hysteresis avoids flicker).
      const dist = camera.position.distanceTo(g.getWorldPosition(_v));
      const isNear = nearRef.current ? dist < r * 115 : dist < r * 65;
      if (isNear !== nearRef.current) {
        nearRef.current = isNear;
        setNear(isNear);
      }
    }
  }, -20);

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

  const asteroidGeo = useMemo(
    () => (data.asteroidShape ? createAsteroidGeometry(data.asteroidShape.seed, data.asteroidShape.stickney) : null),
    [data.asteroidShape],
  );
  useEffect(() => () => asteroidGeo?.dispose(), [asteroidGeo]);

  const isMoon = Boolean(parent);
  const parentOrMoonFocused =
    Boolean(parent) &&
    (focus === parent!.id || Boolean(parent!.moons?.some((m) => m.id === focus)));
  const labelVisible = photonActive
    ? viewMode === "orbit" && showLabels && data.id === recentBodyId
    : viewMode === "orbit" && showLabels && focus !== data.id && (!isMoon || near || parentOrMoonFocused);
  const sphereGeo = asteroidGeo ?? (data.kind === "dwarf" ? SPHERE_LOW : SPHERE);

  return (
    <group ref={groupRef}>
      <group ref={tiltRef} rotation={[0, 0, data.tilt * DEG]} scale={data.radius}>
        <mesh
          ref={spinRef}
          geometry={sphereGeo}
          material={surfaceMat}
          onClick={onClick}
          onPointerOver={onOver}
          onPointerOut={onOut}
        >
          {hasPlanetCutaway(data.id) ? (
            <InteriorCutaway
              bodyId={data.id}
              groupRef={groupRef}
              spinRef={spinRef}
              getRadius={() => bodyRadiusUnits(data, useStore.getState().trueScale, useStore.getState().planetScale)}
              surfaceMap={tex.map}
              surfaceMat={surfaceMat}
              cloudMat={cloudMat}
              atmoMat={atmMat}
              atmoBase={atm?.intensity}
            />
          ) : null}
        </mesh>
        {data.clouds && cloudMat ? (
          <mesh ref={cloudsRef} geometry={sphereGeo} material={cloudMat} scale={data.clouds.height} renderOrder={1} />
        ) : null}
        {atm && atmMat ? <mesh geometry={sphereGeo} material={atmMat} scale={1 + atm.thickness} renderOrder={2} /> : null}
        {data.ring && ringGeo && ringMat ? (
          <mesh geometry={ringGeo} material={ringMat} renderOrder={3} onClick={onClick} />
        ) : null}
      </group>

      {labelVisible ? (
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <button
            type="button"
            onClick={() => setFocus(data.id)}
            className={`pointer-events-auto group flex -translate-y-5 flex-col items-center gap-1 ${isMoon ? "opacity-75" : ""}`}
          >
            <span
              className={`whitespace-nowrap rounded-none border border-white/10 bg-black/40 px-2 py-0.5 font-mono uppercase tracking-[0.2em] text-white/80 backdrop-blur-sm transition group-hover:border-white/40 group-hover:text-white ${isMoon ? "text-[0.5625rem]" : "text-[0.625rem]"}`}
            >
              {data.name}
            </span>
            <span className="h-2 w-px bg-white/30" />
          </button>
        </Html>
      ) : null}

      {data.moons?.length ? (
        <group rotation={[0, 0, moonPlaneTiltRad(data.tilt, data.id === "earth")]}>
          {showOrbits
            ? data.moons.map((m) => (
                <MoonOrbitLine key={`orbit-${m.id}`} moon={m} parent={data} visible={Boolean(near || focus === data.id || (data.moons ?? []).some((mm) => mm.id === focus))} />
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

/** Heliocentric orbit path – rendered inside the heliocentric group so transforms are shared with bodies. */
export function HelioOrbitPath({ data }: { data: BodyData }) {
  const showOrbits = useStore((s) => s.showOrbits);
  const focus = useStore((s) => s.focus);
  const hovered = useStore((s) => s.hovered);
  const trueScale = useStore((s) => s.trueScale);
  const points = useMemo(() => (data.orbit.kind === "helio" ? helioPath(data.orbit, 720, trueScale) : []), [data.orbit, trueScale]);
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
      depthWrite={false}
    />
  );
}

