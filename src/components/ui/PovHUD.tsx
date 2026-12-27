import { useEffect, useState } from "react";
import { BODY_BY_ID } from "@/data/bodies";
import { getPovEnv, POV_WORLD_IDS } from "@/data/pov";
import {
  clampPovLook,
  formatSolarTime,
  headingToCompass,
  povLook,
  povTelemetry,
  resetPovLook,
  yawToHeading,
} from "@/lib/pov";
import { useStore } from "@/store";
import { cn } from "@/utils/cn";
import { IconArrowLeft, IconCamera, IconChevronDown, IconRotate } from "./Icons";

const WORLDS = POV_WORLD_IDS.map((id) => BODY_BY_ID.get(id)).filter((b): b is NonNullable<typeof b> => Boolean(b));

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
          className={cn("compass-tick", compact && "!text-[8px]")}
          data-cardinal={m.cardinal}
          style={{
            left: `calc(50% + ${m.diff * pxPerDeg}px)`,
            opacity: Math.max(0.15, 1 - Math.abs(m.diff) / 92),
          }}
        >
          {m.label}
        </span>
      ))}
      <span className="absolute left-1/2 top-0 h-1.5 w-px -translate-x-1/2 bg-ember" />
    </div>
  );
}

/** First-person surface overlay. Re-renders at ~8 Hz to read the mutable telemetry. */
export function PovHUD() {
  const povBody = useStore((s) => s.povBody);
  const exitPov = useStore((s) => s.exitPov);
  const enterPov = useStore((s) => s.enterPov);
  const [, setTick] = useState(0);

  useEffect(() => {
    const h = window.setInterval(() => setTick((t) => t + 1), 110);
    return () => window.clearInterval(h);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "r" && e.key !== "R") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      if (povBody) resetPovLook(povBody);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [povBody]);

  if (!povBody) return null;
  const body = BODY_BY_ID.get(povBody);
  const env = getPovEnv(povBody);
  if (!body || !env) return null;

  const heading = yawToHeading(povLook.yaw);
  const compass = headingToCompass(heading);
  const elev = povTelemetry.sunElevation;
  const localTime = formatSolarTime(povTelemetry.localHours);
  const sky = skyState(elev);
  const fov = Math.round(povLook.fov);
  const accent = body.color;
  const isCloud = env.kind === "cloud";

  const bumpFov = (delta: number) => {
    povLook.targetFov += delta;
    clampPovLook();
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none">
      <div className="pov-scrim-top pointer-events-none absolute inset-x-0 top-0 h-[32vh]" />
      <div className="pov-scrim-bottom pointer-events-none absolute inset-x-0 bottom-0 h-[40vh]" />

      {/* Back + world switcher — responsive top row */}
      <div className="pointer-events-auto absolute inset-x-4 top-[128px] z-20 flex items-center justify-between gap-2 sm:top-[122px] lg:top-[96px]">
        <button
          type="button"
          onClick={() => exitPov()}
          className="glass-soft glass-hover flex h-9 items-center gap-2 rounded-full px-3.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-white/75 hover:text-white"
          aria-label="Leave surface POV and return to orbit"
          title="Back to orbit (Esc)"
        >
          <IconArrowLeft className="h-4 w-4" />
          <span>Back to orbit</span>
          <kbd className="ml-1 hidden rounded border border-white/12 px-1.5 py-0.5 font-mono text-[8px] text-white/38 sm:inline">
            Esc
          </kbd>
        </button>

        <div className="relative">
          <label className="glass-soft glass-hover flex h-9 items-center gap-2 rounded-full pl-3 pr-8">
            <span className="hidden font-mono text-[8.5px] uppercase tracking-[0.18em] text-white/38 sm:inline">
              World
            </span>
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: accent, boxShadow: `0 0 10px 1px ${accent}88` }}
            />
            <select
              aria-label="Switch POV world"
              value={povBody}
              onChange={(e) => enterPov(e.target.value)}
              className="appearance-none bg-transparent pr-0 text-[12px] font-medium text-ivory outline-none"
            >
              {WORLDS.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <IconChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/45" />
        </div>
      </div>

      {/* Compass ribbon — centered on tablet and desktop */}
      <div className="pointer-events-none absolute left-1/2 top-[96px] z-10 hidden -translate-x-1/2 md:block">
        <div className="glass-soft flex flex-col items-center gap-1 rounded-2xl px-4 pb-2 pt-2.5">
          <CompassRibbon heading={heading} />
          <div className="font-mono text-[9px] uppercase tracking-[0.22em] text-white/55">
            {compass} <span className="text-white/30">·</span> {Math.round(heading).toString().padStart(3, "0")}°
          </div>
        </div>
      </div>

      {/* Desktop title block */}
      <div className="pointer-events-none absolute bottom-7 left-6 z-10 hidden max-w-[460px] md:block lg:left-8">
        <div className="flex items-center gap-2.5 font-mono text-[9.5px] uppercase tracking-[0.22em] text-white/58">
          <span className="h-[2px] w-6 rounded-full" style={{ background: accent }} />
          {isCloud ? "Cloud-top POV" : "Surface POV"} <span className="text-white/28">·</span> {body.name}
        </div>
        <h1 className="text-shadow-deep mt-3 font-display text-[64px] leading-[0.82] tracking-[-0.02em] text-ivory xl:text-[76px]">
          {body.name}
        </h1>
        <div className="text-shadow-deep mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-display text-[22px] italic leading-none text-white/92">{env.label}</span>
          <span className="font-mono text-[8.5px] uppercase tracking-[0.18em] text-white/42">Sunlit dayside site</span>
        </div>
        <p className="text-shadow-deep mt-3 max-w-[430px] text-[12px] leading-relaxed text-white/66">{env.note}</p>
      </div>

      {/* Desktop telemetry */}
      <aside className="glass pointer-events-auto absolute bottom-7 right-6 z-10 hidden w-[278px] rounded-[24px] p-4 md:block lg:right-8">
        <div className="flex items-center justify-between gap-3">
          <div className="eyebrow text-white/40">In-situ telemetry</div>
          <IconCamera className="h-3.5 w-3.5 text-white/25" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3.5">
          <Telemetry label="Sun elevation" value={elev >= 0 ? `${elev.toFixed(1)}°` : `${Math.abs(elev).toFixed(1)}° below`} />
          <Telemetry label="Local solar time" value={localTime} />
          <Telemetry label="Heading" value={`${compass} · ${Math.round(heading).toString().padStart(3, "0")}°`} />
          <Telemetry label="Sky" value={sky} accent={elev > 0 ? "#f3c17c" : "#9fb6de"} />
        </div>
        <div className="mt-3 flex items-start gap-2 border-t border-white/[0.07] pt-3">
          <IconRotate className="mt-[2px] h-3.5 w-3.5 shrink-0 text-white/30" />
          <p className="text-[10px] leading-relaxed text-white/38">
            Anchored to a body-fixed site. The simulation clock is slowed to 1 min/s here so the Sun, stars and
            local time drift at a watchable pace.
          </p>
        </div>
      </aside>

      {/* Desktop view / FOV pill */}
      <div className="glass-soft pointer-events-auto absolute bottom-7 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-1 rounded-full py-1.5 pl-1.5 pr-4 md:flex">
        <button
          type="button"
          aria-label="Zoom out (wider field of view)"
          title="Zoom out"
          onClick={() => bumpFov(4)}
          className="grid h-7 w-7 place-items-center rounded-full text-[15px] leading-none text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          −
        </button>
        <span className="w-10 text-center font-mono text-[10px] tabular-nums text-white/75">{fov}°</span>
        <button
          type="button"
          aria-label="Zoom in (narrower field of view)"
          title="Zoom in"
          onClick={() => bumpFov(-4)}
          className="grid h-7 w-7 place-items-center rounded-full text-[15px] leading-none text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          +
        </button>
        <span className="mx-2 h-4 w-px bg-white/10" />
        <span className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-white/38">
          Drag to look · arrows pan · R reset
        </span>
      </div>

      {/* Mobile bottom sheet */}
      <div className="pointer-events-auto absolute inset-x-3 bottom-3 z-20 md:hidden">
        <div className="glass rounded-[22px] p-4">
          <div className="flex items-center gap-2 font-mono text-[8.5px] uppercase tracking-[0.2em] text-white/48">
            <span className="h-[2px] w-5 rounded-full" style={{ background: accent }} />
            {isCloud ? "Cloud-top POV" : "Surface POV"}
          </div>
          <div className="mt-2.5 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-[42px] leading-[0.82] tracking-[-0.02em] text-ivory">{body.name}</h1>
              <div className="mt-2 font-display text-[18px] italic leading-none text-white/82">{env.label}</div>
            </div>
            <div className="flex shrink-0 items-center gap-0.5 rounded-full border border-white/10 bg-black/25 p-1">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => bumpFov(4)}
                className="grid h-8 w-8 place-items-center rounded-full text-[16px] leading-none text-white/65 active:bg-white/10"
              >
                −
              </button>
              <span className="w-10 text-center font-mono text-[9.5px] tabular-nums text-white/70">{fov}°</span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => bumpFov(-4)}
                className="grid h-8 w-8 place-items-center rounded-full text-[16px] leading-none text-white/65 active:bg-white/10"
              >
                +
              </button>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-3 gap-3 border-t border-white/[0.07] pt-3">
            <Telemetry label="Sun" value={elev >= 0 ? `${elev.toFixed(0)}° up` : `${Math.abs(elev).toFixed(0)}° down`} small />
            <Telemetry label="Local time" value={localTime} small />
            <Telemetry label="Sky" value={sky} small accent={elev > 0 ? "#f3c17c" : "#9fb6de"} />
          </div>
          <div className="mt-3 text-center font-mono text-[8px] uppercase tracking-[0.16em] text-white/32">
            Drag to look around · Esc to return to orbit
          </div>
        </div>
      </div>
    </div>
  );
}

function Telemetry({
  label,
  value,
  small,
  accent,
}: {
  label: string;
  value: string;
  small?: boolean;
  accent?: string;
}) {
  return (
    <div className="min-w-0">
      <div
        className={cn(
          "font-mono uppercase leading-none tracking-[0.16em] text-white/32",
          small ? "text-[8px]" : "text-[8.5px]",
        )}
      >
        {label}
      </div>
      <div
        className={cn(
          "mt-1.5 truncate leading-none text-white/85",
          small ? "text-[11px]" : "text-[13px] font-medium",
        )}
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
    </div>
  );
}
