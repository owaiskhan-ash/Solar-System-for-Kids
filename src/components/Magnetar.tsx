import { useEffect, useMemo, useRef, useState } from "react";
import * as T from "three";
import { usePreferences } from "./Preferences";
import { DossierRow, SmoothSlider } from "./DeepSpaceUI";
import {
  B_QED_GAUSS,
  DEFAULT_MAGNETAR,
  computeMagnetarMetrics,
  evalTwistedDipolePoint,
  fmtSci,
  type MagnetarParams,
} from "./magnetarPhysics";
import {
  fluxTubeFrag,
  fluxTubeVert,
  magnetarCoronaFrag,
  magnetarCoronaVert,
  magnetarSurfaceFrag,
  magnetarSurfaceVert,
  polarBeamFrag,
  polarBeamVert,
  starfieldFrag,
  starfieldVert,
} from "@/shaders/magnetar";

/** Deterministic PRNG (Mulberry32) so the magnetar loop cage & starfield look crisp and reproducible. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface LoopSpec {
  rMax: number;
  phi0: number;
  radius: number;
  phase: number;
  speed: number;
  tier: number; // 0 = inner, 0.5 = mid, 1 = outer
  skewLat: number;
  quadAmp: number;
}

function generateLoopSpecs(): LoopSpec[] {
  const rand = mulberry32(180620);
  const specs: LoopSpec[] = [];

  // Tier 0: Inner tight active crustal & multipole arches (24 loops)
  for (let i = 0; i < 24; i++) {
    const phi0 = (i / 24) * Math.PI * 2 + (rand() - 0.5) * 0.24;
    specs.push({
      rMax: 1.42 + rand() * 0.85,
      phi0,
      radius: 0.011 + rand() * 0.008,
      phase: rand(),
      speed: 0.8 + rand() * 1.1,
      tier: 0.0,
      skewLat: (rand() - 0.5) * 0.32,
      quadAmp: (rand() - 0.5) * 0.22,
    });
  }

  // Tier 1: Mid-magnetosphere dense twisted dipole loops (30 loops)
  for (let i = 0; i < 30; i++) {
    const phi0 = (i / 30) * Math.PI * 2 + (rand() - 0.5) * 0.2;
    specs.push({
      rMax: 2.35 + rand() * 2.35,
      phi0,
      radius: 0.014 + rand() * 0.011,
      phase: rand(),
      speed: 0.55 + rand() * 0.9,
      tier: 0.45,
      skewLat: (rand() - 0.5) * 0.16,
      quadAmp: (rand() - 0.5) * 0.14,
    });
  }

  // Tier 2: Grand outer sweeping magnetospheric arcs (20 loops, ESO SGR 1806-20 signature)
  for (let i = 0; i < 20; i++) {
    const phi0 = (i / 20) * Math.PI * 2 + (rand() - 0.5) * 0.26;
    specs.push({
      rMax: 4.9 + rand() * 3.9,
      phi0,
      radius: 0.017 + rand() * 0.013,
      phase: rand(),
      speed: 0.38 + rand() * 0.65,
      tier: 1.0,
      skewLat: (rand() - 0.5) * 0.1,
      quadAmp: (rand() - 0.5) * 0.1,
    });
  }

  return specs;
}

/** Merge all twisted dipole flux tubes into a single indexed BufferGeometry for 1-draw-call rendering. */
function buildMergedFluxTubes(specs: LoopSpec[], twistRad: number): T.BufferGeometry {
  const tubularSegs = 56;
  const radialSegs = 6;
  const vertsPerTube = (tubularSegs + 1) * (radialSegs + 1);
  const indicesPerTube = tubularSegs * radialSegs * 6;
  const totalVerts = specs.length * vertsPerTube;
  const totalIndices = specs.length * indicesPerTube;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const aLoopPhase = new Float32Array(totalVerts);
  const aLoopSpeed = new Float32Array(totalVerts);
  const aLoopTier = new Float32Array(totalVerts);
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;

  for (let s = 0; s < specs.length; s++) {
    const spec = specs[s];
    const pts: T.Vector3[] = [];
    const sampleCount = 28;
    for (let k = 0; k <= sampleCount; k++) {
      const t = k / sampleCount;
      const [x, y, z] = evalTwistedDipolePoint(
        t,
        spec.rMax,
        spec.phi0,
        twistRad,
        1.0,
        spec.skewLat,
        spec.quadAmp,
      );
      pts.push(new T.Vector3(x, y, z));
    }
    const curve = new T.CatmullRomCurve3(pts);
    const tube = new T.TubeGeometry(curve, tubularSegs, spec.radius, radialSegs, false);

    const posAttr = tube.attributes.position as T.BufferAttribute;
    const normAttr = tube.attributes.normal as T.BufferAttribute;
    const uvAttr = tube.attributes.uv as T.BufferAttribute;
    const idxAttr = tube.index!;

    positions.set(posAttr.array as Float32Array, vOff * 3);
    normals.set(normAttr.array as Float32Array, vOff * 3);
    uvs.set(uvAttr.array as Float32Array, vOff * 2);

    const count = posAttr.count;
    aLoopPhase.fill(spec.phase, vOff, vOff + count);
    aLoopSpeed.fill(spec.speed, vOff, vOff + count);
    aLoopTier.fill(spec.tier, vOff, vOff + count);

    const srcIdx = idxAttr.array;
    for (let j = 0; j < srcIdx.length; j++) {
      indices[iOff + j] = srcIdx[j] + vOff;
    }

    vOff += count;
    iOff += srcIdx.length;
    tube.dispose();
  }

  const merged = new T.BufferGeometry();
  merged.setAttribute("position", new T.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new T.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new T.BufferAttribute(uvs, 2));
  merged.setAttribute("aLoopPhase", new T.BufferAttribute(aLoopPhase, 1));
  merged.setAttribute("aLoopSpeed", new T.BufferAttribute(aLoopSpeed, 1));
  merged.setAttribute("aLoopTier", new T.BufferAttribute(aLoopTier, 1));
  merged.setIndex(new T.BufferAttribute(indices, 1));
  return merged;
}

/** Build a crisp procedural radial glow sprite texture for the magnetospheric halo. */
function createGlowTexture(): T.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, "rgba(210, 248, 255, 1.0)");
  g.addColorStop(0.18, "rgba(70, 200, 255, 0.72)");
  g.addColorStop(0.45, "rgba(18, 95, 255, 0.28)");
  g.addColorStop(0.75, "rgba(8, 36, 150, 0.08)");
  g.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new T.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Build deep spectral starfield geometry (4,200 stars with realistic O/B/A/F/G/K/M tints). */
function buildStarfield(): T.BufferGeometry {
  const count = 4200;
  const rand = mulberry32(421987);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const twinkles = new Float32Array(count);

  const palette: [number, number, number][] = [
    [0.68, 0.84, 1.0], // O/B blue-white
    [0.86, 0.93, 1.0], // A white-blue
    [1.0, 0.98, 0.95], // F white
    [1.0, 0.91, 0.76], // G yellow-white
    [1.0, 0.76, 0.56], // K warm gold
    [0.98, 0.62, 0.45], // M amber
  ];

  for (let i = 0; i < count; i++) {
    const u = rand();
    const v = rand();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = 65 + rand() * 55;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    // Power-law brightness distribution: many pinpoint stars + occasional bright diffraction-spike stars
    const b = Math.pow(rand(), 4.2);
    sizes[i] = 1.0 + b * 6.8;

    const tint = palette[Math.floor(Math.pow(rand(), 1.3) * palette.length)];
    colors[i * 3] = tint[0];
    colors[i * 3 + 1] = tint[1];
    colors[i * 3 + 2] = tint[2];
    twinkles[i] = rand();
  }

  const geom = new T.BufferGeometry();
  geom.setAttribute("position", new T.BufferAttribute(positions, 3));
  geom.setAttribute("aSize", new T.BufferAttribute(sizes, 1));
  geom.setAttribute("aColor", new T.BufferAttribute(colors, 3));
  geom.setAttribute("aTwinkle", new T.BufferAttribute(twinkles, 1));
  return geom;
}

export function Magnetar() {
  const host = useRef<HTMLDivElement>(null);

  const [logB, setLogB] = useState(DEFAULT_MAGNETAR.logB);
  const [massSolar, setMassSolar] = useState(DEFAULT_MAGNETAR.massSolar);
  const [radiusKm] = useState(DEFAULT_MAGNETAR.radiusKm);
  const [periodSec, setPeriodSec] = useState(DEFAULT_MAGNETAR.periodSec);
  const [obliquityDeg, setObliquityDeg] = useState(DEFAULT_MAGNETAR.obliquityDeg);
  const [twistRad, setTwistRad] = useState(DEFAULT_MAGNETAR.twistRad);
  const [flareLevel, setFlareLevel] = useState(1.1);
  const [exposure, setExposure] = useState(1.0);

  const [paused, setPaused] = useState(false);
  const [clean, setClean] = useState(false);
  const [controls, setControls] = useState(false);
  const [fps, setFps] = useState(0);
  const [flareCount, setFlareCount] = useState(0);

  const camRef = useRef({
    azimuth: 0.38,
    elevation: 0.24,
    distance: 7.4,
    paused: false,
  });

  const liveRef = useRef({
    logB,
    periodSec,
    obliquityDeg,
    twistRad,
    flareLevel,
    exposure,
    flareBurst: 0,
  });
  liveRef.current.logB = logB;
  liveRef.current.periodSec = periodSec;
  liveRef.current.obliquityDeg = obliquityDeg;
  liveRef.current.twistRad = twistRad;
  liveRef.current.flareLevel = flareLevel;
  liveRef.current.exposure = exposure;

  const fluxMeshRef = useRef<T.Mesh | null>(null);
  const loopSpecs = useMemo(() => generateLoopSpecs(), []);

  const exit = () => usePreferences.setState({ deepSpace: false });
  const toBlackHole = () => usePreferences.setState({ deepSpace: "blackhole" });

  const triggerFlare = () => {
    liveRef.current.flareBurst = 1.0;
    setFlareCount((c) => c + 1);
  };

  // Dynamically re-twist the 3D magnetic cage smoothly on next animation frame
  useEffect(() => {
    let id = requestAnimationFrame(() => {
      const mesh = fluxMeshRef.current;
      if (!mesh) return;
      const nextGeom = buildMergedFluxTubes(loopSpecs, twistRad);
      const oldGeom = mesh.geometry;
      mesh.geometry = nextGeom;
      oldGeom.dispose();
    });
    return () => cancelAnimationFrame(id);
  }, [twistRad, loopSpecs]);

  // Keyboard shortcuts matching DeepSpace.tsx
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return exit();
      if (e.key === "h" || e.key === "H") return setClean((c) => !c);
      if (e.key === "f" || e.key === "F") return triggerFlare();
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => {
          camRef.current.paused = !p;
          return !p;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Main Three.js WebGL scene setup & animation loop
  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x01030a, 1);
    el.appendChild(renderer.domElement);

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(44, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 300);

    // 1. Deep spectral starfield
    const starGeom = buildStarfield();
    const starMat = new T.ShaderMaterial({
      vertexShader: starfieldVert,
      fragmentShader: starfieldFrag,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const stars = new T.Points(starGeom, starMat);
    scene.add(stars);

    // 2. Magnetar hierarchy: spinGroup rotates around spin axis Y; magGroup tilts by obliquity α
    const spinGroup = new T.Group();
    const magGroup = new T.Group();
    spinGroup.add(magGroup);
    scene.add(spinGroup);

    const sharedUniforms = {
      uTime: { value: 0 },
      uFieldNorm: { value: 0.72 },
      uTwist: { value: DEFAULT_MAGNETAR.twistRad },
      uFlare: { value: 0 },
      uFlareLevel: { value: 1.1 },
      uExposure: { value: 1.0 },
    };

    // 2a. Hyper-detailed incandescent neutron star crust
    const starSphereGeom = new T.SphereGeometry(1.0, 96, 96);
    const starSurfaceMat = new T.ShaderMaterial({
      vertexShader: magnetarSurfaceVert,
      fragmentShader: magnetarSurfaceFrag,
      uniforms: sharedUniforms,
    });
    const magnetarCore = new T.Mesh(starSphereGeom, starSurfaceMat);
    magGroup.add(magnetarCore);

    // 2b. Volumetric inner & outer magnetospheric corona shells
    const coronaInnerGeom = new T.SphereGeometry(1.32, 64, 64);
    const coronaMat = new T.ShaderMaterial({
      vertexShader: magnetarCoronaVert,
      fragmentShader: magnetarCoronaFrag,
      uniforms: sharedUniforms,
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      blending: T.AdditiveBlending,
    });
    const coronaInner = new T.Mesh(coronaInnerGeom, coronaMat);
    magGroup.add(coronaInner);

    // 2c. Soft radial electric-cobalt ambient glow sprite behind the core
    const glowTex = createGlowTexture();
    const glowSpriteMat = new T.SpriteMaterial({
      map: glowTex,
      color: 0x38a8ff,
      transparent: true,
      opacity: 0.85,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const glowSprite = new T.Sprite(glowSpriteMat);
    glowSprite.scale.set(5.4, 5.4, 1);
    scene.add(glowSprite);

    // 2d. Dense 3D twisted magnetic dipole & multipole flux-tube loops
    const fluxGeom = buildMergedFluxTubes(loopSpecs, liveRef.current.twistRad);
    const fluxMat = new T.ShaderMaterial({
      vertexShader: fluxTubeVert,
      fragmentShader: fluxTubeFrag,
      uniforms: sharedUniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    });
    const fluxMesh = new T.Mesh(fluxGeom, fluxMat);
    fluxMeshRef.current = fluxMesh;
    magGroup.add(fluxMesh);

    // 2e. Relativistic polar pair-plasma beams (North & South along dipole axis)
    const beamMat = new T.ShaderMaterial({
      vertexShader: polarBeamVert,
      fragmentShader: polarBeamFrag,
      uniforms: sharedUniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    });
    const beamGeomN = new T.CylinderGeometry(0.95, 0.14, 9.5, 36, 1, true);
    beamGeomN.translate(0, 5.65, 0);
    const beamN = new T.Mesh(beamGeomN, beamMat);
    magGroup.add(beamN);

    const beamGeomS = new T.CylinderGeometry(0.14, 0.95, 9.5, 36, 1, true);
    beamGeomS.translate(0, -5.65, 0);
    // Flip V so uv.y = 0 at south pole, 1 at far tip
    const uvS = beamGeomS.attributes.uv as T.BufferAttribute;
    for (let i = 0; i < uvS.count; i++) uvS.setY(i, 1 - uvS.getY(i));
    const beamS = new T.Mesh(beamGeomS, beamMat);
    magGroup.add(beamS);

    // 2f. Subtle magnetospheric plasma dust / trapped pair-plasma particles
    const pCount = 900;
    const pRand = mulberry32(99104);
    const pPos = new Float32Array(pCount * 3);
    const pSizes = new Float32Array(pCount);
    const pCols = new Float32Array(pCount * 3);
    const pTw = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) {
      const rMax = 1.4 + pRand() * 6.8;
      const phi0 = pRand() * Math.PI * 2;
      const t = 0.08 + pRand() * 0.84;
      const [x, y, z] = evalTwistedDipolePoint(t, rMax, phi0, DEFAULT_MAGNETAR.twistRad, 1.0);
      const jitter = 0.18 * (pRand() - 0.5);
      pPos[i * 3] = x + jitter;
      pPos[i * 3 + 1] = y + jitter;
      pPos[i * 3 + 2] = z + jitter;
      pSizes[i] = 0.7 + Math.pow(pRand(), 2.5) * 3.1;
      const cyanMix = pRand();
      pCols[i * 3] = 0.35 + 0.65 * cyanMix;
      pCols[i * 3 + 1] = 0.78 + 0.22 * cyanMix;
      pCols[i * 3 + 2] = 1.0;
      pTw[i] = pRand();
    }
    const plasmaGeom = new T.BufferGeometry();
    plasmaGeom.setAttribute("position", new T.BufferAttribute(pPos, 3));
    plasmaGeom.setAttribute("aSize", new T.BufferAttribute(pSizes, 1));
    plasmaGeom.setAttribute("aColor", new T.BufferAttribute(pCols, 3));
    plasmaGeom.setAttribute("aTwinkle", new T.BufferAttribute(pTw, 1));
    const plasmaMat = new T.ShaderMaterial({
      vertexShader: starfieldVert,
      fragmentShader: starfieldFrag,
      uniforms: {
        uTime: sharedUniforms.uTime,
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const plasmaPts = new T.Points(plasmaGeom, plasmaMat);
    magGroup.add(plasmaPts);

    // Resize & wheel listeners
    const onResize = () => {
      const w = el.clientWidth;
      const h = Math.max(1, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camRef.current.distance = T.MathUtils.clamp(
        camRef.current.distance * Math.pow(1.0014, e.deltaY),
        2.3,
        18.0,
      );
    };
    window.addEventListener("resize", onResize);
    el.addEventListener("wheel", onWheel, { passive: false });

    // Animation loop
    let raf = 0;
    let simTime = 0;
    let spinAngle = 0;
    let lastNow = performance.now();
    let fpsFrames = 0;
    let fpsClock = lastNow;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;

      fpsFrames++;
      if (now - fpsClock >= 600) {
        setFps(Math.round((fpsFrames * 1000) / (now - fpsClock)));
        fpsFrames = 0;
        fpsClock = now;
      }

      const live = liveRef.current;
      const c = camRef.current;

      if (!c.paused) {
        simTime += dt;
        // True angular velocity Ω = 2π / P (scaled slightly for visual readability while reflecting P)
        const omega = (2 * Math.PI) / Math.max(0.8, live.periodSec);
        spinAngle += omega * dt * 0.45;
      }

      // Exponential starquake flare decay (~2.6s burst)
      if (live.flareBurst > 0.001) {
        live.flareBurst = Math.max(0, live.flareBurst * Math.exp(-dt * 1.15));
      } else {
        live.flareBurst = 0;
      }

      // Update uniforms
      const fieldNorm = T.MathUtils.clamp((live.logB - 13.5) / 2.5, 0, 1);
      sharedUniforms.uTime.value = simTime;
      sharedUniforms.uFieldNorm.value = fieldNorm;
      sharedUniforms.uTwist.value = live.twistRad;
      sharedUniforms.uFlare.value = live.flareBurst;
      sharedUniforms.uFlareLevel.value = live.flareLevel;
      sharedUniforms.uExposure.value = live.exposure;

      starMat.uniforms.uTime.value = simTime;

      // Apply oblique rotator geometry: spin around Y, tilt dipole axis by α around Z
      spinGroup.rotation.y = spinAngle;
      magGroup.rotation.z = (live.obliquityDeg * Math.PI) / 180;

      // Pulse ambient magnetospheric halo with field strength & flare burst
      const haloScale = 4.9 + fieldNorm * 1.6 + live.flareBurst * 2.8;
      glowSprite.scale.set(haloScale, haloScale, 1);
      glowSpriteMat.opacity = T.MathUtils.clamp(
        (0.55 + 0.35 * fieldNorm + 0.45 * live.flareBurst) * live.exposure,
        0.15,
        1.0,
      );

      // Orbit camera
      const cosE = Math.cos(c.elevation);
      camera.position.set(
        c.distance * cosE * Math.sin(c.azimuth),
        c.distance * Math.sin(c.elevation),
        c.distance * cosE * Math.cos(c.azimuth),
      );
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      el.removeEventListener("wheel", onWheel);
      fluxMeshRef.current = null;
      starGeom.dispose();
      starMat.dispose();
      starSphereGeom.dispose();
      starSurfaceMat.dispose();
      coronaInnerGeom.dispose();
      coronaMat.dispose();
      glowTex.dispose();
      glowSpriteMat.dispose();
      fluxMesh.geometry.dispose();
      fluxMat.dispose();
      beamGeomN.dispose();
      beamGeomS.dispose();
      beamMat.dispose();
      plasmaGeom.dispose();
      plasmaMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [loopSpecs]);

  // Pointer orbit + pinch zoom
  const pointers = useMemo(() => new Map<number, T.Vector2>(), []);
  const zoomBy = (factor: number) => {
    camRef.current.distance = T.MathUtils.clamp(camRef.current.distance / factor, 2.3, 18.0);
  };

  // Live astrophysics calculations
  const params: MagnetarParams = useMemo(
    () => ({ logB, massSolar, radiusKm, periodSec, obliquityDeg, twistRad }),
    [logB, massSolar, radiusKm, periodSec, obliquityDeg, twistRad],
  );
  const m = useMemo(() => computeMagnetarMetrics(params), [params]);


  return (
    <main className="deep-space fixed inset-0 bg-[#01030a] font-mono text-xs text-white">
      <div
        ref={host}
        className="absolute inset-0 touch-none cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY));
        }}
        onLostPointerCapture={(e) => pointers.delete(e.pointerId)}
        onPointerCancel={(e) => pointers.delete(e.pointerId)}
        onPointerUp={(e) => pointers.delete(e.pointerId)}
        onPointerMove={(e) => {
          const prev = pointers.get(e.pointerId);
          if (!prev) return;
          const next = new T.Vector2(e.clientX, e.clientY);
          pointers.set(e.pointerId, next);
          if (pointers.size > 1) {
            const other = Array.from(pointers.values()).find((p) => p !== next)!;
            const d0 = prev.distanceTo(other);
            if (d0 > 5) zoomBy(next.distanceTo(other) / d0);
            return;
          }
          const c = camRef.current;
          c.azimuth -= (next.x - prev.x) * 0.006;
          c.elevation = T.MathUtils.clamp(c.elevation + (next.y - prev.y) * 0.005, -1.35, 1.35);
        }}
      />

      {clean ? (
        <button className="absolute left-4 top-4 opacity-30 hover:opacity-100" onClick={() => setClean(false)}>
          Show HUD
        </button>
      ) : (
        <>
          {/* ───────────── Header ───────────── */}
          <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-gradient-to-b from-black/85 to-transparent p-4">
            <div>
              <div className="font-display text-[0.625rem] uppercase tracking-[0.5em] text-cyan-300/85">
                Deep Space · Ultra-Magnetized Neutron Star
              </div>
              <h1 className="mt-1 font-display text-2xl font-light tracking-[0.2em] text-white sm:text-3xl">
                Magnetar
              </h1>
              <p className="mt-1 max-w-md text-[0.625rem] uppercase leading-relaxed tracking-[0.14em] text-white/45">
                SGR 1806-20 class · {massSolar.toFixed(2)} M☉ · R = {radiusKm.toFixed(1)} km · B = {fmtSci(m.bEqGauss, 1)} G
              </p>
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                className="border border-amber-300/35 bg-black/60 px-3 py-2 text-[0.625rem] uppercase tracking-[0.18em] text-amber-200 transition hover:border-amber-300/80 hover:bg-amber-300/10"
                onClick={toBlackHole}
              >
                ◎ Black Hole
              </button>
              <button
                className="border border-blue-300/35 bg-black/60 px-3 py-2 text-[0.625rem] uppercase tracking-[0.18em] text-blue-200 transition hover:border-blue-300/80 hover:bg-blue-300/10"
                onClick={() => usePreferences.setState({ deepSpace: "pulsar" })}
              >
                ◉ Pulsar
              </button>
              <button
                className="border border-white/25 bg-black/60 px-3 py-2 text-[0.625rem] uppercase tracking-[0.2em] transition hover:border-cyan-300/60 hover:text-cyan-100"
                onClick={exit}
              >
                ← Solar system
              </button>
            </div>
          </header>

          {/* ───────────── Physics Dossier ───────────── */}
          <aside className="hud-panel absolute right-4 top-28 hidden max-h-[calc(100vh-14rem)] w-[274px] overflow-y-auto border-l border-cyan-300/30 bg-black/55 p-3 backdrop-blur-md lg:block">
            <div className="mb-2 font-mono text-[0.5625rem] uppercase tracking-[0.28em] text-cyan-300/85">
              Neutron Star Relativistic Structure
            </div>
            <DossierRow k="Mass / Radius" v={`${massSolar.toFixed(2)} M☉ · ${radiusKm.toFixed(1)} km`} />
            <DossierRow k="Schwarzschild r_s" v={`${m.schwarzschildKm.toFixed(2)} km (β=${m.compactness.toFixed(2)})`} />
            <DossierRow k="Grav. redshift z_g" v={m.gravitationalRedshift.toFixed(3)} accent="#7ee8ff" />
            <DossierRow k="Surface gravity g" v={`${fmtSci(m.surfaceGravityMs2, 2)} m/s²`} />
            <DossierRow k="Escape velocity" v={`${m.escapeVelocityC.toFixed(2)} c`} />
            <DossierRow k="Mean density" v={`${fmtSci(m.meanDensityCgs, 2)} g/cm³`} />

            <div className="my-2 border-t border-white/10" />
            <div className="mb-2 font-mono text-[0.5625rem] uppercase tracking-[0.28em] text-cyan-300/85">
              Magnetosphere &amp; QED Regime
            </div>
            <DossierRow k="Polar field B_p" v={`${fmtSci(m.bPolarGauss, 2)} G`} accent="#5ce1ff" />
            <DossierRow k="Polar field (SI)" v={`${fmtSci(m.bPolarTesla, 2)} T`} />
            <DossierRow
              k="B_p / B_QED"
              v={`${m.qedRatio.toFixed(1)}× Schwinger`}
              accent={m.qedRatio > 1 ? "#38e8ff" : "rgba(255,255,255,0.85)"}
            />
            <DossierRow k="Mag. pressure P_B" v={`${fmtSci(m.magneticPressureCgs, 2)} dyn/cm²`} />
            <DossierRow
              k="Crust stress"
              v={`${m.crustStressRatio.toFixed(1)}× σ_max`}
              accent={m.crustStressRatio >= 1 ? "#ff8fb1" : "#8ce9ff"}
            />
            <DossierRow k="Twist Δφ" v={`${twistRad.toFixed(2)} rad`} />
            <DossierRow k="Twist flare pool" v={`${fmtSci(m.twistEnergyErg, 2)} erg`} />

            <div className="my-2 border-t border-white/10" />
            <div className="mb-2 font-mono text-[0.5625rem] uppercase tracking-[0.28em] text-cyan-300/85">
              Oblique Rotator &amp; X-Ray
            </div>
            <DossierRow k="Spin period P" v={`${periodSec.toFixed(2)} s (α=${Math.round(obliquityDeg)}°)`} />
            <DossierRow k="Light cylinder" v={`${Math.round(m.lightCylinderKm).toLocaleString("en-US")} km`} />
            <DossierRow k="Polar cap R_pc" v={`${(m.polarCapKm * 1000).toFixed(0)} m`} />
            <DossierRow k="Spin-down L_sd" v={`${fmtSci(m.spindownLuminosityErgS, 2)} erg/s`} />
            <DossierRow k="Char. age τ_c" v={`${m.charAgeYears < 1e4 ? Math.round(m.charAgeYears).toLocaleString("en-US") : fmtSci(m.charAgeYears, 1)} yr`} />
            <DossierRow k="Crust kT_eff" v={`${m.surfaceTempKev.toFixed(2)} keV (${fmtSci(m.surfaceTempK, 1)} K)`} accent="#a6f2ff" />
          </aside>

          {/* ───────────── Controls ───────────── */}
          <footer
            data-open={controls}
            className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-4"
          >
            <button className="deep-toggle" aria-expanded={controls} onClick={() => setControls(!controls)}>
              {controls ? "Close controls" : "Controls"}
            </button>
            <div className="mx-auto grid max-w-5xl grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
              <SmoothSlider
                accentClass="accent-cyan-300"
                label="Magnetic Field log₁₀(B)"
                value={logB}
                min={13.5}
                max={16.0}
                step="any"
                display={`${fmtSci(m.bEqGauss, 1)} G`}
                onChange={setLogB}
                hint="Equatorial surface dipole field strength in Gauss (B_QED ≈ 4.4×10^13 G)"
              />
              <SmoothSlider
                accentClass="accent-cyan-300"
                label="Field Twist Δφ"
                value={twistRad}
                min={0}
                max={2.4}
                step="any"
                display={`${twistRad.toFixed(2)} rad`}
                onChange={setTwistRad}
                hint="Global azimuthal twist of the force-free magnetosphere (Thompson, Lyutikov & Kulkarni 2002)"
              />
              <SmoothSlider
                accentClass="accent-cyan-300"
                label="Spin Period P"
                value={periodSec}
                min={1.0}
                max={12.0}
                step="any"
                display={`${periodSec.toFixed(2)} s`}
                onChange={setPeriodSec}
                hint="Neutron star rotation period in seconds (real magnetars spin every 2–12 s)"
              />
              <SmoothSlider
                accentClass="accent-cyan-300"
                label="Obliquity α"
                value={obliquityDeg}
                min={0}
                max={90}
                step="any"
                display={`${Math.round(obliquityDeg)}°`}
                onChange={setObliquityDeg}
                hint="Angle between rotation axis and magnetic dipole axis"
              />
              <SmoothSlider
                accentClass="accent-cyan-300"
                label="Star Mass M"
                value={massSolar}
                min={1.2}
                max={2.2}
                step="any"
                display={`${massSolar.toFixed(2)} M☉`}
                onChange={setMassSolar}
                hint="Neutron star gravitational mass (sets compactness r_s/R and surface redshift z_g)"
              />
              <SmoothSlider
                accentClass="accent-cyan-300"
                label="Plasma & Flare Activity"
                value={flareLevel}
                min={0.2}
                max={2.5}
                step="any"
                display={`${flareLevel.toFixed(2)}×`}
                onChange={setFlareLevel}
                hint="Relativistic e± pair-plasma knot brightness and crustal fracture glow"
              />
              <SmoothSlider
                accentClass="accent-cyan-300"
                label="Exposure"
                value={exposure}
                min={0.4}
                max={1.8}
                step="any"
                display={`${exposure.toFixed(2)}×`}
                onChange={setExposure}
              />
              <div className="flex flex-col justify-end">
                <span className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-white/45">
                  Frame rate
                </span>
                <span className="font-mono text-[0.625rem] leading-snug tabular-nums text-white/70">
                  {fps > 0 ? `${fps} fps` : "measuring…"} · 3D Twisted MHD
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 [&_button]:border [&_button]:border-white/25 [&_button]:bg-black/70 [&_button]:px-3 [&_button]:py-2 [&_button]:text-[0.625rem] [&_button]:uppercase [&_button]:tracking-[0.16em] [&_button]:transition hover:[&_button]:border-cyan-300/60 hover:[&_button]:text-cyan-100">
              <button
                className="!border-cyan-300/65 !bg-cyan-400/15 !text-cyan-100 hover:!bg-cyan-400/25"
                onClick={triggerFlare}
                title="Trigger crustal starquake & magnetic reconnection giant flare (F)"
              >
                ⚡ Starquake Flare{flareCount > 0 ? ` (${flareCount})` : ""}
              </button>
              <button
                onClick={() => {
                  camRef.current.paused = !paused;
                  setPaused(!paused);
                }}
              >
                {paused ? "Play" : "Pause"}
              </button>
              <button aria-label="Zoom out" onClick={() => zoomBy(0.8)}>
                −
              </button>
              <button aria-label="Zoom in" onClick={() => zoomBy(1.25)}>
                +
              </button>
              <button
                onClick={() => Object.assign(camRef.current, { azimuth: 0.38, elevation: 0.24, distance: 7.4 })}
              >
                Reset
              </button>
              <button
                onClick={() => {
                  setLogB(DEFAULT_MAGNETAR.logB);
                  setMassSolar(DEFAULT_MAGNETAR.massSolar);
                  setPeriodSec(DEFAULT_MAGNETAR.periodSec);
                  setObliquityDeg(DEFAULT_MAGNETAR.obliquityDeg);
                  setTwistRad(DEFAULT_MAGNETAR.twistRad);
                  setFlareLevel(1.1);
                  setExposure(1.0);
                }}
              >
                Defaults
              </button>
              <button onClick={() => setClean(true)}>Hide HUD</button>
              <span className="hidden md:inline text-white/45">
                Drag to orbit · Scroll to zoom · F starquake flare · Space pauses · H hides HUD · Esc exits
              </span>
            </div>

            <details className="mt-3 max-h-[38vh] max-w-3xl overflow-y-auto border-l border-cyan-300/30 bg-black/70 p-3">
              <summary className="cursor-pointer font-mono text-[0.625rem] uppercase tracking-[0.2em] text-cyan-200/85">
                Physics notes
              </summary>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-white/65">
                A magnetar is a young neutron star with a surface magnetic field of 10¹⁴–10¹⁵ Gauss — up to{" "}
                {m.qedRatio.toFixed(0)}× above the quantum electrodynamic Schwinger critical field B_QED = m_e²c³/(eħ) ≈{" "}
                {fmtSci(B_QED_GAUSS, 2)} G. In this supercritical regime, empty space becomes birefringent, photons can
                split (γ → γγ), and atomic orbitals are compressed into thin needles along the field lines.
              </p>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-white/65">
                Unlike an untwisted pulsar dipole, internal toroidal fields shear the solid iron-lattice crust, twisting
                the external magnetic loops by Δφ = {twistRad.toFixed(2)} rad (Thompson, Lyutikov &amp; Kulkarni 2002).
                Field lines follow r(θ) = r_max sin²θ with azimuthal shear φ(θ) = φ₀ + Δφ cosθ (1 − 0.15 sin²θ),
                carrying relativistic electron-positron (e±) pair currents that illuminate the twisted flux tubes and
                heat the polar caps to ~{m.surfaceTempKev.toFixed(2)} keV.
              </p>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-white/65">
                When the magnetic pressure P_B = B²/(8π) ≈ {fmtSci(m.magneticPressureCgs, 1)} dyn/cm² exceeds the
                crust&apos;s breaking stress (~10²⁸ dyn/cm²), the crust fractures in a starquake. Rapid magnetic
                reconnection releases a fraction of the stored twist energy (ΔE_twist ≈ {fmtSci(m.twistEnergyErg, 1)}{" "}
                erg) in milliseconds — powering the giant gamma-ray flares observed from SGR 1806-20.
              </p>
            </details>
          </footer>
        </>
      )}
    </main>
  );
}
