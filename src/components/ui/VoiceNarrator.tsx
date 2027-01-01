import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/store";
import { useCompareStore } from "@/lib/compareStore";
import { usePreferences } from "@/components/Preferences";
import { VoiceVisualCard } from "./VoiceVisualCard";
import {
  DEFAULT_NARRATION_DELAY_MS,
  getLivePlaybackTime,
  getVoiceWaveformBins,
  playCallout,
  scheduleFocusNarration,
  setOnNarrationComplete,
  stopNarration,
  TOUR_STOPS,
  triggerFocusNarration,
  useVoice,
} from "@/lib/voice";

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}

function wordWeight(w: string): number {
  let wt = Math.max(2.4, w.replace(/[^a-zA-Z0-9]/g, "").length * 0.9 + 1.4);
  if (/[,;:]$/.test(w)) wt += 2.6;
  else if (/[.!?]$/.test(w)) wt += 4.2;
  return wt;
}

interface SyncedCaption {
  words: string[];
  activeWordIdx: number;
}

/**
 * Split narration into sentences & words and map live playback time to the exact
 * active sentence and currently spoken word index (accounting for ~1.6s hall reverb tail).
 */
function getSyncedCaption(
  text: string | null,
  liveTime: number,
  duration: number,
  usingAudio: boolean,
): SyncedCaption | null {
  if (!text) return null;
  const sentences = text.match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  const sWords = sentences.map((s) => s.split(/\s+/).filter(Boolean));
  const sWeights = sWords.map((ws) => ws.reduce((acc, w) => acc + wordWeight(w), 0) || 1);
  const totalWeight = sWeights.reduce((a, b) => a + b, 0) || 1;

  // Subtle +0.14s anticipation lead so each word illuminates just before Kore speaks it
  const estDur = usingAudio && duration > 0 ? Math.max(1.5, duration - 1.25) : Math.max(4, text.length / 14.5);
  const leadTime = liveTime + 0.08;
  const frac = Math.min(0.9999, Math.max(0, leadTime / estDur));
  const targetW = frac * totalWeight;

  let accS = 0;
  for (let si = 0; si < sWords.length; si++) {
    const sw = sWeights[si];
    if (targetW <= accS + sw || si === sWords.length - 1) {
      const localW = targetW - accS;
      const ws = sWords[si];
      let accW = 0;
      let activeIdx = ws.length - 1;
      for (let wi = 0; wi < ws.length; wi++) {
        accW += wordWeight(ws[wi]);
        if (localW <= accW) {
          activeIdx = wi;
          break;
        }
      }
      return { words: ws, activeWordIdx: activeIdx };
    }
    accS += sw;
  }
  return { words: sWords[0] ?? [text], activeWordIdx: 0 };
}

/* ---------- Auto-Guided Grand Solar System Tour Controls ---------- */
let tourAdvanceTimer: number | null = null;

function clearTourTimer() {
  if (tourAdvanceTimer !== null) {
    window.clearTimeout(tourAdvanceTimer);
    tourAdvanceTimer = null;
  }
}

export function stopGrandTour(silent = false) {
  clearTourTimer();
  const st = useVoice.getState();
  if (st.tourActive) {
    useVoice.setState({ tourActive: false, tourIndex: 0 });
    if (!silent) stopNarration();
  }
}

export function startGrandTour() {
  clearTourTimer();
  if (!useVoice.getState().enabled) {
    useVoice.getState().setEnabled(true);
  }
  // Ensure we're in Solar System orbit mode (not Deep Space)
  if (usePreferences.getState().deepSpace) {
    usePreferences.setState({ deepSpace: false });
  }
  useVoice.setState({ tourActive: true, tourIndex: 0 });
  playCallout("tour_start");
  const firstId = TOUR_STOPS[0];
  useStore.getState().setFocus(firstId);
  // Give the 2.5s "Initiating grand solar system tour" callout room to finish cleanly
  triggerFocusNarration(firstId, 1900);
}

export function nextGrandTourStop() {
  clearTourTimer();
  const st = useVoice.getState();
  if (!st.tourActive) return;
  const nextIdx = st.tourIndex + 1;
  if (nextIdx >= TOUR_STOPS.length) {
    useVoice.setState({ tourActive: false, tourIndex: 0 });
    stopNarration();
    playCallout("tour_complete");
    useStore.getState().setFocus(null);
    return;
  }
  const nextId = TOUR_STOPS[nextIdx];
  useVoice.setState({ tourIndex: nextIdx });
  useStore.getState().setFocus(nextId);
  triggerFocusNarration(nextId, 1000);
}

/**
 * Live 12-bar audio-reactive waveform driven by Web Audio AnalyserNode.
 */
function LiveWaveform({ active, paused }: { active: boolean; paused: boolean }) {
  const [bins, setBins] = useState<number[]>(() => new Array(12).fill(0.16));

  useEffect(() => {
    if (!active || paused) {
      setBins(new Array(12).fill(0.16));
      return;
    }
    let raf = 0;
    const tick = () => {
      setBins(getVoiceWaveformBins(12));
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [active, paused]);

  return (
    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden="true">
      {bins.map((v, i) => (
        <span
          key={i}
          className={`w-[2px] transition-[height] duration-75 ${
            paused ? "bg-sky-300/35" : i % 2 === 0 ? "bg-sky-300" : "bg-cyan-200"
          }`}
          style={{ height: `${Math.round(Math.max(16, Math.min(100, v * 100)))}%` }}
        />
      ))}
    </span>
  );
}

/**
 * Listens for Solar System focus & Deep Space mode changes, runs the Auto-Guided Tour,
 * and renders the live audio-reactive SOL AI player pill + synchronized sci-fi subtitles.
 */
export function VoiceNarrator() {
  const focus = useStore((s) => s.focus);
  const viewMode = useStore((s) => s.viewMode);
  const deepSpace = usePreferences((s) => s.deepSpace);
  const compareFocusedId = useCompareStore((s) => s.focusedId);
  const compareMode = useCompareStore((s) => s.mode);
  const compareCinemaTour = useCompareStore((s) => s.cinemaTour);
  const prevDeepRef = useRef<string | null>(null);

  const speaking = useVoice((s) => s.speaking);
  const paused = useVoice((s) => s.paused);
  const activeLabel = useVoice((s) => s.activeLabel);
  const activeText = useVoice((s) => s.activeText);
  const usingAudio = useVoice((s) => s.usingAudio);
  const currentTime = useVoice((s) => s.currentTime);
  const duration = useVoice((s) => s.duration);
  const subtitlesEnabled = useVoice((s) => s.subtitlesEnabled);
  const tourActive = useVoice((s) => s.tourActive);
  const tourIndex = useVoice((s) => s.tourIndex);

  const togglePause = useVoice((s) => s.togglePause);
  const toggleSubtitles = useVoice((s) => s.toggleSubtitles);
  const rewind = useVoice((s) => s.rewind);
  const seekTo = useVoice((s) => s.seekTo);
  const stop = useVoice((s) => s.stop);

  // Hook natural narration end → advance Auto-Guided Tour after a 2.4s admiration pause
  useEffect(() => {
    setOnNarrationComplete(() => {
      const st = useVoice.getState();
      if (!st.tourActive) return;
      clearTourTimer();
      tourAdvanceTimer = window.setTimeout(() => {
        tourAdvanceTimer = null;
        if (useVoice.getState().tourActive) {
          nextGrandTourStop();
        }
      }, 400);
    });
    return () => {
      setOnNarrationComplete(null);
      clearTourTimer();
    };
  }, []);

  // Cancel tour cleanly if user manually focuses a different object or enters Deep Space
  useEffect(() => {
    const st = useVoice.getState();
    if (!st.tourActive) return;
    if (deepSpace || focus !== TOUR_STOPS[st.tourIndex]) {
      stopGrandTour(true);
    }
  }, [focus, deepSpace]);

  // Schedule narration for Solar System focus OR Deep Space anomalies (Black Hole, Magnetar, Pulsar)
  useEffect(() => {
    if (deepSpace) {
      const wasSolar = prevDeepRef.current === null;
      prevDeepRef.current = deepSpace;
      const targetId = `deep:${deepSpace}`;
      if (wasSolar) {
        playCallout("deepspace");
        scheduleFocusNarration(targetId, 2600);
      } else {
        scheduleFocusNarration(targetId, DEFAULT_NARRATION_DELAY_MS);
      }
      return;
    }

    prevDeepRef.current = null;
    if (viewMode === "compare") {
      if (compareMode === "lineup" && compareFocusedId) {
        // Trigger dedicated Size & Mind-Boggling Fact narration + synced flashcards right as camera glides in!
        scheduleFocusNarration(`compare:${compareFocusedId}`, 650);
      } else {
        stopNarration();
      }
      return;
    }
    if (viewMode !== "orbit") {
      stopNarration();
      return;
    }
    scheduleFocusNarration(focus, DEFAULT_NARRATION_DELAY_MS);
  }, [focus, viewMode, deepSpace, compareFocusedId, compareMode]);

  useEffect(() => () => {
    clearTourTimer();
    stopNarration();
  }, []);

  const [liveTime, setLiveTime] = useState(0);
  const speechStartRef = useRef<number>(0);

  useEffect(() => {
    speechStartRef.current = performance.now();
    setLiveTime(0);
  }, [activeText]);

  useEffect(() => {
    if (!speaking || paused) return;
    let raf = 0;
    const tick = () => {
      if (usingAudio) {
        setLiveTime(getLivePlaybackTime());
      } else {
        setLiveTime((performance.now() - speechStartRef.current) / 1000);
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [speaking, paused, usingAudio]);

  const caption = useMemo(
    () => getSyncedCaption(activeText, usingAudio ? (liveTime || currentTime) : liveTime, duration, usingAudio),
    [activeText, liveTime, currentTime, duration, usingAudio],
  );

  const showPill = (speaking || paused) && Boolean(activeLabel);
  const showTourTransit = tourActive && !showPill;

  if (!showPill && !showTourTransit) return null;

  const pct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const currentTourStopName = TOUR_STOPS[tourIndex]?.toUpperCase() ?? "";

  return (
    <>
      {/* Top-center live SOL AI voice player & Tour HUD pill */}
      <div
        role="status"
        aria-live="polite"
        className={`vg-pill pointer-events-auto fixed left-1/2 z-40 flex -translate-x-1/2 flex-col overflow-hidden font-mono text-[0.625rem] uppercase tracking-[0.14em] text-sky-50 ${viewMode === "compare" ? "top-14 sm:top-14" : "top-4"}`}
      >
        <div className="flex items-center gap-2 px-3 py-1.5">
          <LiveWaveform active={speaking} paused={paused || showTourTransit} />

          {tourActive && (
            <span className="rounded-full border border-amber-300/45 bg-amber-400/20 px-2 py-0.5 text-[0.5625rem] text-amber-200">
              Tour {tourIndex + 1}/{TOUR_STOPS.length}
            </span>
          )}

          <span className="text-sky-300/85">SOL AI</span>
          <span className="text-white/30">·</span>
          <span className="max-w-[125px] truncate text-white/95 sm:max-w-[175px]">
            {showPill ? activeLabel : `Approaching ${currentTourStopName}`}
          </span>

          {showPill && usingAudio && duration > 0 && (
            <span className="hidden tabular-nums text-[0.5625rem] text-white/50 sm:inline">
              {fmtTime(currentTime)} / {fmtTime(duration)}
            </span>
          )}

          <div className="ml-1 flex items-center gap-1">
            {showPill && usingAudio && (
              <button
                type="button"
                onClick={() => rewind(5)}
                className="rounded-full border border-white/15 bg-white/[0.08] px-2 py-0.5 text-[0.5625rem] text-sky-100 transition hover:border-sky-300/65 hover:bg-sky-400/15"
                title="Rewind 5 seconds"
              >
                ↺ -5s
              </button>
            )}

            {showPill && (
              <button
                type="button"
                onClick={togglePause}
                className="rounded-full border border-sky-300/45 bg-sky-400/24 px-2.5 py-0.5 text-[0.5625rem] text-sky-100 transition hover:border-sky-300/80 hover:bg-sky-400/25"
                title={paused ? "Resume voice narration" : "Pause voice narration"}
              >
                {paused ? "▶ Resume" : "❚❚ Pause"}
              </button>
            )}

            {(tourActive || (viewMode === "compare" && compareCinemaTour)) && (
              <button
                type="button"
                onClick={() => {
                  if (tourActive) nextGrandTourStop();
                  else useCompareStore.getState().skipTourNext();
                }}
                className="rounded-full border border-amber-300/45 bg-amber-400/18 px-2 py-0.5 text-[0.5625rem] text-amber-100 transition hover:border-amber-300/80 hover:bg-amber-400/20"
                title="Skip to next tour destination"
              >
                ⏭ Next
              </button>
            )}

            <button
              type="button"
              onClick={toggleSubtitles}
              aria-pressed={subtitlesEnabled}
              className={`rounded-full border px-2 py-0.5 text-[0.5625rem] transition ${
                subtitlesEnabled
                  ? "border-sky-300/55 bg-sky-400/20 text-sky-100"
                  : "border-white/20 text-white/45 hover:border-white/45 hover:text-white"
              }`}
              title={subtitlesEnabled ? "Hide sci-fi subtitles" : "Show sci-fi subtitles"}
            >
              CC
            </button>

            <button
              type="button"
              onClick={() => {
                if (tourActive) stopGrandTour();
                else {
                  if (viewMode === "compare" && compareCinemaTour) {
                    useCompareStore.getState().setCinemaTour(false);
                  }
                  stop();
                }
              }}
              className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[0.5625rem] text-white/70 transition hover:border-white/50 hover:text-white"
              title={tourActive || (viewMode === "compare" && compareCinemaTour) ? "End guided tour" : "Stop voice narration"}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Interactive progress/scrub bar */}
        {showPill && usingAudio && duration > 0 && (
          <div
            role="slider"
            aria-label="Voice narration progress"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
              seekTo(frac * duration);
            }}
            className="h-1.5 w-full cursor-pointer bg-white/10 transition hover:h-2"
            title="Click anywhere on bar to seek"
          >
            <div
              className="h-full bg-gradient-to-r from-sky-400 to-cyan-200 transition-[width] duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
      </div>

      {/* Timed Liquid Glass Visual Callout Card with Animated Mini-Diagrams */}
      {showPill && (
        <VoiceVisualCard
          focusId={deepSpace ? `deep:${deepSpace}` : viewMode === "compare" && compareFocusedId ? `compare:${compareFocusedId}` : focus}
          liveTime={usingAudio ? (liveTime || currentTime) : liveTime}
          duration={duration}
          usingAudio={usingAudio}
          text={activeText}
          topClass={viewMode === "compare" ? "top-[104px]" : "top-[68px]"}
        />
      )}

      {/* Synchronized Sci-Fi Subtitles HUD bar (positioned cleanly above bottom time bar) */}
      {showPill && subtitlesEnabled && caption && (
        <div
          aria-live="off"
          className="pointer-events-none fixed bottom-[148px] left-1/2 z-30 w-[min(660px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-2xl border border-white/15 bg-black/[0.05] px-6 py-3 text-center backdrop-blur-md backdrop-brightness-[0.68] sm:bottom-[162px]"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/75 to-transparent" />
          <div className="mb-1.5 flex items-center justify-center gap-2 font-mono text-[0.5625rem] uppercase tracking-[0.3em] text-sky-300/80">
            <span>SOL AI · {activeLabel}</span>
            {paused && <span className="text-amber-200/90">· PAUSED</span>}
          </div>
          <p className="font-display text-[1rem] font-light leading-[1.55] tracking-[0.04em] [text-shadow:0_2px_10px_rgba(0,0,0,0.98),0_0_22px_rgba(0,0,0,0.9)] sm:text-[1.125rem]">
            {caption.words.map((w, idx) => (
              <span
                key={idx}
                className={
                  idx === caption.activeWordIdx
                    ? "text-sky-200 drop-shadow-[0_0_12px_rgba(56,189,248,0.85)] transition-all duration-300 ease-out"
                    : idx < caption.activeWordIdx
                      ? "text-white/92 transition-all duration-300 ease-out"
                      : idx === caption.activeWordIdx + 1
                        ? "text-white/55 transition-all duration-300 ease-out"
                        : "text-white/34 transition-all duration-300 ease-out"
                }
              >
                {w}{idx < caption.words.length - 1 ? " " : ""}
              </span>
            ))}
          </p>
        </div>
      )}
    </>
  );
}
