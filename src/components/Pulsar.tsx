import { useEffect, useMemo, useRef, useState } from "react";
import * as T from "three";
import { usePreferences } from "./Preferences";
import { DossierRow, SmoothSlider } from "./DeepSpaceUI";
import {
  PULSAR_PRESETS,
  computePulsarMetrics,
  evalLighthouseFlux,
  evalPulsarClosedLoop,
  evalPulsarOpenSpiral,
  fmtSci,
  type PulsarParams,
  type PulsarPresetId,
} from "./pulsarPhysics";
import {
  pulsarBeamFrag,
  pulsarBeamVert,
  pulsarFieldFrag,
  pulsarFieldVert,
  pulsarStarsFrag,
  pulsarStarsVert,
  pulsarSurfaceFrag,
  pulsarSurfaceVert,
  pwnTorusFrag,
  pwnTorusVert,
} from "@/shaders/pulsar";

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

/** Build merged closed dipole + open Parker-spiral wind field lines in 1 draw call. */
function buildPulsarMagnetosphere(rLightCylVis: number, polarAngleRad: number): T.BufferGeometry {
  const rand = mulberry32(53121);
  interface LineDef {
    pts: T.Vector3[];
    radius: number;
    phase: number;
    speed: number;
    kind: number; // 0 = closed dipole, 1 = open spiral
  }

  const lines: LineDef[] = [];

  // 1. Closed corotating dipole zone (inner + outer shells inside light cylinder)
  const closedCount = 36;
  for (let i = 0; i < closedCount; i++) {
    const shell = i < 16 ? 1.55 + rand() * 1.15 : 2.75 + rand() * (Math.max(3.2, rLightCylVis) - 2.6);
    const phi0 = (i / closedCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const pts: T.Vector3[] = [];
    for (let k = 0; k <= 26; k++) {
      const [x, y, z] = evalPulsarClosedLoop(k / 26, shell, phi0, rLightCylVis, 1.0);
      pts.push(new T.Vector3(x, y, z));
    }
    lines.push({
      pts,
      radius: 0.011 + rand() * 0.007,
      phase: rand(),
      speed: 0.65 + rand() * 0.9,
      kind: 0,
    });
  }

  // 2. Open polar field lines crossing the light cylinder into the striped Parker wind
  const openPerPole = 14;
  for (const hemi of [1, -1] as const) {
    for (let i = 0; i < openPerPole; i++) {
      const phi0 = (i / openPerPole) * Math.PI * 2 + (hemi > 0 ? 0 : Math.PI / openPerPole);
      const pts: T.Vector3[] = [];
      for (let k = 0; k <= 26; k++) {
        const [x, y, z] = evalPulsarOpenSpiral(
          k / 26,
          phi0,
          hemi,
          Math.max(0.18, Math.min(0.42, polarAngleRad)),
          rLightCylVis,
          10.8,
        );
        pts.push(new T.Vector3(x, y, z));
      }
      lines.push({
        pts,
        radius: 0.012 + rand() * 0.006,
        phase: rand(),
        speed: 0.95 + rand() * 0.85,
        kind: 1,
      });
    }
  }

  const tubularSegs = 48;
  const radialSegs = 6;
  const vertsPerTube = (tubularSegs + 1) * (radialSegs + 1);
  const indicesPerTube = tubularSegs * radialSegs * 6;
  const totalVerts = lines.length * vertsPerTube;
  const totalIndices = lines.length * indicesPerTube;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const aPhase = new Float32Array(totalVerts);
  const aSpeed = new Float32Array(totalVerts);
  const aKind = new Float32Array(totalVerts);
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;

  for (let s = 0; s < lines.length; s++) {
    const def = lines[s];
    const curve = new T.CatmullRomCurve3(def.pts);
    const tube = new T.TubeGeometry(curve, tubularSegs, def.radius, radialSegs, false);

    const posAttr = tube.attributes.position as T.BufferAttribute;
    const normAttr = tube.attributes.normal as T.BufferAttribute;
    const uvAttr = tube.attributes.uv as T.BufferAttribute;
    const idxAttr = tube.index!;

    positions.set(posAttr.array as Float32Array, vOff * 3);
    normals.set(normAttr.array as Float32Array, vOff * 3);
    uvs.set(uvAttr.array as Float32Array, vOff * 2);

    const count = posAttr.count;
    aPhase.fill(def.phase, vOff, vOff + count);
    aSpeed.fill(def.speed, vOff, vOff + count);
    aKind.fill(def.kind, vOff, vOff + count);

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
  merged.setAttribute("aPhase", new T.BufferAttribute(aPhase, 1));
  merged.setAttribute("aSpeed", new T.BufferAttribute(aSpeed, 1));
  merged.setAttribute("aKind", new T.BufferAttribute(aKind, 1));
  merged.setIndex(new T.BufferAttribute(indices, 1));
  return merged;
}

function createGlowTexture(): T.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, "rgba(240, 248, 255, 1.0)");
  g.addColorStop(0.2, "rgba(145, 188, 255, 0.70)");
  g.addColorStop(0.48, "rgba(60, 118, 235, 0.26)");
  g.addColorStop(0.78, "rgba(20, 48, 125, 0.07)");
  g.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new T.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function buildStarfield(): T.BufferGeometry {
  const count = 3800;
  const rand = mulberry32(10540704);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const twinkles = new Float32Array(count);

  const palette: [number, number, number][] = [
    [0.72, 0.84, 1.0],
    [0.88, 0.90, 1.0],
    [1.0, 0.98, 0.96],
    [1.0, 0.90, 0.76],
    [0.98, 0.74, 0.56],
  ];

  for (let i = 0; i < count; i++) {
    const u = rand();
    const v = rand();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = 68 + rand() * 58;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const b = Math.pow(rand(), 4.3);
    sizes[i] = 1.0 + b * 6.4;
    const tint = palette[Math.floor(Math.pow(rand(), 1.25) * palette.length)];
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

export function Pulsar() {
  const host = useRef<HTMLDivElement>(null);
  const scopeCanvasRef = useRef<HTMLCanvasElement>(null);

  const [presetId, setPresetId] = useState<PulsarPresetId>("crab");
  const initial = PULSAR_PRESETS.crab.params;

  const [logPeriodSec, setLogPeriodSec] = useState(initial.logPeriodSec);
  const [logB, setLogB] = useState(initial.logB);
  const [massSolar, setMassSolar] = useState(initial.massSolar);
  const [radiusKm, setRadiusKm] = useState(initial.radiusKm);
  const [obliquityDeg, setObliquityDeg] = useState(initial.obliquityDeg);
  const [emissionAltR, setEmissionAltR] = useState(initial.emissionAltR);
  const [brakingIndex, setBrakingIndex] = useState(initial.brakingIndex);

  const [visualSpeed, setVisualSpeed] = useState(1.0);
  const [pwnIntensity, setPwnIntensity] = useState(1.0);
  const [showLightCyl, setShowLightCyl] = useState(true);
  const [exposure, setExposure] = useState(1.0);

  const [paused, setPaused] = useState(false);
  const [clean, setClean] = useState(false);
  const [controls, setControls] = useState(false);
  const [fps, setFps] = useState(0);
  const [glitchCount, setGlitchCount] = useState(0);

  const params: PulsarParams = useMemo(
    () => ({ logPeriodSec, logB, massSolar, radiusKm, obliquityDeg, emissionAltR, brakingIndex }),
    [logPeriodSec, logB, massSolar, radiusKm, obliquityDeg, emissionAltR, brakingIndex],
  );
  const m = useMemo(() => computePulsarMetrics(params), [params]);

  const camRef = useRef({
    azimuth: 0.42,
    elevation: 0.32,
    distance: 9.2,
    paused: false,
  });

  const liveRef = useRef({
    freqHz: m.freqHz,
    obliquityDeg,
    beamHalfAngleDeg: m.beamHalfAngleDeg,
    polarCapAngleDeg: m.polarCapAngleDeg,
    equatorialVelC: m.equatorialVelC,
    spindownErgS: m.spindownErgS,
    visualSpeed,
    pwnIntensity,
    showLightCyl,
    exposure,
    glitchImpulse: 0,
    flashLevel: 0,
  });
  liveRef.current.freqHz = m.freqHz;
  liveRef.current.obliquityDeg = obliquityDeg;
  liveRef.current.beamHalfAngleDeg = m.beamHalfAngleDeg;
  liveRef.current.polarCapAngleDeg = m.polarCapAngleDeg;
  liveRef.current.equatorialVelC = m.equatorialVelC;
  liveRef.current.spindownErgS = m.spindownErgS;
  liveRef.current.visualSpeed = visualSpeed;
  liveRef.current.pwnIntensity = pwnIntensity;
  liveRef.current.showLightCyl = showLightCyl;
  liveRef.current.exposure = exposure;

  const applyPreset = (id: PulsarPresetId) => {
    const p = PULSAR_PRESETS[id].params;
    setPresetId(id);
    setLogPeriodSec(p.logPeriodSec);
    setLogB(p.logB);
    setMassSolar(p.massSolar);
    setRadiusKm(p.radiusKm);
    setObliquityDeg(p.obliquityDeg);
    setEmissionAltR(p.emissionAltR);
    setBrakingIndex(p.brakingIndex);
  };

  const triggerGlitch = () => {
    liveRef.current.glitchImpulse = 1.0;
    setGlitchCount((c) => c + 1);
  };

  const exit = () => usePreferences.setState({ deepSpace: false });
  const toBlackHole = () => usePreferences.setState({ deepSpace: "blackhole" });
  const toMagnetar = () => usePreferences.setState({ deepSpace: "magnetar" });

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return exit();
      if (e.key === "h" || e.key === "H") return setClean((c) => !c);
      if (e.key === "g" || e.key === "G") return triggerGlitch();
      if (e.key === "l" || e.key === "L") return setShowLightCyl((v) => !v);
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

  // Main Three.js WebGL scene
  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x010309, 1);
    el.appendChild(renderer.domElement);

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(44, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 320);

    // 1. Deep spectral starfield
    const starGeom = buildStarfield();
    const starMat = new T.ShaderMaterial({
      vertexShader: pulsarStarsVert,
      fragmentShader: pulsarStarsFrag,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    scene.add(new T.Points(starGeom, starMat));

    // 2. Hierarchy: spinGroup rotates around spin axis Y; magGroup tilts by obliquity α around Z
    const spinGroup = new T.Group();
    const magGroup = new T.Group();
    spinGroup.add(magGroup);
    scene.add(spinGroup);

    const uTime = { value: 0 };
    const uGlitch = { value: 0 };
    const uExposure = { value: 1.0 };

    // 2a. Superheated neutron star surface
    const starGeomSphere = new T.SphereGeometry(1.0, 96, 96);
    const surfaceMat = new T.ShaderMaterial({
      vertexShader: pulsarSurfaceVert,
      fragmentShader: pulsarSurfaceFrag,
      uniforms: {
        uTime,
        uGlitch,
        uPolarCapCos: { value: 0.94 },
        uEnergyNorm: { value: 0.75 },
        uExposure,
      },
    });
    const starMesh = new T.Mesh(starGeomSphere, surfaceMat);
    magGroup.add(starMesh);

    // 2b. Soft violet-indigo ambient halo sprite
    const glowTex = createGlowTexture();
    const glowMat = new T.SpriteMaterial({
      map: glowTex,
      color: 0x9bb8ff,
      transparent: true,
      opacity: 0.8,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const glowSprite = new T.Sprite(glowMat);
    glowSprite.scale.set(5.2, 5.2, 1);
    scene.add(glowSprite);

    // 2c. Force-free closed dipole + open Parker-spiral wind field lines
    const rLightCylVis = 4.6;
    const fieldGeom = buildPulsarMagnetosphere(rLightCylVis, 0.28);
    const fieldMat = new T.ShaderMaterial({
      vertexShader: pulsarFieldVert,
      fragmentShader: pulsarFieldFrag,
      uniforms: {
        uTime,
        uFieldAlpha: { value: 0.9 },
        uGlitch,
        uExposure,
      },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    });
    const fieldMesh = new T.Mesh(fieldGeom, fieldMat);
    magGroup.add(fieldMesh);

    // 2d. Dual Relativistic Lighthouse Beams (Core + Outer Synchrotron Cone, North & South)
    const makeBeamMat = (isCore: number) =>
      new T.ShaderMaterial({
        vertexShader: pulsarBeamVert,
        fragmentShader: pulsarBeamFrag,
        uniforms: {
          uTime,
          uBeamPower: { value: 1.0 },
          uGlitch,
          uExposure,
          uIsCore: { value: isCore },
        },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
      });

    const coreBeamMat = makeBeamMat(1.0);
    const coneBeamMat = makeBeamMat(0.0);

    const beamLen = 14.5;
    // Unit-radius tapered cones whose X/Z scale dynamically reflects beamHalfAngleDeg!
    const coreGeomN = new T.CylinderGeometry(1.0, 0.08, beamLen, 36, 1, true);
    coreGeomN.translate(0, 1.0 + beamLen / 2, 0);
    const coreGeomS = new T.CylinderGeometry(0.08, 1.0, beamLen, 36, 1, true);
    coreGeomS.translate(0, -(1.0 + beamLen / 2), 0);
    const uvCS = coreGeomS.attributes.uv as T.BufferAttribute;
    for (let i = 0; i < uvCS.count; i++) uvCS.setY(i, 1 - uvCS.getY(i));

    const coneGeomN = new T.CylinderGeometry(2.2, 0.18, beamLen * 0.92, 40, 1, true);
    coneGeomN.translate(0, 0.98 + (beamLen * 0.92) / 2, 0);
    const coneGeomS = new T.CylinderGeometry(0.18, 2.2, beamLen * 0.92, 40, 1, true);
    coneGeomS.translate(0, -(0.98 + (beamLen * 0.92) / 2), 0);
    const uvOS = coneGeomS.attributes.uv as T.BufferAttribute;
    for (let i = 0; i < uvOS.count; i++) uvOS.setY(i, 1 - uvOS.getY(i));

    const coreN = new T.Mesh(coreGeomN, coreBeamMat);
    const coreS = new T.Mesh(coreGeomS, coreBeamMat);
    const coneN = new T.Mesh(coneGeomN, coneBeamMat);
    const coneS = new T.Mesh(coneGeomS, coneBeamMat);
    magGroup.add(coreN, coreS, coneN, coneS);

    // 2e. Equatorial Pulsar Wind Nebula (PWN) Termination Shock Torus & Striped Wind
    const pwnGeom = new T.PlaneGeometry(24, 24, 1, 1);
    pwnGeom.rotateX(-Math.PI / 2);
    const pwnMat = new T.ShaderMaterial({
      vertexShader: pwnTorusVert,
      fragmentShader: pwnTorusFrag,
      uniforms: {
        uTime,
        uSpinPhase: { value: 0 },
        uObliquityRad: { value: Math.PI / 4 },
        uPwnIntensity: { value: 1.0 },
        uGlitch,
        uExposure,
      },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    });
    const pwnDisk = new T.Mesh(pwnGeom, pwnMat);
    scene.add(pwnDisk);

    // Secondary subtle inclined synchrotron halo ring for 3D volumetric thickness
    const pwnDisk2 = new T.Mesh(pwnGeom, pwnMat);
    pwnDisk2.position.y = 0.22;
    pwnDisk2.rotation.x = 0.05;
    scene.add(pwnDisk2);

    // 2f. Scientific Light Cylinder (R_LC = c / Ω) reference cage
    const lcGroup = new T.Group();
    const lcRingMat = new T.LineBasicMaterial({
      color: 0x6ce5ff,
      transparent: true,
      opacity: 0.22,
    });
    const makeCircle = (y: number, radius: number) => {
      const pts: T.Vector3[] = [];
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        pts.push(new T.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
      }
      return new T.Line(new T.BufferGeometry().setFromPoints(pts), lcRingMat);
    };
    lcGroup.add(makeCircle(-3.6, rLightCylVis));
    lcGroup.add(makeCircle(0, rLightCylVis));
    lcGroup.add(makeCircle(3.6, rLightCylVis));
    // Subtle vertical meridians on light cylinder
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const g = new T.BufferGeometry().setFromPoints([
        new T.Vector3(Math.cos(a) * rLightCylVis, -3.6, Math.sin(a) * rLightCylVis),
        new T.Vector3(Math.cos(a) * rLightCylVis, 3.6, Math.sin(a) * rLightCylVis),
      ]);
      lcGroup.add(new T.Line(g, lcRingMat));
    }
    scene.add(lcGroup);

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
        2.8,
        22.0,
      );
    };
    window.addEventListener("resize", onResize);
    el.addEventListener("wheel", onWheel, { passive: false });

    // Live oscilloscope ring buffer (160 samples)
    const scopeBuf = new Float32Array(160);
    let scopeIdx = 0;
    const mHat = new T.Vector3();
    const oHat = new T.Vector3();
    const tmpQuat = new T.Quaternion();

    let raf = 0;
    let simTime = 0;
    let spinPhase = 0;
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

      // Visually readable angular rate (logarithmic mapping of true Hz so 1 Hz -> 716 Hz all look awesome!)
      const visualOmega = (1.6 + Math.log10(Math.max(0.5, live.freqHz) + 1) * 2.15) * live.visualSpeed;

      if (!c.paused) {
        simTime += dt;
        // Glitch adds a brief superfluid spin-up kick!
        spinPhase += visualOmega * (1 + live.glitchImpulse * 1.4) * dt;
      }

      if (live.glitchImpulse > 0.001) {
        live.glitchImpulse = Math.max(0, live.glitchImpulse * Math.exp(-dt * 1.45));
      } else {
        live.glitchImpulse = 0;
      }

      // Update shared uniforms
      uTime.value = simTime;
      uGlitch.value = live.glitchImpulse;
      uExposure.value = live.exposure;

      const energyNorm = T.MathUtils.clamp((Math.log10(Math.max(1e30, live.spindownErgS)) - 32) / 7, 0.1, 1.0);
      surfaceMat.uniforms.uEnergyNorm.value = energyNorm;
      surfaceMat.uniforms.uPolarCapCos.value = Math.cos((Math.min(32, Math.max(8, live.polarCapAngleDeg)) * Math.PI) / 180);

      // Subtle rotational oblateness at extreme millisecond spin speeds (v_eq -> 0.24 c)
      const oblate = 1 - Math.min(0.11, live.equatorialVelC * 0.42);
      starMesh.scale.set(1 + (1 - oblate) * 0.5, oblate, 1 + (1 - oblate) * 0.5);

      // Dynamic beam opening angle ρ
      const beamScale = T.MathUtils.clamp(Math.tan((live.beamHalfAngleDeg * Math.PI) / 180) * 1.9, 0.42, 1.65);
      coreN.scale.set(beamScale * 0.72, 1, beamScale * 0.72);
      coreS.scale.set(beamScale * 0.72, 1, beamScale * 0.72);
      coneN.scale.set(beamScale, 1, beamScale);
      coneS.scale.set(beamScale, 1, beamScale);
      coreBeamMat.uniforms.uBeamPower.value = 0.55 + 0.65 * energyNorm;
      coneBeamMat.uniforms.uBeamPower.value = 0.45 + 0.7 * energyNorm;

      // Update PWN torus & light cylinder visibility
      pwnMat.uniforms.uSpinPhase.value = spinPhase;
      pwnMat.uniforms.uObliquityRad.value = (live.obliquityDeg * Math.PI) / 180;
      pwnMat.uniforms.uPwnIntensity.value = live.pwnIntensity * (0.45 + 0.65 * energyNorm);
      lcGroup.visible = live.showLightCyl;

      // Rotate pulsar & tilt magnetic dipole axis
      spinGroup.rotation.y = spinPhase;
      magGroup.rotation.z = (live.obliquityDeg * Math.PI) / 180;
      spinGroup.updateMatrixWorld(true);

      // Camera orbit
      const cosE = Math.cos(c.elevation);
      camera.position.set(
        c.distance * cosE * Math.sin(c.azimuth),
        c.distance * Math.sin(c.elevation),
        c.distance * cosE * Math.cos(c.azimuth),
      );
      camera.lookAt(0, 0, 0);

      // Compute true 3D lighthouse flux toward observer camera!
      magGroup.getWorldQuaternion(tmpQuat);
      mHat.set(0, 1, 0).applyQuaternion(tmpQuat).normalize();
      oHat.copy(camera.position).normalize();
      const beamRad = (Math.max(12, Math.min(38, live.beamHalfAngleDeg)) * Math.PI) / 180;
      const { total: flux } = evalLighthouseFlux(mHat.dot(oHat), beamRad);

      // Subtle lighthouse bloom flash when the relativistic beam sweeps across the camera
      live.flashLevel = flux;
      const haloScale = 4.9 + energyNorm * 1.4 + flux * 2.6 + live.glitchImpulse * 2.2;
      glowSprite.scale.set(haloScale, haloScale, 1);
      glowMat.opacity = T.MathUtils.clamp((0.52 + 0.35 * flux + 0.35 * live.glitchImpulse) * live.exposure, 0.2, 1.0);

      // Update live oscilloscope canvas
      if (!c.paused) {
        scopeBuf[scopeIdx] = flux;
        scopeIdx = (scopeIdx + 1) % scopeBuf.length;
      }
      const sc = scopeCanvasRef.current;
      if (sc) {
        const ctx = sc.getContext("2d");
        if (ctx) {
          const w = sc.width;
          const h = sc.height;
          ctx.clearRect(0, 0, w, h);
          // Subtle baseline grid
          ctx.strokeStyle = "rgba(155, 195, 255, 0.14)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h - 8);
          ctx.lineTo(w, h - 8);
          ctx.stroke();

          // Plot live radio/gamma flux waveform
          ctx.strokeStyle = flux > 0.55 ? "#f0f9ff" : "#93c5fd";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let i = 0; i < scopeBuf.length; i++) {
            const val = scopeBuf[(scopeIdx + i) % scopeBuf.length];
            const x = (i / (scopeBuf.length - 1)) * w;
            const y = h - 8 - val * (h - 16);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      renderer.render(scene, camera);
    };

    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      el.removeEventListener("wheel", onWheel);
      starGeom.dispose();
      starMat.dispose();
      starGeomSphere.dispose();
      surfaceMat.dispose();
      glowTex.dispose();
      glowMat.dispose();
      fieldGeom.dispose();
      fieldMat.dispose();
      coreGeomN.dispose();
      coreGeomS.dispose();
      coneGeomN.dispose();
      coneGeomS.dispose();
      coreBeamMat.dispose();
      coneBeamMat.dispose();
      pwnGeom.dispose();
      pwnMat.dispose();
      lcRingMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  const pointers = useMemo(() => new Map<number, T.Vector2>(), []);
  const zoomBy = (factor: number) => {
    camRef.current.distance = T.MathUtils.clamp(camRef.current.distance / factor, 2.8, 22.0);
  };

  const activePreset = PULSAR_PRESETS[presetId];


  return (
    <main className="deep-space fixed inset-0 bg-[#010309] font-mono text-xs text-white">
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
          c.elevation = T.MathUtils.clamp(c.elevation + (next.y - prev.y) * 0.005, -1.42, 1.42);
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
              <div className="font-display text-[0.625rem] uppercase tracking-[0.5em] text-blue-200/90">
                Deep Space · Rotation-Powered Pulsar
              </div>
              <h1 className="mt-1 font-display text-2xl font-light tracking-[0.2em] text-white sm:text-3xl">
                {activePreset.name}
              </h1>
              <p className="mt-1 max-w-md text-[0.625rem] uppercase leading-relaxed tracking-[0.14em] text-white/45">
                {activePreset.designation} · P = {m.periodMs < 10 ? m.periodMs.toFixed(2) : m.periodMs.toFixed(1)} ms ({m.freqHz.toFixed(1)} Hz) · B = {fmtSci(m.bEqGauss, 1)} G
              </p>
            </div>
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
              <button
                className="border border-amber-300/35 bg-black/60 px-3 py-2 text-[0.625rem] uppercase tracking-[0.18em] text-amber-200 transition hover:border-amber-300/80 hover:bg-amber-300/10"
                onClick={toBlackHole}
              >
                ◎ Black Hole
              </button>
              <button
                className="border border-cyan-300/35 bg-black/60 px-3 py-2 text-[0.625rem] uppercase tracking-[0.18em] text-cyan-200 transition hover:border-cyan-300/80 hover:bg-cyan-300/10"
                onClick={toMagnetar}
              >
                ✦ Magnetar
              </button>
              <button
                className="border border-white/25 bg-black/60 px-3 py-2 text-[0.625rem] uppercase tracking-[0.2em] transition hover:border-blue-300/60 hover:text-blue-100"
                onClick={exit}
              >
                ← Solar system
              </button>
            </div>
          </header>

          {/* ───────────── Live Radio / γ-Ray Lighthouse Oscilloscope ───────────── */}
          <div className="pointer-events-none absolute left-4 top-28 hidden w-[236px] border-l border-blue-300/35 bg-black/55 p-2.5 backdrop-blur-md sm:block">
            <div className="flex items-center justify-between font-mono text-[0.5625rem] uppercase tracking-[0.2em] text-blue-200/85">
              <span>Lighthouse Pulse</span>
              <span className="text-white/45">Live LOS</span>
            </div>
            <canvas ref={scopeCanvasRef} width={212} height={54} className="mt-1.5 block w-full" />
            <div className="mt-1 text-[0.5625rem] leading-snug text-white/45">
              Orbit camera across beam cone (α={Math.round(obliquityDeg)}°, ρ={m.beamHalfAngleDeg.toFixed(0)}°) to sweep main &amp; interpulse.
            </div>
          </div>

          {/* ───────────── Physics Dossier ───────────── */}
          <aside className="hud-panel absolute right-4 top-28 hidden max-h-[calc(100vh-14rem)] w-[278px] overflow-y-auto border-l border-blue-300/30 bg-black/55 p-3 backdrop-blur-md lg:block">
            <div className="mb-2 font-mono text-[0.5625rem] uppercase tracking-[0.28em] text-blue-200/90">
              Spin &amp; Relativistic Kinematics
            </div>
            <DossierRow k="Spin Period P" v={m.periodMs < 10 ? `${m.periodMs.toFixed(3)} ms` : `${m.periodMs.toFixed(1)} ms`} accent="#bfdbfe" />
            <DossierRow k="Spin Freq ν" v={`${m.freqHz < 10 ? m.freqHz.toFixed(2) : m.freqHz.toFixed(1)} Hz`} />
            <DossierRow k="Equator v_eq" v={`${(m.equatorialVelC * 100).toFixed(2)}% c`} accent={m.equatorialVelC > 0.1 ? "#7dd3fc" : undefined} />
            <DossierRow k="Light cyl R_LC" v={`${Math.round(m.lightCylinderKm).toLocaleString("en-US")} km (${m.lightCylinderR.toFixed(1)} R)`} />
            <DossierRow k="Compactness β" v={`${m.compactness.toFixed(2)} (z_g=${m.gravitationalRedshift.toFixed(2)})`} />

            <div className="my-2 border-t border-white/10" />
            <div className="mb-2 font-mono text-[0.5625rem] uppercase tracking-[0.28em] text-blue-200/90">
              Goldreich–Julian Inductor
            </div>
            <DossierRow k="Dipole B_eq" v={`${fmtSci(m.bEqGauss, 2)} G`} accent="#9bb8ff" />
            <DossierRow k="Polar cap θ_pc" v={`${m.polarCapAngleDeg.toFixed(2)}° (${Math.round(m.polarCapRadiusM)} m)`} />
            <DossierRow k="Beam half-angle ρ" v={`${m.beamHalfAngleDeg.toFixed(1)}° (at ${emissionAltR.toFixed(0)} R)`} />
            <DossierRow k="GJ density n_GJ" v={`${fmtSci(m.goldreichJulianDensity, 2)} cm⁻³`} />
            <DossierRow k="Polar voltage ΔΦ" v={`${fmtSci(m.polarCapVoltageV, 2)} V`} accent="#93c5fd" />
            <DossierRow k="Primary γ_max" v={fmtSci(m.maxLorentzGamma, 2)} />

            <div className="my-2 border-t border-white/10" />
            <div className="mb-2 font-mono text-[0.5625rem] uppercase tracking-[0.28em] text-blue-200/90">
              Spitkovsky Force-Free Spin-Down
            </div>
            <DossierRow k="Spin-down Ė" v={`${fmtSci(m.spindownErgS, 2)} erg/s`} accent="#e0f2fe" />
            <DossierRow k="Luminosity" v={`${fmtSci(m.spindownSolar, 2)} L☉`} />
            <DossierRow k="Period deriv Ṗ" v={`${fmtSci(m.pDot, 2)} s/s`} />
            <DossierRow k="Char. age τ_c" v={`${m.charAgeYears < 1e5 ? Math.round(m.charAgeYears).toLocaleString("en-US") : fmtSci(m.charAgeYears, 1)} yr`} />
            <DossierRow
              k="Pair Death Line"
              v={m.aboveDeathLine ? `Active (${m.deathRatio > 1000 ? fmtSci(m.deathRatio, 1) : m.deathRatio.toFixed(1)}×)` : "Below threshold"}
              accent={m.aboveDeathLine ? "#86efac" : "#fca5a5"}
            />
            <div className="mt-2 flex items-center gap-2">
              <span
                className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                style={{ background: "linear-gradient(90deg, #4b78e8, #9bb8ff, #eef5ff)" }}
              />
              <span className="text-[0.5625rem] uppercase tracking-[0.14em] text-white/45">
                True optical · Rayleigh–Jeans #9BB8FF
              </span>
            </div>
          </aside>

          {/* ───────────── Controls ───────────── */}
          <footer
            data-open={controls}
            className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-4"
          >
            <button className="deep-toggle" aria-expanded={controls} onClick={() => setControls(!controls)}>
              {controls ? "Close controls" : "Controls"}
            </button>

            {/* Real Pulsar Presets */}
            <div className="mx-auto mb-2.5 flex max-w-5xl flex-wrap items-center gap-1.5">
              <span className="mr-1 font-mono text-[0.5625rem] uppercase tracking-[0.2em] text-white/40">
                Real Pulsars:
              </span>
              {(["crab", "vela", "msp"] as PulsarPresetId[]).map((id) => (
                <button
                  key={id}
                  onClick={() => applyPreset(id)}
                  className={`border px-2.5 py-1 text-[0.625rem] uppercase tracking-[0.16em] transition ${
                    presetId === id
                      ? "border-blue-300/80 bg-blue-400/20 text-blue-100"
                      : "border-white/20 bg-black/60 text-white/60 hover:border-blue-300/50 hover:text-white"
                  }`}
                >
                  {PULSAR_PRESETS[id].name}
                </button>
              ))}
            </div>

            <div className="mx-auto grid max-w-5xl grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
              <SmoothSlider
                accentClass="accent-sky-300"
                label="Spin Period P"
                value={logPeriodSec}
                min={-2.86}
                max={0.2}
                step="any"
                display={m.periodMs < 10 ? `${m.periodMs.toFixed(2)} ms` : `${m.periodMs.toFixed(1)} ms`}
                onChange={setLogPeriodSec}
                hint="Logarithmic spin period from 1.39 ms (716 Hz MSP) to 1.6 s"
              />
              <SmoothSlider
                accentClass="accent-sky-300"
                label="Dipole Field log₁₀(B)"
                value={logB}
                min={8.0}
                max={13.5}
                step="any"
                display={`${fmtSci(m.bEqGauss, 1)} G`}
                onChange={setLogB}
                hint="Equatorial surface dipole field strength (10^8 G MSP to 10^13.5 G young pulsar)"
              />
              <SmoothSlider
                accentClass="accent-sky-300"
                label="Obliquity α"
                value={obliquityDeg}
                min={0}
                max={90}
                step="any"
                display={`${Math.round(obliquityDeg)}°`}
                onChange={setObliquityDeg}
                hint="Inclination between spin axis and magnetic dipole axis"
              />
              <SmoothSlider
                accentClass="accent-sky-300"
                label="Emission Alt r_em"
                value={emissionAltR}
                min={4}
                max={60}
                step="any"
                display={`${emissionAltR.toFixed(0)} R`}
                onChange={setEmissionAltR}
                hint="Radio emission altitude in stellar radii (widens beam opening angle ρ ∝ √r_em)"
              />
              <SmoothSlider
                accentClass="accent-sky-300"
                label="Visual Slow-Mo"
                value={visualSpeed}
                min={0.15}
                max={2.5}
                step="any"
                display={`${visualSpeed.toFixed(2)}×`}
                onChange={setVisualSpeed}
                hint="Visual animation rate (real millisecond pulsars spin hundreds of times per second)"
              />
              <SmoothSlider
                accentClass="accent-sky-300"
                label="Wind Nebula PWN"
                value={pwnIntensity}
                min={0}
                max={2.0}
                step="any"
                display={pwnIntensity === 0 ? "Off" : `${pwnIntensity.toFixed(2)}×`}
                onChange={setPwnIntensity}
                hint="Equatorial synchrotron pulsar wind nebula termination shock torus & striped wind"
              />
              <SmoothSlider
                accentClass="accent-sky-300"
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
                  {fps > 0 ? `${fps} fps` : "measuring…"} · Force-Free MHD
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 [&_button]:border [&_button]:border-white/25 [&_button]:bg-black/70 [&_button]:px-3 [&_button]:py-2 [&_button]:text-[0.625rem] [&_button]:uppercase [&_button]:tracking-[0.16em] [&_button]:transition hover:[&_button]:border-blue-300/60 hover:[&_button]:text-blue-100">
              <button
                className="!border-blue-300/65 !bg-blue-400/15 !text-blue-100 hover:!bg-blue-400/25"
                onClick={triggerGlitch}
                title="Trigger superfluid vortex unpinning spin-up glitch (G)"
              >
                ⚡ Spin Glitch{glitchCount > 0 ? ` (${glitchCount})` : ""}
              </button>
              <button
                onClick={() => setShowLightCyl((v) => !v)}
                className={showLightCyl ? "!border-cyan-300/55 !text-cyan-100" : ""}
                title="Toggle Light Cylinder R_LC = c/Ω boundary cage (L)"
              >
                {showLightCyl ? "Light Cyl: On" : "Light Cyl: Off"}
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
                onClick={() => Object.assign(camRef.current, { azimuth: 0.42, elevation: 0.32, distance: 9.2 })}
              >
                Reset
              </button>
              <button onClick={() => setClean(true)}>Hide HUD</button>
              <span className="hidden md:inline text-white/45">
                Drag to orbit · Scroll to zoom · G glitch · L light cylinder · Space pauses · Esc exits
              </span>
            </div>

            <details className="mt-3 max-h-[38vh] max-w-3xl overflow-y-auto border-l border-blue-300/30 bg-black/70 p-3">
              <summary className="cursor-pointer font-mono text-[0.625rem] uppercase tracking-[0.2em] text-blue-200/85">
                Physics notes
              </summary>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-white/65">
                A rotation-powered pulsar acts as a relativistic unipolar inductor (Goldreich &amp; Julian 1969). Rapid
                rotation at angular frequency Ω = 2π/P induces a massive polar-cap potential drop ΔΦ = Ω² B_p R³ / (2c²)
                ≈ {fmtSci(m.polarCapVoltageV, 2)} V, ripping charges from the crust at Goldreich–Julian density n_GJ =
                Ω B_p / (2πce) ≈ {fmtSci(m.goldreichJulianDensity, 1)} cm⁻³ and launching relativistic e± pair cascades.
              </p>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-white/65">
                Corotation with the star cannot exceed the speed of light, defining the light cylinder at R_LC = c/Ω ≈{" "}
                {Math.round(m.lightCylinderKm).toLocaleString("en-US")} km. Field lines that close inside R_LC trap
                plasma in a corotating dipole zone, while open lines emerging from the polar cap (θ_pc = arcsin√(R/R_LC)
                ≈ {m.polarCapAngleDeg.toFixed(2)}°) cross R_LC and wind into an Archimedean Parker spiral and striped
                equatorial current sheet (Spitkovsky 2006), powering the surrounding synchrotron pulsar wind nebula
                (Ė = μ²Ω⁴(1+sin²α)/c³ ≈ {fmtSci(m.spindownErgS, 2)} erg/s).
              </p>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-white/65">
                Coherent curvature and synchrotron emission beamed along the open polar lines (half-angle ρ ≈
                (3/2)√(r_em/R_LC) ≈ {m.beamHalfAngleDeg.toFixed(1)}°) sweeps across space like a lighthouse. The live
                oscilloscope computes the actual 3D angle between the rotating magnetic pole and your camera, so
                orbiting across the beam reveals the Main Pulse and Interpulse in real time. Occasional spin-up glitches
                occur when quantized neutron superfluid vortices unpin from the inner crust and transfer angular momentum
                to the solid shell.
              </p>
            </details>
          </footer>
        </>
      )}
    </main>
  );
}
