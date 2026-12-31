import { useEffect } from "react";
import { useStore } from "@/store";
import { usePreferences } from "@/components/Preferences";
import { scheduleFocusNarration, stopNarration, useVoice } from "@/lib/voice";

/**
 * Listens for focus changes (starting with the Sun) and triggers the consistent
 * futuristic female AI narration after 1 second, with a sleek live status pill.
 */
export function VoiceNarrator() {
  const focus = useStore((s) => s.focus);
  const viewMode = useStore((s) => s.viewMode);
  const deepSpace = usePreferences((s) => s.deepSpace);
  const speaking = useVoice((s) => s.speaking);
  const activeLabel = useVoice((s) => s.activeLabel);
  const stop = useVoice((s) => s.stop);

  useEffect(() => {
    if (deepSpace || viewMode !== "orbit") {
      stopNarration();
      return;
    }
    // Speak details 1 second after focusing an object with a registered script (currently Sun)
    scheduleFocusNarration(focus, 1000);
    return () => {
      stopNarration();
    };
  }, [focus, viewMode, deepSpace]);

  if (!speaking || !activeLabel) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto fixed left-1/2 top-4 z-40 flex -translate-x-1/2 items-center gap-2.5 border border-sky-300/40 bg-black/75 px-3.5 py-1.5 font-mono text-[0.625rem] uppercase tracking-[0.18em] text-sky-100 shadow-[0_0_24px_rgba(56,189,248,0.22)] backdrop-blur-md"
    >
      <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
        <span className="h-2 w-[2px] animate-pulse bg-sky-300" />
        <span className="h-3 w-[2px] animate-pulse bg-cyan-200 [animation-delay:120ms]" />
        <span className="h-1.5 w-[2px] animate-pulse bg-sky-300 [animation-delay:240ms]" />
        <span className="h-2.5 w-[2px] animate-pulse bg-cyan-200 [animation-delay:360ms]" />
      </span>
      <span className="text-sky-300/80">SOL AI</span>
      <span className="text-white/30">·</span>
      <span className="text-white/90">{activeLabel}</span>
      <button
        type="button"
        onClick={stop}
        className="ml-1 border border-white/20 px-1.5 py-0.5 text-[0.5625rem] text-white/65 transition hover:border-sky-300/60 hover:text-white"
        title="Stop voice narration"
      >
        Stop
      </button>
    </div>
  );
}
