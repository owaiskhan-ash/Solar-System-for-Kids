import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Billboard, Html } from "@react-three/drei";
import * as THREE from "three";
import { sunTex } from "@/data/bodies";
import { regions, flareLevel, SUN_BAND_INDEX, SUN_PROMINENCES, SUN_REGIONS, sunLatLonToLocal, type SunProminenceSpec } from "@/data/sun";
import { SUN_INTERIOR_LAYERS } from "@/data/sunInterior";
import {
  SUN_CORE_CORONA_FRAG,
  SUN_CORE_CORONA_VERT,
  SUN_CUTAWAY_FRAG,
  SUN_CUTAWAY_VERT,
  SUN_FUSION_CORE_FRAG,
  SUN_FUSION_CORE_VERT,
} from "@/shaders/sunCutaway";
import { clock } from "@/lib/clock";
import { easeInOutCubic, sceneOrigin, spinAngle, SUN_RADIUS, sunRadiusUnits } from "@/lib/orbit";
import { registry, useStore } from "@/store";
import { usePhoton } from "@/lib/photon";
import {
  CHROMOSPHERE_FRAG,
  CHROMOSPHERE_VERT,
  CORONA_FRAG,
  CORONA_VERT,
  PROMINENCE_FRAG,
  PROMINENCE_VERT,
  SUN_FRAG,
  SUN_VERT,
} from "@/shaders/sun";
import { prepTexture } from "./shared";

/** NASA Sun Fact Sheet sidereal rotation period at the equator (25.38 days = 609.12 h). */
const SUN_ROTATION_HOURS = 609.12;
const PLANE_HALF = SUN_RADIUS * 3.8;

const SUN_GEO_SEGMENTS = {
  ultra: [320, 224],
  high: [224, 160],
  balanced: [160, 112],
} as const;

const _markerWorld = new THREE.Vector3();
const _sunWorld = new THREE.Vector3();
const _flyDir = new THREE.Vector3();
const _fromPos = new THREE.Vector3();

/** Build a smooth 3D magnetic prominence arch geometry anchored between two heliographic footpoints. */
function createProminenceTube(spec: SunProminenceSpec): THREE.TubeGeometry {
  const p0 = new THREE.Vector3(...sunLatLonToLocal(spec.lat1, spec.lon1, 0.992));
  const p4 = new THREE.Vector3(...sunLatLonToLocal(spec.lat2, spec.lon2, 0.992));
  const midDir = p0.clone().add(p4).normalize();
  const chord = p4.clone().sub(p0);
  const side = new THREE.Vector3().crossVectors(midDir, chord).normalize();

  const p1 = p0
    .clone()
    .lerp(midDir, 0.34)
    .normalize()
    .multiplyScalar(1.0 + spec.apexHeight * 0.62)
    .addScaledVector(side, spec.twist * spec.apexHeight * 0.6);
  const p2 = midDir
    .clone()
    .multiplyScalar(1.0 + spec.apexHeight)
    .addScaledVector(side, spec.twist * spec.apexHeight);
  const p3 = p4
    .clone()
    .lerp(midDir, 0.34)
    .normalize()
    .multiplyScalar(1.0 + spec.apexHeight * 0.62)
    .addScaledVector(side, -spec.twist * spec.apexHeight * 0.45);

  const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4]);
  return new THREE.TubeGeometry(curve, 56, spec.tubeRadius, 12, false);
}

export function Sun() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const viewportDpr = useThree((s) => s.viewport.dpr);
  const controls = useThree((s) => s.controls) as unknown as {
    enabled: boolean;
    target: THREE.Vector3;
    update: () => void;
  } | null;

  const surfRef = useRef<THREE.Mesh>(null!);
  const chromoRef = useRef<THREE.Mesh>(null!);
  const groupRef = useRef<THREE.Group>(null!);
  const coronaScaleRef = useRef<THREE.Group>(null!);
  const flyAnim = useRef<{ t: number; dur: number; from: THREE.Vector3; dir: THREE.Vector3; dist: number } | null>(null);

  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const showLabels = useStore((s) => s.showLabels);
  const photonActive = usePhoton((s) => s.active);
  const recentBodyId = usePhoton((s) => s.recentBodyId);
  const viewMode = useStore((s) => s.viewMode);
  const focus = useStore((s) => s.focus);
  const trueScale = useStore((s) => s.trueScale);
  const quality = useStore((s) => s.quality);
  const sunLabels = useStore((s) => s.sunLabels);
  const sunGoto = useStore((s) => s.sunGoto);
  const sunCutaway = useStore((s) => s.sunCutaway);
  const sunCutawayLayer = useStore((s) => s.sunCutawayLayer);
  const setSunCutawayLayer = useStore((s) => s.setSunCutawayLayer);
  const cutawayProgRef = useRef(0);
  const cutGroupRef = useRef<THREE.Group>(null!);
  const cutZYRef = useRef<THREE.Mesh>(null!);
  const fusionCoreRef = useRef<THREE.Mesh>(null!);

  const texture = useMaps("sun", [sunTex])[0];
  useMemo(() => prepTexture(texture, true, gl.capabilities.getMaxAnisotropy()), [texture, gl]);

  /* ---------- high-density 4K-grade Sun geometry ---------- */
  const geoKey = SUN_GEO_SEGMENTS[quality].join("x");
  const sphereGeo = useMemo(() => {
    const [w, h] = SUN_GEO_SEGMENTS[quality];
    return new THREE.SphereGeometry(1, w, h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoKey]);

  const chromoGeo = useMemo(() => new THREE.SphereGeometry(1.008, 160, 96), []);
  const cutFaceGeo = useMemo(() => new THREE.RingGeometry(0.246, 1.002, 128, 1, 0, Math.PI / 2), []);
  const fusionCoreGeo = useMemo(() => new THREE.SphereGeometry(0.250, 64, 48), []);
  const coreCoronaGeo = useMemo(() => new THREE.SphereGeometry(0.308, 36, 28), []);

  const cutMatXY = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_CUTAWAY_VERT,
        fragmentShader: SUN_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 0 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
        },
      }),
    [],
  );
  const cutMatZY = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_CUTAWAY_VERT,
        fragmentShader: SUN_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 1 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
        },
      }),
    [],
  );
  const cutMatXZ = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_CUTAWAY_VERT,
        fragmentShader: SUN_CUTAWAY_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFaceId: { value: 2 },
          uCutaway: { value: 0 },
          uHighlightLayer: { value: -1 },
        },
      }),
    [],
  );
  const fusionCoreMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_FUSION_CORE_VERT,
        fragmentShader: SUN_FUSION_CORE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uHighlightLayer: { value: -1 },
        },
      }),
    [],
  );
  const coreCoronaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_CORE_CORONA_VERT,
        fragmentShader: SUN_CORE_CORONA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
        },
      }),
    [],
  );

  /* ---------- 3D magnetic prominence arch geometries & materials ---------- */
  const prominences = useMemo(
    () =>
      SUN_PROMINENCES.map((spec) => ({
        spec,
        geo: createProminenceTube(spec),
        mat: new THREE.ShaderMaterial({
          vertexShader: PROMINENCE_VERT,
          fragmentShader: PROMINENCE_FRAG,
          uniforms: {
            time: { value: 0 },
            phase: { value: spec.phase },
            uBand: { value: 0 },
            uStrength: { value: 1.0 },
            sunCenter: { value: new THREE.Vector3() },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.FrontSide,
          blending: THREE.AdditiveBlending,
        }),
      })),
    [],
  );

  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_VERT,
        fragmentShader: SUN_FRAG,
        uniforms: {
          map: { value: texture },
          time: { value: 0 },
          brightness: { value: 1.05 },
          uFlare: { value: 0 },
          // Equivalent circular group radius, enlarged 2.5x.
          uGroups: { value: regions.flatMap(([,lat,lon,area,count]) =>
            Array.from({length:count},(_,i) => {
              // SWPC gives group totals. Model equal areas around the group centroid.
              const angle = i * 2 * Math.PI / count;
              const spread = count === 1 ? 0 : 0.26*Math.sqrt(area);
              return new THREE.Vector4(...sunLatLonToLocal(lat+spread*Math.sin(angle),
                lon+spread*Math.cos(angle)), 2.5*Math.sqrt(2*area/count/1e6));
            })) },
          uGranulation: { value: 1.0 },
          uSunspots: { value: 1.0 },
          uDiffRot: { value: 0 },
          uBand: { value: 0 },
          uCompare: { value: 0 },
          uResolution: { value: new THREE.Vector2(1280, 720) },
          sunCenter: { value: new THREE.Vector3() },
          sunRadius: { value: SUN_RADIUS },
          uCutaway: { value: 0 },
        },
        transparent: false,
        depthWrite: true,
      }),
    [texture],
  );

  const chromoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CHROMOSPHERE_VERT,
        fragmentShader: CHROMOSPHERE_FRAG,
        uniforms: {
          time: { value: 0 },
          uBand: { value: 0 },
          uStrength: { value: 1.0 },
          uCutaway: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const coronaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORONA_VERT,
        fragmentShader: CORONA_FRAG,
        uniforms: {
          time: { value: 0 },
          discR: { value: SUN_RADIUS / PLANE_HALF },
          colorInner: { value: new THREE.Color(1.0, 0.19, 0.012) },
          colorOuter: { value: new THREE.Color(0.85, 0.055, 0.004) },
          strength: { value: 1.15 },
          uBand: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(
    () => () => {
      sphereGeo.dispose();
      chromoGeo.dispose();
      surfaceMat.dispose();
      chromoMat.dispose();
      coronaMat.dispose();
      cutFaceGeo.dispose();
      fusionCoreGeo.dispose();
      coreCoronaGeo.dispose();
      cutMatXY.dispose();
      cutMatZY.dispose();
      cutMatXZ.dispose();
      fusionCoreMat.dispose();
      coreCoronaMat.dispose();
      prominences.forEach((p) => {
        p.geo.dispose();
        p.mat.dispose();
      });
    },
    [sphereGeo, chromoGeo, surfaceMat, chromoMat, coronaMat, cutFaceGeo, fusionCoreGeo, coreCoronaGeo, cutMatXY, cutMatZY, cutMatXZ, fusionCoreMat, coreCoronaMat, prominences],
  );

  useEffect(() => {
    surfaceMat.uniforms.uResolution.value.set(size.width * viewportDpr, size.height * viewportDpr);
  }, [size, viewportDpr, surfaceMat]);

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

  /* ---------- fly to heliographic solar region ---------- */
  const flyToRegion = (lat: number, lon: number, zoomR = 1.85) => {
    const surf = surfRef.current;
    if (!surf) return;
    const st = useStore.getState();
    if (st.focus !== "sun") st.setFocus("sun");
    surf.updateWorldMatrix(true, false);
    const [lx, ly, lz] = sunLatLonToLocal(lat, lon, 1.0);
    _markerWorld.set(lx, ly, lz).applyMatrix4(surf.matrixWorld);
    groupRef.current.getWorldPosition(_sunWorld);
    _flyDir.copy(_markerWorld).sub(_sunWorld);
    if (_flyDir.lengthSq() < 1e-12) _flyDir.set(0.3, 0.25, 1);
    _flyDir.normalize();
    const r = sunRadiusUnits(st.trueScale);
    _fromPos.copy(camera.position);
    flyAnim.current = {
      t: 0,
      dur: 1.65,
      from: _fromPos.clone(),
      dir: _flyDir.clone(),
      dist: r * zoomR,
    };
  };

  useEffect(() => {
    if (sunGoto) flyToRegion(sunGoto.lat, sunGoto.lon, sunGoto.zoomR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sunGoto?.nonce]);

  useEffect(() => {
    if (!sunCutaway || focus !== "sun" || viewMode !== "orbit") return;
    const surf = surfRef.current;
    if (!surf || !groupRef.current) return;
    surf.updateWorldMatrix(true, false);
    _markerWorld.set(0.66, 0.42, 0.62).normalize().applyMatrix4(surf.matrixWorld);
    groupRef.current.getWorldPosition(_sunWorld);
    _flyDir.copy(_markerWorld).sub(_sunWorld);
    if (_flyDir.lengthSq() < 1e-12) _flyDir.set(0.66, 0.42, 0.62);
    _flyDir.normalize();
    const r = sunRadiusUnits(useStore.getState().trueScale);
    _fromPos.copy(camera.position);
    flyAnim.current = {
      t: 0,
      dur: 1.25,
      from: _fromPos.clone(),
      dir: _flyDir.clone(),
      dist: r * 2.38,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sunCutaway]);

  useFrame((state) => {
    const st = useStore.getState();
    const t = state.clock.elapsedTime;
    const bandIdx = SUN_BAND_INDEX[st.sunBand];
    const r = sunRadiusUnits(st.trueScale);
    const spin = st.focus === "sun" ? -Math.PI/2 : spinAngle(SUN_ROTATION_HOURS, clock.days) % (Math.PI * 2);

    const flare = flareLevel(t);
    surfaceMat.uniforms.uFlare.value = flare;
    surfaceMat.uniforms.time.value = t;
    surfaceMat.uniforms.uGranulation.value = st.sunGranulation;
    surfaceMat.uniforms.uSunspots.value = st.sunSunspots;
    surfaceMat.uniforms.uDiffRot.value = 2.0 * Math.sin(t * 0.09);
    surfaceMat.uniforms.uBand.value = bandIdx;
    surfaceMat.uniforms.uCompare.value = st.sunCompare ? 1 : 0;
    surfaceMat.uniforms.sunCenter.value.copy(sceneOrigin).negate();
    surfaceMat.uniforms.sunRadius.value = r;

    const wantCut = st.sunCutaway && st.focus === "sun" && st.viewMode === "orbit" ? 1 : 0;
    cutawayProgRef.current += (wantCut - cutawayProgRef.current) * 0.12;
    if (Math.abs(wantCut - cutawayProgRef.current) < 0.002) cutawayProgRef.current = wantCut;
    const cutP = cutawayProgRef.current;

    surfaceMat.uniforms.uCutaway.value = cutP;
    chromoMat.uniforms.time.value = t;
    chromoMat.uniforms.uBand.value = bandIdx;
    chromoMat.uniforms.uStrength.value = st.sunCorona * (1 - 0.35 * cutP);
    chromoMat.uniforms.uCutaway.value = cutP;

    coronaMat.uniforms.time.value = t;
    coronaMat.uniforms.strength.value = 1.15 * st.sunCorona * (1 - 0.45 * cutP);
    coronaMat.uniforms.uBand.value = bandIdx;

    if (cutGroupRef.current) cutGroupRef.current.visible = cutP > 0.005;
    if (cutP > 0.005) {
      const hl = st.sunCutawayLayer;
      cutMatXY.uniforms.uTime.value = t;
      cutMatXY.uniforms.uCutaway.value = cutP;
      cutMatXY.uniforms.uHighlightLayer.value = hl;
      cutMatZY.uniforms.uTime.value = t;
      cutMatZY.uniforms.uCutaway.value = cutP;
      cutMatZY.uniforms.uHighlightLayer.value = hl;
      cutMatXZ.uniforms.uTime.value = t;
      cutMatXZ.uniforms.uCutaway.value = cutP;
      cutMatXZ.uniforms.uHighlightLayer.value = hl;
      if (cutZYRef.current) cutZYRef.current.rotation.y = -cutP * (Math.PI / 2);
      fusionCoreMat.uniforms.uTime.value = t;
      fusionCoreMat.uniforms.uHighlightLayer.value = hl;
      coreCoronaMat.uniforms.uTime.value = t;
      coreCoronaMat.uniforms.uOpacity.value = Math.min(1, cutP * 1.4);
      if (fusionCoreRef.current) fusionCoreRef.current.rotation.y = t * 0.18;
    }

    for (let i = 0; i < prominences.length; i++) {
      const pu = prominences[i].mat.uniforms;
      pu.time.value = t;
      pu.uBand.value = bandIdx;
      pu.uStrength.value = st.sunProminences *
        (prominences[i].spec.id.startsWith("loop-"+regions[0][0]+"-") ? 1 + flare*2 : 1);
      pu.sunCenter.value.copy(surfaceMat.uniforms.sunCenter.value);
    }

    surfRef.current.rotation.y = spin;
    surfRef.current.scale.setScalar(r);
    if (chromoRef.current) {
      chromoRef.current.rotation.y = spin;
      chromoRef.current.scale.setScalar(r);
    }
    coronaScaleRef.current.scale.setScalar(r / SUN_RADIUS);
  });

  // Landmark flight animation (runs after CameraRig -10)
  useFrame((_, rawDt) => {
    const a = flyAnim.current;
    if (!a || !controls) return;
    const dt = Math.min(rawDt, 0.05);
    a.t += dt;
    const k = easeInOutCubic(Math.min(a.t / a.dur, 1));
    groupRef.current.getWorldPosition(_sunWorld);
    const liveTo = _sunWorld.clone().addScaledVector(a.dir, a.dist);
    camera.position.lerpVectors(a.from, liveTo, k);
    controls.target.copy(_sunWorld);
    controls.update();
    if (a.t >= a.dur) flyAnim.current = null;
  });

  const labelOffset = sunRadiusUnits(trueScale) * 1.25;
  const labelPos = useMemo<[number, number, number]>(() => [0, labelOffset, 0], [labelOffset]);
  const showMarkers = viewMode === "orbit" && focus === "sun" && sunLabels;

  return (
    <group ref={groupRef}>
      <mesh
        ref={surfRef}
        geometry={sphereGeo}
        material={surfaceMat}
        scale={SUN_RADIUS}
        renderOrder={10}
        onClick={(e) => {
          e.stopPropagation();
          flyAnim.current = null;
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
      >
        {/* True 3D Magnetic Prominence & Coronal Loop Arches anchored to rotating active regions */}
        {prominences.map((p) => (
          <mesh key={p.spec.id} geometry={p.geo} material={p.mat} renderOrder={12} />
        ))}

        {/* 3D Quarter-Wedge Solar Interior Cutaway (NASA Standard Solar Model exact proportions) */}
        <group ref={cutGroupRef} visible={false}>
          <mesh geometry={cutFaceGeo} material={cutMatXY} renderOrder={10} />
          <mesh ref={cutZYRef} geometry={cutFaceGeo} material={cutMatZY} renderOrder={10} />
          <mesh geometry={cutFaceGeo} material={cutMatXZ} rotation={[Math.PI / 2, 0, 0]} renderOrder={10} />
          <mesh ref={fusionCoreRef} geometry={fusionCoreGeo} material={fusionCoreMat} renderOrder={10} />
          <mesh geometry={coreCoronaGeo} material={coreCoronaMat} renderOrder={11} />
          {sunCutaway && focus === "sun" && viewMode === "orbit"
            ? SUN_INTERIOR_LAYERS.map((layer) => {
                const active = sunCutawayLayer === layer.index;
                return (
                  <Html
                    key={layer.id}
                    position={layer.pinPos}
                    center
                    distanceFactor={3.9}
                    zIndexRange={[6, 0]}
                    style={{ pointerEvents: "auto" }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSunCutawayLayer(active ? -1 : layer.index);
                      }}
                      onMouseEnter={() => setSunCutawayLayer(layer.index)}
                      onMouseLeave={() => setSunCutawayLayer(-1)}
                      className={`whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.14em] backdrop-blur-md transition ${
                        active
                          ? "border-amber-200/85 bg-black/85 text-white shadow-[0_0_14px_rgba(251,191,36,0.5)]"
                          : "border-white/18 bg-black/50 text-white/82 hover:border-white/45 hover:bg-black/75 hover:text-white"
                      }`}
                    >
                      <span
                        className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle"
                        style={{ background: layer.color, boxShadow: `0 0 6px ${layer.color}` }}
                      />
                      {layer.shortName}
                      {active ? <span className="ml-1.5 text-amber-200/90">{layer.tempC}</span> : null}
                    </button>
                  </Html>
                );
              })
            : null}
        </group>

        {/* Interactive 3D heliographic region pins when inspecting the Sun */}
        {SUN_REGIONS.map((reg) => {
          const pos = sunLatLonToLocal(reg.lat, reg.lon, 1.032);
          return (
            <mesh
              key={reg.id}
              position={pos}
              visible={showMarkers}
              onClick={(e) => {
                e.stopPropagation();
                useStore.getState().gotoSunRegion(reg.lat, reg.lon, reg.zoomR);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                document.body.style.cursor = "auto";
              }}
            >
              <sphereGeometry args={[0.0085, 12, 12]} />
              <meshBasicMaterial
                color={
                  reg.kind === "sunspot"
                    ? "#fb923c"
                    : reg.kind === "prominence"
                      ? "#f43f5e"
                      : reg.kind === "pole"
                        ? "#7dd3fc"
                        : "#fde047"
                }
                toneMapped={false}
              />
            </mesh>
          );
        })}
      </mesh>

      {/* 3D Volumetric Chromosphere Spicule Shell */}
      <mesh ref={chromoRef} geometry={chromoGeo} material={chromoMat} scale={SUN_RADIUS} renderOrder={11} />

      {/* Multi-layered K-Corona + Polar Plumes + Helmet Streamers */}
      <Billboard follow>
        <group ref={coronaScaleRef} scale={sunRadiusUnits(trueScale) / SUN_RADIUS}>
          <mesh material={coronaMat} position={[0, 0, 0]} renderOrder={13}>
            <planeGeometry args={[PLANE_HALF * 2, PLANE_HALF * 2]} />
          </mesh>
        </group>
      </Billboard>

      <pointLight intensity={3.6} decay={0} color="#fff3df" />

      {viewMode === "orbit" && showLabels && (photonActive ? recentBodyId === "sun" : focus !== "sun") ? (
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }} position={labelPos}>
          <button
            type="button"
            onClick={() => setFocus("sun")}
            className="pointer-events-auto -translate-y-3 whitespace-nowrap rounded-none border border-amber-200/20 bg-black/40 px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-amber-100/80 backdrop-blur-sm transition hover:border-amber-200/60 hover:text-amber-50"
          >
            Sun
          </button>
        </Html>
      ) : null}
    </group>
  );
}
