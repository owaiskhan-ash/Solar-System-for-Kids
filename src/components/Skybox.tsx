import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Stars, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { milkyWayTex } from "@/data/bodies";

const GALACTIC_TILT = (60.2 * Math.PI) / 180; // galactic plane vs. ecliptic

export function Skybox() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const groupRef = useRef<THREE.Group>(null!);
  const tex = useTexture(milkyWayTex);
  useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = gl.capabilities.getMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
  }, [tex, gl]);

  // Skybox follows the camera and scales with the camera far plane so the Milky Way
  // and point stars surround you even far out at Voyager 1 (173 AU) in True to scale.
  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    g.position.copy(camera.position);
    const far = (camera as THREE.PerspectiveCamera).far || 30000;
    const unitScale = Math.max(far, 100) / 11000;
    g.scale.setScalar(unitScale);
  });

  return (
    <group ref={groupRef}>
      <mesh rotation={[GALACTIC_TILT, 0.6, 0]} renderOrder={-100} frustumCulled={false}>
        <sphereGeometry args={[9000, 96, 64]} />
        <meshBasicMaterial
          map={tex}
          side={THREE.BackSide}
          color="#c8ccd6"
          depthWrite={false}
          depthTest={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>
      {/* Point stars for depth (kept inside camera.far by the group scale) */}
      <Stars radius={2600} depth={1800} count={9000} factor={5} saturation={0.15} fade speed={0.3} />
    </group>
  );
}
