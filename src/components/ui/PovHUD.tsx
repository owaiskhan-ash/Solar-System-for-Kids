import { useEffect, useState } from "react";
import { BODIES, BODY_BY_ID } from "@/data/bodies";
import { getPovEnv } from "@/data/pov";
import {
  clampPovLook,
  formatSolarTime,
  headingToCompass,
  PARENT_BY_MOON_ID,
  povLook,
  povTelemetry,
  resetPovLook,
  yawToHeading,
} from "@/lib/pov";
import { useStore } from "@/store";
import { Vector3 } from "three";
import { HALLEY_PRESETS, halleyHelioPosition } from "@/data/halley";
import { clock, resetClockToNow } from "@/lib/clock";
import { ensurePovSite, observerWorldPos, worldDirToStage } from "@/lib/pov";

const _hObs = new Vector3();
const _hPos = new Vector3();
const _hDirW = new Vector3();
const _hDirS = new Vector3();

function aimAtHalley(observerId: string) {
  const site = ensurePovSite(observerId);
  if (!site) return;
  const days = clock.days;
  observerWorldPos(observerId, site, days, _hObs);
  halleyHelioPosition(days, _hPos, true);
  _hDirW.copy(_hPos).sub(_hObs).normalize();
  worldDirToStage(_hDirW, observerId, site, days, _hDirS);
  povLook.targetYaw = Math.atan2(-_hDirS.x, -_hDirS.z);
  povLook.targetPitch = Math.max(-0.25, Math.min(1.42, Math.asin(Math.max(-1, Math.min(1, _hDirS.y)))));
  clampPovLook();
}

const PLANET_OPTS = BODIES.filter((b) => b.kind === "planet" && getPovEnv(b.id));
const DWARF_OPTS = BODIES.filter((b) => b.kind === "dwarf" && getPovEnv(b.id));
const MOON_OPTS = BODIES.flatMap((b) => (b.moons ?? []).filter((m) => getPovEnv(m.id)));

const POV_SPEEDS: { label: string; value: number }[] = [
  { label: "Real", value: 1 / 86400 },
  { label: "1m/s", value: 1 / 1440 },
  { label: "1h/s", value: 1 / 24 },
  { label: "1d/s", value: 1 },
];

/* ---------- inline icons (original HUD stroke style) ---------- */
const ArrowLeft = (
  <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);
const ChevronDown = (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 stroke-current" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="m6 9.5 6 6 6-6" />
  </svg>
);
const RotateIcon = (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 stroke-current" fill="none" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d="M19.4 12a7.4 7.4 0 1 1-2.2-5.3" />
    <path d="M19.6 4.6v4.2h-4.2" />
  </svg>
);
const PlaySvg = (
  <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current">
    <path d="M8 5v14l11-7z" />
  </svg>
);
const PauseSvg = (
  <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current">
    <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
  </svg>
);

function skyState(elevation: number): string {
  if (elevation > 0) return "Sunlit";
  if (elevation > -6) return "Civil twilight";
  if (elevation > -12) return "Twilight";
  return "Night side";
}

function CompassRibbon({ heading, compact }: { heading: number; compact?: boolean }) {
  const marks: { deg: number; diff: number; label: string; cardinal: boolean }[] = [];
  for (let deg = 0; deg < 360; deg += 15) {
    const diff = (((deg - heading + 540) % 360) + 360) % 360 - 180;
    if (Math.abs(diff) <= (compact ? 58 : 78)) {
      const cardinal = deg % 90 === 0;
      const label = cardinal ? ["N", "E", "S", "W"][deg / 90] : deg % 45 === 0 ? "·" : "";
      if (label) marks.push({ deg, diff, label, cardinal });
    }
  }
  const pxPerDeg = compact ? 0.72 : 1.72;
  return (
    <div className="relative overflow-hidden" style={{ width: compact ? 84 : 300, height: compact ? 16 : 22 }} aria-hidden="true">
      {marks.map((m) => (
        <span
          key={m.deg}
          className="compass-tick"
          data-cardinal={m.cardinal}
          style={{
            left: `calc(50% + ${m.diff * pxPerDeg}px)`,
            opacity: Math.max(0.15, 1 - Math.abs(m.diff) / 92),
          }}
        >
          {m.label}
        </span>
      ))}
      <span className="absolute left-1/2 top-0 h-1.5 w-px -translate-x-1/2 bg-sky-300" />
    </div>
  );
}

function StatRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/[0.06] py-1.5">
      <span className="font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/40">{k}</span>
      <span className="text-right text-[0.75rem] text-white/85">{v}</span>
    </div>
  );
}

/** First-person surface overlay, styled to match the original HUD. */
export function PovHUD() {
  const povBody = useStore((s) => s.povBody);
  const exitPov = useStore((s) => s.exitPov);
  const enterPov = useStore((s) => s.enterPov);
  const aces = useStore((s) => s.aces);
  const toggleAces = useStore((s) => s.toggleAces);
  const paused = useStore((s) => s.paused);
  const setPaused = useStore((s) => s.setPaused);
  const timeScale = useStore((s) => s.timeScale);
  const setTimeScale = useStore((s) => s.setTimeScale);
  const [, setTick] = useState(0);

  useEffect(() => {
    const h = window.setInterval(() => setTick((t) => t + 1), 110);
    return () => window.clearInterval(h);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      if (e.key === "r" || e.key === "R") {
        if (povBody) resetPovLook(povBody);
      } else if (e.code === "Space") {
        e.preventDefault();
        setPaused(!useStore.getState().paused);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [povBody, setPaused]);

  if (!povBody) return null;
  const body = BODY_BY_ID.get(povBody);
  const env = getPovEnv(povBody);
  if (!body || !env) return null;

  const parent = PARENT_BY_MOON_ID.get(povBody);
  const heading = yawToHeading(povLook.yaw);
  const compass = headingToCompass(heading);
  const elev = povTelemetry.sunElevation;
  const localTime = formatSolarTime(povTelemetry.localHours);
  const sky = skyState(elev);
  const fov = Math.round(povLook.fov);
  const isCloud = env.kind === "cloud";

  const bumpFov = (delta: number) => {
    povLook.targetFov += delta;
    clampPovLook();
  };

  return (
    <div className="mobile-pov pointer-events-none fixed inset-0 z-20 select-none text-white">
      <div className="pov-scrim-top pointer-events-none absolute inset-x-0 top-0 h-[30vh]" />
      <div className="pov-scrim-bottom pointer-events-none absolute inset-x-0 bottom-0 h-[38vh]" />

      {/* ---------- top-left: back + world switcher ---------- */}
      <div className="pointer-events-auto absolute left-3 top-4 flex max-w-[calc(100vw-96px)] flex-wrap items-center gap-2 sm:left-6 sm:top-6 sm:max-w-none">
        <button
          type="button"
          onClick={() => exitPov()}
          className="flex items-center gap-2 rounded-none border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/70 backdrop-blur-md transition hover:border-white/30 hover:text-white"
          title="Back to orbit (Esc)"
        >
          {ArrowLeft}
          <span className="sm:hidden">Orbit</span>
          <span className="hidden sm:inline">Back to orbit</span>
          <span className="hidden rounded-none border border-white/15 px-1 py-px text-[0.5rem] text-white/40 lg:inline">Esc</span>
        </button>
        <div className="relative flex items-center gap-2 rounded-none border border-white/10 bg-black/40 py-1.5 pl-3 pr-2 backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: body.color }} />
          <select
            aria-label="Switch POV world"
            value={povBody}
            onChange={(e) => enterPov(e.target.value)}
            className="appearance-none bg-transparent pr-1 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/80 outline-none"
          >
            <optgroup label="Planets" className="bg-black text-white/60">
              {PLANET_OPTS.map((w) => (
                <option key={w.id} value={w.id} className="bg-black text-white">
                  {w.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Dwarf planets" className="bg-black text-white/60">
              {DWARF_OPTS.map((w) => (
                <option key={w.id} value={w.id} className="bg-black text-white">
                  {w.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Moons" className="bg-black text-white/60">
              {MOON_OPTS.map((w) => (
                <option key={w.id} value={w.id} className="bg-black text-white">
                  {w.name}
                </option>
              ))}
            </optgroup>
          </select>
          <span className="pointer-events-none text-white/45">{ChevronDown}</span>
        </div>
      </div>

      {/* ---------- top-right: ACES + compass ---------- */}
      <div className="pointer-events-auto absolute right-3 top-4 flex flex-col items-end gap-2 sm:right-6 sm:top-6 sm:gap-3">
        <button
          type="button"
          onClick={() => toggleAces()}
          title={`ACES Filmic tone mapping is ${aces ? "on" : "off"}`}
          className={`rounded-none border px-3 py-1 font-mono text-[0.625rem] uppercase tracking-[0.2em] transition ${
            aces
              ? "border-sky-300/50 bg-sky-400/15 text-sky-100 shadow-[0_0_14px_rgba(80,170,255,0.25)]"
              : "border-white/10 bg-white/[0.03] text-white/45 hover:border-white/30 hover:text-white/80"
          }`}
        >
          ACES
        </button>
        <div className="hidden flex-col items-center gap-1 rounded-none border border-white/10 bg-black/40 px-4 py-2 backdrop-blur-md lg:flex">
          <CompassRibbon heading={heading} />
          <div className="font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/55">
            {compass} · {Math.round(heading).toString().padStart(3, "0")}°
          </div>
        </div>
      </div>

      {/* ---------- bottom-left: title block ---------- */}
      <div
        className="pointer-events-none absolute bottom-6 left-6 hidden max-w-[420px] lg:block"
        style={{ textShadow: "0 2px 18px rgba(0,0,0,0.85), 0 1px 3px rgba(0,0,0,0.9)" }}
      >
        <div className="font-mono text-[0.625rem] uppercase tracking-[0.3em] text-white/70">
          {isCloud ? "Cloud-top POV" : "Surface POV"} · {parent ? `${parent.name} system` : body.name}
        </div>
        <h1 className="font-display mt-2 text-[3.25rem] font-light leading-none tracking-[0.08em]" style={{ color: body.color }}>
          {body.name}
        </h1>
        <div className="font-display mt-1 text-xl italic text-white/90">{env.label}</div>
        <p className="mt-3 text-[0.75rem] leading-relaxed text-white/75">{env.note}</p>
      </div>

      {/* ---------- bottom-right: telemetry ---------- */}
      <aside className="hud-panel pointer-events-auto absolute bottom-6 right-6 hidden w-[280px] rounded-none border border-white/10 bg-black/55 p-5 backdrop-blur-xl lg:block">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono text-[0.625rem] uppercase tracking-[0.3em] text-white/40">In-situ telemetry</span>
          <button
            type="button"
            onClick={() => resetPovLook(povBody)}
            title="Reset camera angle (R)"
            className="rounded-none border border-white/10 p-1 text-white/45 transition hover:border-white/30 hover:text-white"
          >
            {RotateIcon}
          </button>
        </div>
        <StatRow k="Sun elevation" v={elev >= 0 ? `${elev.toFixed(1)}°` : `${Math.abs(elev).toFixed(1)}° below`} />
        <StatRow k="Local solar time" v={localTime} />
        <StatRow k="Heading" v={`${compass} · ${Math.round(heading).toString().padStart(3, "0")}°`} />
        <StatRow k="Sky" v={sky} />
        <div className="mt-3 flex items-center gap-1.5 border-t border-white/[0.06] pt-3">
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            title={paused ? "Resume time (Space)" : "Pause time (Space)"}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-none border border-white/15 bg-white/5 text-white transition hover:bg-white/15"
          >
            {paused ? PlaySvg : PauseSvg}
          </button>
          {POV_SPEEDS.map((s) => {
            const active = !paused && Math.abs(Math.log10(timeScale) - Math.log10(s.value)) < 0.05;
            return (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setTimeScale(s.value);
                  setPaused(false);
                }}
                className={`rounded-none px-1.5 py-0.5 font-mono text-[0.5625rem] tracking-wider transition ${
                  active ? "bg-sky-400/20 text-sky-100" : "text-white/40 hover:bg-white/5 hover:text-white/80"
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        <div className="mt-2.5 border-t border-white/[0.06] pt-2.5">
          <div className="mb-1.5 font-mono text-[0.5rem] uppercase tracking-[0.22em] text-sky-200/60">1P/Halley sky</div>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => {
                clock.days = HALLEY_PRESETS[0].days;
                aimAtHalley(povBody);
              }}
              className="rounded-none border border-sky-300/30 bg-sky-400/10 py-1 font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-sky-100 transition hover:bg-sky-400/20"
            >
              1986
            </button>
            <button
              type="button"
              onClick={() => {
                clock.days = HALLEY_PRESETS[2].days;
                aimAtHalley(povBody);
              }}
              className="rounded-none border border-sky-300/30 bg-sky-400/10 py-1 font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-sky-100 transition hover:bg-sky-400/20"
            >
              2061
            </button>
            <button
              type="button"
              onClick={() => resetClockToNow()}
              className="rounded-none border border-white/15 bg-white/5 py-1 font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-white/70 transition hover:bg-white/15"
            >
              Now
            </button>
          </div>
          <button
            type="button"
            onClick={() => aimAtHalley(povBody)}
            className="mt-1.5 w-full rounded-none border border-sky-300/25 bg-sky-400/10 py-1 font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-sky-100 transition hover:bg-sky-400/20"
          >
            Look at Halley
          </button>
        </div>
      </aside>

      {/* ---------- bottom-center: FOV + hints ---------- */}
      <div className="pointer-events-auto absolute bottom-6 left-1/2 hidden -translate-x-1/2 items-center gap-2 rounded-none border border-white/10 bg-black/45 px-3 py-1.5 backdrop-blur-md lg:flex">
        <button
          type="button"
          aria-label="Zoom out (wider field of view)"
          onClick={() => bumpFov(4)}
          className="grid h-6 w-6 place-items-center rounded-none text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          −
        </button>
        <span className="w-10 text-center font-mono text-[0.625rem] tabular-nums text-white/75">{fov}°</span>
        <button
          type="button"
          aria-label="Zoom in (narrower field of view)"
          onClick={() => bumpFov(-4)}
          className="grid h-6 w-6 place-items-center rounded-none text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          +
        </button>
        <span className="mx-1 h-4 w-px bg-white/10" />
        <span className="font-mono text-[0.5625rem] uppercase tracking-[0.15em] text-white/35">Drag to look · arrows pan · R reset</span>
      </div>

      {/* ---------- mobile bottom sheet ---------- */}
      <div className="pointer-events-auto absolute bottom-4 left-4 right-4 lg:hidden">
        <div className="hud-panel rounded-none border border-white/10 bg-black/55 p-4 backdrop-blur-xl">
          <div className="font-mono text-[0.5625rem] uppercase tracking-[0.25em] text-white/40">
            {isCloud ? "Cloud-top POV" : "Surface POV"} · {parent ? `${parent.name} system` : body.name}
          </div>
          <div className="mt-1 flex items-end justify-between gap-3">
            <div>
              <div className="font-display text-3xl font-light tracking-[0.08em]" style={{ color: body.color }}>
                {body.name}
              </div>
              <div className="font-display text-base italic text-white/75">{env.label}</div>
            </div>
            <div className="flex items-center gap-1 rounded-none border border-white/10 bg-black/40 px-1.5 py-1">
              <button type="button" aria-label="Zoom out" onClick={() => bumpFov(4)} className="grid h-7 w-7 place-items-center rounded-none text-white/65 active:bg-white/10">
                −
              </button>
              <span className="w-9 text-center font-mono text-[0.625rem] tabular-nums text-white/70">{fov}°</span>
              <button type="button" aria-label="Zoom in" onClick={() => bumpFov(-4)} className="grid h-7 w-7 place-items-center rounded-none text-white/65 active:bg-white/10">
                +
              </button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 border-t border-white/[0.06] pt-3">
            <div>
              <div className="font-mono text-[0.5rem] uppercase tracking-[0.2em] text-white/35">Sun</div>
              <div className="mt-1 text-[0.6875rem] text-white/85">{elev >= 0 ? `${elev.toFixed(0)}° up` : `${Math.abs(elev).toFixed(0)}° down`}</div>
            </div>
            <div>
              <div className="font-mono text-[0.5rem] uppercase tracking-[0.2em] text-white/35">Local time</div>
              <div className="mt-1 text-[0.6875rem] text-white/85">{localTime}</div>
            </div>
            <div>
              <div className="font-mono text-[0.5rem] uppercase tracking-[0.2em] text-white/35">Sky</div>
              <div className="mt-1 text-[0.6875rem] text-white/85">{sky}</div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1 border-t border-white/[0.06] pt-2.5">
            <button
              type="button"
              onClick={() => { clock.days = HALLEY_PRESETS[0].days; aimAtHalley(povBody); }}
              className="rounded-none border border-sky-300/30 bg-sky-400/10 py-1 font-mono text-[0.5rem] uppercase tracking-[0.1em] text-sky-100 active:bg-sky-400/25"
            >
              1986
            </button>
            <button
              type="button"
              onClick={() => { clock.days = HALLEY_PRESETS[2].days; aimAtHalley(povBody); }}
              className="rounded-none border border-sky-300/30 bg-sky-400/10 py-1 font-mono text-[0.5rem] uppercase tracking-[0.1em] text-sky-100 active:bg-sky-400/25"
            >
              2061
            </button>
            <button
              type="button"
              onClick={() => resetClockToNow()}
              className="rounded-none border border-white/15 bg-white/5 py-1 font-mono text-[0.5rem] uppercase tracking-[0.1em] text-white/75 active:bg-white/20"
            >
              Now
            </button>
            <button
              type="button"
              onClick={() => aimAtHalley(povBody)}
              className="rounded-none border border-sky-300/25 bg-sky-400/10 py-1 font-mono text-[0.5rem] uppercase tracking-[0.1em] text-sky-100 active:bg-sky-400/25"
            >
              Aim
            </button>
          </div>
          <div className="mt-2 text-center font-mono text-[0.5rem] uppercase tracking-[0.15em] text-white/30">
            Drag to look around · Tap Orbit to return
          </div>
        </div>
      </div>
    </div>
  );
}
