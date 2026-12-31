import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/store";
import { usePreferences } from "@/components/Preferences";
import {
  DEFAULT_NARRATION_DELAY_MS,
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

/**
 * Split narration text into clean sentences and return the active sentence
 * proportional to current playback progress (accounting for the ~1.6s hall reverb tail).
 */
function getSyncedSentence(text: string | null, currentTime: number, duration: number, usingAudio: boolean): string {
  if (!text) return "";
  const sentences = text.match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  if (sentences.length <= 1 || !usingAudio || duration <= 0) {
    return sentences[0] ?? text;
  }
  const speechDur = Math.max(1.5, duration - 1.6);
  const frac = Math.min(0.999, Math.max(0, currentTime / speechDur));
  const totalChars = sentences.reduce((acc, s) => acc + s.length, 0) || 1;
  let acc = 0;
  for (let i = 0; i < sentences.length; i++) {
    acc += sentences[i].length / totalChars;
    if (frac <= acc) return sentences[i];
  }
  return sentences[sentences.length - 1];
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
  triggerFocusNarration(firstId, 2800);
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
  triggerFocusNarration(nextId, DEFAULT_NARRATION_DELAY_MS);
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
      }, 2400);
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
    if (viewMode !== "orbit") {
      stopNarration();
      return;
    }
    scheduleFocusNarration(focus, DEFAULT_NARRATION_DELAY_MS);
  }, [focus, viewMode, deepSpace]);

  useEffect(() => () => {
    clearTourTimer();
    stopNarration();
  }, []);

  const subtitle = useMemo(
    () => getSyncedSentence(activeText, currentTime, duration, usingAudio),
    [activeText, currentTime, duration, usingAudio],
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
        className="pointer-events-auto fixed left-1/2 top-4 z-40 flex -translate-x-1/2 flex-col overflow-hidden border border-sky-300/40 bg-black/82 font-mono text-[0.625rem] uppercase tracking-[0.15em] text-sky-100 shadow-[0_0_26px_rgba(56,189,248,0.22)] backdrop-blur-md"
      >
        <div className="flex items-center gap-2 px-3 py-1.5">
          <LiveWaveform active={speaking} paused={paused || showTourTransit} />

          {tourActive && (
            <span className="border border-amber-300/45 bg-amber-400/15 px-1.5 py-0.5 text-[0.5625rem] text-amber-200">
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
                className="border border-white/20 bg-white/[0.04] px-1.5 py-0.5 text-[0.5625rem] text-sky-100 transition hover:border-sky-300/65 hover:bg-sky-400/15"
                title="Rewind 5 seconds"
              >
                ↺ -5s
              </button>
            )}

            {showPill && (
              <button
                type="button"
                onClick={togglePause}
                className="border border-sky-300/45 bg-sky-400/15 px-2 py-0.5 text-[0.5625rem] text-sky-100 transition hover:border-sky-300/80 hover:bg-sky-400/25"
                title={paused ? "Resume voice narration" : "Pause voice narration"}
              >
                {paused ? "▶ Resume" : "❚❚ Pause"}
              </button>
            )}

            {tourActive && (
              <button
                type="button"
                onClick={nextGrandTourStop}
                className="border border-amber-300/40 bg-amber-400/10 px-1.5 py-0.5 text-[0.5625rem] text-amber-100 transition hover:border-amber-300/80 hover:bg-amber-400/20"
                title="Skip to next tour destination"
              >
                ⏭ Next
              </button>
            )}

            <button
              type="button"
              onClick={toggleSubtitles}
              aria-pressed={subtitlesEnabled}
              className={`border px-1.5 py-0.5 text-[0.5625rem] transition ${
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
                else stop();
              }}
              className="border border-white/20 px-1.5 py-0.5 text-[0.5625rem] text-white/60 transition hover:border-white/50 hover:text-white"
              title={tourActive ? "End guided tour" : "Stop voice narration"}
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

      {/* Synchronized Sci-Fi Subtitles HUD bar */}
      {showPill && subtitlesEnabled && subtitle && (
        <div
          aria-live="off"
          className="pointer-events-none fixed bottom-[86px] left-1/2 z-30 w-[min(640px,calc(100vw-32px))] -translate-x-1/2 border border-sky-300/25 border-t-sky-300/60 bg-black/75 px-4 py-2.5 text-center backdrop-blur-md shadow-[0_0_24px_rgba(0,0,0,0.65)]"
        >
          <div className="mb-1 flex items-center justify-center gap-2 font-mono text-[0.55rem] uppercase tracking-[0.26em] text-sky-300/75">
            <span>SOL AI · {activeLabel}</span>
            {paused && <span className="text-amber-200/90">· PAUSED</span>}
          </div>
          <p className="text-[0.8125rem] leading-relaxed tracking-[0.015em] text-white/92 sm:text-[0.875rem]">
            {subtitle}
          </p>
        </div>
      )}
    </>
  );
}
