import { useEffect } from "react";
import { AU_KM, SUN_RADIUS_KM } from "@/lib/orbit";
import { C_KM_S, type PhotonCamAngle, usePhoton } from "@/lib/photon";

function stamp(seconds: number, tenths = false) {
  const s = Math.max(0, seconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const base =
    hrs > 0
      ? `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
      : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  if (!tenths) return base;
  const d = Math.floor((s - Math.floor(s)) * 10);
  return `${base}.${d}`;
}

function replay() {
  usePhoton.getState().seek(0);
  if (usePhoton.getState().paused) usePhoton.getState().togglePause();
}

const ANGLES: { id: PhotonCamAngle; label: string }[] = [
  { id: "chase", label: "Chase" },
  { id: "side", label: "Side" },
  { id: "front", label: "Front" },
  { id: "top", label: "Top" },
  { id: "earth", label: "Earth" },
];

const SPEEDS = [0.25, 0.5, 1, 20, 60, 600, 3600];

export function PhotonHUD() {
  // Keep per-frame position updates off the React render path.
  const elapsed = usePhoton((s) => Math.floor(s.elapsed * 10) / 10);
  const distanceKm = usePhoton((s) => s.distanceKm);
  const done = usePhoton((s) => s.elapsed >= s.duration);
  const earthTime = usePhoton((s) => s.earthTime);
  const duration = usePhoton((s) => s.duration);
  const endAu = usePhoton((s) => s.endAu);
  const endLabel = usePhoton((s) => s.endLabel);
  const milestones = usePhoton((s) => s.milestones);
  const speed = usePhoton((s) => s.speed);
  const paused = usePhoton((s) => s.paused);
  const follow = usePhoton((s) => s.follow);
  const alignPlanets = usePhoton((s) => s.alignPlanets);
  const camAngle = usePhoton((s) => s.camAngle);
  const { seek, togglePause, exit, setSpeed, setCamAngle, setAlignPlanets } = usePhoton.getState();

  const passed = elapsed >= earthTime;
  const distFromSunSurfaceMkm = Math.max(0, (distanceKm - SUN_RADIUS_KM) / 1e6);
  const distAu = distanceKm / AU_KM;
  const distLabel =
    distFromSunSurfaceMkm >= 1000
      ? `${(distFromSunSurfaceMkm / 1000).toFixed(2)}B km`
      : `${distFromSunSurfaceMkm.toFixed(1)}M km`;

  const phase = done
    ? `Reached ${endLabel}`
    : Math.abs(elapsed - earthTime) < 5
      ? "Earth flyby"
      : passed
        ? `Toward ${endLabel}`
        : "Toward Earth";

  const control =
    "min-h-8 cursor-pointer border border-white/15 bg-black/50 px-2 text-[10px] transition hover:border-amber-200/60 hover:text-amber-100 sm:min-h-9 sm:text-[11px]";

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space" && tag !== "BUTTON") {
        e.preventDefault();
        e.stopImmediatePropagation();
        const flight = usePhoton.getState();
        if (flight.elapsed >= flight.duration) replay();
        else togglePause();
      }
      if (e.key === "Escape") {
        exit();
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [exit, togglePause]);

  // Quick-jump milestones shown along the bar.
  const jumpTargets = milestones.filter((m) =>
    ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune", "eris", "outer"].includes(m.id),
  );

  return (
    <section
      aria-label="Light travel controls"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex select-none justify-center font-mono text-white tabular-nums"
      style={{
        padding:
          "0 max(10px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))",
      }}
    >
      <div className="hud-panel pointer-events-auto max-h-[42vh] w-full max-w-2xl overflow-y-auto border border-amber-200/25 bg-[#050b13]/90 px-3 py-1.5 backdrop-blur-md sm:px-3.5 sm:py-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300 sm:text-[11px]">
          <div className="flex items-center gap-2">
            <span className="uppercase tracking-[.18em] text-amber-200">Photon 1:1</span>
            <span className="text-white/90">{phase}</span>
            <span className="text-amber-100/90">
              {distLabel} · {distAu.toFixed(2)} AU
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-amber-100">
              {stamp(done ? duration : elapsed, speed < 1)} / {stamp(duration)}
            </span>
            <button
              type="button"
              className={control + " uppercase tracking-wider"}
              onClick={() => exit()}
            >
              Exit ×
            </button>
          </div>
        </div>

        {/* Scrubber with milestone ticks */}
        <div className="relative flex h-7 items-center">
          <input
            type="range"
            aria-label="Light travel time"
            aria-valuetext={stamp(elapsed)}
            className="w-full cursor-pointer accent-amber-200"
            min={0}
            max={duration}
            step="any"
            value={done ? duration : elapsed}
            onChange={(e) => seek(e.currentTarget.valueAsNumber)}
          />
          <div className="pointer-events-none absolute inset-x-2 top-0.5">
            {jumpTargets.map((m) => (
              <span
                key={m.id}
                title={`${m.label} (${stamp(m.time)})`}
                className={
                  m.id === "earth"
                    ? "absolute h-2.5 w-0.5 bg-sky-300"
                    : "absolute h-1.5 w-px bg-amber-200/60"
                }
                style={{ left: `${Math.min(100, (100 * m.time) / duration)}%` }}
              />
            ))}
          </div>
        </div>

        {/* Milestone jump row */}
        <div className="-mt-0.5 mb-1 flex items-center gap-1 overflow-x-auto whitespace-nowrap text-[9px] sm:text-[10px]">
          <button
            type="button"
            className="cursor-pointer border border-white/10 bg-white/5 px-1.5 py-0.5 text-amber-100 hover:border-amber-200/60"
            onClick={() => seek(0)}
          >
            Sun
          </button>
          {jumpTargets.map((m) => (
            <button
              key={m.id}
              type="button"
              className="cursor-pointer border border-white/10 bg-white/5 px-1.5 py-0.5 text-slate-200 hover:border-sky-300/60 hover:text-sky-100"
              onClick={() => {
                seek(m.time);
                if (!usePhoton.getState().paused) togglePause();
              }}
            >
              {m.label} ({stamp(m.time)})
            </button>
          ))}
        </div>

        {/* Playback + speeds */}
        <div className="flex flex-wrap items-center justify-between gap-1.5" role="group" aria-label="Playback controls">
          <div className="flex items-center gap-1">
            <button type="button" className={control + " min-w-14"} onClick={done ? replay : togglePause}>
              {done ? "Replay" : paused ? "Play" : "Pause"}
            </button>
            <button type="button" aria-label="Restart flight" className={control + " min-w-8 text-sm"} onClick={replay}>
              ↺
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {SPEEDS.map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={speed === value}
                className={
                  control +
                  " px-1.5 aria-pressed:border-amber-200/70 aria-pressed:bg-amber-200/15 aria-pressed:text-amber-100 sm:px-2"
                }
                onClick={() => setSpeed(value)}
              >
                {value}×
              </button>
            ))}
          </div>
        </div>

        {/* Camera angles row */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 pt-1.5">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Camera angles">
            <span className="mr-1 text-[9px] uppercase tracking-wider text-white/50 sm:text-[10px]">
              Angle:
            </span>
            {ANGLES.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-pressed={follow && camAngle === a.id}
                className={
                  control +
                  " min-h-7 px-2 text-[10px] aria-pressed:border-sky-300/70 aria-pressed:bg-sky-400/20 aria-pressed:text-sky-100"
                }
                onClick={() => setCamAngle(a.id)}
              >
                {a.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={alignPlanets}
              className={
                control +
                " min-h-7 px-2 text-[10px] aria-pressed:border-amber-200/80 aria-pressed:bg-amber-200/20 aria-pressed:text-amber-100"
              }
              onClick={() => setAlignPlanets(!alignPlanets)}
            >
              {alignPlanets ? "✓ Planets lined up" : "Line up planets"}
            </button>
            <p className="hidden text-[9px] text-white/50 sm:block">
              c = {C_KM_S.toLocaleString("en-US")} km/s · {endAu.toFixed(1)} AU
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
