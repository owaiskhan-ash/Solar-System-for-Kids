import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "@/store";
import { genesisAudio } from "@/lib/genesis/genesisAudio";
import {
  MAX_SPARKS,
  MAX_WORLDS,
  RENDER_STRIDE,
  SolSimEngine,
  SPARK_STRIDE,
} from "@/lib/genesis/solSim";
import {
  genesisProjectedLabels,
  genesisTrackPos,
  MAX_PROJECTED_LABELS,
  useGenesisStore,
  type GenesisCameraPreset,
  type GenesisEventType,
  type GenesisTrackTarget,
} from "@/lib/genesis/genesisStore";
import {
  GENESIS_ATMO_FRAG,
  GENESIS_ATMO_VERT,
  GENESIS_BOULDER_FRAG,
  GENESIS_BOULDER_VERT,
  GENESIS_CLOUD_FRAG,
  GENESIS_CLOUD_VERT,
  GENESIS_COMET_TAIL_FRAG,
  GENESIS_COMET_TAIL_VERT,
  GENESIS_CORONA_FRAG,
  GENESIS_CORONA_VERT,
  GENESIS_DUST_FRAG,
  GENESIS_DUST_VERT,
  GENESIS_JET_FRAG,
  GENESIS_JET_VERT,
  GENESIS_MILKYWAY_FRAG,
  GENESIS_MILKYWAY_VERT,
  GENESIS_NEBULA_FRAG,
  GENESIS_NEBULA_VERT,
  GENESIS_PROMINENCE_FRAG,
  GENESIS_PROMINENCE_VERT,
  GENESIS_SATURN_RING_FRAG,
  GENESIS_SATURN_RING_VERT,
  GENESIS_SPARK_FRAG,
  GENESIS_SPARK_VERT,
  GENESIS_STAR_FRAG,
  GENESIS_STAR_VERT,
  GENESIS_VOL_DISK_FRAG,
  GENESIS_VOL_DISK_VERT,
  GENESIS_WORLD_FRAG,
  GENESIS_WORLD_VERT,
} from "@/shaders/genesis";

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_COMET_TAILS = 48;
const _projVec = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _toSun = new THREE.Vector3();

interface TourStop {
  t: number;
  dur: number;
  cam?: GenesisCameraPreset;
  track?: GenesisTrackTarget;
  event?: GenesisEventType;
  caption: string;
}

const CINEMA_TOUR_STOPS: TourStop[] = [
  {
    t: 0.02,
    dur: 7.5,
    cam: "overview",
    caption: "4.60 Ga — Cold turbulent Molecular Cloud begins gravitational collapse",
  },
  {
    t: 0.14,
    dur: 8.5,
    cam: "edge",
    caption: "4.599 Ga — T-Tauri Protostar ignites inside a flared dust disk, blasting Herbig-Haro jets",
  },
  {
    t: 0.24,
    dur: 7.5,
    cam: "overview",
    caption: "4.595 Ga — Beyond the Frost Line, icy pebbles clump into spiral accretion streams",
  },
  {
    t: 0.34,
    dur: 9,
    cam: "edge",
    caption: "Growing planetary cores sweep paths through the gas and dust.",
  },
  {
    t: 0.44,
    dur: 7.5,
    cam: "closeup",
    caption: "4.57 Ga — Oligarchic Chaos: 20+ glowing molten protoplanets collide across inner orbits",
  },
  {
    t: 0.54,
    dur: 10.5,
    track: "earth",
    event: "theia",
    caption: "4.51 Ga — Giant Impact: Mars-sized Theia slams into Proto-Earth, building the Moon",
  },
  {
    t: 0.64,
    dur: 8.5,
    track: "saturn",
    caption: "4.45 Ga — Giant planets sculpt the Asteroid Belt & Saturn's luminous Cassini rings",
  },
  {
    t: 0.74,
    dur: 8.5,
    cam: "overview",
    event: "comets",
    caption: "4.00 Ga — Late Heavy Bombardment: icy comets stream inward with glowing ion tails",
  },
  {
    t: 0.86,
    dur: 7.5,
    cam: "overview",
    caption: "Present Day — Eight stable worlds orbiting a middle-aged yellow star (SOL)",
  },
  {
    t: 0.94,
    dur: 8.5,
    cam: "overview",
    caption: "+5.5 Ga — Solar Death: the Sun swells into a Red Giant before shedding a planetary nebula",
  },
];

function classifyWorldName(r: number, kind: number, rad: number, t: number): { name: string; accent: string } {
  if (t < 0.48) {
    return r > 96 ? { name: "Proto-Giant", accent: "#93c5fd" } : { name: "Protoplanet", accent: "#fdba74" };
  }
  if (kind > 5.5) {
    return r < 224 ? { name: "Uranus", accent: "#67e8f9" } : { name: "Neptune", accent: "#60a5fa" };
  }
  if (kind > 4.5) {
    return r < 142 ? { name: "Jupiter", accent: "#fcd34d" } : { name: "Saturn", accent: "#fde68a" };
  }
  if (kind > 2.5 && kind < 3.5) {
    return { name: "Earth", accent: "#38bdf8" };
  }
  if (r < 32.0) return { name: "Mercury", accent: "#d6d3d1" };
  if (r < 47.0) return { name: "Venus", accent: "#fbbf24" };
  if (r < 66.0) {
    return rad < 1.1 ? { name: t < 0.58 ? "Theia" : "Moon", accent: "#f87171" } : { name: "Proto-Earth", accent: "#fb923c" };
  }
  if (r < 88.0) return { name: "Mars", accent: "#f97316" };
  return { name: "Rogue Giant", accent: "#c084fc" };
}

export function GenesisStage() {
  const viewMode = useStore((s) => s.viewMode);
  const quality = useStore((s) => s.quality);
  const seed = useGenesisStore((s) => s.seed);
  const resetNonce = useGenesisStore((s) => s.resetNonce);
  const showOverlays = useGenesisStore((s) => s.showOverlays);
  const spawnMode = useGenesisStore((s) => s.spawnMode);
  const audioEnabled = useGenesisStore((s) => s.audioEnabled);
  const gl = useThree((s) => s.gl);

  const boulderCount = quality === "balanced" ? 8000 : quality === "high" ? 15000 : 20000;
  const dustCount = quality === "balanced" ? 12000 : quality === "high" ? 22000 : 35000;

  const [engine, setEngine] = useState<SolSimEngine | null>(null);
  const [buffersReady, setBuffersReady] = useState(false);

  const boulderGpuBufRef = useRef<Float32Array | null>(null);
  const worldGpuBufRef = useRef<Float32Array | null>(null);
  const sparkGpuBufRef = useRef<Float32Array | null>(null);
  const cometGpuBufRef = useRef<Float32Array>(new Float32Array(MAX_COMET_TAILS * 4));
  const interleavedRef = useRef<THREE.InstancedInterleavedBuffer | null>(null);
  const worldInterleavedRef = useRef<THREE.InstancedInterleavedBuffer | null>(null);
  const sparkInterleavedRef = useRef<THREE.InstancedInterleavedBuffer | null>(null);
  const cometAttrRef = useRef<THREE.InstancedBufferAttribute | null>(null);

  const starRef = useRef<THREE.Group>(null!);
  const jupiterMoonsRef = useRef<THREE.Group>(null!);
  const titanRef = useRef<THREE.Mesh>(null!);
  const exposureRef = useRef(1.0);
  const nebulaRef = useRef<THREE.Mesh>(null!);
  const cloudInnerRef = useRef<THREE.Mesh>(null!);
  const cloudOuterRef = useRef<THREE.Mesh>(null!);
  const saturnRingRef = useRef<THREE.Mesh>(null!);
  const uranusRingRef = useRef<THREE.Mesh>(null!);

  const simTimeRef = useRef(0);
  const lastStatsTimeRef = useRef(0);
  const lastTimelineRef = useRef(-1);
  const lastEventNonceRef = useRef(0);
  const cometShowerUntilRef = useRef(0);
  const bannerClearAtRef = useRef(0);

  // Guided Cinema Tour runtime state
  const tourActiveRef = useRef(false);
  const tourStopIdxRef = useRef(0);
  const tourTimerRef = useRef(0);

  useEffect(() => {
    if (viewMode === "genesis" && audioEnabled) {
      genesisAudio.start();
    } else {
      genesisAudio.stop();
    }
    return () => {
      genesisAudio.stop();
    };
  }, [viewMode, audioEnabled]);

  useEffect(() => {
    if (viewMode !== "genesis") return;
    let cancelled = false;
    SolSimEngine.create()
      .then((eng) => {
        if (cancelled) return;
        setEngine(eng);
        useGenesisStore.getState().setWasmReady(true);
      })
      .catch((err) => {
        console.error("[SOL Genesis WASM init failed]", err);
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode]);

  const boulderGeometry = useMemo(() => {
    const rand = mulberry32(90210);
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const p = geo.attributes.position as THREE.BufferAttribute;
    const seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
      let s = seen.get(k);
      if (s === undefined) {
        s = 0.76 + rand() * 0.46;
        seen.set(k, s);
      }
      p.setXYZ(i, x * s, y * s * 0.86, z * s);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const worldGeometry = useMemo(() => new THREE.SphereGeometry(1, 48, 48), []);
  const atmoGeometry = useMemo(() => new THREE.SphereGeometry(1, 32, 32), []);
  const sparkGeometry = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  const cometTailGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const attr = new THREE.InstancedBufferAttribute(cometGpuBufRef.current, 4);
    attr.setUsage(THREE.DynamicDrawUsage);
    cometAttrRef.current = attr;
    geo.setAttribute("aCometHead", attr);
    return geo;
  }, []);

  const dustGeometry = useMemo(() => {
    const rand = mulberry32(77731);
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(dustCount * 3);
    const orbits = new Float32Array(dustCount * 4);
    for (let i = 0; i < dustCount; i++) {
      const u = rand();
      const r = 18.0 + 290.0 * Math.pow(u, 1.15);
      const arm = rand() < 0.5 ? 0 : Math.PI;
      const ang =
        rand() < 0.55
          ? Math.log(Math.max(r / 12.0, 1.0)) * 3.4 + arm + (rand() + rand() - 1.0) * 0.75
          : rand() * Math.PI * 2;
      const h = (0.024 + 0.048 * Math.pow(r / 280.0, 1.25)) * r;
      const g = (rand() + rand() + rand() - 1.5) * 0.85;
      const y = g * h;
      const size = 0.5 + Math.pow(rand(), 2.4) * 1.35;
      orbits[i * 4] = r;
      orbits[i * 4 + 1] = ang;
      orbits[i * 4 + 2] = y;
      orbits[i * 4 + 3] = size;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(ang) * r;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aOrbit", new THREE.BufferAttribute(orbits, 4));
    return geo;
  }, [dustCount]);

  // Materials
  const milkyWayMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_MILKYWAY_VERT,
        fragmentShader: GENESIS_MILKYWAY_FRAG,
        uniforms: { uExposure: { value: 1.0 } },
        side: THREE.BackSide,
        depthWrite: false,
      }),
    []
  );

  const volDiskMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_VOL_DISK_VERT,
        fragmentShader: GENESIS_VOL_DISK_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uTimelineT: { value: 0.22 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.BackSide,
      }),
    []
  );

  const boulderMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_BOULDER_VERT,
        fragmentShader: GENESIS_BOULDER_FRAG,
        uniforms: { uTimelineT: { value: 0.22 } },
      }),
    []
  );

  const worldMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_WORLD_VERT,
        fragmentShader: GENESIS_WORLD_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uTimelineT: { value: 0.22 },
        },
      }),
    []
  );

  const atmoMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_ATMO_VERT,
        fragmentShader: GENESIS_ATMO_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );

  const saturnRingMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_SATURN_RING_VERT,
        fragmentShader: GENESIS_SATURN_RING_FRAG,
        uniforms: {
          uSaturnPos: { value: new THREE.Vector3(82, 0, 0) },
          uSaturnRad: { value: 2.85 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    []
  );

  const cometTailMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_COMET_TAIL_VERT,
        fragmentShader: GENESIS_COMET_TAIL_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const sparkMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_SPARK_VERT,
        fragmentShader: GENESIS_SPARK_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );

  const dustMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_DUST_VERT,
        fragmentShader: GENESIS_DUST_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uTimelineT: { value: 0.22 },
          uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
          uExposure: { value: 1.0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [gl]
  );

  const cloudMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_CLOUD_VERT,
        fragmentShader: GENESIS_CLOUD_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uTimelineT: { value: 0.22 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const starMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_STAR_VERT,
        fragmentShader: GENESIS_STAR_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uTimelineT: { value: 0.22 },
        },
      }),
    []
  );

  const coronaMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_CORONA_VERT,
        fragmentShader: GENESIS_CORONA_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uTimelineT: { value: 0.22 },
          uScale: { value: 24.0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );

  const jetMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_JET_VERT,
        fragmentShader: GENESIS_JET_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uTimelineT: { value: 0.22 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const nebulaMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_NEBULA_VERT,
        fragmentShader: GENESIS_NEBULA_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uTimelineT: { value: 0.22 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const prominenceMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GENESIS_PROMINENCE_VERT,
        fragmentShader: GENESIS_PROMINENCE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uTimelineT: { value: 0.22 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  useEffect(() => {
    return () => {
      boulderGeometry.dispose();
      worldGeometry.dispose();
      atmoGeometry.dispose();
      sparkGeometry.dispose();
      cometTailGeometry.dispose();
      dustGeometry.dispose();
      milkyWayMaterial.dispose();
      volDiskMaterial.dispose();
      boulderMaterial.dispose();
      worldMaterial.dispose();
      atmoMaterial.dispose();
      saturnRingMaterial.dispose();
      cometTailMaterial.dispose();
      sparkMaterial.dispose();
      dustMaterial.dispose();
      cloudMaterial.dispose();
      starMaterial.dispose();
      coronaMaterial.dispose();
      jetMaterial.dispose();
      nebulaMaterial.dispose();
      prominenceMaterial.dispose();
    };
  }, [
    boulderGeometry,
    worldGeometry,
    atmoGeometry,
    sparkGeometry,
    cometTailGeometry,
    dustGeometry,
    milkyWayMaterial,
    volDiskMaterial,
    boulderMaterial,
    worldMaterial,
    atmoMaterial,
    saturnRingMaterial,
    cometTailMaterial,
    sparkMaterial,
    dustMaterial,
    cloudMaterial,
    starMaterial,
    coronaMaterial,
    jetMaterial,
    nebulaMaterial,
    prominenceMaterial,
  ]);

  useEffect(() => {
    if (!engine || viewMode !== "genesis") {
      setBuffersReady(false);
      genesisTrackPos.active = false;
      return;
    }
    engine.init(boulderCount, seed);
    const t = useGenesisStore.getState().timelineT;
    engine.scrub(t);
    lastTimelineRef.current = t;

    const bView = engine.getRenderView();
    const bGpu = new Float32Array(bView.length);
    bGpu.set(bView);
    boulderGpuBufRef.current = bGpu;
    const ib = new THREE.InstancedInterleavedBuffer(bGpu, RENDER_STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    interleavedRef.current = ib;
    boulderGeometry.setAttribute("aPosRad", new THREE.InterleavedBufferAttribute(ib, 4, 0));
    boulderGeometry.setAttribute("aThermal", new THREE.InterleavedBufferAttribute(ib, 4, 4));
    ib.needsUpdate = true;

    const wView = engine.getWorldView();
    const wGpu = new Float32Array(wView.length);
    wGpu.set(wView);
    worldGpuBufRef.current = wGpu;
    const wib = new THREE.InstancedInterleavedBuffer(wGpu, RENDER_STRIDE, 1);
    wib.setUsage(THREE.DynamicDrawUsage);
    worldInterleavedRef.current = wib;
    worldGeometry.setAttribute("aPosRad", new THREE.InterleavedBufferAttribute(wib, 4, 0));
    worldGeometry.setAttribute("aThermal", new THREE.InterleavedBufferAttribute(wib, 4, 4));
    atmoGeometry.setAttribute("aPosRad", new THREE.InterleavedBufferAttribute(wib, 4, 0));
    atmoGeometry.setAttribute("aThermal", new THREE.InterleavedBufferAttribute(wib, 4, 4));
    wib.needsUpdate = true;

    const sView = engine.getSparkView();
    const sGpu = new Float32Array(sView.length);
    sGpu.set(sView);
    sparkGpuBufRef.current = sGpu;
    const sib = new THREE.InstancedInterleavedBuffer(sGpu, SPARK_STRIDE, 1);
    sib.setUsage(THREE.DynamicDrawUsage);
    sparkInterleavedRef.current = sib;
    sparkGeometry.setAttribute("aSparkPos", new THREE.InterleavedBufferAttribute(sib, 3, 0));
    sparkGeometry.setAttribute("aSparkMeta", new THREE.InterleavedBufferAttribute(sib, 3, 3));
    sib.needsUpdate = true;

    setBuffersReady(true);
    useGenesisStore.getState().setStats(engine.getStats());
  }, [
    engine,
    viewMode,
    boulderCount,
    seed,
    resetNonce,
    boulderGeometry,
    worldGeometry,
    atmoGeometry,
    sparkGeometry,
  ]);

  useFrame((state, delta) => {
    if (viewMode !== "genesis" || !engine || !buffersReady) return;

    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;
    let gs = useGenesisStore.getState();
    const curtain = document.getElementById("genesis-curtain");

    // Guided Cinema Tour director
    if (gs.cinemaTour) {
      if (!tourActiveRef.current) {
        tourActiveRef.current = true;
        tourStopIdxRef.current = CINEMA_TOUR_STOPS.length - 1;
        tourTimerRef.current = CINEMA_TOUR_STOPS[tourStopIdxRef.current].dur - 0.65;
      }
      if (gs.playing) tourTimerRef.current += dt;
      const currentStop = CINEMA_TOUR_STOPS[tourStopIdxRef.current];
      if (tourTimerRef.current >= currentStop.dur) {
        const stopIdx = (tourStopIdxRef.current + 1) % CINEMA_TOUR_STOPS.length;
        tourStopIdxRef.current = stopIdx;
        tourTimerRef.current = 0;
        const stop = CINEMA_TOUR_STOPS[stopIdx];
        gs.setTimelineT(stop.t);
        engine.scrub(stop.t);
        lastTimelineRef.current = stop.t;
        if (stop.track) gs.setTrackTarget(stop.track);
        else if (stop.cam) gs.setCameraPreset(stop.cam);
        if (stop.event === "theia") {
          engine.triggerTheia(stop.t);
        } else if (stop.event === "comets") {
          engine.triggerCometShower(stop.t);
          cometShowerUntilRef.current = elapsed + 20.0;
        }
        gs.setEventBanner(stop.caption);
        bannerClearAtRef.current = elapsed + stop.dur - 0.3;
        // Read the new epoch before stepping. Stepping the old snapshot
        // here used to destroy the just-created impact and comet events.
        gs = useGenesisStore.getState();
      }
      // The Rust engine rebuilds the particle population at epoch boundaries.
      // Dip through black during that cut without masking the controls.
      const remaining = CINEMA_TOUR_STOPS[tourStopIdxRef.current].dur - tourTimerRef.current;
      const fade = Math.min(remaining / 0.65, tourTimerRef.current / 1.1);
      if (curtain) curtain.style.opacity = String(gs.playing ? 1 - THREE.MathUtils.smoothstep(fade, 0, 1) : 0);
    } else if (tourActiveRef.current) {
      if (curtain) curtain.style.opacity = "0";
      tourActiveRef.current = false;
      gs.setEventBanner(null);
    }

    let t = gs.timelineT;

    // Handle user-triggered Phase 4 cosmic events
    if (gs.eventAction && gs.eventAction.nonce !== lastEventNonceRef.current) {
      lastEventNonceRef.current = gs.eventAction.nonce;
      const evType = gs.eventAction.type;
      if (evType === "theia") {
        // Ensure Proto-Earth exists (jump to Epoch 5 Theia if earlier than Epoch 5)
        if (t < 0.50 || t >= 0.90) {
          t = 0.54;
          gs.setTimelineT(t);
          engine.scrub(t);
          lastTimelineRef.current = t;
        }
        engine.triggerTheia(t);
        genesisAudio.triggerImpact(0.95);
        gs.setSpeed(0.5);
        gs.setTrackTarget("earth");
        gs.setEventBanner("Theia Impact Launched — Tracking Proto-Earth in Slow Motion");
        bannerClearAtRef.current = elapsed + 6.5;
      } else if (evType === "comets") {
        engine.triggerCometShower(t);
        genesisAudio.triggerImpact(0.55);
        cometShowerUntilRef.current = elapsed + 22.0;
        gs.setEventBanner("Kuiper Comet Shower Incoming — Watch the Anti-Solar Ion Tails");
        bannerClearAtRef.current = elapsed + 5.5;
      } else if (evType === "rogue") {
        engine.triggerRogueFlyby(t);
        genesisAudio.triggerImpact(0.75);
        gs.setCameraPreset("overview");
        gs.setEventBanner("Interstellar Rogue Giant Entering the Disk — Gravitational Scattering Live");
        bannerClearAtRef.current = elapsed + 6.0;
      }
    }

    if (!gs.cinemaTour && gs.eventBanner && bannerClearAtRef.current > 0 && elapsed > bannerClearAtRef.current) {
      bannerClearAtRef.current = 0;
      gs.setEventBanner(null);
    }

    const userScrubbed = t !== lastTimelineRef.current;
    if (userScrubbed) {
      engine.scrub(t);
    }

    if (gs.playing) {
      simTimeRef.current += dt * gs.speed * 0.28;
      if (gs.autoAdvance && !gs.cinemaTour) {
        const nextT = Math.min(1.0, t + dt * 0.0014 * gs.speed);
        if (nextT !== t) {
          t = nextT;
          gs.setTimelineT(t);
        }
      }
      engine.step(dt * gs.speed * 0.26, t);
    }
    lastTimelineRef.current = t;

    const motion = simTimeRef.current / 0.28;
    const bGpu = boulderGpuBufRef.current;
    const ib = interleavedRef.current;
    if (bGpu && ib) {
      const bView = engine.getRenderView();
      if (bView.length === bGpu.length) {
        bGpu.set(bView);
        ib.needsUpdate = true;
      }
    }

    const wGpu = worldGpuBufRef.current;
    const wib = worldInterleavedRef.current;
    if (wGpu && wib) {
      const wView = engine.getWorldView();
      if (wView.length === wGpu.length) {
        wGpu.set(wView);
        wib.needsUpdate = true;
      }

      let saturnIdx = -1;
      let uranusIdx = -1;
      let jupiterIdx = -1;
      let earthIdx = -1;
      for (let i = 0; i < MAX_WORLDS; i++) {
        const base = i * RENDER_STRIDE;
        const alive = wGpu[base + 7];
        const rad = wGpu[base + 3];
        if (alive < 0.5 || rad < 0.4) continue;
        const x = wGpu[base];
        const z = wGpu[base + 2];
        const r = Math.hypot(x, z);
        const kind = wGpu[base + 6];
        if (kind > 5.5) {
          if (r > 188 && r < 220) uranusIdx = i;
        } else if (kind > 4.5 && kind < 5.5) {
          if (r > 146 && r < 180) saturnIdx = i;
          else if (r > 108 && r <= 146) jupiterIdx = i;
        } else if (r > 46 && r < 66 && (kind > 2.5 || rad > 1.25)) {
          if (earthIdx < 0 || kind > 2.5) earthIdx = i;
        }
      }

      if (saturnRingRef.current) {
        const showRing = saturnIdx >= 0 && t >= 0.50;
        saturnRingRef.current.visible = showRing;
        if (showRing) {
          const base = saturnIdx * RENDER_STRIDE;
          const sx = wGpu[base];
          const sy = wGpu[base + 1];
          const sz = wGpu[base + 2];
          const sRad = wGpu[base + 3];
          saturnRingRef.current.position.set(sx, sy, sz);
          saturnRingRef.current.scale.setScalar(sRad);
          saturnRingMaterial.uniforms.uSaturnPos.value.set(sx, sy, sz);
          saturnRingMaterial.uniforms.uSaturnRad.value = sRad;
        }
      }

      if (uranusRingRef.current) {
        const showURing = uranusIdx >= 0 && t >= 0.58;
        uranusRingRef.current.visible = showURing;
        if (showURing) {
          const ub = uranusIdx * RENDER_STRIDE;
          uranusRingRef.current.position.set(wGpu[ub], wGpu[ub + 1], wGpu[ub + 2]);
          uranusRingRef.current.scale.setScalar(wGpu[ub + 3]);
        }
      }

      const targetIdx =
        gs.trackTarget === "earth"
          ? earthIdx
          : gs.trackTarget === "jupiter"
            ? jupiterIdx
            : gs.trackTarget === "saturn"
              ? saturnIdx
              : -1;
      // Sync 4 Galilean Moons (Io, Europa, Ganymede, Callisto) orbiting Jupiter
      if (jupiterMoonsRef.current) {
        const showJMoons = jupiterIdx >= 0 && t >= 0.52;
        jupiterMoonsRef.current.visible = showJMoons;
        if (showJMoons) {
          const jb = jupiterIdx * RENDER_STRIDE;
          jupiterMoonsRef.current.position.set(wGpu[jb], wGpu[jb + 1], wGpu[jb + 2]);
          const kids = jupiterMoonsRef.current.children;
          const jRad = wGpu[jb + 3];
          const orbits = [
            { r: jRad * 1.65, spd: 1.55, ph: 0.4 },
            { r: jRad * 2.15, spd: 1.05, ph: 2.1 },
            { r: jRad * 2.75, spd: 0.68, ph: 4.0 },
            { r: jRad * 3.45, spd: 0.42, ph: 5.2 },
          ];
          for (let mi = 0; mi < kids.length && mi < 4; mi++) {
            const a = motion * orbits[mi].spd * 0.45 + orbits[mi].ph;
            kids[mi].position.set(Math.cos(a) * orbits[mi].r, Math.sin(a * 0.5) * 0.12, Math.sin(a) * orbits[mi].r);
          }
        }
      }

      // Sync hazy orange Titan orbiting Saturn
      if (titanRef.current) {
        const showTitan = saturnIdx >= 0 && t >= 0.54;
        titanRef.current.visible = showTitan;
        if (showTitan) {
          const sb = saturnIdx * RENDER_STRIDE;
          const sRad = wGpu[sb + 3];
          const ta = motion * 0.28 + 1.3;
          const tr = sRad * 3.35;
          titanRef.current.position.set(
            wGpu[sb] + Math.cos(ta) * tr,
            wGpu[sb + 1] + 0.25,
            wGpu[sb + 2] + Math.sin(ta) * tr
          );
        }
      }

      if (targetIdx >= 0) {
        const base = targetIdx * RENDER_STRIDE;
        genesisTrackPos.active = true;
        genesisTrackPos.x = wGpu[base];
        genesisTrackPos.y = wGpu[base + 1];
        genesisTrackPos.z = wGpu[base + 2];
        genesisTrackPos.rad = wGpu[base + 3];
      } else {
        genesisTrackPos.active = false;
      }

      // Project 3D world labels to screen coordinates at 60 FPS with zero React re-renders
      if (gs.showLabels) {
        const w = state.size.width;
        const h = state.size.height;
        let lblIdx = 0;

        // Slot 0: Central Star
        _projVec.set(0, starRef.current ? starRef.current.scale.y * 1.25 : 6, 0).project(state.camera);
        if (_projVec.z < 1 && _projVec.z > -1) {
          const starName =
            t < 0.10 ? "Collapsing Core" : t < 0.28 ? "Protostar" : t > 0.96 ? "White Dwarf" : t > 0.88 ? "Red Giant" : "Sun";
          genesisProjectedLabels[lblIdx].name = starName;
          genesisProjectedLabels[lblIdx].x = (_projVec.x * 0.5 + 0.5) * w;
          genesisProjectedLabels[lblIdx].y = (-_projVec.y * 0.5 + 0.5) * h;
          genesisProjectedLabels[lblIdx].visible = true;
          genesisProjectedLabels[lblIdx].accent = t > 0.96 ? "#93c5fd" : "#fcd34d";
          lblIdx++;
        }

        for (let i = 0; i < MAX_WORLDS && lblIdx < MAX_PROJECTED_LABELS; i++) {
          const base = i * RENDER_STRIDE;
          if (wGpu[base + 7] < 0.5 || wGpu[base + 3] < 0.55) continue;
          const wx = wGpu[base];
          const wy = wGpu[base + 1];
          const wz = wGpu[base + 2];
          const rad = wGpu[base + 3];
          const kind = wGpu[base + 6];
          _projVec.set(wx, wy + rad * 1.55 + 0.8, wz).project(state.camera);
          if (_projVec.z >= 1 || _projVec.z <= -1) continue;
          const sx = (_projVec.x * 0.5 + 0.5) * w;
          const sy = (-_projVec.y * 0.5 + 0.5) * h;
          if (sx < 24 || sx > w - 24 || sy < 60 || sy > h - 120) continue;
          const meta = classifyWorldName(Math.hypot(wx, wz), kind, rad, t);
          genesisProjectedLabels[lblIdx].name = meta.name;
          genesisProjectedLabels[lblIdx].x = sx;
          genesisProjectedLabels[lblIdx].y = sy;
          genesisProjectedLabels[lblIdx].visible = true;
          genesisProjectedLabels[lblIdx].accent = meta.accent;
          lblIdx++;
        }
        for (let k = lblIdx; k < MAX_PROJECTED_LABELS; k++) {
          genesisProjectedLabels[k].visible = false;
        }
      } else {
        for (let k = 0; k < MAX_PROJECTED_LABELS; k++) {
          genesisProjectedLabels[k].visible = false;
        }
      }
    }

    // Populate anti-solar dual comet tails during Late Heavy Bombardment OR active Comet Shower
    const cometBuf = cometGpuBufRef.current;
    const cometAttr = cometAttrRef.current;
    if (bGpu && cometAttr) {
      let cCount = 0;
      const showComets = (t >= 0.68 && t < 0.81) || elapsed < cometShowerUntilRef.current;
      if (showComets) {
        const stride = RENDER_STRIDE;
        const total = bGpu.length / stride;
        for (let i = 0; i < total && cCount < MAX_COMET_TAILS; i += 2) {
          const base = i * stride;
          if (bGpu[base + 7] < 0.5) continue;
          const kind = bGpu[base + 6];
          if (kind < 0.5 || kind > 1.5) continue;
          const x = bGpu[base];
          const y = bGpu[base + 1];
          const z = bGpu[base + 2];
          const r = Math.hypot(x, z);
          if (r > 22 && r < 115) {
            const tailLen = THREE.MathUtils.clamp((122.0 - r) * 0.16, 3.0, 13.5);
            cometBuf[cCount * 4] = x;
            cometBuf[cCount * 4 + 1] = y;
            cometBuf[cCount * 4 + 2] = z;
            cometBuf[cCount * 4 + 3] = tailLen;
            cCount++;
          }
        }
      }
      for (let i = cCount; i < MAX_COMET_TAILS; i++) {
        cometBuf[i * 4 + 3] = 0;
      }
      cometAttr.needsUpdate = true;
    }

    const sGpu = sparkGpuBufRef.current;
    const sib = sparkInterleavedRef.current;
    if (sGpu && sib) {
      const sView = engine.getSparkView();
      if (sView.length === sGpu.length) {
        sGpu.set(sView);
        sib.needsUpdate = true;
      }
    }

    const simT = simTimeRef.current;
    volDiskMaterial.uniforms.uTime.value = simT;
    volDiskMaterial.uniforms.uTimelineT.value = t;
    boulderMaterial.uniforms.uTimelineT.value = t;
    worldMaterial.uniforms.uTime.value = simT;
    worldMaterial.uniforms.uTimelineT.value = t;
    dustMaterial.uniforms.uTime.value = simT;
    dustMaterial.uniforms.uTimelineT.value = t;
    cloudMaterial.uniforms.uTime.value = simT;
    cloudMaterial.uniforms.uTimelineT.value = t;
    starMaterial.uniforms.uTime.value = motion;
    starMaterial.uniforms.uTimelineT.value = t;
    coronaMaterial.uniforms.uTime.value = motion;
    coronaMaterial.uniforms.uTimelineT.value = t;
    jetMaterial.uniforms.uTime.value = motion;
    jetMaterial.uniforms.uTimelineT.value = t;
    nebulaMaterial.uniforms.uTime.value = motion;
    nebulaMaterial.uniforms.uTimelineT.value = t;
    prominenceMaterial.uniforms.uTime.value = motion;
    prominenceMaterial.uniforms.uTimelineT.value = t;

    // Camera Auto-Exposure Iris: dims Milky Way when looking directly into the blazing Sun, opens in dark space
    state.camera.getWorldDirection(_camFwd);
    _toSun.copy(state.camera.position).negate().normalize();
    const sunGlare = Math.max(0, _camFwd.dot(_toSun));
    const distAtten = THREE.MathUtils.clamp(160.0 / Math.max(state.camera.position.length(), 25.0), 0.35, 1.35);
    const targetExp = THREE.MathUtils.clamp(1.38 - sunGlare * sunGlare * 0.85 * distAtten, 0.42, 1.42);
    exposureRef.current += (targetExp - exposureRef.current) * Math.min(1, dt * 3.5);
    milkyWayMaterial.uniforms.uExposure.value = exposureRef.current;
    dustMaterial.uniforms.uExposure.value = exposureRef.current;

    const showCloud = t < 0.35;
    if (cloudInnerRef.current) {
      cloudInnerRef.current.visible = showCloud;
      if (showCloud) {
        cloudInnerRef.current.rotation.y = simT * 0.04;
        cloudInnerRef.current.rotation.z = 0.14;
      }
    }
    if (cloudOuterRef.current) {
      cloudOuterRef.current.visible = showCloud;
      if (showCloud) {
        cloudOuterRef.current.rotation.y = -simT * 0.025 + 1.4;
        cloudOuterRef.current.rotation.x = 0.18;
      }
    }

    let starScale = 4.8 + 2.2 * (1.0 - Math.min(1, t / 0.16));
    if (t > 0.88 && t <= 0.96) {
      const rg = (t - 0.88) / 0.08;
      starScale = 4.8 + 19.5 * rg * rg;
    } else if (t > 0.96) {
      const wd = Math.min(1, (t - 0.96) / 0.025);
      starScale = 24.3 * (1 - wd) + 1.8 * wd;
    }
    if (starRef.current) {
      starRef.current.scale.setScalar(starScale + 0.12 * Math.sin(motion * 2.0));
    }
    coronaMaterial.uniforms.uScale.value = starScale * 3.8;

    if (nebulaRef.current) {
      const nebProgress = Math.max(0, (t - 0.935) / 0.065);
      nebulaRef.current.visible = nebProgress > 0.01;
      if (nebProgress > 0.01) {
        nebulaRef.current.scale.setScalar(22.0 + nebProgress * 72.0);
        nebulaRef.current.rotation.y = motion * 0.05;
      }
    }

    if (elapsed - lastStatsTimeRef.current > 0.2) {
      lastStatsTimeRef.current = elapsed;
      gs.setStats(engine.getStats());
      genesisAudio.updateEpoch(t);

      if (gs.trackTarget !== "free" && genesisTrackPos.active && wGpu) {
        const name = gs.trackTarget === "earth" ? (t < 0.68 ? "Proto-Earth" : "Earth") : gs.trackTarget === "jupiter" ? "Jupiter" : "Saturn";
        const au = gs.trackTarget === "earth" ? 1.0 : gs.trackTarget === "jupiter" ? 5.20 : 9.54;
        const velKmS = 29.78 / Math.sqrt(au);
        // Read live temperature from closest world match
        let tempK = gs.trackTarget === "earth" ? 288 : gs.trackTarget === "jupiter" ? 165 : 134;
        for (let i = 0; i < MAX_WORLDS; i++) {
          const b = i * RENDER_STRIDE;
          if (wGpu[b + 7] < 0.5) continue;
          const d = Math.hypot(wGpu[b] - genesisTrackPos.x, wGpu[b + 2] - genesisTrackPos.z);
          if (d < 1.5) {
            tempK = Math.round(wGpu[b + 4]);
            break;
          }
        }
        const regime =
          t < 0.35
            ? "Runaway Core Accretion"
            : t < 0.58
              ? "Magma Ocean & Giant Impacts"
              : t < 0.70
                ? "Orbital Migration & Ring Sculpting"
                : t < 0.80
                  ? "Late Heavy Bombardment"
                  : t < 0.89
                    ? "Hydrostatic Equilibrium"
                    : "Red Giant Irradiation";
        gs.setTrackedTelemetry({ name, au, velKmS, tempK, regime });
      } else if (gs.trackedTelemetry !== null) {
        gs.setTrackedTelemetry(null);
      }
    }
  });

  if (viewMode !== "genesis") return null;

  return (
    <group name="genesis-stage">
      <mesh material={milkyWayMaterial} frustumCulled={false}>
        <sphereGeometry args={[2400, 48, 32]} />
      </mesh>

      <group ref={starRef}>
        <mesh material={starMaterial}>
          <sphereGeometry args={[1, 48, 48]} />
        </mesh>
        {/* Arching Magnetic Plasma Solar Prominences (T-Tauri & Red Giant) */}
        <mesh material={prominenceMaterial} position={[0.92, 0.15, 0]} rotation={[0.2, 0, -Math.PI / 2]}>
          <torusGeometry args={[0.38, 0.065, 10, 28, Math.PI]} />
        </mesh>
        <mesh material={prominenceMaterial} position={[-0.75, 0.55, 0.25]} rotation={[0.6, 0.8, 0.85]}>
          <torusGeometry args={[0.42, 0.06, 10, 28, Math.PI]} />
        </mesh>
        <mesh material={prominenceMaterial} position={[0.15, -0.88, -0.35]} rotation={[-0.4, 1.4, Math.PI]}>
          <torusGeometry args={[0.36, 0.06, 10, 28, Math.PI]} />
        </mesh>
      </group>

      {/* 4 Galilean Moons (Io, Europa, Ganymede, Callisto) orbiting Jupiter */}
      <group ref={jupiterMoonsRef} visible={false}>
        <mesh>
          <sphereGeometry args={[0.22, 16, 16]} />
          <meshStandardMaterial color="#e8c858" roughness={0.85} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.19, 16, 16]} />
          <meshStandardMaterial color="#d8e4ee" roughness={0.55} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.28, 16, 16]} />
          <meshStandardMaterial color="#a69a8a" roughness={0.9} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.25, 16, 16]} />
          <meshStandardMaterial color="#6e6862" roughness={0.95} />
        </mesh>
      </group>

      {/* Hazy Orange Titan orbiting Saturn */}
      <mesh ref={titanRef} visible={false}>
        <sphereGeometry args={[0.28, 20, 20]} />
        <meshStandardMaterial color="#e09a46" roughness={0.75} />
      </mesh>
      {/* Point light at origin for Galilean moons & Titan */}
      <pointLight position={[0, 0, 0]} intensity={3.2} distance={600} decay={0.35} color="#fff2dc" />
      <mesh material={coronaMaterial} frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
      </mesh>

      <mesh ref={cloudInnerRef} material={cloudMaterial} scale={285}>
        <sphereGeometry args={[1, 40, 40]} />
      </mesh>
      <mesh ref={cloudOuterRef} material={cloudMaterial} scale={345}>
        <sphereGeometry args={[1, 40, 40]} />
      </mesh>

      <mesh ref={nebulaRef} material={nebulaMaterial} visible={false}>
        <sphereGeometry args={[1, 48, 48]} />
      </mesh>

      <mesh material={jetMaterial}>
        <planeGeometry args={[12, 140]} />
      </mesh>
      <mesh material={jetMaterial} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[12, 140]} />
      </mesh>

      <mesh material={volDiskMaterial} frustumCulled={false}>
        <cylinderGeometry args={[320, 320, 96, 64, 1, false]} />
      </mesh>

      <mesh
        ref={saturnRingRef}
        material={saturnRingMaterial}
        rotation={[-Math.PI / 2 + 0.466, 0, 0.2]}
        visible={false}
      >
        <ringGeometry args={[1.26, 2.55, 128]} />
      </mesh>

      {/* Uranus's 97.8-degree vertical faint ice ring */}
      <mesh ref={uranusRingRef} rotation={[0.14, 0.4, 0]} visible={false}>
        <ringGeometry args={[1.48, 1.82, 64]} />
        <meshBasicMaterial
          color="#bae6fd"
          transparent
          opacity={0.28}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Click-to-Spawn Interactive Ecliptic Plane (Phase 5 Sandbox) */}
      {spawnMode && engine && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            const curT = useGenesisStore.getState().timelineT;
            engine.spawnBody(e.point.x, 0, e.point.z, curT);
            genesisAudio.triggerImpact(0.55);
          }}
        >
          <ringGeometry args={[18, 300, 64]} />
          <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}

      {showOverlays && (
        <group>
          {[26.0, 40.0, 56.0, 74.0, 122.0, 162.0, 204.0, 244.0].map((orbR) => (
            <mesh key={orbR} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[orbR - 0.14, orbR + 0.14, 128]} />
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.14}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          ))}
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[52.5, 59.5, 128]} />
            <meshBasicMaterial
              color="#34d399"
              transparent
              opacity={0.14}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[95.0, 97.0, 128]} />
            <meshBasicMaterial
              color="#38bdf8"
              transparent
              opacity={0.38}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      <points geometry={dustGeometry} material={dustMaterial} frustumCulled={false} />

      {buffersReady && (
        <>
          <instancedMesh args={[worldGeometry, worldMaterial, MAX_WORLDS]} frustumCulled={false} />
          <instancedMesh args={[atmoGeometry, atmoMaterial, MAX_WORLDS]} frustumCulled={false} />
          <instancedMesh args={[boulderGeometry, boulderMaterial, boulderCount]} frustumCulled={false} />
          <instancedMesh args={[cometTailGeometry, cometTailMaterial, MAX_COMET_TAILS]} frustumCulled={false} />
          <instancedMesh args={[sparkGeometry, sparkMaterial, MAX_SPARKS]} frustumCulled={false} />
        </>
      )}
    </group>
  );
}
