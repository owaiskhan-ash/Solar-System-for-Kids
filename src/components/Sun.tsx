import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Billboard, Html, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { sunTex } from "@/data/bodies";
import { SOLAR_PROMINENCES, solarLatLonToLocal, type SolarProminence } from "@/data/sun";
import { clock } from "@/lib/clock";
import { sceneOrigin, spinAngle, SUN_RADIUS, sunRadiusUnits } from "@/lib/orbit";
import { registry, useStore } from "@/store";
import { CORONA_FRAG, CORONA_VERT, PROMINENCE_FRAG, PROMINENCE_VERT, SUN_FRAG, SUN_VERT } from "@/shaders/sun";
import { prepTexture } from "./shared";

/** NASA Sun Fact Sheet sidereal equatorial rotation: 25.38 days. */
const SUN_ROTATION_HOURS = 609.12;
const PLANE_HALF = SUN_RADIUS * 3.0;
const _sunWorld = new THREE.Vector3();

function makeProminence(spec: SolarProminence) {
  const p0 = new THREE.Vector3(...solarLatLonToLocal(spec.lat1, spec.lon1, 0.995));
  const p4 = new THREE.Vector3(...solarLatLonToLocal(spec.lat2, spec.lon2, 0.995));
  const mid = p0.clone().add(p4).normalize();
  const p1 = p0.clone().lerp(mid, 0.36).normalize().multiplyScalar(1 + spec.height * 0.64);
  const p2 = mid.clone().multiplyScalar(1 + spec.height);
  const p3 = p4.clone().lerp(mid, 0.36).normalize().multiplyScalar(1 + spec.height * 0.64);
  const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4]);
  return new THREE.TubeGeometry(curve, 48, spec.radius, 10, false);
}

export function Sun() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const surfRef = useRef<THREE.Mesh>(null!);
  const groupRef = useRef<THREE.Group>(null!);
  const plasmaRef = useRef<THREE.Group>(null!);
  const coronaScaleRef = useRef<THREE.Group>(null!);
  const bootDays = useRef(clock.days);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const showLabels = useStore((s) => s.showLabels);
  const viewMode = useStore((s) => s.viewMode);
  const focus = useStore((s) => s.focus);
  const trueScale = useStore((s) => s.trueScale);

  const texture = useTexture(sunTex);
  useMemo(() => prepTexture(texture, true, gl.capabilities.getMaxAnisotropy()), [texture, gl]);

  const sphere = useMemo(() => new THREE.SphereGeometry(1, 256, 176), []);

  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_VERT,
        fragmentShader: SUN_FRAG,
        uniforms: {
          map: { value: texture },
          time: { value: 0 },
          brightness: { value: 1.48 },
          uDays: { value: 0 },
          uGranulation: { value: 1 },
          uSunCenter: { value: new THREE.Vector3() },
          uSunRadius: { value: SUN_RADIUS },
        },
        transparent: true, // GodRays contract; alpha remains fully opaque.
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
          colorInner: { value: new THREE.Color(1.0, 0.62, 0.24) },
          colorOuter: { value: new THREE.Color(0.82, 0.24, 0.055) },
          strength: { value: 0.82 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const prominences = useMemo(
    () =>
      SOLAR_PROMINENCES.map((spec) => ({
        spec,
        geometry: makeProminence(spec),
        material: new THREE.ShaderMaterial({
          vertexShader: PROMINENCE_VERT,
          fragmentShader: PROMINENCE_FRAG,
          uniforms: {
            time: { value: 0 },
            phase: { value: spec.phase },
            uSunCenter: { value: new THREE.Vector3() },
            uSunRadius: { value: SUN_RADIUS },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        }),
      })),
    [],
  );

  useEffect(() => {
    useStore.setState({ sunMesh: surfRef.current });
    registry.set("sun", {
      object: groupRef.current,
      getRadius: () => sunRadiusUnits(useStore.getState().trueScale),
      getPosition: (out) => out.copy(sceneOrigin).negate(),
      getHelioPosition: (out) => out.set(0, 0, 0),
      data: null,
    });
    return () => {
      registry.delete("sun");
      useStore.setState({ sunMesh: null });
      sphere.dispose();
      surfaceMat.dispose();
      coronaMat.dispose();
      prominences.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [sphere, surfaceMat, coronaMat, prominences]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const r = sunRadiusUnits(useStore.getState().trueScale);
    const spin = spinAngle(SUN_ROTATION_HOURS, clock.days) % (Math.PI * 2);
    _sunWorld.copy(sceneOrigin).negate();

    surfaceMat.uniforms.time.value = t;
    surfaceMat.uniforms.uDays.value = Math.max(clock.days - bootDays.current, 0);
    surfaceMat.uniforms.uSunCenter.value.copy(_sunWorld);
    surfaceMat.uniforms.uSunRadius.value = r;
    coronaMat.uniforms.time.value = t;

    /* Exact apparent limb radius at the z=0 corona plane; no dark annulus. */
    const camDist = camera.position.distanceTo(_sunWorld);
    const sinTheta = Math.min(r / Math.max(camDist, r * 1.01), 0.96);
    const projected = 1 / Math.sqrt(Math.max(1 - sinTheta * sinTheta, 0.04));
    coronaMat.uniforms.discR.value = (SUN_RADIUS / PLANE_HALF) * projected;

    surfRef.current.rotation.y = spin;
    surfRef.current.scale.setScalar(r);
    if (plasmaRef.current) {
      plasmaRef.current.rotation.y = spin;
      plasmaRef.current.scale.setScalar(r);
    }
    coronaScaleRef.current.scale.setScalar(r / SUN_RADIUS);
    prominences.forEach((p) => {
      p.material.uniforms.time.value = t;
      p.material.uniforms.uSunCenter.value.copy(_sunWorld);
      p.material.uniforms.uSunRadius.value = r;
    });
  });

  const labelOffset = sunRadiusUnits(trueScale) * 1.25;
  const labelPos = useMemo<[number, number, number]>(() => [0, labelOffset, 0], [labelOffset]);

  return (
    <group ref={groupRef}>
      {/* Behind the opaque photosphere; plane passes through the Sun centre. */}
      <Billboard follow>
        <group ref={coronaScaleRef} scale={sunRadiusUnits(trueScale) / SUN_RADIUS}>
          <mesh material={coronaMat} position={[0, 0, 0]} renderOrder={9}>
            <planeGeometry args={[PLANE_HALF * 2, PLANE_HALF * 2]} />
          </mesh>
        </group>
      </Billboard>

      {/* Child-free so GodRays sees only the photosphere, never plasma tubes. */}
      <mesh
        ref={surfRef}
        geometry={sphere}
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

      <group ref={plasmaRef} scale={SUN_RADIUS}>
        {prominences.map((p) => (
          <mesh key={p.spec.id} geometry={p.geometry} material={p.material} renderOrder={11} />
        ))}
      </group>

      <pointLight intensity={3.6} decay={0} color="#fff3df" />
      {viewMode === "orbit" && showLabels && focus !== "sun" ? (
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }} position={labelPos}>
          <button
            type="button"
            onClick={() => setFocus("sun")}
            className="pointer-events-auto -translate-y-3 whitespace-nowrap border border-white/10 bg-panel px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/80 transition hover:border-white/40 hover:text-white"
          >
            Sun
          </button>
        </Html>
      ) : null}
    </group>
  );
}
