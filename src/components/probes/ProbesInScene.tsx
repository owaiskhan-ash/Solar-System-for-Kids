import { useEffect, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { BODY_BY_ID } from "@/data/bodies";
import { PROBES, type ProbeData, type ProbeId } from "@/data/probes";
import { clock } from "@/lib/clock";
import { helioPosition } from "@/lib/orbit";
import { registry, useStore } from "@/store";
import { createStudioEnv, useMatKit, type MatKit } from "./materials";
import { CassiniModel, JunoModel, NewHorizonsModel, VoyagerModel } from "./ProbeModels";

/**
 * The four spacecraft, placed where they actually are:
 *  - Cassini: in orbit around Saturn (its 2004–2017 mission location)
 *  - Juno: in polar orbit around Jupiter (since 2016)
 *  - New Horizons: beyond Pluto, outbound into the Kuiper Belt
 *  - Voyager 1: interstellar space, far beyond Neptune
 * Sizes are exaggerated for visibility (like the planet scale slider) — the
 * positions follow the real mission geometry.
 */

const TARGET_RADIUS: Record<ProbeId, number> = {
  voyager: 1.15,
  cassini: 1.25,
  juno: 1.35,
  newhorizons: 1.0,
};

const _p = new THREE.Vector3();
const _dir = new THREE.Vector3();

function probePosition(id: ProbeId, days: number, planetScale: number, out: THREE.Vector3): THREE.Vector3 {
  switch (id) {
    case "cassini": {
      const saturn = BODY_BY_ID.get("saturn")!;
      if (saturn.orbit.kind === "helio") helioPosition(saturn.orbit, days, _p);
      const r = saturn.radius * planetScale * 3.6;
      const a = (days * Math.PI * 2) / 16;
      out.set(_p.x + Math.cos(a) * r, _p.y + Math.sin(a) * r * 0.28, _p.z + Math.sin(a) * r);
      return out;
    }
    case "juno": {
      const jupiter = BODY_BY_ID.get("jupiter")!;
      if (jupiter.orbit.kind === "helio") helioPosition(jupiter.orbit, days, _p);
      const r = jupiter.radius * planetScale * 2.7;
      const a = (days * Math.PI * 2) / 53;
      out.set(_p.x + Math.cos(a) * r * 0.38, _p.y + Math.sin(a) * r, _p.z + Math.sin(a) * r * 0.38);
      return out;
    }
    case "newhorizons": {
      const pluto = BODY_BY_ID.get("pluto")!;
      if (pluto.orbit.kind === "helio") helioPosition(pluto.orbit, days, _p);
      const dist = _p.length() * 1.14;
      out.copy(_p).normalize().multiplyScalar(dist);
      return out;
    }
    case "voyager": {
      const neptune = BODY_BY_ID.get("neptune")!;
      if (neptune.orbit.kind === "helio") helioPosition(neptune.orbit, days, _p);
      const dist = _p.length() * 1.85 + 30;
      _dir.set(0.3, 0.62, -0.72).normalize();
      out.copy(_dir).multiplyScalar(dist);
      return out;
    }
  }
}

function ProbeUnit({ probe, kit }: { probe: ProbeData; kit: MatKit }) {
  const outer = useRef<THREE.Group>(null!);
  const inner = useRef<THREE.Group>(null!);
  const gl = useThree((s) => s.gl);
  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const showLabels = useStore((s) => s.showLabels);
  const focus = useStore((s) => s.focus);

  const scale = TARGET_RADIUS[probe.id] / probe.portrait.radius;

  /* studio reflections so the PBR metals read under the orrery lights */
  useEffect(() => {
    const env = createStudioEnv(gl);
    outer.current.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          const sm = mat as THREE.MeshStandardMaterial;
          if (sm.isMeshStandardMaterial) {
            sm.envMap = env;
            sm.envMapIntensity = 1.1;
            sm.needsUpdate = true;
          }
        });
      }
    });
    return () => {
      env.dispose();
    };
  }, [gl, probe.id]);

  /* camera-rig registry so the probes can be focused like any body */
  useEffect(() => {
    registry.set(probe.id, {
      object: outer.current,
      getRadius: () => TARGET_RADIUS[probe.id],
      getPosition: (out) => probePosition(probe.id, clock.days, useStore.getState().planetScale, out),
      data: null,
    });
    return () => {
      registry.delete(probe.id);
    };
  }, [probe.id]);

  useFrame(() => {
    const days = clock.days;
    probePosition(probe.id, days, useStore.getState().planetScale, outer.current.position);
    // gentle attitude drift; Juno spins like the real spacecraft
    const spin = probe.id === "juno" ? days * 0.9 : days * 0.06;
    inner.current.rotation.y = spin % (Math.PI * 2);
    inner.current.rotation.x = probe.id === "cassini" ? 0.12 : 0.05;
  });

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
    <group ref={outer} onClick={onClick} onPointerOver={onOver} onPointerOut={onOut}>
      <group ref={inner} scale={scale}>
        {probe.id === "voyager" && <VoyagerModel kit={kit} />}
        {probe.id === "cassini" && <CassiniModel kit={kit} />}
        {probe.id === "juno" && <JunoModel kit={kit} />}
        {probe.id === "newhorizons" && <NewHorizonsModel kit={kit} />}
      </group>
      {showLabels && focus !== probe.id && (
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }} position={[0, TARGET_RADIUS[probe.id] * 1.7, 0]}>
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
      )}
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
