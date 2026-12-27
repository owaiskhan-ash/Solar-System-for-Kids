import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { getPovEnv, povGroundAtOrigin } from "@/data/pov";
import {
  easeInOutCubic,
  helioSceneRoot,
  OVERVIEW_POS,
  sceneOrigin,
  TRUE_OVERVIEW_POS,
} from "@/lib/orbit";
import { clampPovLook, ensurePovSite, POV_ORIGIN, povLook } from "@/lib/pov";
import { registry, useStore } from "@/store";

export { OVERVIEW_POS };

interface FlyAnim {
  t: number;
  dur: number;
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  offset: THREE.Vector3 | null; // relative to the focused body, null = overview
}

const _target = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _rebaseOrigin = new THREE.Vector3();
const _rebaseDelta = new THREE.Vector3();

let booted = false;

export function CameraRig() {
  const controlsRef = useRef<OrbitControlsImpl>(null!);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const focus = useStore((s) => s.focus);
  const viewMode = useStore((s) => s.viewMode);
  const trueScale = useStore((s) => s.trueScale);

  const anim = useRef<FlyAnim | null>(null);
  const pending = useRef<{ id: string | null; dur: number } | null>(null);
  const focusRef = useRef<string | null>(focus);
  const firstFlightRef = useRef(true);
  const firstBootRef = useRef(false);
  const wasPov = useRef(false);
  const savedPose = useRef<{ pos: THREE.Vector3; quat: THREE.Quaternion; target: THREE.Vector3 } | null>(null);
  const prevTrueScale = useRef(trueScale);

  /** Rebase sceneOrigin immediately (shifting camera & target with the scene so the image never jumps). */
  const rebaseSceneTo = (id: string | null) => {
    const ctr = controlsRef.current;
    if (id) {
      const entry = registry.get(id);
      if (entry?.getHelioPosition) entry.getHelioPosition(_rebaseOrigin);
      else _rebaseOrigin.set(0, 0, 0);
    } else {
      _rebaseOrigin.set(0, 0, 0);
    }
    _rebaseDelta.copy(_rebaseOrigin).sub(sceneOrigin); // how much sceneOrigin changed
    sceneOrigin.copy(_rebaseOrigin);
    if (helioSceneRoot.current) helioSceneRoot.current.position.copy(sceneOrigin).negate();
    if (_rebaseDelta.lengthSq() > 0) {
      camera.position.sub(_rebaseDelta);
      if (ctr) ctr.target.sub(_rebaseDelta);
      if (anim.current) {
        anim.current.fromPos.sub(_rebaseDelta);
        anim.current.fromTarget.sub(_rebaseDelta);
      }
    }
  };

  /* ---------------- fly-to helpers ---------------- */
  const startFly = (id: string | null, dur = 2.0) => {
    const ctr = controlsRef.current;
    if (!ctr) return;
    const st = useStore.getState();
    if (id) {
      const entry = registry.get(id);
      if (!entry) {
        pending.current = { id, dur };
        return;
      }
      entry.getPosition(_target);
      const radius = entry.getRadius();
      const dir = camera.position.clone().sub(_target);
      if (dir.lengthSq() < 1e-20) dir.set(0.3, 0.4, 1);
      dir.normalize();
      dir.y = Math.max(dir.y, 0.32);
      dir.normalize();
      const dist =
        id === "sun"
          ? radius * 4.6
          : st.trueScale
            ? radius * 4.4 // exact proportion in true scale — never drowned by an additive floor
            : radius * 4.2 + 0.4;
      anim.current = {
        t: 0,
        dur,
        fromPos: camera.position.clone(),
        fromTarget: ctr.target.clone(),
        offset: dir.multiplyScalar(dist),
      };
    } else {
      anim.current = {
        t: 0,
        dur,
        fromPos: camera.position.clone(),
        fromTarget: ctr.target.clone(),
        offset: null, // overview position depends on scale mode
      };
    }
  };

  const scheduleFly = (id: string | null, dur = 2.0) => {
    if (id && !registry.has(id)) {
      pending.current = { id, dur };
      return;
    }
    pending.current = null;
    startFly(id, dur);
  };

  /* ---------------- initial camera pose ---------------- */
  useEffect(() => {
    const ctr = controlsRef.current;
    if (!ctr) return;
    const firstBoot = !booted;
    firstBootRef.current = firstBoot;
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
  }, [camera]);

  /* ---------------- focus changes ---------------- */
  useEffect(() => {
    const firstRun = firstFlightRef.current;
    firstFlightRef.current = false;
    focusRef.current = focus;
    prevTrueScale.current = trueScale;
    if (useStore.getState().viewMode === "pov") return;

    if (focus) rebaseSceneTo(focus);
    else rebaseSceneTo(null);

    if (firstRun) {
      if (focus) {
        scheduleFly(focus, firstBootRef.current ? 4.2 : 2.0);
      } else if (firstBootRef.current) {
        const ctr = controlsRef.current;
        if (!ctr) return;
        anim.current = {
          t: -0.4, // brief hold like the original cinematic intro
          dur: 5.0,
          fromPos: camera.position.clone(),
          fromTarget: ctr.target.clone(),
          offset: null,
        };
      }
      return;
    }
    scheduleFly(focus, 2.2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, camera]);

  /* ---------------- true-to-scale toggle re-frames cleanly ---------------- */
  useEffect(() => {
    if (prevTrueScale.current === trueScale) return;
    prevTrueScale.current = trueScale;
    if (useStore.getState().viewMode !== "orbit") return;
    const currentFocus = useStore.getState().focus;
    if (currentFocus) rebaseSceneTo(currentFocus);
    else rebaseSceneTo(null);
    scheduleFly(currentFocus, 2.4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trueScale, camera]);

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
      focusRef.current = currentFocus;
      if (currentFocus) rebaseSceneTo(currentFocus);
      else rebaseSceneTo(null);
      // Force near/far refresh after POV
      camera.near = ts ? 0.05 : 0.1;
      camera.far = ts ? 600000 : 30000;
      camera.updateProjectionMatrix();
      ctr.enabled = true;
      ctr.update();
      scheduleFly(currentFocus, 2.0);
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
    // Moon Lab auto-orbit: slow cinematic turntable while the Moon is focused.
    ctr.autoRotate = state.viewMode === "orbit" && state.focus === "moon" && state.moonAutoOrbit;
    ctr.autoRotateSpeed = 0.7;
    focusRef.current = state.focus;

    if (pending.current) {
      const p = pending.current;
      if (p.id === null || registry.has(p.id)) {
        pending.current = null;
        startFly(p.id, p.dur);
      }
    }

    const f = state.focus;
    const entry = f ? registry.get(f) : null;
    if (entry) entry.getPosition(_target);
    else _target.set(0, 0, 0);

    const a = anim.current;
    if (a) {
      a.t += dt;
      const prog = THREE.MathUtils.clamp(a.t / a.dur, 0, 1);
      const k = easeInOutCubic(prog);
      if (a.offset) {
        _desired.copy(_target).add(a.offset);
      } else {
        _desired.copy(state.trueScale ? TRUE_OVERVIEW_POS : OVERVIEW_POS);
      }
      camera.position.lerpVectors(a.fromPos, _desired, k);
      ctr.target.lerpVectors(a.fromTarget, _target, k);
      if (a.t >= a.dur) anim.current = null;
    } else if (entry) {
      // follow: carry the camera along with the body
      _delta.copy(_target).sub(ctr.target);
      camera.position.add(_delta);
      ctr.target.copy(_target);
    }

    ctr.minDistance = entry ? entry.getRadius() * (state.trueScale ? 1.06 : 1.3) : state.trueScale ? 5 : 16;
    ctr.maxDistance = state.trueScale ? 900_000 : 5000;
    // If scaling up a focused planet or probe pushes it around the camera, ease out cleanly.
    if (!a && entry) {
      const curDist = camera.position.distanceTo(ctr.target);
      if (curDist < ctr.minDistance && curDist > 1e-9) {
        _delta.copy(camera.position).sub(ctr.target).multiplyScalar(ctr.minDistance / curDist);
        camera.position.copy(ctr.target).add(_delta);
      }
    }

    /* Adaptive near/far with hysteresis so depth precision stays high from tiny moons
     * to Neptune, without updating the projection matrix every frame (flicker source). */
    if (camera.fov !== 42) {
      camera.fov = 42;
      camera.updateProjectionMatrix();
    }
    const dist = camera.position.distanceTo(ctr.target);
    const focusR = entry ? entry.getRadius() : 10;
    // Allow far to shrink cleanly for tiny true-scale probes (0.011–0.028 units) and tiny moons
    // (Phobos 0.000074) so the depth buffer remains razor-sharp with zero near-plane clipping.
    const minFar = state.trueScale ? Math.max(focusR * 1200, 0.05) : 400;
    let far = state.trueScale
      ? THREE.MathUtils.clamp(Math.max(dist * 60, minFar), minFar, 900_000)
      : THREE.MathUtils.clamp(Math.max(dist * 30, focusR * 200), 400, 300_000);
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
