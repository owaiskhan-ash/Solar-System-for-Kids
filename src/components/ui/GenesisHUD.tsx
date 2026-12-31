import { useEffect, useRef, useState } from "react";
import { useStore } from "@/store";
import {
  formatCosmicAge,
  GENESIS_CHAPTERS,
  genesisProjectedLabels,
  getGenesisEpoch,
  MAX_PROJECTED_LABELS,
  useGenesisStore,
  type GenesisCameraPreset,
  type GenesisTrackTarget,
} from "@/lib/genesis/genesisStore";

const SPEEDS = [0.25, 0.5, 1, 2];

const CAMERA_PRESETS: { id: GenesisCameraPreset; label: string; title: string }[] = [
  { id: "overview", label: "Overview", title: "Wide angled view of the entire solar nebula" },
  { id: "edge", label: "Edge-On", title: "JWST/ALMA edge-on view across the flared dust disk & bipolar jets" },
  { id: "closeup", label: "Close-Up", title: "Close-up on the inner protoplanets, magma worlds & Sun" },
];

const TRACK_TARGETS: { id: GenesisTrackTarget; label: string; title: string }[] = [
  { id: "free", label: "Free", title: "Free orbit centered on the Sun" },
  { id: "earth", label: "Earth", title: "Track Proto-Earth / Earth" },
  { id: "jupiter", label: "Jupiter", title: "Track Jupiter carving its ALMA dust gap" },
  { id: "saturn", label: "Saturn", title: "Track Saturn & its Cassini ring system" },
];

/** Zero-rerender 60 FPS projected 3D world labels overlay */
function GenesisLabelsOverlay({ enabled }: { enabled: boolean }) {
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let rafId = 0;
    const sync = () => {
      for (let i = 0; i < MAX_PROJECTED_LABELS; i++) {
        const el = refs.current[i];
        const slot = genesisProjectedLabels[i];
        if (!el) continue;
        if (!slot.visible || !slot.name) {
          el.style.opacity = "0";
        } else {
          el.style.opacity = "1";
          el.style.transform = `translate3d(${slot.x.toFixed(1)}px, ${slot.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          if (el.textContent !== slot.name) el.textContent = slot.name;
          el.style.color = slot.accent;
        }
      }
      rafId = requestAnimationFrame(sync);
    };
    rafId = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(rafId);
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {Array.from({ length: MAX_PROJECTED_LABELS }, (_, i) => (
        <div
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          style={{ opacity: 0, willChange: "transform, opacity" }}
          className="absolute left-0 top-0 whitespace-nowrap rounded-sm border border-white/15 bg-black/55 px-1.5 py-0.5 font-mono text-[0.55rem] uppercase tracking-[0.16em] backdrop-blur-sm transition-opacity duration-150"
        />
      ))}
    </div>
  );
}

export function GenesisHUD() {
  const [open, setOpen] = useState(false);
  const exitGenesis = useStore((s) => s.exitGenesis);
  const timelineT = useGenesisStore((s) => s.timelineT);
  const setTimelineT = useGenesisStore((s) => s.setTimelineT);
  const playing = useGenesisStore((s) => s.playing);
  const togglePlaying = useGenesisStore((s) => s.togglePlaying);
  const autoAdvance = useGenesisStore((s) => s.autoAdvance);
  const toggleAutoAdvance = useGenesisStore((s) => s.toggleAutoAdvance);
  const speed = useGenesisStore((s) => s.speed);
  const setSpeed = useGenesisStore((s) => s.setSpeed);
  const cameraPreset = useGenesisStore((s) => s.cameraPreset);
  const setCameraPreset = useGenesisStore((s) => s.setCameraPreset);
  const trackTarget = useGenesisStore((s) => s.trackTarget);
  const setTrackTarget = useGenesisStore((s) => s.setTrackTarget);
  const showOverlays = useGenesisStore((s) => s.showOverlays);
  const toggleShowOverlays = useGenesisStore((s) => s.toggleShowOverlays);
  const showLabels = useGenesisStore((s) => s.showLabels);
  const toggleShowLabels = useGenesisStore((s) => s.toggleShowLabels);
  const colorGrade = useGenesisStore((s) => s.colorGrade);
  const cycleColorGrade = useGenesisStore((s) => s.cycleColorGrade);
  const spawnMode = useGenesisStore((s) => s.spawnMode);
  const toggleSpawnMode = useGenesisStore((s) => s.toggleSpawnMode);
  const audioEnabled = useGenesisStore((s) => s.audioEnabled);
  const toggleAudio = useGenesisStore((s) => s.toggleAudio);
  const cinemaTour = useGenesisStore((s) => s.cinemaTour);
  const toggleCinemaTour = useGenesisStore((s) => s.toggleCinemaTour);
  const setCinemaTour = useGenesisStore((s) => s.setCinemaTour);
  const fireEvent = useGenesisStore((s) => s.fireEvent);
  const eventBanner = useGenesisStore((s) => s.eventBanner);
  const resetSim = useGenesisStore((s) => s.resetSim);
  const stats = useGenesisStore((s) => s.stats);
  const trackedTelemetry = useGenesisStore((s) => s.trackedTelemetry);
  const wasmReady = useGenesisStore((s) => s.wasmReady);

  const epoch = getGenesisEpoch(timelineT);
  const isPresentDay = epoch.id === "today";

  const control = "min-h-10 min-w-0 border border-white/15 bg-black/80 px-2 text-xs text-white/85 hover:border-amber-200/60 focus-visible:outline-amber-200";
  const stopTour = () => setCinemaTour(false);
  return (
    <>
      <div id="genesis-curtain" className="pointer-events-none fixed inset-0 z-[15] bg-black opacity-0" />
      <GenesisLabelsOverlay enabled={showLabels} />

      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="pointer-events-auto flex items-center gap-3 border border-amber-300/25 bg-black/65 px-4 py-2.5 backdrop-blur-md">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[0.625rem] uppercase tracking-[0.28em] text-amber-300/90">
                  SOL · GENESIS
                </span>
                <span className="hidden sm:block border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[0.55rem] uppercase tracking-[0.16em] text-emerald-300">
                  {wasmReady ? "Rust WASM" : "Loading WASM"}
                </span>
                <span className="font-mono text-[0.55rem] uppercase tracking-[0.16em] text-white/45">
                  Epoch {epoch.index + 1}/10
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-medium text-white/90">
                <span>{epoch.title}</span>
                <span className="font-mono text-xs text-amber-200/80">
                  {formatCosmicAge(timelineT)}
                </span>
                {isPresentDay && (
                  <button
                    type="button"
                    onClick={exitGenesis}
                    className="border border-sky-300/50 bg-sky-400/20 px-2 py-0.5 font-mono text-[0.58rem] uppercase tracking-[0.16em] text-sky-100 transition hover:bg-sky-400/30"
                  >
                    Open Full 4K SOL →
                  </button>
                )}
              </div>
              <div className="hidden sm:block text-[0.7rem] text-white/55">{epoch.subtitle}</div>
            </div>

            <button
              type="button"
              onClick={exitGenesis}
              className="ml-2 border border-white/20 bg-white/5 px-3 py-1.5 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/85 transition hover:border-amber-300/50 hover:bg-amber-300/15 hover:text-amber-100"
            >
              ← Exit
            </button>
          </div>

          {/* Live Tracked World Astrophysical Readout (AU, km/s, K, Regime) */}
          {trackedTelemetry && (
            <div className="pointer-events-auto flex flex-wrap items-center gap-3 border border-sky-300/30 bg-black/70 px-3.5 py-2 font-mono text-[0.62rem] text-sky-100 backdrop-blur-md">
              <div>
                <div className="text-[0.5rem] uppercase tracking-[0.2em] text-sky-300/70">Tracking</div>
                <div className="text-xs font-semibold text-white">{trackedTelemetry.name}</div>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div>
                <div className="text-[0.5rem] uppercase tracking-[0.2em] text-white/45">Orbit</div>
                <div className="text-xs text-sky-200">{trackedTelemetry.au.toFixed(2)} AU</div>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div>
                <div className="text-[0.5rem] uppercase tracking-[0.2em] text-white/45">Speed</div>
                <div className="text-xs text-emerald-300">{trackedTelemetry.velKmS.toFixed(1)} km/s</div>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div>
                <div className="text-[0.5rem] uppercase tracking-[0.2em] text-white/45">Surface</div>
                <div className="text-xs text-amber-200">{trackedTelemetry.tempK.toLocaleString()} K</div>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div>
                <div className="text-[0.5rem] uppercase tracking-[0.2em] text-white/45">Regime</div>
                <div className="text-[0.64rem] text-white/85">{trackedTelemetry.regime}</div>
              </div>
            </div>
          )}

        </div>

        {/* Center-Bottom Documentary / Event Caption Banner */}
        <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-2">
          {eventBanner && (
            <div className="border border-amber-300/35 bg-black/75 px-4 py-1.5 text-center font-mono text-[0.68rem] tracking-[0.08em] text-amber-100 backdrop-blur-md">
              {eventBanner}
            </div>
          )}

          {open && (
            <button aria-label="Close controls" onClick={() => setOpen(false)}
              className="pointer-events-auto fixed inset-0 cursor-default" />
          )}
          <div className="pointer-events-auto relative w-full max-w-2xl border border-white/15 bg-black/80 p-2 backdrop-blur-md">
            {open && (
              <section id="genesis-options" aria-label="Simulation controls"
                className="absolute bottom-full right-0 mb-2 grid max-h-[60dvh] w-full max-w-sm grid-cols-2 gap-2 overflow-y-auto border border-white/15 bg-[#090c12]/95 p-3 font-mono text-xs text-white/65">
                <label className="col-span-2 grid gap-1">Chapter
                  <select className={control} value={epoch.index} onChange={e => {
                    stopTour();
                    setTimelineT(GENESIS_CHAPTERS[Number(e.target.value)].t);
                    setOpen(false);
                  }}>
                    {GENESIS_CHAPTERS.map(ch => <option key={ch.id} value={ch.index}>{ch.index + 1} · {ch.title}</option>)}
                  </select>
                </label>
                <label className="grid gap-1">Camera
                  <select className={control} value={trackTarget === "free" ? cameraPreset : ""}
                    onChange={e => { stopTour(); setCameraPreset(e.target.value as GenesisCameraPreset); }}>
                    <option disabled value="">Tracking</option>
                    {CAMERA_PRESETS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </label>
                <label className="grid gap-1">Follow
                  <select className={control} value={trackTarget}
                    onChange={e => { stopTour(); setTrackTarget(e.target.value as GenesisTrackTarget); }}>
                    {TRACK_TARGETS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </label>
                {([
                  ["Guided tour", cinemaTour, () => { toggleCinemaTour(); setOpen(false); }],
                  ["Auto advance", autoAdvance, () => { stopTour(); toggleAutoAdvance(); }],
                  ["Labels", showLabels, toggleShowLabels],
                  ["Orbit guides", showOverlays, toggleShowOverlays],
                  ["Sound", audioEnabled, toggleAudio],
                  ["Place world", spawnMode, () => { stopTour(); toggleSpawnMode(); setOpen(false); }],
                ] as const).map(([label, active, action]) => (
                  <button key={label} aria-pressed={active} onClick={action}
                    className={control + " aria-pressed:border-amber-200/60 aria-pressed:text-amber-200"}>
                    {label} {active ? "· On" : ""}
                  </button>
                ))}
                <button className={control} onClick={cycleColorGrade}>Grade · {colorGrade}</button>
                <button className={control} onClick={() => { stopTour(); resetSim(Math.floor(Math.random() * 100000)); }}>Reseed</button>
                <div className="col-span-2 mt-1 grid grid-cols-3 gap-1">
                  {(["theia","comets","rogue"] as const).map((event,i) => (
                    <button key={event} className={control} onClick={() => {
                      stopTour(); fireEvent(event); setOpen(false);
                    }}>{["Theia impact","Comets","Rogue planet"][i]}</button>
                  ))}
                </div>
                <div className="col-span-2 text-[10px] leading-5">
                  {stats.alive.toLocaleString()} boulders · {stats.protoplanets} worlds · {stats.mergers} mergers · {stats.fragments} fragments · {stats.stepMs.toFixed(1)} ms
                </div>
              </section>
            )}
            <div className="flex items-center gap-2 font-mono">
              <button className={control + " w-14 text-amber-200"} onClick={togglePlaying}>{playing ? "Pause" : "Play"}</button>
              <input type="range" min={0} max={1} step={0.001} value={timelineT}
                aria-label="Cosmic timeline" aria-valuetext={epoch.title + ", " + formatCosmicAge(timelineT)}
                onChange={e => { stopTour(); setTimelineT(Number(e.target.value)); }}
                className="h-10 min-w-0 flex-1 cursor-pointer accent-amber-300" />
              <select aria-label="Playback speed" className={control + " px-0"} value={speed}
                onChange={e => setSpeed(Number(e.target.value))}>
                {SPEEDS.map(v => <option key={v} value={v}>{v}×</option>)}
              </select>
              <button aria-expanded={open} aria-controls="genesis-options" className={control}
                onClick={() => setOpen(!open)}>{open ? "Close" : "Controls"}</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
