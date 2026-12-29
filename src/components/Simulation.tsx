import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { clock, flareState } from "@/lib/clock";
import { sceneOrigin, sunRadiusUnits } from "@/lib/orbit";
import { registry, useStore } from "@/store";
import { ALL_BODIES } from "@/data/bodies";

const _sun = new THREE.Vector3();
const _p = new THREE.Vector3();
const _ray = new THREE.Vector3();
const _toBody = new THREE.Vector3();

/** Advances simulation time (runs before every other frame callback). */
export function SimulationClock() {
  useFrame((_, dt) => {
    const { paused, timeScale } = useStore.getState();
    if (!paused) clock.days += Math.min(dt, 0.1) * timeScale;
  }, -100);
  return null;
}

/** Projects the Sun to screen space & tests occlusion for the DOM lens flare. */
export function FlareTracker() {
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    // Sun's world position in scene space (moves with the floating origin)
    _sun.copy(sceneOrigin).negate().project(camera);
    const inFront = _sun.z < 1;
    const x = (_sun.x + 1) / 2;
    const y = (1 - _sun.y) / 2;
    const onScreen = inFront && x > -0.3 && x < 1.3 && y > -0.3 && y < 1.3;

    let occlusion = 0;
    if (onScreen) {
      // ray from camera to sun vs. every body sphere
      _ray.copy(sceneOrigin).negate().sub(camera.position);
      const distToSun = _ray.length();
      _ray.normalize();
      for (const [id, entry] of registry) {
        if (id === "sun") continue;
        entry.getPosition(_p);
        const r = entry.getRadius();
        _toBody.copy(_p).sub(camera.position);
        const t = _toBody.dot(_ray);
        if (t < 0 || t > distToSun) continue;
        const closest = Math.sqrt(Math.max(_toBody.lengthSq() - t * t, 0));
        // angular comparison: how much of the sun disc is covered
        const sunAng = sunRadiusUnits(useStore.getState().trueScale) / distToSun;
        const bodyAng = r / t;
        const sepAng = closest / t;
        const cover = THREE.MathUtils.clamp((bodyAng + sunAng - sepAng) / (2 * sunAng), 0, 1);
        occlusion = Math.max(occlusion, cover * Math.min(bodyAng / sunAng, 1));
      }
    }
    const dx = x - 0.5;
    const dy = y - 0.5;
    const centerDist = Math.sqrt(dx * dx + dy * dy);
    const edgeFade = THREE.MathUtils.smoothstep(centerDist, 0.95, 0.55);
    // Do not lay a 420px CSS flare over the photosphere during close inspection.
    const solarCloseup = useStore.getState().focus === "sun";
    flareState.x = x;
    flareState.y = y;
    flareState.visible = onScreen && !solarCloseup;
    flareState.intensity = onScreen && !solarCloseup ? (1 - occlusion) * edgeFade : 0;
    flareState.centerBias = 1 - Math.min(centerDist * 1.4, 1);
  });
  return null;
}

/** Automatic guided tour through the system. */
export function TourDriver() {
  const tour = useStore((s) => s.tour);
  const viewMode = useStore((s) => s.viewMode);
  const idxRef = useRef(0);
  useEffect(() => {
    if (!tour || viewMode !== "orbit") return;
    const ids = [
      "sun",
      "earth",
      "iss",
      "hubble",
      "jwst",
      "chandra",
      "roman",
      "soho",
      "kepler",
      ...ALL_BODIES.filter((b) => b.kind !== "moon" && b.id !== "earth").map((b) => b.id),
      "juno",
      "cassini",
      "newhorizons",
      "voyager",
      "moon",
      "titan",
      "io",
    ];
    const go = () => {
      useStore.getState().setFocus(ids[idxRef.current % ids.length]);
      idxRef.current += 1;
    };
    go();
    const h = window.setInterval(go, 11000);
    return () => window.clearInterval(h);
  }, [tour, viewMode]);
  return null;
}
