import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { PLANET_INTERIORS, type PlanetInteriorConfig } from "@/data/planetInteriors";
import { easeInOutCubic, sceneOrigin } from "@/lib/orbit";
import { useStore } from "@/store";
import {
  UNIVERSAL_CORE_FRAG,
  UNIVERSAL_CORE_VERT,
  UNIVERSAL_CORONA_FRAG,
  UNIVERSAL_CORONA_VERT,
  UNIVERSAL_CUTAWAY_FRAG,
  UNIVERSAL_CUTAWAY_VERT,
} from "@/shaders/universalCutaway";

const _sunScene = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _qDir = new THREE.Vector3();
const _flyDir = new THREE.Vector3();
const _fromPos = new THREE.Vector3();
const HTML_STYLE = { pointerEvents: "auto" as const };
const HTML_Z: [number, number] = [6, 0];

interface Props {
  bodyId: string;
  groupRef: MutableRefObject<THREE.Group>;
  spinRef: MutableRefObject<THREE.Mesh>;
  getRadius: () => number;
  surfaceMap?: THREE.Texture | null;
  surfaceMat: THREE.ShaderMaterial;
  cloudMat?: THREE.ShaderMaterial | null;
  atmoMat?: THREE.ShaderMaterial | null;
  atmoUniform?: string;
  atmoBase?: number;
}

/**
 * Lazy-mounted photorealistic 3D Quarter-Wedge Cutaway.
 * Allocates ZERO WebGL geometries/materials until this body's cutaway is first opened,
 * and never calls setState inside useFrame.
 */
export function InteriorCutaway(props: Props) {
  const cfg = PLANET_INTERIORS[props.bodyId];
  const focus = useStore((s) => s.focus);
  const viewMode = useStore((s) => s.viewMode);
  const bodyCutawayId = useStore((s) => s.bodyCutawayId);
  const isOpen = Boolean(cfg && bodyCutawayId === props.bodyId && focus === props.bodyId && viewMode === "orbit");
  const [everOpened, setEverOpened] = useState(false);

  useEffect(() => {
    if (isOpen && !everOpened) setEverOpened(true);
  }, [isOpen, everOpened]);

  if (!cfg || !everOpened) return null;
  return <InteriorCutawayActive {...props} cfg={cfg} isOpen={isOpen} />;
}

function InteriorCutawayActive({
  bodyId,
  cfg,
  isOpen,
  groupRef,
  spinRef,
  getRadius,
  surfaceMap,
  surfaceMat,
  cloudMat,
  atmoMat,
  atmoUniform = "intensity",
  atmoBase,
}: Props & { cfg: PlanetInteriorConfig; isOpen: boolean }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as {
    enabled: boolean;
    target: THREE.Vector3;
    update: () => void;
  } | null;

  const bodyCutawayLayer = useStore((s) => s.bodyCutawayLayer);
  const cutGroupRef = useRef<THREE.Group>(null!);
  const cutZYRef = useRef<THREE.Mesh>(null!);
  const coreRef = useRef<THREE.Mesh>(null!);
  const progRef = useRef(0);
  const flyAnim = useRef<{ t: number; dur: number; from: THREE.Vector3; dir: THREE.Vector3; dist: number } | null>(null);

  const cutFaceGeo = useMemo(() => new THREE.CircleGeometry(1.003, 96, 0, Math.PI / 2), []);
  const coreGeo = useMemo(() => new THREE.SphereGeometry(cfg.radii[0], 56, 40), [cfg]);
  const coronaGeo = useMemo(() => new THREE.SphereGeometry(cfg.radii[0] * 1.15, 32, 24), [cfg]);

  const makeFaceMat = (faceId: number) =>
    new THREE.ShaderMaterial({
      vertexShader: UNIVERSAL_CUTAWAY_VERT,
      fragmentShader: UNIVERSAL_CUTAWAY_FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uFaceId: { value: faceId },
        uCutaway: { value: 0 },
        uHighlightLayer: { value: -1 },
        sunPos: { value: new THREE.Vector3() },
        map: { value: surfaceMap ?? null },
        uHasMap: { value: surfaceMap ? 1 : 0 },
        uRadii: { value: new THREE.Vector4(...cfg.radii) },
        uColA1: { value: new THREE.Vector3(...cfg.shells[0].colA) },
        uColB1: { value: new THREE.Vector3(...cfg.shells[0].colB) },
        uSty1: { value: new THREE.Vector4(...cfg.shells[0].style) },
        uColA2: { value: new THREE.Vector3(...cfg.shells[1].colA) },
        uColB2: { value: new THREE.Vector3(...cfg.shells[1].colB) },
        uSty2: { value: new THREE.Vector4(...cfg.shells[1].style) },
        uColA3: { value: new THREE.Vector3(...cfg.shells[2].colA) },
        uColB3: { value: new THREE.Vector3(...cfg.shells[2].colB) },
        uSty3: { value: new THREE.Vector4(...cfg.shells[2].style) },
        uCoreBounce: { value: new THREE.Vector3(...cfg.coreBounce) },
      },
    });

  const [cutMatXY, cutMatZY, cutMatXZ] = useMemo(
    () => [makeFaceMat(0), makeFaceMat(1), makeFaceMat(2)],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cfg, surfaceMap],
  );

  const coreMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: UNIVERSAL_CORE_VERT,
        fragmentShader: UNIVERSAL_CORE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uHighlightLayer: { value: -1 },
          uCoreColA: { value: new THREE.Vector3(...cfg.coreColA) },
          uCoreColB: { value: new THREE.Vector3(...cfg.coreColB) },
          uCoreRim: { value: new THREE.Vector3(...cfg.coreRim) },
          uCoreStyle: { value: cfg.coreStyle },
        },
      }),
    [cfg],
  );

  const coronaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: UNIVERSAL_CORONA_VERT,
        fragmentShader: UNIVERSAL_CORONA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uCoronaA: { value: new THREE.Vector3(...cfg.coronaA) },
          uCoronaB: { value: new THREE.Vector3(...cfg.coronaB) },
          uCoronaStr: { value: cfg.coronaStr },
        },
      }),
    [cfg],
  );

  useEffect(
    () => () => {
      if (surfaceMat.uniforms.uCutaway) surfaceMat.uniforms.uCutaway.value = 0;
      if (cloudMat?.uniforms.uCutaway) cloudMat.uniforms.uCutaway.value = 0;
      if (atmoMat && atmoBase !== undefined && atmoMat.uniforms[atmoUniform]) {
        atmoMat.uniforms[atmoUniform].value = atmoBase;
      }
      cutFaceGeo.dispose();
      coreGeo.dispose();
      coronaGeo.dispose();
      cutMatXY.dispose();
      cutMatZY.dispose();
      cutMatXZ.dispose();
      coreMat.dispose();
      coronaMat.dispose();
    },
    [cutFaceGeo, coreGeo, coronaGeo, cutMatXY, cutMatZY, cutMatXZ, coreMat, coronaMat, surfaceMat, cloudMat, atmoMat, atmoUniform, atmoBase],
  );

  // Smoothly frame the open (+x, +y, +z) cutaway wedge when toggled on
  useEffect(() => {
    if (!isOpen || !spinRef.current || !groupRef.current) return;
    spinRef.current.updateWorldMatrix(true, false);
    groupRef.current.getWorldPosition(_worldPos);
    _qDir.set(0.64, 0.44, 0.63).applyMatrix4(spinRef.current.matrixWorld).sub(_worldPos);
    if (_qDir.lengthSq() < 1e-12) _qDir.set(0.64, 0.44, 0.63);
    _flyDir.copy(_qDir).normalize();
    const r = getRadius();
    _fromPos.copy(camera.position);
    flyAnim.current = {
      t: 0,
      dur: 1.35,
      from: _fromPos.clone(),
      dir: _flyDir.clone(),
      dist: r * (bodyId === "saturn" ? 3.55 : 2.95),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useFrame((state) => {
    const st = useStore.getState();
    const want = st.bodyCutawayId === bodyId && st.focus === bodyId && st.viewMode === "orbit" ? 1 : 0;
    progRef.current += (want - progRef.current) * 0.14;
    if (Math.abs(want - progRef.current) < 0.004) progRef.current = want;
    const p = progRef.current;

    if (surfaceMat.uniforms.uCutaway) surfaceMat.uniforms.uCutaway.value = p;
    if (cloudMat?.uniforms.uCutaway) cloudMat.uniforms.uCutaway.value = p;
    if (atmoMat && atmoBase !== undefined && atmoMat.uniforms[atmoUniform]) {
      atmoMat.uniforms[atmoUniform].value = atmoBase * (1 - 0.55 * p);
    }

    if (cutGroupRef.current) cutGroupRef.current.visible = p > 0.005;
    if (p > 0.005) {
      const t = state.clock.elapsedTime;
      const hl = st.bodyCutawayLayer;
      _sunScene.copy(sceneOrigin).negate();
      for (const m of [cutMatXY, cutMatZY, cutMatXZ]) {
        m.uniforms.uTime.value = t;
        m.uniforms.uCutaway.value = p;
        m.uniforms.uHighlightLayer.value = hl;
        m.uniforms.sunPos.value.copy(_sunScene);
      }
      if (cutZYRef.current) cutZYRef.current.rotation.y = -p * (Math.PI / 2);
      coreMat.uniforms.uTime.value = t;
      coreMat.uniforms.uHighlightLayer.value = hl;
      coronaMat.uniforms.uTime.value = t;
      coronaMat.uniforms.uOpacity.value = Math.min(1, p * 1.4);
      if (coreRef.current) coreRef.current.rotation.y = t * 0.16;
    }
  }, -19);

  // Camera flight animation (runs after CameraRig -10)
  useFrame((_, rawDt) => {
    const a = flyAnim.current;
    if (!a || !controls || !groupRef.current) return;
    const dt = Math.min(rawDt, 0.05);
    a.t += dt;
    const k = easeInOutCubic(Math.min(a.t / a.dur, 1));
    groupRef.current.getWorldPosition(_worldPos);
    const liveTo = _worldPos.clone().addScaledVector(a.dir, a.dist);
    camera.position.lerpVectors(a.from, liveTo, k);
    controls.target.copy(_worldPos);
    controls.update();
    if (a.t >= a.dur) flyAnim.current = null;
  });

  return (
    <group ref={cutGroupRef} visible={false}>
      <mesh geometry={cutFaceGeo} material={cutMatXY} />
      <mesh ref={cutZYRef} geometry={cutFaceGeo} material={cutMatZY} />
      <mesh geometry={cutFaceGeo} material={cutMatXZ} rotation={[Math.PI / 2, 0, 0]} />
      <mesh ref={coreRef} geometry={coreGeo} material={coreMat} />
      <mesh geometry={coronaGeo} material={coronaMat} renderOrder={2} />
      {isOpen
        ? cfg.layers.map((layer) => {
            const active = bodyCutawayLayer === layer.index;
            return (
              <Html
                key={layer.id}
                position={layer.pinPos}
                center
                distanceFactor={3.9}
                zIndexRange={HTML_Z}
                style={HTML_STYLE}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    useStore.getState().setBodyCutawayLayer(active ? -1 : layer.index);
                  }}
                  onMouseEnter={() => useStore.getState().setBodyCutawayLayer(layer.index)}
                  onMouseLeave={() => useStore.getState().setBodyCutawayLayer(-1)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] backdrop-blur-md transition ${
                    active
                      ? "scale-110 border-white/75 bg-black/80 text-white shadow-[0_0_16px_rgba(255,255,255,0.35)]"
                      : "border-white/25 bg-black/60 text-white/90 hover:border-white/55 hover:bg-black/75"
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ background: layer.color, boxShadow: `0 0 8px ${layer.color}` }}
                  />
                  <span>{layer.name}</span>
                  <span className="text-[8px] text-white/55">{layer.tempC}</span>
                </button>
              </Html>
            );
          })
        : null}
    </group>
  );
}
