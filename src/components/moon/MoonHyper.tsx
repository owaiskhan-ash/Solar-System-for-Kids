import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { BodyData } from "@/data/bodies";
import { MOON_LANDMARKS, MOON_LAYER_INDEX, moonLatLonToLocal } from "@/data/moon";
import { getMoonDetailMaps } from "@/lib/moonMaps";
import {
  bodyRadiusUnits,
  easeInOutCubic,
  helioPosition,
  moonOrbitRadiusUnits,
  moonPosition,
  sceneOrigin,
  spinAngle,
} from "@/lib/orbit";
import { clock } from "@/lib/clock";
import { alignedBodyPosition, usePhoton } from "@/lib/photon";
import { registry, useStore } from "@/store";
import { MOON_FRAG, MOON_VERT } from "@/shaders/moon";
import { prepTexture, SUN_COLOR } from "../shared";
import { InteriorCutaway } from "../InteriorCutaway";

const _v = new THREE.Vector3();
const _sunScene = new THREE.Vector3();
const _markerWorld = new THREE.Vector3();
const _moonWorld = new THREE.Vector3();
const _flyDir = new THREE.Vector3();
const _fromPos = new THREE.Vector3();
const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;

interface Props {
  data: BodyData;
  parent?: BodyData;
}

const GEO_SEGMENTS = {
  ultra: [384, 256],
  high: [288, 192],
  balanced: [192, 128],
} as const;

/**
 * MOON-ONLY hyper-real renderer.
 * Replaces the generic Body path for id === "moon" with:
 * high-density sphere + Hapke BRDF + roughness/AO maps + landmarks.
 */
export function MoonHyperBody({ data, parent }: Props) {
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
  const flyAnim = useRef<{ t: number; dur: number; from: THREE.Vector3; to: THREE.Vector3 } | null>(null);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const focus = useStore((s) => s.focus);
  const showLabels = useStore((s) => s.showLabels);
  const photonActive = usePhoton((s) => s.active);
  const viewMode = useStore((s) => s.viewMode);
  const quality = useStore((s) => s.quality);
  const moonGoto = useStore((s) => s.moonGoto);
  const moonLabels = useStore((s) => s.moonLabels);
  const [near, setNear] = useState(false);

  /* ---------- textures: base albedo + procedural detail maps ---------- */
  const baseRaw = useMaps(data.id, [data.map])[0];
  const baseTex = useMemo(() => prepTexture(baseRaw, true, maxAniso), [baseRaw, maxAniso]);
  const detail = useMemo(() => {
    const d = getMoonDetailMaps();
    d.heightTex.anisotropy = maxAniso;
    d.normalTex.anisotropy = maxAniso;
    d.roughTex.anisotropy = Math.min(maxAniso, 4);
    d.aoTex.anisotropy = Math.min(maxAniso, 4);
    return d;
  }, [maxAniso]);

  /* ---------- high-density geometry (Moon only) ---------- */
  const geoKey = GEO_SEGMENTS[quality].join("x");
  const geometry = useMemo(() => {
    const [w, h] = GEO_SEGMENTS[quality];
    const g = new THREE.SphereGeometry(1, w, h);
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoKey]);

  /* ---------- hyper-real moon material ---------- */
  const material = useMemo(() => {
    const m = new THREE.ShaderMaterial({
      vertexShader: MOON_VERT,
      fragmentShader: MOON_FRAG,
      uniforms: {
        map: { value: baseTex },
        heightMap: { value: detail.heightTex },
        normalMap: { value: detail.normalTex },
        roughnessMap: { value: detail.roughTex },
        aoMap: { value: detail.aoTex },
        sunPos: { value: new THREE.Vector3() },
        sunColor: { value: SUN_COLOR },
        tint: { value: new THREE.Color(...(data.tint ?? [1, 1, 1])) },
        ambient: { value: data.ambient ?? 0.012 },
        earthshine: { value: 0.015 },
        terminatorSoft: { value: 0.28 },
        uRelief: { value: 0 },
        uDetail: { value: 0 },
        uRoughness: { value: 0.2 },
        uNormalScale: { value: 1.15 },
        uOpposition: { value: 0.55 },
        uLayer: { value: 0 },
        uCompare: { value: 0 },
        uResolution: { value: new THREE.Vector2(1280, 720) },
        uMicroScale: { value: 28 },
        uBaseRelief: { value: 0.55 },
        uCutaway: { value: 0 },
      },
    });
    m.name = "moon-hyper";
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseTex, detail, geoKey]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );

  useEffect(() => {
    material.uniforms.uResolution.value.set(size.width * viewportDpr, size.height * viewportDpr);
  }, [size, viewportDpr, material]);

  /* ---------- registry (same contract as Body so focus/flare/tour keep working) ---------- */
  useEffect(() => {
    const d = data;
    const p = parent;
    registry.set(d.id, {
      object: groupRef.current,
      getRadius: () => bodyRadiusUnits(d, useStore.getState().trueScale, useStore.getState().planetScale),
      getHelioPosition: (out: THREE.Vector3) => {
        // Moon orbits Earth: parent helio pos + local offset is handled by hierarchy;
        // replicate Body.bodyInHelioGroup math (Earth plane tilt is 0).
        const st = useStore.getState();
        if (!p || d.orbit.kind !== "moon" || p.orbit.kind !== "helio") return out.set(0, 0, 0);
        if (!alignedBodyPosition(p, clock.days, out)) helioPosition(p.orbit, clock.days, out, st.trueScale);
        const orbitR = moonOrbitRadiusUnits(d.orbit, p.radius, st.trueScale, st.planetScale);
        moonPosition(d.orbit, orbitR, clock.days, _v);
        return out.add(_v);
      },
      getPosition: (out: THREE.Vector3) => {
        const st = useStore.getState();
        if (!p || d.orbit.kind !== "moon" || p.orbit.kind !== "helio") return out.set(0, 0, 0);
        if (!alignedBodyPosition(p, clock.days, out)) helioPosition(p.orbit, clock.days, out, st.trueScale);
        const orbitR = moonOrbitRadiusUnits(d.orbit, p.radius, st.trueScale, st.planetScale);
        moonPosition(d.orbit, orbitR, clock.days, _v);
        out.add(_v);
        return out.sub(sceneOrigin);
      },
      data: d,
    });
    return () => {
      registry.delete(d.id);
    };
  }, [data, parent]);

  /* ---------- landmark flight (uses live marker world positions — exact under any spin/tilt) ---------- */
  const flyToLatLon = (lat: number, lon: number) => {
    const spin = spinRef.current;
    if (!spin) return;
    const st = useStore.getState();
    if (st.focus !== "moon") st.setFocus("moon");
    const [lx, ly, lz] = moonLatLonToLocal(lat, lon, 1.0);
    _markerWorld.set(lx, ly, lz).applyMatrix4(spin.matrixWorld);
    groupRef.current.getWorldPosition(_moonWorld);
    _flyDir.copy(_markerWorld).sub(_moonWorld);
    if (_flyDir.lengthSq() < 1e-12) _flyDir.set(0.3, 0.4, 1);
    _flyDir.normalize();
    // Slight elevation so the landmark sits centered with horizon context
    _flyDir.y = Math.max(_flyDir.y + 0.18, 0.12);
    _flyDir.normalize();
    const r = bodyRadiusUnits(data, st.trueScale, st.planetScale);
    const dist = r * 2.35;
    _fromPos.copy(camera.position);
    flyAnim.current = {
      t: 0,
      dur: 1.7,
      from: _fromPos.clone(),
      to: _moonWorld.clone().addScaledVector(_flyDir, dist),
    };
    // NOTE: intentionally leave OrbitControls enabled (same pattern as CameraRig's
    // own fly-to): the 1.7s lerp wins each frame and damping settles naturally.
  };

  useEffect(() => {
    if (moonGoto) flyToLatLon(moonGoto.lat, moonGoto.lon);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moonGoto?.nonce]);

  /* ---------- per-frame: orbit, spin, sun, lab uniforms, fly anim ---------- */
  const nearRef = useRef(false);
  useFrame(() => {
    const st = useStore.getState();
    const ts = st.trueScale;
    const ps = st.planetScale;
    const days = clock.days;
    const g = groupRef.current;

    if (parent && data.orbit.kind === "moon") {
      const orbitR = moonOrbitRadiusUnits(data.orbit, parent.radius, ts, ps);
      moonPosition(data.orbit, orbitR, days, g.position);
    }

    const r = bodyRadiusUnits(data, ts, ps);
    tiltRef.current.scale.setScalar(r);
    spinRef.current.rotation.y = (spinAngle(data.rotationHours, days, data.spinOffsetDeg) % TWO_PI);

    _sunScene.copy(sceneOrigin).negate();
    const u = material.uniforms;
    u.sunPos.value.copy(_sunScene);
    u.uRelief.value = 0.022 * st.moonRelief;
    u.uDetail.value = st.moonDetail;
    u.uRoughness.value = st.moonRoughness;
    u.terminatorSoft.value = st.moonTerminator;
    u.earthshine.value = st.moonEarthshine;
    u.uLayer.value = MOON_LAYER_INDEX[st.moonLayer];
    u.uCompare.value = st.moonCompare ? 1 : 0;

    // Moon label visibility (same hysteresis style as Body)
    const dist = camera.position.distanceTo(g.getWorldPosition(_v));
    const isNear = nearRef.current ? dist < r * 115 : dist < r * 65;
    if (isNear !== nearRef.current) {
      nearRef.current = isNear;
      setNear(isNear);
    }
  }, -20);

  // Camera fly animation runs after CameraRig (-10) so it wins during the flight
  useFrame((_, rawDt) => {
    const a = flyAnim.current;
    if (!a || !controls) return;
    const dt = Math.min(rawDt, 0.05);
    a.t += dt;
    const k = easeInOutCubic(Math.min(a.t / a.dur, 1));
    // Moon may drift during flight: re-anchor target to live moon center
    groupRef.current.getWorldPosition(_moonWorld);
    camera.position.lerpVectors(a.from, a.to, k);
    controls.target.copy(_moonWorld);
    controls.update();
    if (a.t >= a.dur) {
      flyAnim.current = null;
    }
  });

  /* ---------- events ---------- */
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    flyAnim.current = null; // user takes over: cancel any landmark flight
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

  const labelVisible =
    !photonActive && viewMode === "orbit" && showLabels && focus !== data.id && (near || focus === "earth");
  const showMarkers = viewMode === "orbit" && focus === "moon" && moonLabels;

  return (
    <group ref={groupRef}>
      <group ref={tiltRef} rotation={[0, 0, data.tilt * DEG]} scale={data.radius}>
        <mesh
          ref={spinRef}
          geometry={geometry}
          material={material}
          onClick={onClick}
          onPointerOver={onOver}
          onPointerOut={onOut}
        >
          <InteriorCutaway
            bodyId="moon"
            groupRef={groupRef}
            spinRef={spinRef}
            getRadius={() => bodyRadiusUnits(data, useStore.getState().trueScale, useStore.getState().planetScale)}
            surfaceMap={baseTex}
            surfaceMat={material}
          />
          {/* 3D landmark pins ride the rotating mesh — always glued to real surface points */}
          {MOON_LANDMARKS.map((lm) => {
            const pos = moonLatLonToLocal(lm.lat, lm.lon, 1.02);
            return (
              <mesh
                key={lm.id}
                position={pos}
                visible={showMarkers}
                onClick={(e) => {
                  e.stopPropagation();
                  useStore.getState().gotoMoonLandmark(lm.lat, lm.lon);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = "pointer";
                }}
                onPointerOut={() => {
                  document.body.style.cursor = "auto";
                }}
              >
                <sphereGeometry args={[0.006, 12, 12]} />
                <meshBasicMaterial
                  color={lm.kind === "landing" ? "#7dd3fc" : lm.kind === "maria" || lm.kind === "basin" ? "#a5b4fc" : "#fde68a"}
                  toneMapped={false}
                />
              </mesh>
            );
          })}
        </mesh>
      </group>

      {labelVisible ? (
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <button
            type="button"
            onClick={() => setFocus(data.id)}
            className="pointer-events-auto group flex -translate-y-5 flex-col items-center gap-1 opacity-75"
          >
            <span className="whitespace-nowrap rounded-none border border-white/10 bg-black/40 px-2 py-0.5 font-mono text-[0.5625rem] uppercase tracking-[0.2em] text-white/80 backdrop-blur-sm transition group-hover:border-white/40 group-hover:text-white">
              {data.name}
            </span>
            <span className="h-2 w-px bg-white/30" />
          </button>
        </Html>
      ) : null}
    </group>
  );
}
