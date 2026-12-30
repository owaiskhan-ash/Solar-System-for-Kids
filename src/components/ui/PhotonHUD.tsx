import { useEffect } from "react";
import { usePhoton } from "@/lib/photon";

function stamp(seconds: number) {
  const t = Math.floor(seconds);
  return [Math.floor(t / 60), t % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function replay() {
  usePhoton.getState().seek(0);
  if (usePhoton.getState().paused) usePhoton.getState().togglePause();
}

export function PhotonHUD() {
  // Keep per-frame position updates off the React render path.
  const elapsed = usePhoton(s => Math.floor(s.elapsed * 10) / 10);
  const done = usePhoton(s => s.elapsed >= s.duration);
  const earthTime = usePhoton(s => s.earthTime);
  const duration = usePhoton(s => s.duration);
  const speed = usePhoton(s => s.speed);
  const paused = usePhoton(s => s.paused);
  const { seek, togglePause, exit, setSpeed } = usePhoton.getState();
  const passed = elapsed >= earthTime;
  const phase = done ? "Journey complete" : Math.abs(elapsed - earthTime) < 5
    ? "Earth flyby" : passed ? "Beyond Earth" : "Toward Earth";
  const control = "min-h-11 cursor-pointer border border-white/15 bg-black/50 text-[11px] transition hover:border-amber-200/60 hover:text-amber-100";

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "Escape") exit();
      if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        const flight = usePhoton.getState();
        if (flight.elapsed >= flight.duration) replay();
        else togglePause();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [exit, togglePause]);

  return (
    <section aria-label="Light travel" className="pointer-events-none fixed inset-0 z-30 flex select-none flex-col items-center justify-between overflow-y-auto font-mono text-white tabular-nums"
      style={{
        padding: "max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))",
        background: "linear-gradient(#02050bd9,transparent min(26%,120px),transparent 65%,#02050bae)",
      }}>
      <header className="flex w-full items-start justify-between gap-2 sm:px-4 sm:pt-2">
        <div className="drop-shadow-md">
          <p className="text-[10px] uppercase tracking-[.24em] text-amber-200">Light travel</p>
          <h1 className="mt-1 font-display text-xl font-light tracking-wide sm:text-3xl">{phase}</h1>
          <p className="text-[10px] text-white/80">299,792.458 km/s · Distances compressed</p>
        </div>
        <button type="button" className={control + " pointer-events-auto shrink-0 px-3 uppercase tracking-widest"} onClick={exit}>Exit ×</button>
      </header>

      <div className="hud-panel pointer-events-auto w-full max-w-2xl border border-white/15 bg-[#050b13]/85 px-3 py-2 sm:px-5 sm:py-3">
        <div className="flex items-center justify-between gap-1 text-[10px] text-slate-300 sm:text-xs">
          <span className="text-amber-100">{stamp(done ? duration : elapsed)} / {stamp(duration)}</span>
          <span className="text-sky-200">Earth {passed ? "+" : "−"}{stamp(Math.abs(earthTime - elapsed))}</span>
          <span>{speed}× time</span>
        </div>
        <div className="relative flex h-10 items-center">
          <input type="range" aria-label="Light travel time" aria-valuetext={stamp(elapsed)}
            className="w-full cursor-pointer accent-amber-200" min={0} max={duration} step="any"
            value={done ? duration : elapsed} onChange={e => seek(e.currentTarget.valueAsNumber)} />
          <div className="pointer-events-none absolute inset-x-2 top-0">
            <span className="absolute h-2 w-px bg-sky-300" style={{left: 100 * earthTime / duration + "%"}} />
          </div>
        </div>
        <div className="-mt-1 flex items-center justify-between text-[10px] text-slate-300">
          <span>Sun</span>
          <button type="button" className="cursor-pointer px-2 py-1 text-sky-200 underline underline-offset-4"
            onClick={() => { seek(earthTime); if (!usePhoton.getState().paused) togglePause(); }}>View Earth flyby</button>
          <span>5.2 AU</span>
        </div>
        <div className="mt-2 flex gap-1" role="group" aria-label="Playback controls">
          <button type="button" className={control + " flex-1 px-1"} onClick={done ? replay : togglePause}>
            {done ? "Replay" : paused ? "Play" : "Pause"}
          </button>
          <button type="button" aria-label="Restart flight" className={control + " min-w-10 text-base"} onClick={replay}>↺</button>
          {[1,20,60,240,600].map(value => (
            <button type="button" key={value} aria-pressed={speed === value}
              className={control + " flex-1 aria-pressed:border-amber-200/70 aria-pressed:bg-amber-200/15 aria-pressed:text-amber-100"}
              onClick={() => setSpeed(value)}>{value}×</button>
          ))}
        </div>
      </div>
    </section>
  );
}
