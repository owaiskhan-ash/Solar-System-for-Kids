import { useEffect, useRef } from "react";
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

  return (
    <>
      <GenesisLabelsOverlay enabled={showLabels} />

      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="pointer-events-auto flex items-center gap-3 border border-amber-300/25 bg-black/65 px-4 py-2.5 backdrop-blur-md">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[0.625rem] uppercase tracking-[0.28em] text-amber-300/90">
                  SOL · GENESIS SIM
                </span>
                <span className="border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[0.55rem] uppercase tracking-[0.16em] text-emerald-300">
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
              <div className="text-[0.7rem] text-white/55">{epoch.subtitle}</div>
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

          {/* Live Rust Telemetry */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-3.5 border border-white/15 bg-black/65 px-4 py-2 font-mono text-[0.65rem] text-white/80 backdrop-blur-md">
            <div>
              <div className="text-[0.52rem] uppercase tracking-[0.2em] text-white/45">Boulders</div>
              <div className="text-xs text-amber-100">{stats.alive.toLocaleString()}</div>
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div>
              <div className="text-[0.52rem] uppercase tracking-[0.2em] text-white/45">Worlds</div>
              <div className="text-xs text-sky-300">{stats.protoplanets.toLocaleString()}</div>
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div>
              <div className="text-[0.52rem] uppercase tracking-[0.2em] text-white/45">Accretions</div>
              <div className="text-xs text-orange-300">{stats.mergers.toLocaleString()}</div>
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div>
              <div className="text-[0.52rem] uppercase tracking-[0.2em] text-white/45">Fragments</div>
              <div className="text-xs text-rose-300">{stats.fragments.toLocaleString()}</div>
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div>
              <div className="text-[0.52rem] uppercase tracking-[0.2em] text-white/45">Rust Step</div>
              <div className="text-xs text-emerald-300">{stats.stepMs.toFixed(2)} ms</div>
            </div>
          </div>
        </div>

        {/* Center-Bottom Documentary / Event Caption Banner */}
        <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-2">
          {eventBanner && (
            <div className="border border-amber-300/35 bg-black/75 px-4 py-1.5 text-center font-mono text-[0.68rem] tracking-[0.08em] text-amber-100 backdrop-blur-md">
              {eventBanner}
            </div>
          )}

          {/* Bottom 10-Epoch Timeline Scrubber, Events & Playback Controls */}
          <div className="pointer-events-auto w-full border border-white/15 bg-black/75 px-4 py-3 backdrop-blur-md">
            {/* Row 1: Camera, Track, Interactive Events & Overlays */}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[0.52rem] uppercase tracking-[0.18em] text-white/45">
                  Cam
                </span>
                {CAMERA_PRESETS.map((cam) => {
                  const active = trackTarget === "free" && cameraPreset === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => {
                        setCinemaTour(false);
                        setCameraPreset(cam.id);
                      }}
                      title={cam.title}
                      className={`px-1.5 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] transition ${
                        active
                          ? "border border-amber-300/55 bg-amber-300/20 text-amber-100"
                          : "border border-white/10 bg-white/[0.03] text-white/60 hover:border-white/25 hover:text-white/90"
                      }`}
                    >
                      {cam.label}
                    </button>
                  );
                })}

                <div className="mx-0.5 h-3.5 w-px bg-white/15" />

                <span className="font-mono text-[0.52rem] uppercase tracking-[0.18em] text-white/45">
                  Track
                </span>
                {TRACK_TARGETS.map((tr) => {
                  const active = trackTarget === tr.id;
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => {
                        setCinemaTour(false);
                        setTrackTarget(tr.id);
                      }}
                      title={tr.title}
                      className={`px-1.5 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] transition ${
                        active
                          ? "border border-sky-300/55 bg-sky-400/20 text-sky-100"
                          : "border border-white/10 bg-white/[0.03] text-white/60 hover:border-white/25 hover:text-white/90"
                      }`}
                    >
                      {tr.label}
                    </button>
                  );
                })}
              </div>

              {/* Phase 4 Interactive Cosmic Events & Cinema Tour */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCinemaTour(false);
                    fireEvent("theia");
                  }}
                  title="Launch Mars-sized protoplanet Theia on a grazing collision with Proto-Earth"
                  className="border border-orange-400/40 bg-orange-500/15 px-2 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] text-orange-200 transition hover:bg-orange-500/30"
                >
                  ✦ Theia Impact
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCinemaTour(false);
                    fireEvent("comets");
                  }}
                  title="Launch 64 eccentric icy Kuiper comets with glowing anti-solar tails"
                  className="border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] text-cyan-200 transition hover:bg-cyan-500/30"
                >
                  ☄ Comets
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCinemaTour(false);
                    fireEvent("rogue");
                  }}
                  title="Send a massive interstellar rogue giant slicing through the solar system"
                  className="border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] text-purple-200 transition hover:bg-purple-500/30"
                >
                  ◎ Rogue Flyby
                </button>
                <button
                  type="button"
                  onClick={toggleCinemaTour}
                  title="Guided 10-epoch cosmic documentary tour with automated camera framing & events"
                  className={`px-2 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] transition ${
                    cinemaTour
                      ? "border border-amber-300/70 bg-amber-400/30 text-amber-100"
                      : "border border-white/15 bg-white/5 text-white/75 hover:border-amber-300/40 hover:text-amber-100"
                  }`}
                >
                  {cinemaTour ? "■ Stop Tour" : "▶ Cinema Tour"}
                </button>
                <button
                  type="button"
                  onClick={toggleSpawnMode}
                  title="Click anywhere in the disk to spawn a custom Keplerian protoplanet or ice world"
                  className={`px-1.5 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] transition ${
                    spawnMode
                      ? "border border-rose-300/65 bg-rose-500/25 text-rose-100"
                      : "border border-white/10 bg-white/[0.03] text-white/60 hover:text-white/90"
                  }`}
                >
                  {spawnMode ? "＋ Spawn ON" : "＋ Spawn"}
                </button>
                <button
                  type="button"
                  onClick={toggleAudio}
                  title="Toggle procedural Web Audio cosmic soundscape & impact rumble"
                  className={`px-1.5 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] transition ${
                    audioEnabled
                      ? "border border-amber-300/60 bg-amber-400/20 text-amber-100"
                      : "border border-white/10 bg-white/[0.03] text-white/55 hover:text-white/90"
                  }`}
                >
                  {audioEnabled ? "♪ Audio ON" : "♪ Audio"}
                </button>
                <button
                  type="button"
                  onClick={toggleShowLabels}
                  title="Toggle floating 3D world labels"
                  className={`px-1.5 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] transition ${
                    showLabels
                      ? "border border-white/35 bg-white/15 text-white"
                      : "border border-white/10 bg-white/[0.03] text-white/50 hover:text-white/85"
                  }`}
                >
                  Labels
                </button>
                <button
                  type="button"
                  onClick={toggleShowOverlays}
                  title="Toggle Frost Line (2.7 AU, cyan) & Habitable Zone (1.0 AU, emerald) rings"
                  className={`px-1.5 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] transition ${
                    showOverlays
                      ? "border border-emerald-300/55 bg-emerald-400/20 text-emerald-100"
                      : "border border-white/10 bg-white/[0.03] text-white/50 hover:text-white/85"
                  }`}
                >
                  Frost / HZ
                </button>
                <button
                  type="button"
                  onClick={cycleColorGrade}
                  title="Cycle cinema color grading preset (IMAX → JWST → Cassini → Natural)"
                  className="border border-violet-300/45 bg-violet-400/15 px-1.5 py-0.5 font-mono text-[0.54rem] uppercase tracking-[0.12em] text-violet-100 transition hover:bg-violet-400/30"
                >
                  ◐ {colorGrade}
                </button>
              </div>
            </div>

            {/* Row 2: 10 Cosmic Epoch Chapters */}
            <div className="mb-2 grid grid-cols-5 gap-1 sm:grid-cols-10">
              {GENESIS_CHAPTERS.map((ch) => {
                const active = epoch.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setCinemaTour(false);
                      setTimelineT(ch.t);
                    }}
                    title={`${ch.title} (${ch.subtitle})`}
                    className={`truncate px-1.5 py-1 text-center font-mono text-[0.55rem] uppercase tracking-[0.1em] transition ${
                      active
                        ? "border border-amber-300/60 bg-amber-300/20 text-amber-100"
                        : "border border-white/5 bg-white/[0.02] text-white/55 hover:border-white/20 hover:text-white/90"
                    }`}
                  >
                    {ch.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Row 3: Playback, Auto-Scroll, Scrubber, Speed & Reseed */}
            <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
              <button
                type="button"
                onClick={togglePlaying}
                className="w-16 shrink-0 border border-amber-300/35 bg-amber-300/15 py-1.5 font-mono text-[0.625rem] uppercase tracking-[0.18em] text-amber-100 transition hover:bg-amber-300/25"
              >
                {playing ? "Pause" : "Play"}
              </button>

              <button
                type="button"
                onClick={toggleAutoAdvance}
                title="Automatically advance timeline across all 10 epochs"
                className={`shrink-0 border px-2 py-1.5 font-mono text-[0.56rem] uppercase tracking-[0.14em] transition ${
                  autoAdvance
                    ? "border-sky-300/55 bg-sky-400/20 text-sky-100"
                    : "border-white/15 bg-white/5 text-white/55 hover:text-white/85"
                }`}
              >
                {autoAdvance ? "Auto-Scroll ON" : "Auto-Scroll"}
              </button>

              <input
                type="range"
                min={0}
                max={1}
                step={0.001}
                value={timelineT}
                onChange={(e) => {
                  setCinemaTour(false);
                  setTimelineT(parseFloat(e.target.value));
                }}
                aria-label="12.6 billion year cosmic formation timeline"
                className="h-1.5 w-full cursor-pointer accent-amber-400"
              />

              <div className="flex shrink-0 items-center gap-1">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    className={`px-1.5 py-1 font-mono text-[0.58rem] transition ${
                      speed === s
                        ? "border border-amber-300/45 bg-amber-300/20 text-amber-100"
                        : "border border-white/10 text-white/55 hover:text-white/85"
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setCinemaTour(false);
                  resetSim(Math.floor(Math.random() * 100000));
                }}
                title="Regenerate timeline with a new random seed"
                className="shrink-0 border border-white/15 bg-white/5 px-2.5 py-1.5 font-mono text-[0.58rem] uppercase tracking-[0.16em] text-white/75 transition hover:border-white/35 hover:text-white"
              >
                Reseed
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
