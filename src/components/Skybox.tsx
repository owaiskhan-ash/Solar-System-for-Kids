import { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { Stars, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { milkyWayTex } from "@/data/bodies";

const GALACTIC_TILT = (60.2 * Math.PI) / 180; // galactic plane vs. ecliptic

export function Skybox() {
  const gl = useThree((s) => s.gl);
  const tex = useTexture(milkyWayTex);
  useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = gl.capabilities.getMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
  }, [tex, gl]);

  return (
    <group>
      <mesh rotation={[GALACTIC_TILT, 0.6, 0]} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[9000, 96, 64]} />
        <meshBasicMaterial map={tex} side={THREE.BackSide} color="#c8ccd6" depthWrite={false} fog={false} />
      </mesh>
      {/* Point stars for depth & parallax */}
      <Stars radius={2600} depth={1800} count={9000} factor={5} saturation={0.15} fade speed={0.3} />
    </group>
  );
}
