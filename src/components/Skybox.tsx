import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { milkyWayTex } from "@/data/bodies";

const GALACTIC_TILT = (60.2 * Math.PI) / 180; // galactic plane vs. ecliptic

export function Skybox() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const groupRef = useRef<THREE.Group>(null!);
  const tex = useMaps("sky", [milkyWayTex])[0];
  useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = gl.capabilities.getMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
  }, [tex, gl]);

  const starGeometry = useMemo(() => {
    const count = 7000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.randomDirection().multiplyScalar(2600 + Math.random() * 1800);
      v.toArray(pos, i * 3);
      const b = 0.25 + Math.pow(Math.random(), 3) * 0.75;
      col.set([b, b, b * (0.9 + Math.random() * 0.15)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, []);

  useEffect(() => () => starGeometry.dispose(), [starGeometry]);

  // Skybox follows the camera and scales with the camera far plane so the Milky Way
  // and point stars surround you even far out at Voyager 1 (173 AU) in True to scale.
  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    g.position.copy(camera.position);
    const far = (camera as THREE.PerspectiveCamera).far || 30000;
    const unitScale = far / 11000; // never clamp: a larger sky would be cut off by the far plane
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
      {/* Fixed pixel size, so stars stay pin-sharp at any scene scale */}
      <points geometry={starGeometry} renderOrder={-99} frustumCulled={false}>
        <pointsMaterial size={1.5} sizeAttenuation={false} vertexColors transparent depthWrite={false} toneMapped={false} />
      </points>
    </group>
  );
}
