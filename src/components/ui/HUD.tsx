import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_BODIES, BODIES, BODY_BY_ID, SUN_INFO, type BodyData, type BodyInfo } from "@/data/bodies";
import { getPovEnv } from "@/data/pov";
import { PROBES } from "@/data/probes";
import { clock, resetClockToNow, simDate } from "@/lib/clock";
import { AU_MILLION_KM, helioDistanceAu, type HelioOrbit } from "@/lib/orbit";
import { useStore, type Quality } from "@/store";

/* ---------- helpers ---------- */
const MIN_LOG = Math.log10(1 / 86400); // real time
const MAX_LOG = Math.log10(400); // ~400 days / second
const sliderToScale = (s: number) => Math.pow(10, MIN_LOG + (MAX_LOG - MIN_LOG) * s);
const scaleToSlider = (v: number) => (Math.log10(Math.max(v, 1 / 86400)) - MIN_LOG) / (MAX_LOG - MIN_LOG);

function formatSpeed(ts: number) {
  const sec = ts * 86400;
  if (sec < 1.5) return "Real time";
  if (sec < 90) return `${sec.toFixed(0)} s / s`;
  if (sec < 5400) return `${(sec / 60).toFixed(0)} min / s`;
  if (sec < 86400 * 1.5) return `${(sec / 3600).toFixed(1)} h / s`;
  if (ts < 45) return `${ts.toFixed(1)} days / s`;
  if (ts < 365) return `${(ts / 30.44).toFixed(1)} months / s`;
  return `${(ts / 365.25).toFixed(2)} years / s`;
}

const PRESETS: { label: string; value: number }[] = [
  { label: "Real", value: 1 / 86400 },
  { label: "1 h/s", value: 1 / 24 },
  { label: "1 d/s", value: 1 },
  { label: "1 wk/s", value: 7 },
  { label: "1 mo/s", value: 30.44 },
  { label: "1 yr/s", value: 365.25 },
];

const Icon = {
  play: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
      <path d="M8 5v14l11-7z" />
    </svg>
  ),
  pause: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
      <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
    </svg>
  ),
  close: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" strokeWidth={2} strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
  camera: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8.6h3l1.4-2.1h7.2L17 8.6h3v9.2a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 17.8Z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  ),
};

/* ---------- pieces ---------- */
function ClockReadout() {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = window.setInterval(() => tick((t) => t + 1), 120);
    return () => window.clearInterval(h);
  }, []);
  const d = simDate();
  const date = d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const earthYears = (clock.days / 365.25).toFixed(2);
  return (
    <div className="max-w-[152px] font-mono text-[9px] leading-snug text-white/60 sm:max-w-none sm:text-[11px] sm:leading-relaxed">
      <div className="flex flex-col text-[11px] tabular-nums text-white/90 sm:block sm:text-sm">
        <span>{date}</span> <span className="text-white/50">{time}</span>
      </div>
      <div className="tabular-nums">J2000 + {earthYears} yr</div>
    </div>
  );
}

function Toggle({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label === "ACES" ? `ACES Filmic tone mapping is ${active ? "on" : "off"}` : undefined}
      className={`rounded-full border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] transition sm:px-3 sm:text-[10px] sm:tracking-[0.2em] ${
        active
          ? "border-sky-300/50 bg-sky-400/15 text-sky-100 shadow-[0_0_14px_rgba(80,170,255,0.25)]"
          : "border-white/10 bg-white/[0.03] text-white/45 hover:border-white/30 hover:text-white/80"
      }`}
    >
      {label}
    </button>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/[0.06] py-1.5">
      <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">{k}</span>
      <span className="text-right text-[12px] text-white/85">{v}</span>
    </div>
  );
}

/* ---------- main HUD ---------- */
export function HUD() {
  const focus = useStore((s) => s.focus);
  const setFocus = useStore((s) => s.setFocus);
  const timeScale = useStore((s) => s.timeScale);
  const setTimeScale = useStore((s) => s.setTimeScale);
  const paused = useStore((s) => s.paused);
  const setPaused = useStore((s) => s.setPaused);
  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const showAsteroids = useStore((s) => s.showAsteroids);
  const showEffects = useStore((s) => s.showEffects);
  const showFlare = useStore((s) => s.showFlare);
  const toggle = useStore((s) => s.toggle);
  const aces = useStore((s) => s.aces);
  const toggleAces = useStore((s) => s.toggleAces);
  const enterPov = useStore((s) => s.enterPov);
  const planetScale = useStore((s) => s.planetScale);
  const setPlanetScale = useStore((s) => s.setPlanetScale);
  const trueScale = useStore((s) => s.trueScale);
  const toggleTrueScale = useStore((s) => s.toggleTrueScale);
  const quality = useStore((s) => s.quality);
  const setQuality = useStore((s) => s.setQuality);
  const tour = useStore((s) => s.tour);
  const setTour = useStore((s) => s.setTour);
  const panelOpen = useStore((s) => s.panelOpen);
  const setPanelOpen = useStore((s) => s.setPanelOpen);
  const [menuOpen, setMenuOpen] = useState(true);
  const infoScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (infoScrollRef.current) infoScrollRef.current.scrollTop = 0;
  }, [focus]);

  const focused = useMemo(() => {
    if (!focus) return null;
    if (focus === "sun") return { name: "Sun", color: "#ffb347", info: SUN_INFO as BodyInfo, kind: "star" };
    const b = BODY_BY_ID.get(focus);
    return b ? { name: b.name, color: b.color, info: b.info, kind: b.kind } : null;
  }, [focus]);

  const probe = useMemo(() => (focus ? PROBES.find((p) => p.id === focus) ?? null : null), [focus]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        setPaused(!useStore.getState().paused);
      }
      if (e.key === "o") toggle("showOrbits");
      if (e.key === "l") toggle("showLabels");
      if (e.key === "h") setMenuOpen((m) => !m);
      if (e.key === "t" || e.key === "T") {
        const st = useStore.getState();
        if (st.viewMode === "orbit") st.toggleTrueScale();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPaused, toggle]);

  const planets = BODIES.filter((b) => b.kind === "planet");
  const dwarfs = BODIES.filter((b) => b.kind === "dwarf");
  const povBody = focus && focus !== "sun" ? getPovEnv(focus) : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none text-white">
      {/* ---------- Title ---------- */}
      <header className="hud-legible pointer-events-none absolute left-3 top-4 flex flex-col gap-2 sm:left-6 sm:top-6 sm:gap-3">
        <div>
          <h1 className="font-display text-[32px] font-extralight leading-none tracking-[0.38em] sm:text-[42px] sm:tracking-[0.45em]">SOL</h1>
          <p className="mt-2 hidden font-mono text-[10px] uppercase tracking-[0.35em] text-white/45 sm:block">
            Interactive Solar System · 4K · Real-time orbits
          </p>
        </div>
        <ClockReadout />
      </header>

      {/* ---------- Top-right: display toggles ---------- */}
      <div className="pointer-events-auto absolute right-3 top-4 flex w-[212px] flex-col items-end gap-2 sm:right-6 sm:top-6 sm:w-auto sm:gap-3">
        <div className="flex flex-wrap justify-end gap-2">
          <Toggle label="Orbits" active={showOrbits} onClick={() => toggle("showOrbits")} />
          <Toggle label="Labels" active={showLabels} onClick={() => toggle("showLabels")} />
          <Toggle label="Belts" active={showAsteroids} onClick={() => toggle("showAsteroids")} />
          <Toggle label="FX" active={showEffects} onClick={() => toggle("showEffects")} />
          <Toggle label="Flare" active={showFlare} onClick={() => toggle("showFlare")} />
          <Toggle label="ACES" active={aces} onClick={() => toggleAces()} />
        </div>
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 backdrop-blur-md">
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-white/40 sm:inline">Quality</span>
          {(["balanced", "high", "ultra"] as Quality[]).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setQuality(q)}
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] transition ${
                quality === q ? "bg-white/15 text-white" : "text-white/40 hover:text-white/80"
              }`}
            >
              {q}
            </button>
          ))}
        </div>
        <div className={`flex items-center gap-2.5 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 backdrop-blur-md ${trueScale ? "opacity-60" : ""}`}>
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/40 sm:text-[10px] sm:tracking-[0.2em]"><span className="sm:hidden">Size</span><span className="hidden sm:inline">Planet size</span></span>
          {([0.25, 0.5, 1] as const).map((v) => (
            <button
              key={v}
              type="button"
              disabled={trueScale}
              onClick={() => setPlanetScale(v)}
              title={`Set planet size to ${v}×`}
              className={`hidden rounded-full px-1.5 py-0.5 font-mono text-[9px] tracking-normal transition disabled:cursor-not-allowed sm:inline-block ${
                !trueScale && Math.abs(planetScale - v) < 0.01 ? "bg-white/15 text-white" : "text-white/40 hover:text-white/80"
              }`}
            >
              {v}×
            </button>
          ))}
          <input
            type="range"
            min={0.25}
            max={6}
            step={0.05}
            disabled={trueScale}
            value={trueScale ? 1 : planetScale}
            onChange={(e) => setPlanetScale(parseFloat(e.target.value))}
            className={`slider w-20 ${trueScale ? "cursor-not-allowed" : ""}`}
            title="Planet size (0.25× to 6×)"
          />
          <span className="w-9 text-right font-mono text-[10px] tabular-nums text-white/70">
            {trueScale ? "1.00×" : `${Number(planetScale.toFixed(2))}×`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleTrueScale()}
            title={trueScale ? "Return to the compressed sightseeing scale" : "Scale every orbit distance and every body radius 1:1 (press T)"}
            className={`rounded-full border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] transition sm:px-3 sm:text-[10px] sm:tracking-[0.2em] ${
              trueScale
                ? "border-sky-300/50 bg-sky-400/15 text-sky-100 shadow-[0_0_14px_rgba(80,170,255,0.25)]"
                : "border-white/10 bg-black/40 text-white/55 backdrop-blur-md hover:border-white/30 hover:text-white/90"
            }`}
          >
            True to scale
          </button>
          {trueScale ? (
            <span className="rounded-full border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.16em] text-sky-200/70 backdrop-blur-md">
              1:1 sizes &amp; orbits
            </span>
          ) : null}
        </div>
      </div>

      {/* ---------- Left: body navigator ---------- */}
      <nav
        className={`pointer-events-auto absolute bottom-[146px] left-3 top-[212px] flex flex-col justify-center transition-all duration-500 sm:left-6 lg:top-[134px] ${menuOpen ? "opacity-100" : "-translate-x-6 opacity-0 pointer-events-none"}`}
      >
        <div className="flex max-h-full w-fit flex-col rounded-2xl border border-white/10 bg-black/40 p-2 backdrop-blur-md">
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
            <NavButton id="sun" name="Sun" color="#ffb347" active={focus === "sun"} onClick={() => setFocus("sun")} />
            <div className="my-1 h-px shrink-0 bg-white/10" />
            {planets.map((b) => (
              <NavButton key={b.id} id={b.id} name={b.name} color={b.color} active={focus === b.id} onClick={() => setFocus(b.id)} />
            ))}
            <div className="my-1 h-px shrink-0 bg-white/10" />
            {dwarfs.map((b) => (
              <NavButton key={b.id} id={b.id} name={b.name} color={b.color} active={focus === b.id} onClick={() => setFocus(b.id)} small />
            ))}
            <div className="my-1 h-px shrink-0 bg-white/10" />
            <div className="shrink-0 px-3 pb-1 pt-1 font-mono text-[9px] uppercase tracking-[0.25em] text-white/30">Probes</div>
            {PROBES.map((p) => (
              <NavButton
                key={p.id}
                id={p.id}
                name={p.shortName}
                color={p.accent}
                active={focus === p.id}
                onClick={() => setFocus(p.id)}
                small
              />
            ))}
          </div>
          <div className="my-1 h-px shrink-0 bg-white/10" />
          <button
            type="button"
            onClick={() => setFocus(null)}
            className={`shrink-0 rounded-lg px-3 py-1 text-left font-mono text-[10px] uppercase tracking-[0.2em] transition ${
              focus === null ? "bg-white/10 text-white" : "text-white/45 hover:bg-white/5 hover:text-white"
            }`}
          >
            ◎ Overview
          </button>
        </div>
      </nav>

      {/* ---------- Bottom: time controls ---------- */}
      <div className="pointer-events-auto absolute bottom-6 left-1/2 flex w-[min(720px,calc(100vw-48px))] -translate-x-1/2 flex-col gap-2 rounded-2xl border border-white/10 bg-black/45 px-5 py-3 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:bg-white/15"
            title="Play / Pause (Space)"
          >
            {paused ? Icon.play : Icon.pause}
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-baseline justify-between">
              <span className="whitespace-nowrap font-mono text-[8px] uppercase tracking-[0.12em] text-white/40 sm:text-[10px] sm:tracking-[0.25em]">Time flow</span>
              <span className={`whitespace-nowrap font-mono text-[9px] tabular-nums sm:text-[11px] ${paused ? "text-amber-300" : "text-sky-200"}`}>
                {paused ? "Paused" : formatSpeed(timeScale)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.001}
              value={scaleToSlider(timeScale)}
              onChange={(e) => setTimeScale(sliderToScale(parseFloat(e.target.value)))}
              className="slider w-full"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              resetClockToNow();
            }}
            className="shrink-0 rounded-full border border-white/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/60 transition hover:border-white/40 hover:text-white"
            title="Jump to the current real date"
          >
            Now
          </button>
          <button
            type="button"
            onClick={() => setTour(!tour)}
            className={`shrink-0 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] transition ${
              tour
                ? "border-amber-300/50 bg-amber-400/15 text-amber-100"
                : "border-white/10 text-white/60 hover:border-white/40 hover:text-white"
            }`}
          >
            {tour ? "Stop tour" : "Tour"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => {
            const active = Math.abs(Math.log10(timeScale) - Math.log10(p.value)) < 0.02;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => setTimeScale(p.value)}
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] tracking-wider transition ${
                  active ? "bg-sky-400/20 text-sky-100" : "text-white/40 hover:bg-white/5 hover:text-white/80"
                }`}
              >
                {p.label}
              </button>
            );
          })}
          <span className="ml-auto hidden font-mono text-[10px] text-white/30 md:inline">
            Drag · orbit &nbsp; Scroll · zoom &nbsp; Right-drag · pan &nbsp; Click · focus &nbsp; Esc · overview &nbsp; H · hide menu
          </span>
        </div>
      </div>

      {/* ---------- Right: info panel (worlds) ---------- */}
      {focused && !probe && (
        <aside
          className={`pointer-events-auto absolute bottom-[146px] right-3 top-auto flex w-[min(340px,calc(100vw-24px))] flex-col transition-all duration-500 lg:top-[178px] ${
            panelOpen ? "translate-x-0 opacity-100" : "translate-x-[110%] opacity-0"
          }`}
        >
          <div ref={infoScrollRef} className="max-h-[44vh] overflow-y-auto rounded-2xl border border-white/10 bg-black/55 p-4 backdrop-blur-xl sm:p-5 lg:max-h-full">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/40">{focused.info.type}</div>
                <h2 className="font-display mt-1 text-3xl font-light tracking-[0.15em]" style={{ color: focused.color }}>
                  {focused.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="rounded-full border border-white/10 p-1.5 text-white/60 transition hover:border-white/40 hover:text-white"
                title="Close panel"
              >
                {Icon.close}
              </button>
            </div>
            <p className="text-[13px] leading-relaxed text-white/75">{focused.info.description}</p>

            {povBody && (
              <button
                type="button"
                onClick={() => enterPov(focus!)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-sky-300/30 bg-sky-400/10 py-2.5 font-mono text-[10px] uppercase tracking-[0.25em] text-sky-100 transition hover:bg-sky-400/20"
              >
                {Icon.camera}
                {povBody.kind === "cloud" ? "Drift over the cloud tops" : `Stand on ${focused.name}`}
              </button>
            )}

            <div className="mt-4">
              <Row k="Radius" v={`${focused.info.radiusKm.toLocaleString()} km`} />
              <Row k="Mass" v={focused.info.mass} />
              <Row k={focused.kind === "dwarf" ? "Avg orbit" : "Distance"} v={focused.info.distance} />
              <LiveDistanceRow data={focus ? BODY_BY_ID.get(focus) ?? null : null} />
              <Row k="Orbit" v={focused.info.year} />
              <Row k="Rotation" v={focused.info.day} />
              <Row k="Temperature" v={focused.info.temp} />
              <Row k="Gravity" v={focused.info.gravity} />
              <Row k={focused.kind === "star" ? "System" : "Satellites"} v={focused.info.moons} />
            </div>
            <ul className="mt-4 space-y-1.5">
              {focused.info.facts.map((f) => (
                <li key={f} className="flex gap-2 text-[12px] leading-snug text-white/65">
                  <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: focused.color }} />
                  {f}
                </li>
              ))}
            </ul>
            {focused.info.textureNote && (
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.2em] text-white/30">{focused.info.textureNote}</p>
            )}
            {focus !== "sun" && (BODY_BY_ID.get(focus!)?.moons?.length ?? 0) > 0 && (
              <div className="mt-4">
                <div className="mb-1.5 flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">
                  <span>Visit moons</span>
                  {parseInt(focused.info.moons, 10) > BODY_BY_ID.get(focus!)!.moons!.length ? (
                    <span className="tracking-normal text-white/28 normal-case">
                      {BODY_BY_ID.get(focus!)!.moons!.length} of {focused.info.moons.replace(" confirmed", "")} in 3D
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {BODY_BY_ID.get(focus!)!.moons!.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setFocus(m.id)}
                      className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-white/70 transition hover:border-white/40 hover:text-white"
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {focused.kind === "moon" && (
              <button
                type="button"
                onClick={() => {
                  const parent = ALL_BODIES.find((b) => b.moons?.some((m) => m.id === focus));
                  if (parent) setFocus(parent.id);
                }}
                className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-sky-200/70 transition hover:text-sky-100"
              >
                ← Back to parent planet
              </button>
            )}
            <button
              type="button"
              onClick={() => setFocus(null)}
              className="mt-5 w-full rounded-xl border border-white/10 py-2 font-mono text-[10px] uppercase tracking-[0.25em] text-white/60 transition hover:border-white/40 hover:text-white"
            >
              Exit focus · Esc
            </button>
          </div>
        </aside>
      )}
      {focused && !probe && !panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-black/50 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/70 backdrop-blur-md transition hover:text-white lg:right-6"
        >
          ◂ {focused.name}
        </button>
      )}

      {/* ---------- Right: info panel (spacecraft) ---------- */}
      {probe && (
        <aside
          className={`pointer-events-auto absolute bottom-[146px] right-3 top-auto flex w-[min(340px,calc(100vw-24px))] flex-col transition-all duration-500 lg:top-[178px] ${
            panelOpen ? "translate-x-0 opacity-100" : "translate-x-[110%] opacity-0"
          }`}
        >
          <div ref={infoScrollRef} className="max-h-[44vh] overflow-y-auto rounded-2xl border border-white/10 bg-black/55 p-4 backdrop-blur-xl sm:p-5 lg:max-h-full">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/40">
                  Spacecraft · {probe.agency}
                </div>
                <h2 className="font-display mt-1 text-3xl font-light tracking-[0.15em]" style={{ color: probe.accent }}>
                  {probe.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="rounded-full border border-white/10 p-1.5 text-white/60 transition hover:border-white/40 hover:text-white"
                title="Close panel"
              >
                {Icon.close}
              </button>
            </div>
            <p className="text-[13px] leading-relaxed text-white/75">{probe.tagline}</p>
            <p className="mt-2 text-[12px] leading-relaxed text-white/55">{probe.intro}</p>
            <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-white/40">{probe.status}</p>

            <div className="mt-4">
              <Row k="Launched" v={probe.launched} />
              {probe.specs.map((s) => (
                <Row key={s.label} k={s.label} v={s.value} />
              ))}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">Mission log</div>
              <ul className="space-y-1.5">
                {probe.timeline.map((t) => (
                  <li key={t.date} className="flex gap-2 text-[12px] leading-snug text-white/65">
                    <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: probe.accent }} />
                    <span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-white/45">{t.date}</span> · {t.text}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">Systems & instruments</div>
              <ol className="space-y-2.5">
                {probe.parts.map((p, i) => (
                  <li key={p.id} className="text-[12px] leading-snug text-white/65">
                    <span className="font-mono text-[10px] text-white/40">{i + 1}.</span>{" "}
                    <span className="text-white/85">{p.label}</span> — {p.highlight}
                    <span className="block pl-4 text-white/50">{p.detail}</span>
                  </li>
                ))}
              </ol>
            </div>

            <p className="mt-4 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-white/30">{probe.materialNote}</p>
            <p className="mt-2 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-white/25">
              Display scale: follows Planet size ({trueScale ? "miniature marker in True to scale — real span 2.7–20 m" : `${Number(planetScale.toFixed(2))}×`}). Orbital positions follow JPL Horizons.
            </p>
            <p className="mt-2 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-white/25">{probe.imageNote}</p>

            <button
              type="button"
              onClick={() => setFocus(null)}
              className="mt-5 w-full rounded-xl border border-white/10 py-2 font-mono text-[10px] uppercase tracking-[0.25em] text-white/60 transition hover:border-white/40 hover:text-white"
            >
              Exit focus · Esc
            </button>
          </div>
        </aside>
      )}
      {probe && !panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-black/50 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/70 backdrop-blur-md transition hover:text-white lg:right-6"
        >
          ◂ {probe.shortName}
        </button>
      )}

      {/* ---------- credits ---------- */}
      <div className="absolute bottom-6 right-6 hidden text-right font-mono text-[9px] uppercase leading-relaxed tracking-[0.2em] text-white/25 lg:block">
        Textures · NASA / Solar System Scope
        <br />
        Ephemeris · J2000 Keplerian elements
      </div>

    </div>
  );
}

function NavButton({
  id,
  name,
  color,
  active,
  onClick,
  small,
}: {
  id: string;
  name: string;
  color: string;
  active: boolean;
  onClick: () => void;
  small?: boolean;
}) {
  const hovered = useStore((s) => s.hovered);
  const setHovered = useStore((s) => s.setHovered);
  const setFocus = useStore((s) => s.setFocus);
  const hot = active || hovered === id;
  return (
    <div
      onMouseEnter={() => setHovered(id)}
      onMouseLeave={() => setHovered(null)}
      className={`group flex w-[148px] items-center rounded-lg px-2 py-1 text-left transition sm:w-[176px] sm:px-2.5 ${
        active ? "bg-white/10" : "hover:bg-white/5"
      }`}
    >
      <button
        type="button"
        onClick={onClick}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full transition"
          style={{
            background: color,
            boxShadow: hot ? `0 0 10px 2px ${color}88` : "none",
            transform: hot ? "scale(1.4)" : "scale(1)",
          }}
        />
        <span
          className={`font-mono uppercase tracking-[0.2em] transition ${small ? "text-[9px]" : "text-[11px]"} ${
            hot ? "text-white" : "text-white/55"
          }`}
        >
          {name}
        </span>
      </button>
      <button
        type="button"
        title={`All details for ${name}`}
        aria-label={`Info about ${name}`}
        onClick={(e) => {
          e.stopPropagation();
          setFocus(id);
        }}
        className={`ml-1 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border font-mono text-[10px] italic leading-none transition ${
          hot ? "border-white/40 text-white/85" : "border-white/15 text-white/35 hover:border-white/40 hover:text-white"
        }`}
      >
        i
      </button>
    </div>
  );
}

/** Live heliocentric distance from the simulation clock (updates once per second). */
function LiveDistanceRow({ data }: { data: BodyData | null }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!data || data.orbit.kind !== "helio") return;
    const h = window.setInterval(() => tick((t) => t + 1), 1000);
    return () => window.clearInterval(h);
  }, [data]);
  if (!data || data.orbit.kind !== "helio") return null;
  const dAu = helioDistanceAu(data.orbit as HelioOrbit, clock.days);
  const mkm = dAu * AU_MILLION_KM;
  const kmTxt = mkm >= 1000 ? `${Number((mkm / 1000).toFixed(2))}B km` : `${Number(mkm.toFixed(1))}M km`;
  return <Row k="Now from Sun" v={`${dAu.toFixed(2)} AU · ${kmTxt}`} />;
}

