import { GravityReading } from "@/components/GravityGrid";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Billboard, Html, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { sunTex } from "@/data/bodies";
import { clock } from "@/lib/clock";
import { sceneOrigin, spinAngle, SUN_RADIUS, sunRadiusUnits } from "@/lib/orbit";

/** NASA Sun Fact Sheet sidereal rotation period at the equator (25.38 days = 609.12 h). */
const SUN_ROTATION_HOURS = 609.12;
import { registry, useStore } from "@/store";
import { CORONA_FRAG, CORONA_VERT, SUN_FRAG, SUN_VERT } from "@/shaders/sun";
import { SPHERE, prepTexture } from "./shared";

const PLANE_HALF = SUN_RADIUS * 2.9;

export function Sun() {
  const gl = useThree((s) => s.gl);
  const surfRef = useRef<THREE.Mesh>(null!);
  const groupRef = useRef<THREE.Group>(null!);
  const coronaScaleRef = useRef<THREE.Group>(null!);
  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const showLabels = useStore((s) => s.showLabels);
  const viewMode = useStore((s) => s.viewMode);
  const focus = useStore((s) => s.focus);
  const trueScale = useStore((s) => s.trueScale);

  const texture = useTexture(sunTex);
  useMemo(() => prepTexture(texture, true, gl.capabilities.getMaxAnisotropy()), [texture, gl]);

  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_VERT,
        fragmentShader: SUN_FRAG,
        uniforms: {
          map: { value: texture },
          time: { value: 0 },
          brightness: { value: 2.6 },
        },
        transparent: true, // required by GodRays (must not write depth)
        depthWrite: false,
      }),
    [texture],
  );

  const coronaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORONA_VERT,
        fragmentShader: CORONA_FRAG,
        uniforms: {
          time: { value: 0 },
          discR: { value: SUN_RADIUS / PLANE_HALF },
          colorInner: { value: new THREE.Color(1.0, 0.72, 0.38) },
          colorOuter: { value: new THREE.Color(1.0, 0.42, 0.12) },
          strength: { value: 1.6 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    useStore.setState({ sunMesh: surfRef.current });
    registry.set("sun", {
      object: groupRef.current,
      getRadius: () => sunRadiusUnits(useStore.getState().trueScale),
      // The Sun sits at heliocentric (0,0,0); in scene coordinates that is -sceneOrigin.
      getPosition: (out) => out.copy(sceneOrigin).negate(),
      getHelioPosition: (out) => out.set(0, 0, 0),
      data: null,
    });
    return () => {
      registry.delete("sun");
      useStore.setState({ sunMesh: null });
    };
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    surfaceMat.uniforms.time.value = t;
    coronaMat.uniforms.time.value = t;
    // Rotate with simulation time so pausing/speeding up the clock also affects solar rotation.
    surfRef.current.rotation.y = spinAngle(SUN_ROTATION_HOURS, clock.days) % (Math.PI * 2);
    const r = sunRadiusUnits(useStore.getState().trueScale);
    surfRef.current.scale.setScalar(r);
    coronaScaleRef.current.scale.setScalar(r / SUN_RADIUS);
  });

  const labelOffset = sunRadiusUnits(trueScale) * 1.25;
  const labelPos = useMemo<[number, number, number]>(() => [0, labelOffset, 0], [labelOffset]);

  return (
    // Sun sits at (0,0,0) inside the heliocentric group; the group is shifted by -sceneOrigin.
    <group ref={groupRef}>
      <mesh
        ref={surfRef}
        geometry={SPHERE}
        material={surfaceMat}
        scale={SUN_RADIUS}
        renderOrder={10}
        onClick={(e) => {
          e.stopPropagation();
          setFocus("sun");
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered("sun");
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(null);
          document.body.style.cursor = "auto";
        }}
      />
      <Billboard follow>
        <group ref={coronaScaleRef} scale={sunRadiusUnits(trueScale) / SUN_RADIUS}>
          <mesh material={coronaMat} position={[0, 0, SUN_RADIUS * 1.04]} renderOrder={11}>
            <planeGeometry args={[PLANE_HALF * 2, PLANE_HALF * 2]} />
          </mesh>
        </group>
      </Billboard>
      <pointLight intensity={3.6} decay={0} color="#fff3df" />
      {viewMode === "orbit" && showLabels && focus !== "sun" ? (
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }} position={labelPos}>
        <button
          type="button"
          onClick={() => setFocus("sun")}
          className="pointer-events-auto -translate-y-3 whitespace-nowrap rounded-full border border-amber-200/20 bg-black/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.25em] text-amber-100/80 backdrop-blur-sm transition hover:border-amber-200/60 hover:text-amber-50"
        >
          Sun<GravityReading id="sun" />
          </button>
        </Html>
      ) : null}
    </group>
  );
}
