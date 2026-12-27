import { Suspense, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls, Preload, Stars } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import type { ProbeData, ProbeFrame } from "@/data/probes";
import { useStore, type Quality } from "@/store";
import { cn } from "@/utils/cn";
import { StudioEnvironment, useMatKit } from "./materials";
import { CassiniModel, JunoModel, NewHorizonsModel, VoyagerModel } from "./ProbeModels";

const DPR: Record<Quality, [number, number]> = {
  ultra: [1, 2],
  high: [1, 1.5],
  balanced: [1, 1],
};

const FOV = 30;

interface StageProps {
  probe: ProbeData;
  frame: ProbeFrame;
  showHotspots: boolean;
  autoRotate: boolean;
  selectedPart: string | null;
  onSelectPart: (id: string | null) => void;
}

function ModelById({ probe }: { probe: ProbeData }) {
  const kit = useMatKit();
  switch (probe.id) {
    case "voyager":
      return <VoyagerModel kit={kit} />;
    case "cassini":
      return <CassiniModel kit={kit} />;
    case "juno":
      return <JunoModel kit={kit} />;
    case "newhorizons":
      return <NewHorizonsModel kit={kit} />;
  }
}

/** Fits the requested framing into the viewport and provides turntable orbit controls. */
function CameraRig({ frame, autoRotate }: { frame: ProbeFrame; autoRotate: boolean }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);

  const target = useMemo(() => new THREE.Vector3(...frame.focus), [frame]);
  const desired = useMemo(() => {
    const dir = new THREE.Vector3(...frame.dir).normalize();
    const aspect = THREE.MathUtils.clamp(width / Math.max(height, 1), 0.4, 2.4);
    const vfov = (FOV * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const limiting = Math.min(vfov, hfov);
    const dist = (frame.radius / Math.sin(limiting / 2)) * 1.05;
    return target.clone().add(dir.multiplyScalar(dist));
  }, [frame, target, width, height]);

  useLayoutEffect(() => {
    camera.fov = FOV;
    camera.near = 0.05;
    camera.far = 400;
    camera.updateProjectionMatrix();
    camera.position.copy(desired);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    const c = controls.current;
    if (c) {
      c.target.copy(target);
      c.update();
    }
  }, [desired, target, camera]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={target}
      autoRotate={autoRotate}
      autoRotateSpeed={0.5}
      enableDamping
      dampingFactor={0.06}
      enablePan={false}
      minDistance={Math.max(frame.radius * 0.28, 0.35)}
      maxDistance={frame.radius * 4.5}
    />
  );
}

function Hotspots({
  probe,
  selected,
  onSelect,
  modelRef,
}: {
  probe: ProbeData;
  selected: string | null;
  onSelect: (id: string | null) => void;
  modelRef: RefObject<THREE.Group | null>;
}) {
  const markerRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hiddenState = useRef<boolean[]>([]);
  const frame = useRef(0);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);

  // Fade markers on the far side of the spacecraft so they never float over near-surface detail.
  useFrame(({ camera }) => {
    frame.current += 1;
    if (frame.current % 4 !== 0) return;
    const group = modelRef.current;
    if (!group) return;
    probe.parts.forEach((p, i) => {
      const el = markerRefs.current[i];
      if (!el) return;
      pos.set(p.pos[0], p.pos[1], p.pos[2]);
      dir.copy(pos).sub(camera.position);
      const dist = dir.length();
      ray.set(camera.position, dir.normalize());
      ray.far = Math.max(dist - 0.14, 0.01);
      const hidden = ray.intersectObject(group, true).length > 0;
      if (hiddenState.current[i] !== hidden) {
        hiddenState.current[i] = hidden;
        el.style.opacity = hidden ? "0.16" : "1";
        el.style.pointerEvents = hidden ? "none" : "auto";
      }
    });
  });

  return (
    <>
      {probe.parts.map((p, i) => {
        const isSelected = selected === p.id;
        return (
          <Html key={`${probe.id}-${p.id}`} position={p.pos} center zIndexRange={[35, 0]} style={{ pointerEvents: "none" }}>
            <button
              ref={(el) => {
                markerRefs.current[i] = el;
              }}
              type="button"
              aria-label={`Inspect part ${i + 1}: ${p.label}`}
              aria-pressed={isSelected}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(isSelected ? null : p.id);
              }}
              className={cn(
                "group/hs pointer-events-auto flex items-center rounded-full border p-1 font-mono text-[9px] uppercase tracking-[0.12em] backdrop-blur-md transition-[background,border-color,color,opacity] duration-200",
                isSelected
                  ? "border-ember/75 bg-ember/25 text-ivory shadow-[0_0_0_4px_rgba(243,193,124,0.12)]"
                  : "border-white/25 bg-black/55 text-white/80 hover:border-ember/60 hover:text-ivory",
              )}
            >
              <span
                className={cn(
                  "grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full text-[9px] font-medium leading-none",
                  isSelected ? "bg-ember text-void" : "bg-white/12 text-white/85 group-hover/hs:bg-ember/80 group-hover/hs:text-void",
                )}
              >
                {i + 1}
              </span>
              <span
                className={cn(
                  "overflow-hidden whitespace-nowrap transition-all duration-300",
                  isSelected
                    ? "max-w-[190px] pl-1.5 pr-1.5 opacity-100"
                    : "max-w-0 opacity-0 group-hover/hs:max-w-[190px] group-hover/hs:pl-1.5 group-hover/hs:pr-1.5 group-hover/hs:opacity-100",
                )}
              >
                {p.label}
              </span>
            </button>
          </Html>
        );
      })}
    </>
  );
}

function ProbeFx() {
  const aces = useStore((s) => s.aces);
  const showEffects = useStore((s) => s.showEffects);
  const quality = useStore((s) => s.quality);
  const multisampling = quality === "ultra" ? 4 : quality === "high" ? 2 : 0;
  return (
    <EffectComposer multisampling={multisampling} frameBufferType={THREE.HalfFloatType}>
      {showEffects ? (
        <Bloom
          mipmapBlur
          intensity={aces ? 0.32 : 0.12}
          luminanceThreshold={aces ? 1.05 : 2.2}
          luminanceSmoothing={0.25}
          radius={0.6}
          levels={6}
        />
      ) : null}
      {showEffects ? <Noise premultiply blendFunction={BlendFunction.ADD} opacity={0.02} /> : null}
      {showEffects ? <Vignette eskil={false} offset={0.22} darkness={0.52} /> : null}
      <ToneMapping mode={aces ? ToneMappingMode.ACES_FILMIC : ToneMappingMode.LINEAR} />
    </EffectComposer>
  );
}

function StageContents({ probe, frame, showHotspots, autoRotate, selectedPart, onSelectPart }: StageProps) {
  const modelRef = useRef<THREE.Group>(null);
  return (
    <>
      <color attach="background" args={["#05070c"]} />
      <StudioEnvironment intensity={1.4} />
      <ambientLight intensity={0.26} />
      <directionalLight
        position={[7, 9, 8]}
        intensity={2.35}
        color="#fff4e6"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-near={0.5}
        shadow-camera-far={45}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[-9, -3, 5]} intensity={0.85} color="#9dc0ff" />
      <directionalLight position={[-6, 5, -9]} intensity={1.75} color="#ffcf9c" />

      <Stars radius={90} depth={50} count={1400} factor={2.2} saturation={0} fade speed={0.35} />

      <Suspense fallback={null}>
        <group key={probe.id} ref={modelRef}>
          <ModelById probe={probe} />
        </group>
        <Preload all />
      </Suspense>

      <CameraRig key={`${probe.id}-${frame.radius}-${frame.dir.join(",")}`} frame={frame} autoRotate={autoRotate} />

      {showHotspots ? (
        <Hotspots probe={probe} selected={selectedPart} onSelect={onSelectPart} modelRef={modelRef} />
      ) : null}

      <ProbeFx />
    </>
  );
}

/** Isolated product-shot canvas for the probes gallery. */
export function ProbeStage(props: StageProps) {
  const quality = useStore((s) => s.quality);
  return (
    <Canvas
      shadows
      dpr={DPR[quality]}
      camera={{ fov: FOV, near: 0.05, far: 400, position: [6, 4, 8] }}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        // The final post pass owns tone mapping (ACES or linear) for this canvas too.
        toneMapping: THREE.NoToneMapping,
        outputColorSpace: THREE.SRGBColorSpace,
        stencil: false,
      }}
      className="!absolute inset-0"
      style={{ background: "transparent" }}
    >
      <StageContents {...props} />
    </Canvas>
  );
}
