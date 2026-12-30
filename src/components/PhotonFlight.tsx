import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { TRUE_SUN_RADIUS, sceneOrigin } from "@/lib/orbit";
import { usePhoton } from "@/lib/photon";

// Clean, crisp photon packet without noisy peripheral speed streaks.
// Physics position is exact to the metre in 1:1 heliocentric coordinates;
// only the billboard halo scales with camera distance & FOV so it remains
// unmistakably visible from every zoom level (close Earth flyby to 200,000+ u).
const haloVertex = `
uniform float uSize;
varying vec2 p;
void main() {
  p = uv * 2. - 1.;
  vec4 center = modelViewMatrix * vec4(0., 0., 0., 1.);
  center.xy += position.xy * uSize;
  gl_Position = projectionMatrix * center;
}`;

const haloFragment = `
varying vec2 p;
void main() {
  float r = length(p);
  // Tiny crisp star-like core with gentle golden halo tuned so Bloom
  // never blows out behind Earth or washes the sky.
  float core = 1. - smoothstep(0.08, 0.18, r);
  float halo = exp(-r * 11.0) * 0.72;
  float mask = 1. - smoothstep(0.35, 0.62, r);
  vec3 light = vec3(1.35, 1.24, 0.98) * core + vec3(1.0, 0.72, 0.28) * halo;
  gl_FragColor = vec4(light * mask, mask);
}`;

export function PhotonFlight() {
  const markerRef = useRef<T.Group>(null!);
  const haloMatRef = useRef<T.ShaderMaterial>(null!);
  const haloUniforms = useMemo(() => ({ uSize: { value: 0.01 } }), []);
  const [right, up, orthoUp, aim, worldPos, desiredCam] = useMemo(
    () => [
      new T.Vector3(),
      new T.Vector3(0, 1, 0),
      new T.Vector3(),
      new T.Vector3(),
      new T.Vector3(),
      new T.Vector3(),
    ],
    [],
  );

  // Subtle golden trajectory ray from Sun photosphere out to outermost object (Voyager 1).
  const trailGeometry = useMemo(() => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(6), 3));
    return g;
  }, []);

  const trailMaterial = useMemo(
    () =>
      new T.LineBasicMaterial({
        color: new T.Color("#ffd07a"),
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    [],
  );

  const trailObj = useMemo(() => {
    const line = new T.Line(trailGeometry, trailMaterial);
    line.frustumCulled = false;
    line.raycast = () => null;
    return line;
  }, [trailGeometry, trailMaterial]);

  // Subtle short golden tail segment immediately behind the photon.
  const tailGeometry = useMemo(() => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(6), 3));
    return g;
  }, []);

  const tailMaterial = useMemo(
    () =>
      new T.LineBasicMaterial({
        color: new T.Color("#ffe7a8"),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    [],
  );

  const tailObj = useMemo(() => {
    const line = new T.Line(tailGeometry, tailMaterial);
    line.frustumCulled = false;
    line.raycast = () => null;
    return line;
  }, [tailGeometry, tailMaterial]);

  useFrame(({ camera }) => {
    const {
      direction,
      position,
      distance,
      endDistance,
      elapsed,
      earthTime,
      follow,
      camAngle,
    } = usePhoton.getState();

    // Place marker at exact 1:1 heliocentric coordinates (HelioRoot applies -sceneOrigin).
    markerRef.current.position.copy(position);

    // FOV-aware screen-consistent scaling with NO upper clamp so the photon stays
    // clearly visible even when zoomed far out past Neptune, Eris, or Voyager 1.
    const lens = camera as T.PerspectiveCamera;
    worldPos.copy(position).sub(sceneOrigin);
    const camDist = Math.max(0.05, lens.position.distanceTo(worldPos));
    const fovRad = T.MathUtils.degToRad(lens.fov || 42);
    const visibleH = 2 * camDist * Math.tan(fovRad * 0.5);
    // True billboard scaling via uSize uniform (previously ignored by haloVertex!).
    // Tiny, delicate pinpoint spark that smoothly scales up/down with zoom.
    const launchPulse = elapsed < 1.8 ? 1 + 0.55 * (1 - elapsed / 1.8) ** 2 : 1;
    const screenFrac = (follow ? 0.018 : 0.022) * launchPulse;
    const markerScale = Math.max(0.0015, visibleH * screenFrac);
    if (haloMatRef.current) haloMatRef.current.uniforms.uSize.value = markerScale;
    markerRef.current.scale.setScalar(markerScale);

    // Update golden trajectory ray from Sun photosphere to outermost object.
    const posAttr = trailGeometry.getAttribute("position") as T.BufferAttribute;
    posAttr.setXYZ(0, direction.x * TRUE_SUN_RADIUS, direction.y * TRUE_SUN_RADIUS, direction.z * TRUE_SUN_RADIUS);
    posAttr.setXYZ(1, direction.x * endDistance, direction.y * endDistance, direction.z * endDistance);
    posAttr.needsUpdate = true;

    // Short golden wake tail (clamped so it never passes behind the Sun photosphere).
    const tailLen = Math.min(Math.max(0, distance - TRUE_SUN_RADIUS), markerScale * 2.2);
    const tailAttr = tailGeometry.getAttribute("position") as T.BufferAttribute;
    tailAttr.setXYZ(
      0,
      position.x - direction.x * tailLen,
      position.y - direction.y * tailLen,
      position.z - direction.z * tailLen,
    );
    tailAttr.setXYZ(1, position.x, position.y, position.z);
    tailAttr.needsUpdate = true;

    // Only lock camera for fixed preset angles; Chase mode is handled by CameraRig
    // so the user can freely rotate 360° and zoom while riding alongside the photon.
    if (!follow || camAngle === "chase") return;

    // Rectified orthonormal basis locked to ecliptic north (zero roll).
    right.crossVectors(direction, up).normalize();
    orthoUp.crossVectors(right, direction).normalize();

    const smooth = T.MathUtils.smoothstep;
    const timeRatio = earthTime > 0 ? elapsed / earthTime : 0;
    const nearSun = 1 - smooth(distance, TRUE_SUN_RADIUS, TRUE_SUN_RADIUS + 40);
    const nearEarth = smooth(timeRatio, 0.85, 0.98) * (1 - smooth(timeRatio, 1.02, 1.2));

    // Adaptive framing distance so both the Sun launch and tight Earth flyby read clearly.
    const baseReach =
      camAngle === "earth"
        ? 0.24
        : 0.34 + (1 - nearEarth) * 1.4 + nearSun * 14.0;

    desiredCam.copy(worldPos);
    aim.copy(worldPos);

    switch (camAngle) {
      case "side":
        desiredCam
          .addScaledVector(right, baseReach * 1.05)
          .addScaledVector(orthoUp, baseReach * 0.14);
        break;
      case "front":
        desiredCam
          .addScaledVector(direction, baseReach * 0.88)
          .addScaledVector(right, baseReach * 0.32)
          .addScaledVector(orthoUp, baseReach * 0.24);
        aim.addScaledVector(direction, -baseReach * 0.45);
        break;
      case "top":
        desiredCam
          .addScaledVector(orthoUp, baseReach * 1.15)
          .addScaledVector(direction, -baseReach * 0.18);
        break;
      case "earth":
        desiredCam
          .addScaledVector(direction, -baseReach * 0.55)
          .addScaledVector(right, baseReach * 0.82)
          .addScaledVector(orthoUp, baseReach * 0.25);
        aim.addScaledVector(right, -0.025);
        break;
    }

    lens.position.copy(desiredCam);
    lens.up.copy(up);
    lens.lookAt(aim);

    if (lens.near !== 0.004 || lens.far !== 600000) {
      lens.near = 0.004;
      lens.far = 600000;
      lens.updateProjectionMatrix();
    }
  }, 0);

  return (
    <>
      <primitive object={trailObj} />
      <primitive object={tailObj} />
      <group ref={markerRef}>
        <mesh frustumCulled={false} raycast={() => null} renderOrder={20}>
          <planeGeometry args={[1.0, 1.0]} />
          <shaderMaterial
            ref={haloMatRef}
            uniforms={haloUniforms}
            vertexShader={haloVertex}
            fragmentShader={haloFragment}
            transparent
            depthWrite={false}
            blending={T.AdditiveBlending}
          />
        </mesh>
        {/* Invisible generous hit-target so clicking the photon engages Follow mode */}
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            usePhoton.getState().setFollow(true);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "";
          }}
        >
          <sphereGeometry args={[0.9, 12, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}
