import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { registry, useStore } from "@/store";
import { easeInOutCubic } from "@/lib/orbit";

export const OVERVIEW_POS = new THREE.Vector3(0, 150, 360);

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

export function CameraRig() {
  const controlsRef = useRef<OrbitControlsImpl>(null!);
  const camera = useThree((s) => s.camera);
  const focus = useStore((s) => s.focus);
  const anim = useRef<FlyAnim | null>(null);
  const focusRef = useRef<string | null>(null);

  // Fly-to when the focus changes
  useEffect(() => {
    focusRef.current = focus;
    const ctr = controlsRef.current;
    if (!ctr) return;
    if (focus) {
      const entry = registry.get(focus);
      if (!entry) return;
      entry.getPosition(_target);
      const radius = entry.getRadius();
      const dir = camera.position.clone().sub(_target);
      if (dir.lengthSq() < 1e-6) dir.set(0.3, 0.4, 1);
      dir.normalize();
      dir.y = Math.max(dir.y, 0.38); // approach from above the ecliptic – shows rings & cloud bands
      dir.normalize();
      const dist = focus === "sun" ? radius * 4.5 : radius * 4.2 + 0.4;
      anim.current = {
        t: 0,
        dur: 2.0,
        fromPos: camera.position.clone(),
        fromTarget: ctr.target.clone(),
        offset: dir.multiplyScalar(dist),
      };
    } else {
      anim.current = {
        t: 0,
        dur: 2.0,
        fromPos: camera.position.clone(),
        fromTarget: ctr.target.clone(),
        offset: null,
      };
    }
  }, [focus, camera]);

  // Cinematic intro: start far above the ecliptic and glide into the overview
  useEffect(() => {
    const ctr = controlsRef.current;
    if (!ctr) return;
    camera.position.set(-900, 700, 1500);
    anim.current = {
      t: -0.6, // small hold before the move starts
      dur: 5.5,
      fromPos: camera.position.clone(),
      fromTarget: new THREE.Vector3(0, 0, 0),
      offset: null,
    };
    (window as unknown as { __solCam?: THREE.Camera }).__solCam = camera;
  }, [camera]);

  // Escape exits focus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") useStore.getState().setFocus(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useFrame((_, dt) => {
    const ctr = controlsRef.current;
    if (!ctr) return;
    const f = focusRef.current;
    const entry = f ? registry.get(f) : null;
    if (entry) entry.getPosition(_target);
    else _target.set(0, 0, 0);

    const a = anim.current;
    if (a) {
      a.t += Math.min(dt, 0.1);
      const k = easeInOutCubic(THREE.MathUtils.clamp(a.t / a.dur, 0, 1));
      if (a.offset) _desired.copy(_target).add(a.offset);
      else _desired.copy(OVERVIEW_POS);
      camera.position.lerpVectors(a.fromPos, _desired, k);
      ctr.target.lerpVectors(a.fromTarget, _target, k);
      if (a.t >= a.dur) anim.current = null;
    } else if (entry) {
      // follow: carry the camera along with the body
      _delta.copy(_target).sub(ctr.target);
      camera.position.add(_delta);
      ctr.target.copy(_target);
    }

    // dynamic near plane keeps depth precision high both up-close and system-wide
    const dist = camera.position.distanceTo(ctr.target);
    const near = THREE.MathUtils.clamp(dist * 0.004, 0.02, 25);
    const cam = camera as THREE.PerspectiveCamera;
    if (Math.abs(cam.near - near) > 1e-4) {
      cam.near = near;
      cam.updateProjectionMatrix();
    }
    ctr.minDistance = entry ? entry.getRadius() * 1.3 : 16;
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      rotateSpeed={0.55}
      zoomSpeed={0.9}
      panSpeed={0.7}
      maxDistance={5000}
      enablePan
    />
  );
}
