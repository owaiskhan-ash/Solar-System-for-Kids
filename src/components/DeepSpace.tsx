import { useEffect, useMemo, useRef, useState } from "react";
import * as T from "three";
import {
  shadowCenter,
  horizon,
  isco,
  period,
  massSeconds,
  massSolar,
  rgAu,
  shadowAxes,
  diskFluxMax,
  diskTemperature,
  diskPeakRadius,
  jetPower,
  jetLuminosity,
  blackbodyRGB,
  blackbodyLUT,
  spin as defaultSpin,
} from "./kerrPhysics.mjs";
import { usePreferences } from "./Preferences";
import { DossierRow, SmoothSlider } from "./DeepSpaceUI";

import { rayShader, finishShader } from "./kerr";

/** Pretty-print a blackbody colour as a hex swatch + CSS rgb string. */
function blackbodySwatch(T: number): { css: string; hex: string } {
  const [r, g, b] = blackbodyRGB(T);
  // Linear -> sRGB (gamma 1/2.2), then clamp for CSS.
  const enc = (v: number) => {
    const s = Math.pow(Math.max(v, 0), 1 / 2.2);
    return Math.round(Math.min(1, s) * 255);
  };
  return {
    css: `rgb(${enc(r)},${enc(g)},${enc(b)})`,
    hex: `#${[enc(r), enc(g), enc(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`,
  };
}

export function DeepSpace() {
  const host = useRef<HTMLDivElement>(null);
  const camera = useRef({ tilt: 0.14, angle: 0, zoom: 1, paused: false });
  const pointers = useRef(new Map<number, T.Vector2>()).current;
  const settings = useRef({
    spin: defaultSpin,
    tempPeak: 9750,
    jet: 1.0,
    beaming: 1.4,
    diskOuter: 33,
    bloom: 1.0,
    exposure: 0.55,
  });
  const [controls, setControls] = useState(false);
  const [clean, setClean] = useState(false);
  const [paused, pause] = useState(false);
  const [spin, setSpin] = useState(defaultSpin);
  const [tempPeak, setTempPeak] = useState(9750);
  const [jet, setJet] = useState(1.0);
  const [beaming, setBeaming] = useState(1.4);
  const [diskOuter, setDiskOuter] = useState(33);
  const [bloom, setBloom] = useState(1.0);
  const [exposure, setExposure] = useState(0.55);
  const [fps, setFps] = useState(0);
  const exit = () => usePreferences.setState({ deepSpace: false });

  // Keep the mutable settings object in sync with the React controls.
  useEffect(() => {
    const s = settings.current;
    s.spin = spin;
    s.tempPeak = tempPeak;
    s.jet = jet;
    s.beaming = beaming;
    s.diskOuter = diskOuter;
    s.bloom = bloom;
    s.exposure = exposure;
  }, [spin, tempPeak, jet, beaming, diskOuter, bloom, exposure]);

  useEffect(() => {
    const el = host.current!,
      state = camera.current;
    const renderer = new T.WebGLRenderer();
    el.appendChild(renderer.domElement);
    let dirty = true;

    // ── Blackbody chromaticity LUT (Planck × CIE 1931) ──────────────────────
    const LUT_N = 256;
    const lutHalf = new Uint16Array(LUT_N * 4);
    const lutData = blackbodyLUT(LUT_N);
    for (let i = 0; i < LUT_N * 4; i++) lutHalf[i] = T.DataUtils.toHalfFloat(lutData[i]);
    const lutTex = new T.DataTexture(lutHalf, LUT_N, 1, T.RGBAFormat, T.HalfFloatType);
    lutTex.minFilter = T.LinearFilter;
    lutTex.magFilter = T.LinearFilter;
    lutTex.wrapS = T.ClampToEdgeWrapping;
    lutTex.wrapT = T.ClampToEdgeWrapping;
    lutTex.generateMipmaps = false;
    lutTex.needsUpdate = true;

    const scene = new T.Scene(),
      view = new T.Camera();
    const uniforms = {
      shadowX: { value: 0 },
      resolution: { value: new T.Vector2() },
      time: { value: 0 },
      elevation: { value: 0 },
      azimuth: { value: 0 },
      scale: { value: 0 },
      uBlackbody: { value: lutTex },
      a: { value: defaultSpin },
      horizonRadius: { value: horizon(defaultSpin) },
      innerRadius: { value: isco(defaultSpin) },
      fluxMax: { value: diskFluxMax(isco(defaultSpin)) },
      uTempPeak: { value: 9750 },
      uJet: { value: 1 },
      uBeaming: { value: 1.4 },
      uDiskOuter: { value: 33 },
    };
    const mat = new T.ShaderMaterial({
      uniforms,
      fragmentShader: rayShader,
      vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
    });
    const frame = new T.WebGLRenderTarget(1, 1, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    const finish = new T.ShaderMaterial({
      vertexShader: mat.vertexShader,
      fragmentShader: finishShader,
      uniforms: {
        resolution: uniforms.resolution,
        frame: { value: frame.texture },
        uBloom: { value: 1 },
        uAberration: { value: 0.0045 },
        uGrain: { value: 6 },
        uExposure: { value: 0.55 },
      },
    });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    scene.add(quad);
    function resize() {
      renderer.setPixelRatio(
        Math.min(devicePixelRatio, matchMedia("(pointer: coarse)").matches ? 1.25 : Infinity, renderer.capabilities.maxTextureSize / Math.max(innerWidth, innerHeight)),
      );
      renderer.setSize(innerWidth, innerHeight);
      const size = renderer.getDrawingBufferSize(uniforms.resolution.value);
      dirty = true;
      frame.setSize(size.x, size.y);
    }
    resize();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") exit();
      if (e.key.toLowerCase() === "h") setClean((v) => !v);
      if (e.key === " ") {
        e.preventDefault();
        camera.current.paused = !camera.current.paused;
        pause((p) => !p);
      }
    };
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", key);
    let last = performance.now(),
      t = 0;
    // Live frame-rate measurement (smoothed over ~0.5 s windows).
    let frames = 0,
      fpsMark = performance.now();
    const fpsTick = () => {
      frames++;
      const now = performance.now();
      if (now - fpsMark >= 500) {
        setFps(Math.round((frames * 1000) / (now - fpsMark)));
        frames = 0;
        fpsMark = now;
      }
    };
    // Wheel and pinch change the field of view only, never inclination.
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      zoom(Math.exp(-T.MathUtils.clamp(dy, -180, 180) * 0.0015));
    }
    el.addEventListener("wheel", wheel, { passive: false });
    renderer.setAnimationLoop((now) => {
      if (!state.paused) t += Math.min(0.5, Math.max(0, (now - last) / 1000));
      last = now;
      const scale = 19.5 / state.zoom;
      const s = settings.current;
      const effJet = s.jet * Math.pow(Math.max(s.spin, 0) / defaultSpin, 1.35);
      if (
        state.paused &&
        !dirty &&
        uniforms.a.value === s.spin &&
        uniforms.elevation.value === state.tilt &&
        uniforms.azimuth.value === state.angle &&
        uniforms.scale.value === scale &&
        uniforms.uTempPeak.value === s.tempPeak &&
        uniforms.uJet.value === effJet &&
        uniforms.uBeaming.value === s.beaming &&
        uniforms.uDiskOuter.value === s.diskOuter &&
        (finish.uniforms.uBloom.value as number) === s.bloom &&
        (finish.uniforms.uExposure.value as number) === s.exposure
      )
        return;
      dirty = false;
      const spinChanged = uniforms.a.value !== s.spin;
      if (spinChanged) {
        const rInLive = isco(s.spin);
        uniforms.a.value = s.spin;
        uniforms.horizonRadius.value = horizon(s.spin);
        uniforms.innerRadius.value = rInLive;
        uniforms.fluxMax.value = diskFluxMax(rInLive);
      }
      uniforms.uTempPeak.value = s.tempPeak;
      uniforms.uJet.value = effJet;
      uniforms.uBeaming.value = s.beaming;
      uniforms.uDiskOuter.value = s.diskOuter;
      (finish.uniforms.uBloom.value as number) = s.bloom;
      (finish.uniforms.uExposure.value as number) = s.exposure;
      uniforms.time.value = t * 12;
      uniforms.azimuth.value = state.angle;
      if (uniforms.elevation.value !== state.tilt || spinChanged) {
        uniforms.shadowX.value = shadowCenter(state.tilt, s.spin);
      }
      uniforms.elevation.value = state.tilt;
      uniforms.scale.value = scale;
      quad.material = mat;
      renderer.setRenderTarget(frame);
      renderer.render(scene, view);
      quad.material = finish;
      renderer.setRenderTarget(null);
      renderer.render(scene, view);
      fpsTick();
    });
    return () => {
      renderer.setAnimationLoop(null);
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", key);
      lutTex.dispose();
      frame.dispose();
      finish.dispose();
      quad.geometry.dispose();
      mat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  const zoom = (factor: number) =>
    (camera.current.zoom = T.MathUtils.clamp(camera.current.zoom * factor, 0.4, 2.6));

  /* ---------- live physics dossier ---------- */
  const axes = useMemo(() => shadowAxes(spin), [spin]);
  const rIn = useMemo(() => isco(spin), [spin]);
  const rPeak = useMemo(() => diskPeakRadius(rIn), [rIn]);
  const tPeakActual = useMemo(() => diskTemperature(rPeak, rIn, tempPeak), [rPeak, rIn, tempPeak]);
  const tOuter = useMemo(() => diskTemperature(diskOuter, rIn, tempPeak), [diskOuter, rIn, tempPeak]);
  const innerSwatch = useMemo(() => blackbodySwatch(tPeakActual), [tPeakActual]);
  const outerSwatch = useMemo(() => blackbodySwatch(tOuter), [tOuter]);
  const pBz = useMemo(() => jetPower(spin), [spin]);
  const lBz = useMemo(() => jetLuminosity(spin), [spin]);
  const iscoHours = (period(rIn, spin) * massSeconds) / 3600;


  return (
    <main className="deep-space fixed inset-0 bg-black font-mono text-xs text-white">
      <div
        ref={host}
        className="absolute inset-0 touch-none cursor-grab"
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
            const distance = prev.distanceTo(other);
            if (distance > 5) zoom(next.distanceTo(other) / distance);
            return;
          }
          const s = camera.current;
          s.angle -= (next.x - prev.x) * 0.006;
          s.tilt = T.MathUtils.clamp(s.tilt + (next.y - prev.y) * 0.005, 0.012, 1.48);
        }}
      />

      {clean ? (
        <button className="absolute left-4 top-4 opacity-30 hover:opacity-100" onClick={() => setClean(false)}>
          Show HUD
        </button>
      ) : (
        <>
          {/* ───────────── Header ───────────── */}
          <header className="absolute inset-x-0 top-0 flex items-start justify-between p-4 bg-gradient-to-b from-black/85 to-transparent">
            <div>
              <div className="font-display text-[0.625rem] uppercase tracking-[0.5em] text-amber-300/80">
                Deep Space · Event Horizon
              </div>
              <h1 className="mt-1 font-display text-2xl font-light tracking-[0.2em] text-white sm:text-3xl">
                Kerr Black Hole
              </h1>
              <p className="mt-1 max-w-md text-[0.625rem] uppercase leading-relaxed tracking-[0.14em] text-white/40">
                10⁸ M☉ supermassive · spin a* = {spin.toFixed(3)} · 100 million ly · Fictional
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                className="border border-cyan-300/35 bg-black/60 px-3 py-2 text-[0.625rem] uppercase tracking-[0.18em] text-cyan-200 transition hover:border-cyan-300/80 hover:bg-cyan-300/10"
                onClick={() => usePreferences.setState({ deepSpace: "magnetar" })}
              >
                ✦ Magnetar
              </button>
              <button
                className="border border-blue-300/35 bg-black/60 px-3 py-2 text-[0.625rem] uppercase tracking-[0.18em] text-blue-200 transition hover:border-blue-300/80 hover:bg-blue-300/10"
                onClick={() => usePreferences.setState({ deepSpace: "pulsar" })}
              >
                ◉ Pulsar
              </button>
              <button
                className="border border-white/25 bg-black/60 px-3 py-2 text-[0.625rem] uppercase tracking-[0.2em] transition hover:border-amber-300/60 hover:text-amber-100"
                onClick={exit}
              >
                ← Solar system
              </button>
            </div>
          </header>

          {/* ───────────── Physics dossier ───────────── */}
          <aside className="hud-panel absolute right-4 top-28 hidden w-[264px] border-l border-amber-200/25 bg-black/55 p-3 backdrop-blur-md lg:block">
            <div className="mb-2 font-mono text-[0.5625rem] uppercase tracking-[0.28em] text-amber-200/80">
              Kerr geometry
            </div>
            <DossierRow k="Mass" v={`${massSolar.toLocaleString("en-US")} M☉`} />
            <DossierRow k="Spin a*" v={spin.toFixed(3)} />
            <DossierRow k="Horizon r₊" v={`${horizon(spin).toFixed(4)} r_g`} />
            <DossierRow k="ISCO" v={`${rIn.toFixed(4)} r_g`} />
            <DossierRow k="r_g" v={`${rgAu.toFixed(3)} AU`} />
            <DossierRow k="Shadow (H×V)" v={`${axes.horizontal.toFixed(2)} × ${axes.vertical.toFixed(2)} r_g`} />
            <DossierRow k="Shadow radius" v={`${(axes.horizontal * rgAu).toFixed(2)} AU`} />
            <DossierRow k="Photon b₊" v={`${axes.prograde.toFixed(3)} r_g`} />
            <DossierRow k="Photon b₋" v={`${axes.retrograde.toFixed(3)} r_g`} />
            <DossierRow k="ISCO period" v={`${iscoHours.toFixed(2)} h (far observer)`} />
            <div className="my-2 border-t border-white/10" />
            <div className="mb-2 font-mono text-[0.5625rem] uppercase tracking-[0.28em] text-amber-200/80">
              Disk &amp; jet
            </div>
            <DossierRow k="T peak" v={`${Math.round(tPeakActual).toLocaleString("en-US")} K`} accent={innerSwatch.css} />
            <DossierRow k="T outer" v={`${Math.round(tOuter).toLocaleString("en-US")} K`} accent={outerSwatch.css} />
            <DossierRow k="Disk inner" v={innerSwatch.hex} accent={innerSwatch.css} />
            <DossierRow k="Disk outer" v={outerSwatch.hex} accent={outerSwatch.css} />
            <DossierRow k="B–Z jet power" v={`${pBz.toExponential(2).replace("e+", "×10^")} erg/s`} />
            <DossierRow k="Jet luminosity" v={`${lBz.toExponential(2).replace("e+", "×10^")} L☉`} />
            <div className="mt-2 flex items-center gap-2">
              <span
                className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                style={{ background: `linear-gradient(90deg, ${outerSwatch.css}, ${innerSwatch.css})` }}
              />
              <span className="text-[0.5625rem] uppercase tracking-[0.14em] text-white/40">
                Blackbody colour · Planck × CIE 1931
              </span>
            </div>
          </aside>

          {/* ───────────── Controls ───────────── */}
          <footer data-open={controls} className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black via-black/80 to-transparent">
            <button className="deep-toggle" aria-expanded={controls} onClick={() => setControls(!controls)}>
              {controls ? "Close controls" : "Controls"}
            </button>
            <div className="mx-auto grid max-w-5xl grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
              <SmoothSlider
                accentClass="accent-amber-300"
                label="Spin a*"
                value={spin}
                min={0}
                max={0.999}
                step="any"
                display={spin < 0.005 ? "0.000 (Schwarzschild)" : spin.toFixed(3)}
                onChange={setSpin}
                hint="Dimensionless Kerr spin: 0 = circular Schwarzschild shadow, 0.999 = D-shaped extremal Kerr"
              />
              <SmoothSlider
                accentClass="accent-amber-300"
                label="Disk peak T"
                value={tempPeak}
                min={3000}
                max={30000}
                step="any"
                display={`${Math.round(tempPeak).toLocaleString("en-US")} K`}
                onChange={setTempPeak}
                hint="Shakura–Sunyaev peak blackbody temperature of the inner disk"
              />
              <SmoothSlider
                accentClass="accent-amber-300"
                label="Jet power"
                value={jet}
                min={0}
                max={2.5}
                step="any"
                display={jet === 0 ? "Off" : `${jet.toFixed(2)}×`}
                onChange={setJet}
                hint="Blandford–Znajek relativistic jet extracted from the black hole's spin"
              />
              <SmoothSlider
                accentClass="accent-amber-300"
                label="Beaming"
                value={beaming}
                min={0}
                max={2}
                step="any"
                display={`${beaming.toFixed(2)}×`}
                onChange={setBeaming}
                hint="Relativistic Doppler beaming exponent g^n on the approaching limb"
              />
              <SmoothSlider
                accentClass="accent-amber-300"
                label="Disk extent"
                value={diskOuter}
                min={12}
                max={64}
                step="any"
                display={`${Math.round(diskOuter)} r_g`}
                onChange={setDiskOuter}
                hint="Outer radius of the accretion disk"
              />
              <SmoothSlider
                accentClass="accent-amber-300"
                label="Bloom"
                value={bloom}
                min={0}
                max={2.5}
                step="any"
                display={`${bloom.toFixed(2)}×`}
                onChange={setBloom}
              />
              <SmoothSlider
                accentClass="accent-amber-300"
                label="Exposure"
                value={exposure}
                min={0.2}
                max={2.2}
                step="any"
                display={`${exposure.toFixed(2)}×`}
                onChange={setExposure}
              />
              <div className="flex flex-col justify-end">
                <span className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-white/45">
                  Frame rate
                </span>
                <span className="font-mono text-[0.625rem] leading-snug tabular-nums text-white/70">
                  {fps > 0 ? `${fps} fps` : "measuring…"} · GPU ray traced
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-1.5 flex-wrap [&_button]:border [&_button]:border-white/25 [&_button]:bg-black/70 [&_button]:px-3 [&_button]:py-2 [&_button]:text-[0.625rem] [&_button]:uppercase [&_button]:tracking-[0.16em] [&_button]:transition hover:[&_button]:border-amber-300/60 hover:[&_button]:text-amber-100">
              <button
                onClick={() => {
                  camera.current.paused = !paused;
                  pause(!paused);
                }}
              >
                {paused ? "Play" : "Pause"}
              </button>
              <button aria-label="Zoom out" onClick={() => zoom(0.8)}>
                −
              </button>
              <button aria-label="Zoom in" onClick={() => zoom(1.25)}>
                +
              </button>
              <button onClick={() => Object.assign(camera.current, { angle: 0, tilt: 0.14, zoom: 1 })}>Reset</button>
              <button
                onClick={() => {
                  setSpin(defaultSpin);
                  setTempPeak(9750);
                  setJet(1);
                  setBeaming(1.4);
                  setDiskOuter(33);
                  setBloom(1);
                  setExposure(0.55);
                }}
              >
                Defaults
              </button>
              <button onClick={() => setClean(true)}>Hide HUD</button>
              <span className="hidden md:inline">Drag to orbit · Scroll to zoom · Space pauses · H hides HUD · Esc exits</span>
            </div>

            <details className="mt-3 max-h-[38vh] overflow-y-auto max-w-3xl border-l border-amber-200/25 bg-black/70 p-3">
              <summary className="cursor-pointer font-mono text-[0.625rem] uppercase tracking-[0.2em] text-amber-200/85">
                Physics notes
              </summary>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-white/65">
                Rays are integrated backwards through Kerr-Schild separated null geodesics in Mino time, following
                Gralla &amp; Lupsasca (2018). The dark region is the shadow — the shadow boundary traces bent light, not a
                physical surface. The shadow appears larger than the horizon because light that would otherwise hit the
                hole is bent away; the horizon radius is {(horizon(spin) * rgAu).toFixed(2)} AU while the shadow radius is{" "}
                {(axes.horizontal * rgAu).toFixed(2)} AU in Kerr coordinates.
              </p>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-white/65">
                The disk inner edge sits at the innermost stable prograde circular orbit (ISCO = {rIn.toFixed(3)} r_g for a*
                = {spin.toFixed(3)}), where one orbit takes {iscoHours.toFixed(2)} hours as measured from afar. The disk
                temperature follows the Shakura–Sunyaev / Novikov–Thorne profile T(r) ∝ [r⁻³(1 − √(r_in/r))]^¼ and the
                emitted colour is a true Planck spectrum converted through the CIE 1931 colour matching functions. The
                observed colour uses T_obs = g·T_emitted, where g is the combined gravitational-redshift and Doppler-shift
                factor, so the approaching limb is genuinely blue-shifted and the receding limb deeply red. Observed
                brightness scales as g⁴ — the relativistic beaming asymmetry that makes the ring lopsided.
              </p>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-white/65">
                Gravity bends light from the far side of the disk above and below the shadow, and the thin bright circle at
                the edge is the photon ring: light that orbited the hole before escaping. The polar jet is a
                Blandford–Znajek Poynting flux extracted from the black hole's rotation; at a* = {spin.toFixed(3)} the
                horizon angular velocity is Ω_H r_g/c = {(spin / (2 * horizon(spin))).toFixed(3)}, and a magnetically
                arrested disk would carry ≈{lBz.toExponential(1).replace("e+", "×10^")} L☉ of jet power. Gas tracers,
                turbulence and star fields are simulated; light-travel delays are omitted.
              </p>
            </details>
          </footer>
        </>
      )}
    </main>
  );
}
