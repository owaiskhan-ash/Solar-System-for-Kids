import { useEffect, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { BODY_BY_ID } from "@/data/bodies";
import { PROBES, type ProbeData, type ProbeId } from "@/data/probes";
import { clock } from "@/lib/clock";
import { auToUnits, helioPosition, kmToTrueUnits, sceneOrigin } from "@/lib/orbit";
import { registry, useStore } from "@/store";
import { createStudioEnv, useMatKit, type MatKit } from "./materials";
import { CassiniModel, JunoModel, NewHorizonsModel, VoyagerModel } from "./ProbeModels";

/**
 * Where the probes actually are (JPL Horizons, reference epoch 2026-12-27 00:00 TDB):
 * - Voyager 1: ~172.8 AU from the Sun, heading outward in interstellar space at ~16.9 km/s radially.
 * - New Horizons: ~66.4 AU from the Sun, outbound through the Kuiper Belt.
 * - Juno: orbiting Jupiter (in polar orbit since 2016, second extended mission through Sep 2028).
 * - Cassini: shown in orbit around Saturn at its historic mission location (its real
 *   mission ended on 15 Sep 2017 — clearly stated in its dossier).
 *
 * Scaling:
 * - Visual (compressed) mode: every probe scales proportionally with `planetScale`
 *   (0.25×, 0.5×, 1× ... 6×), keeping realistic relative sizes among the four probes
 *   (New Horizons smallest, Juno widest solar-wing span).
 * - True to scale mode: probes shrink dramatically (~60× smaller than visual 1×) to
 *   miniature marker sizes proportional to each probe's real span so they NEVER dwarf
 *   Jupiter, Saturn, or Saturn's rings (real spans are 2.7–20 m, which would be < 1e-7
 *   scene units and below float32 precision). Their orbital positions are exact 1:1 AU/km.
 */

const EPOCH_DAYS = 9856.5; // 2026-12-27 00:00 TDB in days since J2000.0

const VOYAGER_POS_AU = new THREE.Vector3(-32.2770826, 99.4887468, 137.5060887);
const VOYAGER_VEL_AU_DAY = new THREE.Vector3(-0.00182148, 0.00561442, 0.00775984);

const NH_POS_AU = new THREE.Vector3(21.10856, 2.3170474, 62.9043532);
const NH_VEL_AU_DAY = new THREE.Vector3(0.00248426, 0.00027269, 0.00740319);

// Juno relative to Jupiter on 2026-12-27 (JPL Horizons state vectors -> orbital plane)
const JUNO_H_AXIS = new THREE.Vector3(-0.900297, -0.178319, 0.397073).normalize();
const JUNO_R_VEC_KM = new THREE.Vector3(1.1680321e6, -5.2310036e6, 2.9915443e5); // scene-oriented km
const JUNO_A_KM = 2_946_315; // vis-viva semi-major axis from Horizons position & velocity
const JUNO_PERIOD_DAYS = 32.68; // orbital period from vis-viva around Jupiter

// Orthonormal basis of Juno's real orbital plane
const JUNO_U0 = JUNO_R_VEC_KM.clone().normalize();
const JUNO_V0 = new THREE.Vector3().crossVectors(JUNO_H_AXIS, JUNO_U0).normalize();

// Cassini's representative science orbit around Saturn (equatorial, ~20-day period, 450,000 km semi-major axis)
const CASSINI_A_KM = 450_000;
const CASSINI_PERIOD_DAYS = 20;
const SATURN_TILT_RAD = (26.73 * Math.PI) / 180;

/** Base radii in compressed mode at planetScale = 1× (proportional to real spacecraft spans). */
export const PROBE_BASE_RADIUS: Record<ProbeId, number> = {
  newhorizons: 0.72,
  voyager: 1.15,
  cassini: 1.25,
  juno: 1.48,
};

/**
 * Miniature proportional radii in True to scale mode (~0.01–0.028 scene units).
 * Real Jupiter = 0.467, Saturn = 0.389, Earth = 0.0426; so probes never dwarf planets
 * while remaining crisp & inspectable when focused via the floating origin.
 */
export const PROBE_TRUE_RADIUS: Record<ProbeId, number> = {
  newhorizons: 0.011,
  voyager: 0.021,
  cassini: 0.022,
  juno: 0.028,
};

/** Unified probe radius in scene units for the active scale mode. */
export function probeRadiusUnits(id: ProbeId, trueScale: boolean, planetScale: number): number {
  return trueScale ? PROBE_TRUE_RADIUS[id] : PROBE_BASE_RADIUS[id] * planetScale;
}

const _saturnHelio = new THREE.Vector3();
const _jupHelio = new THREE.Vector3();
const _loc = new THREE.Vector3();
const worldTmp = new THREE.Vector3();
const _au = new THREE.Vector3();

function escapePositionAu(pos0: THREE.Vector3, vel: THREE.Vector3, days: number, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(vel).multiplyScalar(days - EPOCH_DAYS).add(pos0);
}

/** Position inside the heliocentric group (Sun at origin, scene units, pure heliocentric). */
export function probeHelioPosition(
  id: ProbeId,
  days: number,
  trueScale: boolean,
  ps: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  switch (id) {
    case "cassini": {
      const saturn = BODY_BY_ID.get("saturn")!;
      if (saturn.orbit.kind === "helio") helioPosition(saturn.orbit, days, _saturnHelio, trueScale);
      const r = trueScale ? kmToTrueUnits(CASSINI_A_KM) : saturn.radius * ps * 4.6;
      const a = (((days - EPOCH_DAYS) * 360) / CASSINI_PERIOD_DAYS) * (Math.PI / 180);
      const cx = Math.cos(a) * r;
      const cz = -Math.sin(a) * r;
      const cosT = Math.cos(SATURN_TILT_RAD);
      const sinT = Math.sin(SATURN_TILT_RAD);
      _loc.set(cx * cosT, cx * sinT, cz);
      return out.copy(_saturnHelio).add(_loc);
    }
    case "juno": {
      const jupiter = BODY_BY_ID.get("jupiter")!;
      if (jupiter.orbit.kind === "helio") helioPosition(jupiter.orbit, days, _jupHelio, trueScale);
      const r = trueScale ? kmToTrueUnits(JUNO_A_KM) : jupiter.radius * ps * 2.4;
      const a = (((days - EPOCH_DAYS) * 360) / JUNO_PERIOD_DAYS) * (Math.PI / 180);
      _loc
        .copy(JUNO_U0)
        .multiplyScalar(Math.cos(a))
        .addScaledVector(JUNO_V0, Math.sin(a))
        .multiplyScalar(r);
      return out.copy(_jupHelio).add(_loc);
    }
    case "voyager": {
      escapePositionAu(VOYAGER_POS_AU, VOYAGER_VEL_AU_DAY, days, _au);
      const rAu = _au.length();
      _au.normalize();
      return out.copy(_au).multiplyScalar(auToUnits(rAu, trueScale));
    }
    case "newhorizons": {
      escapePositionAu(NH_POS_AU, NH_VEL_AU_DAY, days, _au);
      const rAu = _au.length();
      _au.normalize();
      return out.copy(_au).multiplyScalar(auToUnits(rAu, trueScale));
    }
  }
}

function ProbeUnit({ probe, kit }: { probe: ProbeData; kit: MatKit }) {
  const outer = useRef<THREE.Group>(null!);
  const inner = useRef<THREE.Group>(null!);
  const lightRef = useRef<THREE.PointLight>(null!);
  const gl = useThree((s) => s.gl);
  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const showLabels = useStore((s) => s.showLabels);
  const viewMode = useStore((s) => s.viewMode);
  const focus = useStore((s) => s.focus);
  const hovered = useStore((s) => s.hovered);
  const planetScale = useStore((s) => s.planetScale);
  const trueScale = useStore((s) => s.trueScale);
  const camera = useThree((s) => s.camera);
  const [near, setNear] = useState(false);
  const nearRef = useRef(false);

  const radius = probeRadiusUnits(probe.id, trueScale, planetScale);
  const labelWanted =
    probe.id === "voyager" || probe.id === "newhorizons"
      ? true
      : Boolean(near || hovered === probe.id || (probe.id === "juno" ? focus === "jupiter" : focus === "saturn"));

  /* studio reflections so the PBR metals read under the orrery lighting */
  useEffect(() => {
    const env = createStudioEnv(gl);
    const applyEnv = () => {
      const root = outer.current;
      if (!root) return;
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mat) => {
            const sm = mat as THREE.MeshStandardMaterial;
            if (sm.isMeshStandardMaterial && sm.envMap !== env) {
              sm.envMap = env;
              sm.envMapIntensity = 1.25;
              sm.needsUpdate = true;
            }
          });
        }
      });
    };
    applyEnv();
    return () => {
      env.dispose();
    };
  }, [gl, probe.id]);

  useEffect(() => {
    registry.set(probe.id, {
      object: outer.current,
      getRadius: () => probeRadiusUnits(probe.id, useStore.getState().trueScale, useStore.getState().planetScale),
      getHelioPosition: (out) =>
        probeHelioPosition(probe.id, clock.days, useStore.getState().trueScale, useStore.getState().planetScale, out),
      getPosition: (out) => {
        probeHelioPosition(probe.id, clock.days, useStore.getState().trueScale, useStore.getState().planetScale, out);
        return out.sub(sceneOrigin);
      },
      data: null,
    });
    return () => {
      registry.delete(probe.id);
    };
  }, [probe.id]);

  useFrame(() => {
    const st = useStore.getState();
    const days = clock.days;
    const r = probeRadiusUnits(probe.id, st.trueScale, st.planetScale);
    const modelScale = r / probe.portrait.radius;

    probeHelioPosition(probe.id, days, st.trueScale, st.planetScale, outer.current.position);
    inner.current.scale.setScalar(modelScale);

    // Local fill light scales and clips tightly around the probe so it never leaks onto nearby planets/rings.
    if (lightRef.current) {
      lightRef.current.position.set(r * 3.2, r * 4.0, r * 4.8);
      lightRef.current.distance = Math.max(r * 12, 0.25);
    }

    const spin = probe.id === "juno" ? days * 0.9 : days * 0.05;
    inner.current.rotation.y = spin % (Math.PI * 2);
    inner.current.rotation.x = probe.id === "cassini" ? 0.12 : 0.05;

    if (probe.id === "juno" || probe.id === "cassini") {
      const d = outer.current.getWorldPosition(worldTmp).distanceTo(camera.position);
      const enterDist = st.trueScale ? 45 : 170;
      const exitDist = st.trueScale ? 70 : 260;
      const want = nearRef.current ? d < exitDist : d < enterDist;
      if (want !== nearRef.current) {
        nearRef.current = want;
        setNear(want);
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

  return (
    <group ref={outer}>
      <group
        ref={inner}
        scale={radius / probe.portrait.radius}
        onClick={onClick}
        onPointerOver={onOver}
        onPointerOut={onOut}
      >
        {probe.id === "voyager" && <VoyagerModel kit={kit} />}
        {probe.id === "cassini" && <CassiniModel kit={kit} />}
        {probe.id === "juno" && <JunoModel kit={kit} />}
        {probe.id === "newhorizons" && <NewHorizonsModel kit={kit} />}
      </group>
      {/* Tight local fill so metallic details stay legible 173 AU from the Sun without illuminating planets */}
      <pointLight
        ref={lightRef}
        intensity={1.65}
        decay={0}
        distance={Math.max(radius * 12, 0.25)}
        position={[radius * 3.2, radius * 4.0, radius * 4.8]}
        color="#fff3e2"
      />
      {viewMode === "orbit" && showLabels && focus !== probe.id && labelWanted ? (
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }} position={[0, radius * 1.7, 0]}>
          <button
            type="button"
            onClick={() => setFocus(probe.id)}
            className="pointer-events-auto group flex -translate-y-5 flex-col items-center gap-1"
          >
            <span className="whitespace-nowrap rounded-full border border-white/10 bg-black/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/80 backdrop-blur-sm transition group-hover:border-white/40 group-hover:text-white">
              {probe.shortName}
            </span>
            <span className="h-2 w-px bg-white/30" />
          </button>
        </Html>
      ) : null}
    </group>
  );
}

export function ProbesInScene() {
  const kit = useMatKit();
  return (
    <>
      {PROBES.map((p) => (
        <ProbeUnit key={p.id} probe={p} kit={kit} />
      ))}
    </>
  );
}
