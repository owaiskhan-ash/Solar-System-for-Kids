import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BODIES, BODY_BY_ID, SUN_INFO, type BodyData, type BodyInfo } from "@/data/bodies";
import { getPovEnv } from "@/data/pov";
import { clock, resetClockToNow, simDate } from "@/lib/clock";
import { useStore } from "@/store";
import { cn } from "@/utils/cn";
import {
  IconArrowRight,
  IconCamera,
  IconClock,
  IconInfo,
  IconPause,
  IconPlay,
  IconSparkle,
  IconX,
} from "./Icons";

/* ------------------------------------------------------------------ */
/*  Time flow helpers                                                  */
/* ------------------------------------------------------------------ */
const MIN_LOG = Math.log10(1 / 86400); // real time
const MAX_LOG = Math.log10(400); // ~400 days / second
const sliderToScale = (s: number) => Math.pow(10, MIN_LOG + (MAX_LOG - MIN_LOG) * s);
const scaleToSlider = (v: number) =>
  (Math.log10(Math.max(v, 1 / 86400)) - MIN_LOG) / (MAX_LOG - MIN_LOG);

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

const PRESETS: { label: string; value: number; title: string }[] = [
  { label: "Real", value: 1 / 86400, title: "Real-time motion" },
  { label: "1 h/s", value: 1 / 24, title: "One hour per second" },
  { label: "1 d/s", value: 1, title: "One day per second" },
  { label: "1 wk/s", value: 7, title: "One week per second" },
  { label: "1 mo/s", value: 30.44, title: "One month per second" },
  { label: "1 yr/s", value: 365.25, title: "One year per second" },
];

const PLANETS = BODIES.filter((b) => b.kind === "planet");
const DWARFS = BODIES.filter((b) => b.kind === "dwarf");

const SUN_COLOR = "#f3c17c";

/* ------------------------------------------------------------------ */
/*  Clock readout                                                      */
/* ------------------------------------------------------------------ */
function ClockReadout() {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = window.setInterval(() => tick((t) => t + 1), 250);
    return () => window.clearInterval(h);
  }, []);
  const d = simDate();
  const date = d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const earthYears = Math.abs(clock.days / 365.25).toFixed(2);
  const prefix = clock.days >= 0 ? "+" : "−";
  return (
    <div className="flex items-center gap-2.5">
      <IconClock className="h-4 w-4 shrink-0 text-white/35" />
      <div className="leading-tight">
        <div className="whitespace-nowrap text-[11.5px] tabular-nums text-white/80">
          {date} <span className="text-white/45">{time}</span>
        </div>
        <div className="mt-0.5 whitespace-nowrap font-mono text-[9px] tracking-[0.08em] text-white/32">
          J2000 {prefix} {earthYears} yr
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Rail pieces                                                        */
/* ------------------------------------------------------------------ */
function WorldDot({ color, active, small }: { color: string; active: boolean; small?: boolean }) {
  return (
    <span
      className={cn("shrink-0 rounded-full transition-all duration-300", small ? "h-[5px] w-[5px]" : "h-[7px] w-[7px]")}
      style={{
        background: color,
        boxShadow: active ? `0 0 12px 2px ${color}77` : "none",
        opacity: active ? 1 : 0.72,
      }}
    />
  );
}

function RailButton({
  id,
  name,
  color,
  small,
}: {
  id: string;
  name: string;
  color: string;
  small?: boolean;
}) {
  const focus = useStore((s) => s.focus);
  const setFocus = useStore((s) => s.setFocus);
  const hovered = useStore((s) => s.hovered);
  const setHovered = useStore((s) => s.setHovered);
  const active = focus === id;
  const hot = active || hovered === id;
  return (
    <button
      type="button"
      onClick={() => setFocus(id)}
      onMouseEnter={() => setHovered(id)}
      onMouseLeave={() => setHovered(null)}
      aria-current={active ? "true" : undefined}
      className={cn(
        "group flex w-full items-center gap-2.5 rounded-xl px-2.5 text-left transition duration-200",
        small ? "py-[5px]" : "py-[7px]",
        active ? "bg-white/[0.08] text-ivory" : "text-white/55 hover:bg-white/[0.045] hover:text-white/90",
      )}
    >
      <WorldDot color={color} active={hot} small={small} />
      <span className={cn("truncate leading-none", small ? "text-[11px]" : "text-[12.5px]")}>{name}</span>
      {active ? <span className="ml-auto h-[3px] w-[3px] rounded-full bg-ember" /> : null}
    </button>
  );
}

function RailHeading({ children, count }: { children: ReactNode; count?: string }) {
  return (
    <div className="mb-1 mt-3 flex items-center justify-between px-2.5 first:mt-0">
      <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-white/30">{children}</span>
      {count ? <span className="font-mono text-[9px] tabular-nums text-white/22">{count}</span> : null}
    </div>
  );
}

const WORLD_COUNT = 1 + PLANETS.length + DWARFS.length;

function DesktopRail() {
  const focus = useStore((s) => s.focus);
  const setFocus = useStore((s) => s.setFocus);
  return (
    <nav
      aria-label="World index"
      className="glass pointer-events-auto fixed bottom-[8.9rem] left-5 top-[102px] hidden w-[204px] flex-col rounded-[24px] p-3 lg:flex"
    >
      <div className="flex items-center justify-between px-2 pb-2 pt-1">
        <span className="eyebrow text-white/55">World index</span>
        <span className="font-mono text-[9px] tabular-nums text-white/28">{WORLD_COUNT}</span>
      </div>
      <button
        type="button"
        onClick={() => setFocus(null)}
        className={cn(
          "mb-1 flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12px] transition duration-200",
          focus === null ? "bg-white/[0.08] text-ivory" : "text-white/55 hover:bg-white/[0.045] hover:text-white/90",
        )}
      >
        <span className="grid h-[7px] w-[7px] place-items-center">
          <span className="h-[5px] w-[5px] rounded-full border border-current" />
        </span>
        Overview
        {focus === null ? <span className="ml-auto h-[3px] w-[3px] rounded-full bg-ember" /> : null}
      </button>
      <div className="hairline my-1.5" />
      <div className="thin-scroll -mx-1 flex-1 overflow-y-auto px-1 pb-1">
        <RailHeading>Star</RailHeading>
        <RailButton id="sun" name="Sun" color={SUN_COLOR} />
        <RailHeading count={`${PLANETS.length}`}>Planets</RailHeading>
        {PLANETS.map((b) => (
          <RailButton key={b.id} id={b.id} name={b.name} color={b.color} />
        ))}
        <RailHeading count={`${DWARFS.length}`}>Dwarf worlds</RailHeading>
        {DWARFS.map((b) => (
          <RailButton key={b.id} id={b.id} name={b.name} color={b.color} small />
        ))}
      </div>
      <div className="mt-2 border-t border-white/[0.06] px-2 pt-2 font-mono text-[8.5px] leading-relaxed tracking-[0.08em] text-white/25">
        J2000 Keplerian elements
        <br />
        NASA / Solar System Scope imagery
      </div>
    </nav>
  );
}

function MobileWorldStrip() {
  const focus = useStore((s) => s.focus);
  const setFocus = useStore((s) => s.setFocus);
  const items: { id: string | null; name: string; color: string }[] = [
    { id: null, name: "Overview", color: "transparent" },
    { id: "sun", name: "Sun", color: SUN_COLOR },
    ...PLANETS.map((b) => ({ id: b.id, name: b.name, color: b.color })),
    ...DWARFS.map((b) => ({ id: b.id, name: b.name, color: b.color })),
  ];
  return (
    <div className="pointer-events-auto fixed inset-x-0 top-[118px] z-20 lg:hidden">
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-2 pt-1">
        {items.map((it) => {
          const active = focus === it.id;
          return (
            <button
              key={it.id ?? "overview"}
              type="button"
              onClick={() => setFocus(it.id)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] transition",
                active
                  ? "border-white/25 bg-white/12 text-ivory"
                  : "border-white/8 bg-black/35 text-white/50 backdrop-blur-md active:bg-white/10",
              )}
            >
              {it.color !== "transparent" ? <WorldDot color={it.color} active={active} small /> : null}
              {it.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Info dossier                                                       */
/* ------------------------------------------------------------------ */
interface FocusedWorld {
  id: string;
  name: string;
  color: string;
  kind: "star" | "planet" | "dwarf" | "moon";
  info: BodyInfo;
  data: BodyData | null;
  parent: BodyData | null;
}

function statRows(info: BodyInfo): [string, string][] {
  return [
    ["Radius", `${info.radiusKm.toLocaleString()} km`],
    ["Mass", info.mass],
    ["Distance from Sun", info.distance],
    ["Orbital period", info.year],
    ["Day length", info.day],
    ["Temperature", info.temp],
    ["Surface gravity", info.gravity],
    ["Moons", info.moons],
  ];
}

function InfoCard() {
  const focus = useStore((s) => s.focus);
  const setFocus = useStore((s) => s.setFocus);
  const panelOpen = useStore((s) => s.panelOpen);
  const setPanelOpen = useStore((s) => s.setPanelOpen);
  const enterPov = useStore((s) => s.enterPov);

  const focused = useMemo<FocusedWorld | null>(() => {
    if (!focus) return null;
    if (focus === "sun") {
      return { id: "sun", name: "Sun", color: SUN_COLOR, kind: "star", info: SUN_INFO, data: null, parent: null };
    }
    const data = BODY_BY_ID.get(focus);
    if (!data) return null;
    const parent = data.kind === "moon" ? BODIES.find((b) => b.moons?.some((m) => m.id === focus)) ?? null : null;
    return { id: data.id, name: data.name, color: data.color, kind: data.kind, info: data.info, data, parent };
  }, [focus]);

  if (!focused) return null;

  if (!panelOpen) {
    return (
      <button
        type="button"
        onClick={() => setPanelOpen(true)}
        className="glass pointer-events-auto fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 items-center gap-2 rounded-full px-3.5 py-2.5 font-mono text-[9.5px] uppercase tracking-[0.18em] text-white/65 transition hover:text-white lg:flex"
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: focused.color }} />
        {focused.name}
        <IconInfo className="h-3.5 w-3.5 opacity-50" />
      </button>
    );
  }

  const env = getPovEnv(focused.id);
  const canPov = Boolean(env) && focused.kind !== "moon";
  const orderIndex =
    focused.kind === "moon"
      ? BODIES.findIndex((b) => b.moons?.some((m) => m.id === focused.id)) + 1
      : focused.kind === "star"
        ? 0
        : BODIES.findIndex((b) => b.id === focused.id) + 1;
  const stats = statRows(focused.info);
  const moonList = focused.kind === "moon" ? [] : (focused.data?.moons ?? []);
  const povLabel = env?.kind === "cloud" ? "Drift over the cloud tops" : `Stand on ${focused.name}`;
  const povHint =
    env?.kind === "cloud"
      ? "Cloud-top POV · no solid surface"
      : env?.kind === "rock"
        ? "Surface POV · sunlit site"
        : "First-person POV";

  return (
    <aside
      aria-label={`${focused.name} dossier`}
      className={cn(
        "glass pointer-events-auto fixed right-4 z-30 w-[min(366px,calc(100vw-2rem))] overflow-y-auto rounded-[26px] p-5 transition-[opacity,transform] duration-500 sm:right-6",
        "bottom-[8.9rem] max-h-[44dvh] lg:bottom-auto lg:top-[102px] lg:max-h-[calc(100dvh-244px)]",
        "anim-rise [animation-duration:0.4s]",
      )}
    >
      <div key={focused.id} className="anim-fade">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="h-[2px] w-6 shrink-0 rounded-full" style={{ background: focused.color }} />
              <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-white/38">
                {focused.kind === "star"
                  ? "Star"
                  : focused.kind === "moon"
                    ? "Natural satellite"
                    : focused.kind === "dwarf"
                      ? "Dwarf world"
                      : "World"}{" "}
                · {String(Math.max(orderIndex, 0)).padStart(2, "0")}
              </span>
            </div>
            <h2 className="mt-2 font-display text-[46px] leading-[0.86] tracking-[-0.012em] text-ivory">
              {focused.name}
            </h2>
            <div className="mt-2.5 font-mono text-[9.5px] uppercase tracking-[0.2em] text-white/42">
              {focused.info.type}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close world dossier"
            onClick={() => setPanelOpen(false)}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 text-white/50 transition hover:border-white/25 hover:text-white"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-[13px] leading-relaxed text-white/72">{focused.info.description}</p>

        {canPov && env ? (
          <button
            type="button"
            onClick={() => enterPov(focused.id)}
            className="group mt-4 flex w-full items-center gap-3 rounded-2xl border border-white/12 bg-gradient-to-br from-white/[0.075] to-white/[0.015] px-3.5 py-3 text-left transition duration-300 hover:border-ember/40 hover:from-ember/[0.16] hover:to-white/[0.02]"
          >
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-void shadow-[0_8px_22px_rgba(0,0,0,0.4)] transition duration-300 group-hover:scale-105"
              style={{ background: focused.color }}
            >
              <IconCamera className="h-[19px] w-[19px]" />
            </span>
            <span className="min-w-0">
              <span className="block font-mono text-[8.5px] uppercase tracking-[0.2em] text-white/40">
                {povHint}
              </span>
              <span className="mt-1 block text-[13px] font-medium leading-snug text-ivory">{povLabel}</span>
            </span>
            <IconArrowRight className="ml-auto h-4 w-4 shrink-0 text-white/40 transition duration-300 group-hover:translate-x-0.5 group-hover:text-ember" />
          </button>
        ) : null}

        {focused.kind === "moon" && focused.parent ? (
          <button
            type="button"
            onClick={() => setFocus(focused.parent!.id)}
            className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.035] px-3.5 py-2.5 text-left font-mono text-[9.5px] uppercase tracking-[0.18em] text-white/60 transition hover:border-white/25 hover:text-white"
          >
            Orbit {focused.parent.name} instead
            <IconArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : null}

        {focused.kind === "star" ? (
          <p className="mt-4 rounded-2xl border border-white/8 bg-white/[0.025] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-white/45">
            The Sun has no surface to stand on — but every planet and dwarf world in the index has a first-person
            overlook waiting in its dossier.
          </p>
        ) : null}

        {focused.kind === "moon" ? (
          <p className="mt-3 text-[11px] leading-relaxed text-white/38">
            Surface POV is available for planets and dwarf worlds. Select a parent world to stand on its surface.
          </p>
        ) : null}

        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3.5 border-t border-white/[0.07] pt-4">
          {stats.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <div className="font-mono text-[8.5px] uppercase leading-none tracking-[0.17em] text-white/32">{k}</div>
              <div className="mt-1.5 text-[11.5px] leading-snug text-white/80">{v}</div>
            </div>
          ))}
        </div>

        <div className="mt-5 border-t border-white/[0.07] pt-4">
          <div className="eyebrow mb-2 text-white/35">Field notes</div>
          <ul className="space-y-2">
            {focused.info.facts.map((f) => (
              <li key={f} className="flex gap-2.5 text-[12px] leading-snug text-white/62">
                <span
                  className="mt-[6px] h-1 w-1 shrink-0 rotate-45 rounded-[1px]"
                  style={{ background: focused.color }}
                />
                {f}
              </li>
            ))}
          </ul>
        </div>

        {focused.info.textureNote ? (
          <p className="mt-4 font-mono text-[8.5px] uppercase leading-relaxed tracking-[0.16em] text-white/26">
            {focused.info.textureNote}
          </p>
        ) : null}

        {moonList.length > 0 ? (
          <div className="mt-5 border-t border-white/[0.07] pt-4">
            <div className="eyebrow mb-2 text-white/35">Moons in this model</div>
            <div className="flex flex-wrap gap-1.5">
              {moonList.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setFocus(m.id)}
                  className="rounded-full border border-white/10 bg-white/[0.025] px-2.5 py-1 text-[11px] text-white/65 transition hover:border-white/30 hover:text-white"
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/*  Time dock                                                          */
/* ------------------------------------------------------------------ */
function TimeDock() {
  const timeScale = useStore((s) => s.timeScale);
  const setTimeScale = useStore((s) => s.setTimeScale);
  const paused = useStore((s) => s.paused);
  const setPaused = useStore((s) => s.setPaused);
  const tour = useStore((s) => s.tour);
  const setTour = useStore((s) => s.setTour);

  return (
    <div className="pointer-events-auto fixed bottom-3 left-1/2 z-30 w-[min(800px,calc(100vw-24px))] -translate-x-1/2 sm:bottom-5">
      <div className="glass rounded-[24px] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            aria-label={paused ? "Resume simulation time" : "Pause simulation time"}
            title={paused ? "Play (Space)" : "Pause (Space)"}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-ivory transition hover:border-white/30 hover:bg-white/12"
          >
            {paused ? <IconPlay className="ml-0.5 h-4 w-4" /> : <IconPause className="h-4 w-4" />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-white/38">Time flow</span>
              <span
                className={cn(
                  "truncate font-mono text-[10px] tabular-nums tracking-[0.04em]",
                  paused ? "text-amber-300" : "text-sky-200/85",
                )}
              >
                {paused ? "Paused" : formatSpeed(timeScale)}
              </span>
            </div>
            <input
              aria-label="Simulation speed"
              type="range"
              min={0}
              max={1}
              step={0.001}
              value={scaleToSlider(timeScale)}
              onChange={(e) => setTimeScale(sliderToScale(parseFloat(e.target.value)))}
              className="slider mt-2.5 w-full"
            />
          </div>

          <button
            type="button"
            onClick={() => resetClockToNow()}
            title="Jump to the current real date"
            className="hidden shrink-0 rounded-full border border-white/10 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-white/55 transition hover:border-white/30 hover:text-white sm:block"
          >
            Now
          </button>
          <button
            type="button"
            onClick={() => setTour(!tour)}
            title={tour ? "Stop the guided tour" : "Take a guided tour of the worlds"}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.18em] transition",
              tour
                ? "border-ember/45 bg-ember/15 text-ember"
                : "border-white/10 text-white/55 hover:border-white/30 hover:text-white",
            )}
          >
            <IconSparkle className="h-3.5 w-3.5" />
            {tour ? "Stop" : "Tour"}
          </button>
        </div>

        <div className="mt-2.5 flex items-center gap-2 border-t border-white/[0.06] pt-2.5">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
            {PRESETS.map((p) => {
              const active = Math.abs(Math.log10(timeScale) - Math.log10(p.value)) < 0.02;
              return (
                <button
                  key={p.label}
                  type="button"
                  title={p.title}
                  onClick={() => {
                    setTimeScale(p.value);
                    setPaused(false);
                  }}
                  className={cn(
                    "shrink-0 rounded-md px-2 py-1 font-mono text-[9.5px] tracking-wider transition",
                    active ? "bg-sky-400/15 text-sky-100" : "text-white/38 hover:bg-white/5 hover:text-white/80",
                  )}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="hidden shrink-0 border-l border-white/10 pl-3 md:block">
            <ClockReadout />
          </div>
          <span className="hidden shrink-0 border-l border-white/10 pl-3 font-mono text-[8.5px] tracking-[0.08em] text-white/28 xl:inline">
            Drag · orbit &nbsp; Scroll · zoom &nbsp; Click · focus &nbsp; H · hide
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  HUD root                                                           */
/* ------------------------------------------------------------------ */
export function HUD() {
  const toggle = useStore((s) => s.toggle);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space" && t?.tagName !== "BUTTON" && t?.tagName !== "A") {
        e.preventDefault();
        const s = useStore.getState();
        s.setPaused(!s.paused);
      }
      if (e.key === "o" || e.key === "O") toggle("showOrbits");
      if (e.key === "l" || e.key === "L") toggle("showLabels");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none">
      <DesktopRail />
      <MobileWorldStrip />
      <InfoCard />
      <TimeDock />
    </div>
  );
}
