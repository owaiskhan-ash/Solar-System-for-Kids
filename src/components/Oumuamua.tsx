import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import {
  OUMUAMUA_COLOR,
  OUMUAMUA_ID,
  oumuamuaHelioPosition,
  oumuamuaHyperbolaPath,
  oumuamuaLengthUnits,
} from "@/data/oumuamua";
import { areExternalAssetsUnavailable, download } from "@/lib/assets";
import { clock } from "@/lib/clock";
import { gunzipSync } from "fflate";
import { GLTFLoader, type GLTF } from "three-stdlib";
import { registry, useStore } from "@/store";

const _pos = new THREE.Vector3();

export function Oumuamua() {
  const rootRef = useRef<THREE.Group>(null!);
  const modelWrapRef = useRef<THREE.Group>(null!);
  const [loadedScene, setLoadedScene] = useState<THREE.Object3D | null>(null);

  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const trueScale = useStore((s) => s.trueScale);
  const focus = useStore((s) => s.focus);
  const hovered = useStore((s) => s.hovered);
  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);

  // Load ESO official 'Oumuamua GLB (gzip-9 compressed uncompressed glTF 2.0)
  useEffect(() => {
    let alive = true;
    const url = `${import.meta.env.BASE_URL}models/oumuamua.glb`;
    (async () => {
      if (areExternalAssetsUnavailable()) return null as unknown as GLTF;
      const gz = new Uint8Array(await (await download(url)).arrayBuffer());
      const bytes = gz.length > 2 && gz[0] === 0x1f && gz[1] === 0x8b ? gunzipSync(gz) : gz;
      const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const loader = new GLTFLoader();
      return await new Promise<GLTF>((resolve, reject) => {
        loader.parse(ab as ArrayBuffer, "", resolve, reject);
      });
    })()
      .then((gltf) => {
        if (!alive || !gltf) return;
        const clone = gltf.scene.clone(true);
        clone.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            if (mat && mat.isMeshStandardMaterial) {
              mat.roughness = 0.88;
              mat.metalness = 0.08;
              mat.needsUpdate = true;
            }
          }
        });
        setLoadedScene(clone);
      })
      .catch(() => {
        // Fallback procedural elongated cigar stays rendered
      });
    return () => {
      alive = false;
    };
  }, []);

  // Sweeping hyperbolic trajectory through the Solar System
  const orbitPoints = useMemo(() => {
    return oumuamuaHyperbolaPath(trueScale ? 60 : 48, 360, trueScale);
  }, [trueScale]);

  useEffect(() => {
    registry.set(OUMUAMUA_ID, {
      object: rootRef.current,
      getRadius: () => {
        const s = useStore.getState();
        return oumuamuaLengthUnits(s.trueScale, s.planetScale) * 0.9;
      },
      getPosition: (out) => rootRef.current.getWorldPosition(out),
      getHelioPosition: (out) => {
        const s = useStore.getState();
        return oumuamuaHelioPosition(clock.days, out, s.trueScale);
      },
      data: null,
    });
    return () => {
      registry.delete(OUMUAMUA_ID);
    };
  }, []);

  useFrame(() => {
    const g = rootRef.current;
    if (!g) return;
    const days = clock.days;
    const s = useStore.getState();
    oumuamuaHelioPosition(days, _pos, s.trueScale);
    g.position.copy(_pos);

    if (modelWrapRef.current) {
      const len = oumuamuaLengthUnits(s.trueScale, s.planetScale);
      modelWrapRef.current.scale.setScalar(len);
      // Complex non-principal-axis tumbling (~7.3 h + 8.67 h)
      const h = days * 24;
      modelWrapRef.current.rotation.set(
        (h / 8.67) * Math.PI * 2,
        (h / 7.3) * Math.PI * 2,
        (h / 11.4) * Math.PI * 2 * 0.4,
      );
    }
  }, -20);

  const active = focus === OUMUAMUA_ID || hovered === OUMUAMUA_ID;

  return (
    <>
      {showOrbits && (
        <Line
          points={orbitPoints}
          color={active ? "#f6b289" : "#9c5c3d"}
          lineWidth={active ? 1.5 : 0.9}
          transparent
          opacity={active ? 0.88 : 0.36}
          dashed
          dashSize={trueScale ? 450 : 4}
          gapSize={trueScale ? 250 : 2.2}
        />
      )}

      <group ref={rootRef}>
        {/* Generous clickable hit sphere */}
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            setFocus(OUMUAMUA_ID);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(OUMUAMUA_ID);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHovered(null);
            document.body.style.cursor = "auto";
          }}
        >
          <sphereGeometry args={[trueScale ? 28 : 1.6, 10, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        {/* Official ESO 'Oumuamua mesh (or fallback procedural cigar while loading) */}
        <group ref={modelWrapRef}>
          {loadedScene ? (
            <primitive object={loadedScene} />
          ) : (
            <mesh scale={[1, 0.17, 0.19]}>
              <sphereGeometry args={[0.5, 24, 16]} />
              <meshStandardMaterial color="#87513c" roughness={0.88} metalness={0.08} />
            </mesh>
          )}
        </group>

        {/* Subtle label */}
        {(showLabels || active) && (
          <Html
            position={[0, trueScale ? 34 : 1.9, 0]}
            center
            distanceFactor={trueScale ? undefined : 140}
            style={{ pointerEvents: "none" }}
          >
            <div
              className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.2em]"
              style={{
                color: active ? "#ffd9c2" : OUMUAMUA_COLOR,
                opacity: active ? 1 : 0.78,
                textShadow: "0 1px 6px rgba(0,0,0,0.95)",
              }}
            >
              1I/&#39;Oumuamua
            </div>
          </Html>
        )}
      </group>
    </>
  );
}
