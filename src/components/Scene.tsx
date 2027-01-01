import { usePhoton } from "@/lib/photon";
import { PhotonFlight } from "./PhotonFlight";
import { GravityGrid } from "./GravityGrid";
import { useAssets } from "@/lib/assets";
import { constrained } from "./textureStream";
import { Suspense, useRef, type ReactNode } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BODIES } from "@/data/bodies";
import { auToUnits, helioSceneRoot, sceneOrigin } from "@/lib/orbit";
import { registry, useStore } from "@/store";
import { Body, HelioOrbitPath } from "./Body";
import { Sun } from "./Sun";
import { Skybox } from "./Skybox";
import { Belt } from "./Belt";
import { CameraRig } from "./CameraRig";
import { Effects } from "./Effects";
import { FlareTracker, SimulationClock, TourDriver } from "./Simulation";
import { PovStage } from "./pov/PovStage";
import { CompareStage } from "./compare/CompareStage";
import { ProbesInScene } from "./probes/ProbesInScene";
import { HalleyComet } from "./HalleyComet";
import { Oumuamua } from "./Oumuamua";

const DPR: Record<string, [number, number]> = {
  ultra: [1, 2],
  high: [1, 1.5],
  balanced: [1, 1],
};

const _desiredOrigin = new THREE.Vector3();

/**
 * Holds all heliocentric objects (Sun, planets, moons, orbit lines, spacecraft and
 * belts) in one group offset by -sceneOrigin. When focused on a world, that world
 * sits at scene (0,0,0) so the camera can approach tiny true-scale bodies without
 * float32 jitter from far-away world coordinates.
 */
function HelioRoot({ children }: { children: ReactNode }) {
  const groupRef = useRef<THREE.Group>(null!);

  useFrame(() => {
    const st = useStore.getState();
    const entry = st.focus ? registry.get(st.focus) : undefined;
    if (st.viewMode === "orbit" && entry?.getHelioPosition) {
      entry.getHelioPosition(_desiredOrigin);
    } else {
      _desiredOrigin.set(0, 0, 0);
    }
    sceneOrigin.copy(_desiredOrigin);
    groupRef.current.position.copy(sceneOrigin).negate();
  }, -30);

  return (
    <group
      ref={(g) => {
        groupRef.current = g!;
        helioSceneRoot.current = g;
      }}
    >
      {children}
    </group>
  );
}

function SceneReady() {
  useFrame(() => {
    if (!useAssets.getState().ready) useAssets.setState({ ready: true });
  });
  return null;
}

export function Scene() {
  const quality = useStore((s) => s.quality);
  const showAsteroids = useStore((s) => s.showAsteroids);
  const flight = usePhoton(s => s.active);
  const followPhoton = usePhoton(s => s.follow);
  const showGravity = useStore(s => s.showGravity);
  const viewMode = useStore((s) => s.viewMode);
  const trueScale = useStore((s) => s.trueScale);
  const mainBeltCount = quality === "balanced" ? 2000 : quality === "high" ? 3500 : 6000;
  const kuiperBeltCount = quality === "balanced" ? 2500 : quality === "high" ? 4500 : 8000;

  return (
    <Canvas
      dpr={DPR[quality]}
      camera={{ position: [0, 150, 360], fov: 42, near: 0.1, far: 30000 }}
      gl={{
        antialias: !constrained,
        powerPreference: "high-performance",
        // The EffectComposer owns tone mapping (ACES or linear).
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

      {/* Orrery (hidden while a surface POV is active) */}
      <group visible={viewMode === "orbit"}>
        <ambientLight intensity={0.06} />
        <Suspense fallback={null}>
          <Skybox />
          {showGravity && viewMode === "orbit" && <GravityGrid />}
          <SceneReady />
          <HelioRoot>
            <Sun />
            <HalleyComet />
            <Oumuamua />
            {flight ? <PhotonFlight /> : null}
            {BODIES.map((b) => (
              <Body key={b.id} data={b} />
            ))}
            {BODIES.map((b) => (
              <HelioOrbitPath key={`${b.id}-orbit`} data={b} />
            ))}
            {showAsteroids ? (
              trueScale ? (
                <>
                  {/* Main asteroid belt: 2.1–3.3 AU */}
                  <Belt
                    count={mainBeltCount}
                    inner={auToUnits(2.1, true)}
                    outer={auToUnits(3.3, true)}
                    thickness={90}
                    minSize={0.7}
                    maxSize={3.2}
                    color="#8b8378"
                    seed={1337}
                    trueScale={true}
                  />
                  {/* Kuiper belt: 30–50 AU */}
                  <Belt
                    count={kuiperBeltCount}
                    inner={auToUnits(30, true)}
                    outer={auToUnits(50, true)}
                    thickness={360}
                    minSize={2}
                    maxSize={8}
                    color="#9eb0c4"
                    seed={4242}
                    roughness={0.8}
                    inclination={0.03}
                    trueScale={true}
                  />
                </>
              ) : (
                <>
                  <Belt
                    count={mainBeltCount}
                    inner={auToUnits(2.1, false)}
                    outer={auToUnits(3.3, false)}
                    thickness={5}
                    minSize={0.04}
                    maxSize={0.34}
                    color="#8b8378"
                    seed={1337}
                    trueScale={false}
                  />
                  <Belt
                    count={kuiperBeltCount}
                    inner={auToUnits(32, false)}
                    outer={auToUnits(50, false)}
                    thickness={22}
                    minSize={0.08}
                    maxSize={0.5}
                    color="#9eb0c4"
                    seed={4242}
                    roughness={0.8}
                    inclination={0.03}
                    trueScale={false}
                  />
                </>
              )
            ) : null}
          </HelioRoot>
          <ProbesInScene />
        </Suspense>
      </group>

      <Suspense fallback={null}>
        <Effects />
      </Suspense>

      <Suspense fallback={null}>
        <PovStage />
      </Suspense>

      {viewMode === "compare" && (
        <Suspense fallback={null}>
          <Skybox />
          <CompareStage />
        </Suspense>
      )}

      <CameraRig />
      {!(flight && followPhoton) && viewMode === "orbit" ? <FlareTracker /> : null}
      <TourDriver />
    </Canvas>
  );
}

