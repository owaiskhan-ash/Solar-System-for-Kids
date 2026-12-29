import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { getPovEnv, povGroundAtOrigin } from "@/data/pov";
import { PROBES, type ProbeId } from "@/data/probes";
import { clock } from "@/lib/clock";
import {
  easeInOutCubic,
  OVERVIEW_POS,
  sceneOrigin,
  TRUE_OVERVIEW_POS,
} from "@/lib/orbit";
import { computeSpacecraftQuaternion } from "@/lib/spacecraftOrbit";
import { clampPovLook, ensurePovSite, POV_ORIGIN, povLook } from "@/lib/pov";
import { registry, useStore } from "@/store";

export { OVERVIEW_POS };

interface FlyAnim {
  t: number;
  dur: number;
  fromTarget: THREE.Vector3;
  fromDir: THREE.Vector3; // unit vector target -> camera
  fromDist: number;
  toDir: THREE.Vector3;
  toDist: number;
  id: string | null; // destination body, null = overview
}

const _target = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qId = new THREE.Quaternion();

let booted = false;

export function CameraRig() {
  const controlsRef = useRef<OrbitControlsImpl>(null!);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const viewMode = useStore((s) => s.viewMode);

  const anim = useRef<FlyAnim | null>(null);
  const pending = useRef<{ id: string | null; dur: number } | null>(null);
  const wasPov = useRef(false);
  const savedPose = useRef<{ pos: THREE.Vector3; quat: THREE.Quaternion; target: THREE.Vector3 } | null>(null);
  /** Focus / scale / floating origin as of the last orbital frame. Changes are handled in the
   *  render loop (after the scene has moved), never in React effects, so ordering is fixed. */
  const seen = useRef({
    focus: useStore.getState().focus,
    trueScale: useStore.getState().trueScale,
    origin: sceneOrigin.clone(),
  });

  /* ---------------- fly-to helper ---------------- */
  const startFly = (id: string | null, dur = 2.0, scaleSwitch = false) => {
    const ctr = controlsRef.current;
    if (!ctr) return;
    const st = useStore.getState();
    const entry = id ? registry.get(id) : null;
    if (id && !entry) {
      pending.current = { id, dur };
      return;
    }
    pending.current = null;

    // Flush any leftover orbit/zoom inertia so it cannot drag the flight off course.
    ctr.minDistance = 0;
    ctr.maxDistance = Infinity;
    ctr.enableDamping = false;
    ctr.update();
    ctr.enableDamping = true;

    const fromDir = camera.position.clone().sub(ctr.target);
    let fromDist = fromDir.length();
    if (fromDist > 1e-12) fromDir.divideScalar(fromDist);
    else fromDir.set(0.35, 0.42, 1).normalize();

    const toDir = new THREE.Vector3();
    let toDist: number;
    if (entry && id) {
      const radius = entry.getRadius();
      const isSpacecraft = PROBES.some((p) => p.id === id);
      if (scaleSwitch) {
        // Scale switch only: keep the viewer's current angle (or the in-flight target angle).
        toDir.copy(anim.current?.id === id ? anim.current.toDir : fromDir);
      } else if (isSpacecraft) {
        const helio = entry.getHelioPosition!(new THREE.Vector3());
        const q = computeSpacecraftQuaternion(id as ProbeId, clock.days, helio, new THREE.Quaternion());
        // Hero 3/4 framing that faces each telescope's boresight/instrument side.
        if (id === "jwst") toDir.set(0.58, 0.34, 0.74);
        else if (id === "hubble") toDir.set(0.62, 0.4, 0.68);
        else if (id === "kepler") toDir.set(-0.68, 0.38, 0.62);
        else if (id === "chandra") toDir.set(0.55, 0.35, 0.76);
        else if (id === "spitzer") toDir.set(-0.6, 0.35, 0.72);
        else if (id === "fermi") toDir.set(0.6, 0.4, 0.7);
        else if (id === "roman") toDir.set(0.62, 0.4, 0.68);
        else if (id === "soho") toDir.set(-0.55, 0.38, 0.74); // Sun-facing instruments
        else if (id === "tess") toDir.set(0.6, 0.38, 0.72); // camera lenses
        else if (id === "wmap") toDir.set(-0.58, 0.4, 0.72); // dish side
        else if (id === "voyager") toDir.set(0.58, 0.34, 1.0); // Golden Record + 3.7 m dish
        else if (id === "cassini") toDir.set(-0.5, 0.34, 1.0); // 4 m HGA + Huygens probe
        else if (id === "juno") toDir.set(0.5, 0.44, 1.0); // 3 solar wings + hex vault
        else if (id === "newhorizons") toDir.set(1.0, 0.32, 0.86); // triangular bus + 2.1 m dish
        else toDir.set(0.45, 0.72, 0.52); // ISS zenith 3/4
        toDir.normalize().applyQuaternion(q);
      } else {
        entry.getPosition(_target);
        toDir.copy(camera.position).sub(_target).normalize();
        toDir.y = Math.max(toDir.y, 0.32);
        toDir.normalize();
      }
      if (id === "sun") toDir.set(0,0,1);
      toDist =
        id === "sun"
          ? radius * 4.6
          : isSpacecraft
            ? radius * 3.15
            : st.trueScale
              ? radius * 4.4
              : radius * 4.2 + 0.4;
    } else {
      const home = st.trueScale ? TRUE_OVERVIEW_POS : OVERVIEW_POS;
      toDist = home.length();
      toDir.copy(home).divideScalar(toDist);
    }

    const fromTarget = ctr.target.clone();
    if (scaleSwitch) {
      // Old-scale coordinates mean nothing in the new scale: start just outside the
      // destination framing and ease in, instead of flying across both unit systems.
      if (entry) entry.getPosition(fromTarget);
      else fromTarget.set(0, 0, 0);
      fromDir.copy(toDir);
      fromDist = toDist * (entry ? 2.6 : 1.5);
    }
    anim.current = { t: 0, dur, fromTarget, fromDir, fromDist, toDir, toDist, id };
  };

  /* ---------------- initial camera pose ---------------- */
  useEffect(() => {
    const ctr = controlsRef.current;
    if (!ctr) return;
    const firstBoot = !booted;
    booted = true;
    camera.position.copy(firstBoot ? new THREE.Vector3(-900, 700, 1500) : OVERVIEW_POS);
    ctr.target.set(0, 0, 0);
    camera.rotation.order = "XYZ";
    camera.fov = 42;
    camera.near = 0.1;
    camera.far = 30000;
    camera.updateProjectionMatrix();
    camera.lookAt(ctr.target);
    ctr.update();
    const focus = useStore.getState().focus;
    if (focus) {
      pending.current = { id: focus, dur: 2.0 };
    } else if (firstBoot) {
      startFly(null, 5.0);
      if (anim.current) anim.current.t = -0.4; // brief hold like the original cinematic intro
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  /* ---------------- enter / leave surface POV ---------------- */
  useEffect(() => {
    const ctr = controlsRef.current;
    if (!ctr) return;
    if (viewMode === "pov") {
      if (!wasPov.current) {
        savedPose.current = {
          pos: camera.position.clone(),
          quat: camera.quaternion.clone(),
          target: ctr.target.clone(),
        };
        anim.current = null;
        pending.current = null;
        wasPov.current = true;
        ctr.enabled = false;
        document.body.classList.add("pov-active");
      }
    } else if (wasPov.current) {
      wasPov.current = false;
      document.body.classList.remove("pov-active");
      const p = savedPose.current;
      if (p) {
        camera.rotation.order = "XYZ";
        camera.position.copy(p.pos);
        camera.quaternion.copy(p.quat);
        ctr.target.copy(p.target);
      }
      savedPose.current = null;
      const ts = useStore.getState().trueScale;
      const currentFocus = useStore.getState().focus;
      // The saved pose is already relative to the focused body: no origin shift needed.
      seen.current.focus = currentFocus;
      seen.current.trueScale = ts;
      if (currentFocus) registry.get(currentFocus)?.getHelioPosition?.(seen.current.origin);
      else seen.current.origin.set(0, 0, 0);
      // Force near/far refresh after POV
      camera.near = ts ? 0.05 : 0.1;
      camera.far = ts ? 600000 : 30000;
      camera.updateProjectionMatrix();
      ctr.enabled = true;
      ctr.update();
      startFly(currentFocus, 2.0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, camera]);

  /* ---------------- escape key ---------------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const s = useStore.getState();
      if (s.viewMode === "pov") s.exitPov();
      else s.setFocus(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => () => document.body.classList.remove("pov-active"), []);

  /* ---------------- first-person pointer / key / wheel look ---------------- */
  useEffect(() => {
    if (viewMode !== "pov") return;
    const el = gl.domElement;
    const prevTouchAction = el.style.touchAction;
    const prevCursor = el.style.cursor;
    el.style.touchAction = "none";
    el.style.cursor = "grab";

    let active = false;
    let pointerId = -1;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (active) return;
      active = true;
      pointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      povLook.dragging = true;
      el.style.cursor = "grabbing";
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!active || e.pointerId !== pointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const sens = e.pointerType === "touch" ? 0.0042 : 0.003;
      povLook.targetYaw += dx * sens;
      povLook.targetPitch += dy * sens;
      clampPovLook();
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      active = false;
      pointerId = -1;
      povLook.dragging = false;
      el.style.cursor = "grab";
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      povLook.targetFov += e.deltaY * 0.024;
      clampPovLook();
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      let handled = true;
      switch (e.key) {
        case "ArrowRight":
        case "d":
        case "D":
          povLook.targetYaw -= 0.09;
          break;
        case "ArrowLeft":
        case "a":
        case "A":
          povLook.targetYaw += 0.09;
          break;
        case "ArrowUp":
        case "w":
        case "W":
          povLook.targetPitch += 0.065;
          break;
        case "ArrowDown":
        case "s":
        case "S":
          povLook.targetPitch -= 0.065;
          break;
        case "+":
        case "=":
          povLook.targetFov -= 2.5;
          break;
        case "-":
        case "_":
          povLook.targetFov += 2.5;
          break;
        default:
          handled = false;
      }
      if (handled) {
        e.preventDefault();
        clampPovLook();
      }
    };

    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);

    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      el.style.touchAction = prevTouchAction;
      el.style.cursor = prevCursor;
      povLook.dragging = false;
    };
  }, [viewMode, gl]);

  /* ---------------- per-frame camera (priority -10: after SceneRoot -30 and Bodies -20) ---------------- */
  useFrame((_, rawDt) => {
    const ctr = controlsRef.current;
    if (!ctr) return;
    const dt = Math.min(rawDt, 0.25);
    const state = useStore.getState();

    if (state.viewMode === "pov") {
      const id = state.povBody;
      if (!id) return;
      const env = getPovEnv(id);
      const site = ensurePovSite(id);
      if (!env || !site) return;
      ctr.enabled = false;
      ctr.target.set(0, 0, 0);

      const k = 1 - Math.exp(-dt * 9);
      povLook.yaw += (povLook.targetYaw - povLook.yaw) * k;
      povLook.pitch += (povLook.targetPitch - povLook.pitch) * k;
      povLook.fov += (povLook.targetFov - povLook.fov) * k;

      camera.position.set(POV_ORIGIN.x, POV_ORIGIN.y + povGroundAtOrigin(env) + env.eyeHeight, POV_ORIGIN.z);
      camera.up.set(0, 1, 0);
      camera.rotation.order = "YXZ";
      camera.rotation.set(povLook.pitch, povLook.yaw, 0);
      if (
        Math.abs(camera.fov - povLook.fov) > 1e-3 ||
        Math.abs(camera.near - 0.1) > 1e-4 ||
        Math.abs(camera.far - 6000) > 1
      ) {
        camera.fov = povLook.fov;
        camera.near = 0.1;
        camera.far = 6000;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      return;
    }

    /* ---------------- Orbital camera ---------------- */
    if (!ctr.enabled) ctr.enabled = true;
    // Lab auto-orbit: slow cinematic turntable while Sun, Earth, Mars, or Moon is focused.
    ctr.autoRotate =
      state.viewMode === "orbit" &&
      ((state.focus === "sun" && state.sunAutoOrbit) ||
        (state.focus === "earth" && state.earthAutoOrbit) ||
        (state.focus === "mars" && state.marsAutoOrbit) ||
        (state.focus === "moon" && state.moonAutoOrbit));
    ctr.autoRotateSpeed = 0.65;
    const last = seen.current;
    const scaleChanged = state.trueScale !== last.trueScale;
    const focusChanged = state.focus !== last.focus;
    if (scaleChanged) {
      startFly(state.focus, 1.6, true);
    } else if (focusChanged) {
      // The floating origin moved to the new body: shift camera with it so the view doesn't jump.
      _delta.copy(sceneOrigin).sub(last.origin);
      camera.position.sub(_delta);
      ctr.target.sub(_delta);
      startFly(state.focus, 2.2);
    } else if (pending.current && (pending.current.id === null || registry.has(pending.current.id))) {
      startFly(pending.current.id, pending.current.dur);
    }
    last.focus = state.focus;
    last.trueScale = state.trueScale;
    last.origin.copy(sceneOrigin);

    const f = state.focus;
    const entry = f ? registry.get(f) : null;
    if (entry) entry.getPosition(_target);
    else _target.set(0, 0, 0);

    const a = anim.current;
    if (a) {
      a.t += dt;
      const prog = THREE.MathUtils.clamp(a.t / a.dur, 0, 1);
      const k = easeInOutCubic(prog);
      // Zoom evenly across orders of magnitude; the aim point closes in step with the zoom.
      const d = a.fromDist * Math.pow(a.toDist / a.fromDist, k);
      const w =
        prog >= 1 ? 0 : a.fromDist > a.toDist * 1.01 ? (d - a.toDist) / (a.fromDist - a.toDist) : 1 - k;
      ctr.target.copy(a.fromTarget).sub(_target).multiplyScalar(w).add(_target);
      _q.setFromUnitVectors(a.fromDir, a.toDir);
      _dir.copy(a.fromDir).applyQuaternion(_qId.identity().slerp(_q, k));
      camera.position.copy(ctr.target).addScaledVector(_dir, d);
      if (prog >= 1) anim.current = null;
    } else if (entry) {
      // follow: carry the camera along with the body
      _delta.copy(_target).sub(ctr.target);
      camera.position.add(_delta);
      ctr.target.copy(_target);
    }

    // No zoom limits while flying, otherwise OrbitControls clamps the flight midway.
    // Allow ultra-close 4K inspection on Earth (LEO), Mars (LMO / Olympus Mons), and Sun without clipping.
    const minFactor =
      f === "earth"
        ? state.trueScale
          ? 1.048
          : 1.095
        : f === "mars"
          ? state.trueScale
            ? 1.058
            : 1.105
          : f === "sun"
            ? state.trueScale
              ? 1.12
              : 1.18
            : state.trueScale
              ? 1.06
              : 1.3;
    ctr.minDistance = anim.current ? 0 : entry ? entry.getRadius() * minFactor : state.trueScale ? 5 : 16;
    ctr.maxDistance = anim.current ? Infinity : state.trueScale ? 900_000 : 5000;
    // If scaling up a focused planet or probe pushes it around the camera, ease out cleanly.
    if (!anim.current && entry) {
      const curDist = camera.position.distanceTo(ctr.target);
      if (curDist < ctr.minDistance && curDist > 1e-9) {
        _delta.copy(camera.position).sub(ctr.target).multiplyScalar(ctr.minDistance / curDist);
        camera.position.copy(ctr.target).add(_delta);
      }
    }

    /* Adaptive near/far with hysteresis so depth precision stays high from tiny moons
     * to Neptune, without updating the projection matrix every frame (flicker source). */
    // Preserve the 42° field on the shorter axis, including after rotation.
    const orbitFov = camera.aspect >= 1 ? 42 :
      THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(21)) / camera.aspect));
    if (camera.fov !== orbitFov) {
      camera.fov = orbitFov;
      camera.updateProjectionMatrix();
    }
    const dist = camera.position.distanceTo(ctr.target);
    const focusR = entry ? entry.getRadius() : 10;
    // Allow far to shrink cleanly for tiny true-scale probes (0.011–0.028 units) and tiny moons
    // (Phobos 0.000074) so the depth buffer remains razor-sharp with zero near-plane clipping.
    const minFar = state.trueScale ? Math.max(focusR * 1200, 0.05) : focusR < 0.35 ? Math.max(focusR * 400, 35) : 400;
    let far = state.trueScale
      ? THREE.MathUtils.clamp(Math.max(dist * 60, minFar), minFar, 900_000)
      : THREE.MathUtils.clamp(Math.max(dist * 30, focusR * 200), minFar, 300_000);
    const nearRaw = THREE.MathUtils.clamp(dist * 0.0025, focusR * 0.002, state.trueScale ? 30 : 25);
    const near = Math.max(nearRaw, far / 150_000);
    far = Math.max(far, near * 150_000);
    far = Math.min(far, 2_000_000);

    if (Math.abs(camera.near - near) / Math.max(camera.near, 1e-9) > 0.2 || Math.abs(camera.far - far) / Math.max(camera.far, 1) > 0.25) {
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
  }, -10);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={viewMode === "orbit"}
      enableDamping
      dampingFactor={0.07}
      rotateSpeed={0.55}
      zoomSpeed={0.9}
      panSpeed={0.7}
      maxDistance={900_000}
      enablePan
    />
  );
}
