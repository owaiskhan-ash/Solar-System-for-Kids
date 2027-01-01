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
import { usePhoton } from "@/lib/photon";
import { registry, useStore } from "@/store";
import { useCompareStore } from "@/lib/compareStore";
import { COMPARE_MAX_RADIUS, computeLineupLayout } from "@/data/comparePhysics";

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
  const wasCompare = useRef(false);
  const compareMode = useCompareStore((s) => s.mode);
  const compareSelectedIds = useCompareStore((s) => s.selectedIds);
  const compareShowRings = useCompareStore((s) => s.showRings);
  const compareAlign = useCompareStore((s) => s.align);
  const compareFocusedId = useCompareStore((s) => s.focusedId);
  const compareFocusNonce = useCompareStore((s) => s.focusNonce);
  const compareFly = useRef<{
    active: boolean;
    t: number;
    dur: number;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    fromSph: THREE.Spherical;
    toSph: THREE.Spherical;
  }>({
    active: false,
    t: 0,
    dur: 1.05,
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(0, 0, 0),
    fromSph: new THREE.Spherical(90, Math.PI / 2, 0),
    toSph: new THREE.Spherical(90, Math.PI / 2, 0),
  });
  const wasFollowing = useRef(false);
  const wasChasing = useRef(false);
  const chaseIntro = useRef<{ t: number; dur: number; active: boolean }>({ t: 0, dur: 2.6, active: false });
  const prevPhotonScene = useRef(new THREE.Vector3());
  const _photonScene = useRef(new THREE.Vector3());
  const _chaseRight = useRef(new THREE.Vector3());
  const _chaseOrthoUp = useRef(new THREE.Vector3());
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
        else if (id === "parker") toDir.set(0.95, 0.42, 0.88); // carbon heat shield + solar wings
        else if (id === "galileo") toDir.set(0.85, 0.48, 0.86); // gold umbrella antenna + boom
        else toDir.set(0.45, 0.72, 0.52); // ISS zenith 3/4
        toDir.normalize().applyQuaternion(q);
      } else if (id === "halley") {
        // Broadside 3/4 view perpendicular to the Sun-comet tail axis so both tails sweep across frame
        const helio = entry.getHelioPosition ? entry.getHelioPosition(_target) : _target.set(1, 0, 0);
        const sideX = -helio.z;
        const sideZ = helio.x;
        toDir.set(sideX, Math.hypot(sideX, sideZ) * 0.38, sideZ);
        if (toDir.lengthSq() < 1e-6) toDir.set(0.65, 0.38, 0.65);
        toDir.normalize();
      } else if (id === "oumuamua") {
        // Low 3/4 framing showcasing ESO's elongated 5.8:1 interstellar silhouette
        toDir.set(0.76, 0.36, 0.54).normalize();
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
          : id === "halley"
            ? radius * 4.8 + 0.6
            : id === "oumuamua"
              ? radius * 3.0 + 0.3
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

  /* ---------------- enter / leave 3D Size Compare ---------------- */
  useEffect(() => {
    const ctr = controlsRef.current;
    if (!ctr) return;
    if (viewMode === "compare") {
      if (!wasCompare.current) {
        savedPose.current = {
          pos: camera.position.clone(),
          quat: camera.quaternion.clone(),
          target: ctr.target.clone(),
        };
        anim.current = null;
        pending.current = null;
        wasCompare.current = true;
        camera.fov = 40;
        camera.near = 0.01;
        camera.far = 150000;
        camera.up.set(0, 1, 0);
        camera.updateProjectionMatrix();
        ctr.enabled = true;
      }
      const aspect = Math.max(camera.aspect || 1.6, 0.5);
      const vFovRad = (camera.fov * Math.PI) / 180;
      const tanV = Math.tan(vFovRad * 0.5);
      const tanH = tanV * aspect;

      let goalTargetX = 0;
      let goalTargetY = 0;
      let goalTargetZ = 0;
      let goalOffsetX = 0;
      let goalOffsetY = 10;
      let goalOffsetZ = 64;
      let goalDist = 64;
      let minD = 4;

      if (compareMode === "fit") {
        const radiusSpan = COMPARE_MAX_RADIUS * (compareShowRings ? 1.85 : 1.25);
        goalDist = Math.max(radiusSpan / tanV, radiusSpan / tanH) * 1.32;
        goalOffsetX = 0;
        goalOffsetY = goalDist * 0.24;
        goalOffsetZ = goalDist;
        minD = COMPARE_MAX_RADIUS * 1.35;
      } else {
        const layout = computeLineupLayout(compareSelectedIds, compareShowRings, compareAlign);
        const focused = compareFocusedId
          ? layout.items.find((it) => it.id === compareFocusedId)
          : undefined;
        if (focused) {
          goalTargetX = focused.x;
          goalTargetY = focused.y;
          goalTargetZ = focused.z;
          const r = Math.max(focused.radius, 0.02);
          // Hero 3/4 terminator close-up so sunlit limb + shadowed night side look like a NASA probe flyby
          goalDist = Math.max(r * 3.65, 0.12);
          goalOffsetX = goalDist * 0.22;
          goalOffsetY = goalDist * 0.10;
          goalOffsetZ = goalDist * 0.97;
          minD = Math.max(r * 1.45, 0.02);
          camera.near = Math.max(r * 0.015, 0.0005);
          camera.updateProjectionMatrix();
        } else {
          // Straight-on cinematic scale framing so every world (including Sun) aligns cleanly against the backdrop graph
          const halfW = layout.totalWidth * 0.53;
          const halfH = layout.maxHeight * 0.55;
          goalDist = Math.max(halfH / tanV, halfW / tanH) * 1.14;
          goalTargetX = 0;
          goalTargetY = compareAlign === "baseline" ? layout.floorY + layout.maxBodyRadius : 0;
          goalTargetZ = 0;
          goalOffsetX = 0;
          goalOffsetY = goalDist * 0.025;
          goalOffsetZ = goalDist;
          minD = 0.05;
          camera.near = Math.max(goalDist * 0.0005, 0.01);
          camera.updateProjectionMatrix();
        }
      }

      ctr.minDistance = minD;
      ctr.maxDistance = Math.max(goalDist * 5.0, 2500);

      const toTargetVec = new THREE.Vector3(goalTargetX, goalTargetY, goalTargetZ);
      const toOffsetVec = new THREE.Vector3(goalOffsetX, goalOffsetY, goalOffsetZ);

      if (compareFocusNonce === 0 && !compareFly.current.active) {
        camera.position.copy(toTargetVec).add(toOffsetVec);
        ctr.target.copy(toTargetVec);
        ctr.update();
      } else {
        const fromOffset = camera.position.clone().sub(ctr.target);
        if (fromOffset.lengthSq() < 1e-4) fromOffset.set(0, 10, 60);
        const fromSph = new THREE.Spherical().setFromVector3(fromOffset);
        const toSph = new THREE.Spherical().setFromVector3(toOffsetVec);
        // Take shortest angular arc around Y (smooth 90° swing!)
        let dTheta = toSph.theta - fromSph.theta;
        while (dTheta > Math.PI) dTheta -= Math.PI * 2;
        while (dTheta < -Math.PI) dTheta += Math.PI * 2;
        toSph.theta = fromSph.theta + dTheta;

        compareFly.current.active = true;
        compareFly.current.t = 0;
        compareFly.current.dur = Math.abs(dTheta) > 0.4 ? 1.15 : 0.85;
        compareFly.current.fromTarget.copy(ctr.target);
        compareFly.current.toTarget.copy(toTargetVec);
        compareFly.current.fromSph.copy(fromSph);
        compareFly.current.toSph.copy(toSph);
      }
    } else if (wasCompare.current) {
      wasCompare.current = false;
      compareFly.current.active = false;
      const p = savedPose.current;
      if (p) {
        camera.position.copy(p.pos);
        camera.quaternion.copy(p.quat);
        ctr.target.copy(p.target);
      }
      savedPose.current = null;
      const ts = useStore.getState().trueScale;
      camera.fov = 42;
      camera.near = ts ? 0.05 : 0.1;
      camera.far = ts ? 600000 : 30000;
      camera.updateProjectionMatrix();
      ctr.enabled = true;
      ctr.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, compareMode, compareSelectedIds, compareShowRings, compareAlign, compareFocusedId, compareFocusNonce, camera]);

  /* ---------------- escape key ---------------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const s = useStore.getState();
      if (s.viewMode === "pov") s.exitPov();
      else if (s.viewMode === "compare") s.exitCompare();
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

    if (state.viewMode === "compare") {
      const cf = compareFly.current;
      if (cf.active) {
        cf.t = Math.min(cf.dur, cf.t + dt);
        const k = easeInOutCubic(cf.t / cf.dur);
        ctr.target.lerpVectors(cf.fromTarget, cf.toTarget, k);
        const r = THREE.MathUtils.lerp(cf.fromSph.radius, cf.toSph.radius, k);
        const phi = THREE.MathUtils.lerp(cf.fromSph.phi, cf.toSph.phi, k);
        const theta = THREE.MathUtils.lerp(cf.fromSph.theta, cf.toSph.theta, k);
        _delta.setFromSphericalCoords(r, phi, theta);
        camera.position.copy(ctr.target).add(_delta);
        if (cf.t >= cf.dur) cf.active = false;
      }
      const dist = camera.position.distanceTo(ctr.target);
      const desiredNear = Math.max(Math.min(dist * 0.005, 0.05), 0.0005);
      if (Math.abs(camera.near - desiredNear) / Math.max(camera.near, 1e-6) > 0.25) {
        camera.near = desiredNear;
        camera.updateProjectionMatrix();
      }
      ctr.autoRotate = false;
      ctr.enabled = true;
      ctr.update();
      return;
    }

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

    /* ---------------- Photon Follow & free-orbit Chase mode ---------------- */
    const photon = usePhoton.getState();
    const isLockedPreset = photon.active && photon.follow && photon.camAngle !== "chase";
    const isChase = photon.active && photon.follow && photon.camAngle === "chase";

    if (isLockedPreset) {
      wasFollowing.current = true;
      wasChasing.current = false;
      anim.current = null;
      pending.current = null;
      ctr.enabled = false;
      return;
    }

    if (isChase) {
      const pScene = _photonScene.current.copy(photon.position).sub(sceneOrigin);
      if (!wasChasing.current) {
        wasChasing.current = true;
        wasFollowing.current = false;
        anim.current = null;
        pending.current = null;
        // Initialize Chase camera right behind the photon, then let the user freely orbit/zoom.
        const r = _chaseRight.current.crossVectors(photon.direction, camera.up.set(0, 1, 0)).normalize();
        const oUp = _chaseOrthoUp.current.crossVectors(r, photon.direction).normalize();
        // Start in front of the photon looking back at the boiling Sun surface,
        // then smoothly flip around the photon into max zoomed-in Chase mode (0.04 u).
        const doIntro = photon.elapsed < 5;
        chaseIntro.current = { t: 0, dur: 3.6, active: doIntro };
        if (doIntro) {
          camera.position
            .copy(pScene)
            .addScaledVector(photon.direction, 1.45)
            .addScaledVector(r, -0.35)
            .addScaledVector(oUp, 0.08);
        } else {
          const initDist = 0.04;
          camera.position
            .copy(pScene)
            .addScaledVector(photon.direction, -initDist * 0.45)
            .addScaledVector(r, initDist * 0.85)
            .addScaledVector(oUp, initDist * 0.28);
        }
        ctr.target.copy(pScene);
        prevPhotonScene.current.copy(pScene);
        ctr.minDistance = 0.04;
        ctr.maxDistance = Infinity;
        camera.near = 0.004;
        camera.far = 600000;
        camera.updateProjectionMatrix();
        ctr.enabled = true;
        ctr.enableDamping = false;
        ctr.update();
        ctr.enableDamping = true;
      } else {
        // Carry both camera and orbit target forward with the photon while preserving user rotation.
        _delta.copy(pScene).sub(prevPhotonScene.current);
        prevPhotonScene.current.copy(pScene);

        const intro = chaseIntro.current;
        if (intro.active) {
          intro.t = Math.min(intro.dur, intro.t + dt);
          const k = easeInOutCubic(intro.t / intro.dur);
          const r = _chaseRight.current.crossVectors(photon.direction, camera.up.set(0, 1, 0)).normalize();
          const oUp = _chaseOrthoUp.current.crossVectors(r, photon.direction).normalize();
          // Smoothly arc 180° around the photon (Front looking at Sun -> max zoomed-in Chase).
          const az = THREE.MathUtils.lerp(-0.24, Math.PI - 1.08, k);
          const radius = THREE.MathUtils.lerp(1.49, 0.038, k);
          const upOff = THREE.MathUtils.lerp(0.08, 0.011, k);
          camera.position
            .copy(pScene)
            .addScaledVector(photon.direction, Math.cos(az) * radius)
            .addScaledVector(r, Math.sin(az) * radius)
            .addScaledVector(oUp, upOff);
          ctr.target.copy(pScene);
          if (intro.t >= intro.dur) intro.active = false;
        } else {
          camera.position.add(_delta);
          ctr.target.add(_delta);
        }

        if (!ctr.enabled) ctr.enabled = true;
        ctr.minDistance = 0.04;
        ctr.maxDistance = Infinity;
        ctr.update();
      }
      return;
    }

    if (wasChasing.current) {
      wasChasing.current = false;
    }
    if (wasFollowing.current) {
      wasFollowing.current = false;
      if (photon.active) {
        ctr.target.copy(photon.position).sub(sceneOrigin);
      }
      ctr.minDistance = 0.04;
      ctr.maxDistance = Infinity;
      camera.near = 0.004;
      camera.far = 600000;
      camera.updateProjectionMatrix();
      ctr.enabled = true;
      ctr.enableDamping = false;
      ctr.update();
      ctr.enableDamping = true;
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
    // Keep the Sun (at -sceneOrigin) inside the far plane when zoomed into planets so it never
    // vanishes behind them, as long as the depth ratio stays safe against near-plane clipping.
    const sunDx = camera.position.x + sceneOrigin.x;
    const sunDy = camera.position.y + sceneOrigin.y;
    const sunDz = camera.position.z + sceneOrigin.z;
    const sunDist = Math.sqrt(sunDx * sunDx + sunDy * sunDy + sunDz * sunDz);
    const sunNeedFar = sunDist * 1.25 + (state.trueScale ? 500 : 120);
    const maxDepthRatio = 300_000;
    if (sunNeedFar <= dist * 250_000) {
      far = Math.max(far, Math.min(sunNeedFar, 2_000_000));
    }
    const nearRaw = THREE.MathUtils.clamp(dist * 0.0025, focusR * 0.002, state.trueScale ? 30 : 25);
    const near = Math.max(nearRaw, far / maxDepthRatio);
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
      onStart={() => { chaseIntro.current.active = false; compareFly.current.active = false; }}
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
