import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { BODIES } from "@/data/bodies";
import { auToUnits } from "@/lib/orbit";
import { useStore } from "@/store";
import { Body, HelioOrbitPath } from "./Body";
import { Sun } from "./Sun";
import { Skybox } from "./Skybox";
import { Belt } from "./Belt";
import { CameraRig, OVERVIEW_POS } from "./CameraRig";
import { Effects } from "./Effects";
import { FlareTracker, SimulationClock, TourDriver } from "./Simulation";
import { PovStage } from "./pov/PovStage";
import { ProbesInScene } from "./probes/ProbesInScene";

const DPR: Record<string, [number, number]> = {
  ultra: [1, 2],
  high: [1, 1.5],
  balanced: [1, 1],
};

export function Scene() {
  const quality = useStore((s) => s.quality);
  const showAsteroids = useStore((s) => s.showAsteroids);
  const viewMode = useStore((s) => s.viewMode);

  return (
    <Canvas
      dpr={DPR[quality]}
      camera={{ position: OVERVIEW_POS.toArray(), fov: 42, near: 0.1, far: 30000 }}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        // The EffectComposer owns tone mapping (ACES or linear). Keeping the
        // renderer at NoToneMapping prevents double tone-mapping.
        toneMapping: THREE.NoToneMapping,
        outputColorSpace: THREE.SRGBColorSpace,
        logarithmicDepthBuffer: false,
        stencil: false,
      }}
      onPointerMissed={() => useStore.getState().setHovered(null)}
      className="!fixed inset-0"
      style={{ background: "#000" }}
    >
      <color attach="background" args={["#000002"]} />
      <SimulationClock />

      {/* The orrery fades out of the render path while a surface POV is active. */}
      <group visible={viewMode === "orbit"}>
        <ambientLight intensity={0.06} />
        <Suspense fallback={null}>
          <Skybox />
          <Sun />
          {BODIES.map((b) => (
            <Body key={b.id} data={b} />
          ))}
          <ProbesInScene />
          {BODIES.map((b) => (
            <HelioOrbitPath key={`${b.id}-orbit`} data={b} />
          ))}
          {showAsteroids ? (
            <>
              <Belt
                count={quality === "balanced" ? 2500 : 6000}
                inner={auToUnits(2.1)}
                outer={auToUnits(3.3)}
                thickness={5}
                minSize={0.04}
                maxSize={0.34}
                color="#8b8378"
                seed={1337}
              />
              <Belt
                count={quality === "balanced" ? 3000 : 8000}
                inner={auToUnits(32)}
                outer={auToUnits(50)}
                thickness={22}
                minSize={0.08}
                maxSize={0.5}
                color="#9eb0c4"
                seed={4242}
                roughness={0.8}
                inclination={0.03}
              />
            </>
          ) : null}
        </Suspense>
      </group>

      <Suspense fallback={null}>
        <Effects />
      </Suspense>

      <PovStage />
      <CameraRig />
      {viewMode === "orbit" ? <FlareTracker /> : null}
      <TourDriver />
    </Canvas>
  );
}
