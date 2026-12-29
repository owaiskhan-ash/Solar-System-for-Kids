import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { angularSpeedAtRadius } from "@/lib/orbit";
import { clock } from "@/lib/clock";

interface BeltProps {
  count: number;
  inner: number;
  outer: number;
  thickness: number;
  minSize: number;
  maxSize: number;
  color: string;
  seed: number;
  roughness?: number;
  inclination?: number;
  trueScale?: boolean;
}

/** Deterministic PRNG so belts look identical every load */
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Thousands of tumbling rocks orbiting on the GPU: orbit parameters are
 * instanced attributes, Keplerian motion is evaluated in the vertex shader.
 */
export function Belt({
  count,
  inner,
  outer,
  thickness,
  minSize,
  maxSize,
  color,
  seed,
  roughness = 0.95,
  inclination = 0,
  trueScale = false,
}: BeltProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null!);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);

  const geometry = useMemo(() => {
    const rand = mulberry32(seed * 7919);
    // IcosahedronGeometry is already non-indexed; jitter each unique vertex radially for a lumpy rock
    const nonIndexed = new THREE.IcosahedronGeometry(1, 0);
    const p = nonIndexed.attributes.position as THREE.BufferAttribute;
    const seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const k = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
      let s = seen.get(k);
      if (s === undefined) {
        s = 0.7 + rand() * 0.6;
        seen.set(k, s);
      }
      p.setXYZ(i, x * s, y * s, z * s);
    }
    nonIndexed.computeVertexNormals();
    return nonIndexed;
  }, [seed]);

  const orbitAttr = useMemo(() => {
    const rand = mulberry32(seed);
    const arr = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      // bias radius toward the middle of the belt
      const u = (rand() + rand() + rand()) / 3;
      const r = inner + (outer - inner) * u;
      const angle = rand() * Math.PI * 2;
      const speed = angularSpeedAtRadius(r, trueScale) * (0.92 + rand() * 0.16);
      const gauss = (rand() + rand() + rand() + rand() - 2) / 2;
      const y = gauss * thickness * (0.4 + u);
      arr[i * 4 + 0] = r;
      arr[i * 4 + 1] = angle;
      arr[i * 4 + 2] = speed;
      arr[i * 4 + 3] = y;
    }
    return new THREE.InstancedBufferAttribute(arr, 4);
  }, [count, inner, outer, thickness, seed, trueScale]);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0.08,
      flatShading: true,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
           attribute vec4 aOrbit;
           uniform float uTime;`,
        )
        .replace(
          "#include <project_vertex>",
          `vec4 mvPosition = vec4( transformed, 1.0 );
           #ifdef USE_INSTANCING
             mvPosition = instanceMatrix * mvPosition;
             float ang = aOrbit.y + uTime * aOrbit.z;
             mvPosition.xyz += vec3(cos(ang) * aOrbit.x, aOrbit.w, -sin(ang) * aOrbit.x);
           #endif
           mvPosition = modelViewMatrix * mvPosition;
           gl_Position = projectionMatrix * mvPosition;`,
        );
    };
    mat.customProgramCacheKey = () => `belt-${seed}`;
    return mat;
  }, [color, roughness, seed, uniforms]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    const rand = mulberry32(seed + 1);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const zero = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      e.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
      q.setFromEuler(e);
      const base = minSize + Math.pow(rand(), 2.2) * (maxSize - minSize);
      s.set(base * (0.6 + rand() * 0.8), base * (0.6 + rand() * 0.8), base * (0.6 + rand() * 0.8));
      m.compose(zero, q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    geometry.setAttribute("aOrbit", orbitAttr);
  }, [count, seed, minSize, maxSize, geometry, orbitAttr]);

  useFrame(() => {
    uniforms.uTime.value = clock.days % 1e6;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, count]}
      frustumCulled={false}
      rotation={[inclination, 0, 0]}
      raycast={() => null}
    />
  );
}
