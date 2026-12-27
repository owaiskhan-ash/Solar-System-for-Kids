import { useEffect, useState } from "react";
import { useProgress } from "@react-three/drei";

/** Cinematic loading splash. Shown once while the planet + probe assets decode. */
export function Loader() {
  const { active, progress } = useProgress();
  const [done, setDone] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!active && progress >= 100) {
      const t = window.setTimeout(() => setDone(true), 600);
      const h = window.setTimeout(() => setHidden(true), 1700);
      return () => {
        window.clearTimeout(t);
        window.clearTimeout(h);
      };
    }
  }, [active, progress]);

  // Safety net: never trap the visitor behind the splash if no loader reports progress.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDone(true);
      setHidden(true);
    }, 16000);
    return () => window.clearTimeout(t);
  }, []);

  if (hidden) return null;
  const pct = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#04050a] transition-opacity duration-1000 ${
        done ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative mb-10 grid h-44 w-44 place-items-center">
        <div className="absolute inset-0 animate-[spin_18s_linear_infinite] rounded-full border border-white/8" />
        <div className="absolute inset-6 animate-[spin_11s_linear_infinite_reverse] rounded-full border border-dashed border-white/12" />
        <div className="absolute inset-12 animate-[spin_7s_linear_infinite] rounded-full border border-ember/25" />
        <div className="absolute left-1/2 top-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-amber-100 via-ember to-orange-600 shadow-[0_0_70px_20px_rgba(243,193,124,0.35)]" />
        <div className="absolute left-[78%] top-[24%] h-2 w-2 rounded-full bg-sky-300 shadow-[0_0_12px_3px_rgba(120,180,255,0.75)]" />
        <div className="absolute left-[20%] top-[68%] h-1.5 w-1.5 rounded-full bg-stone-300 shadow-[0_0_8px_2px_rgba(200,200,200,0.45)]" />
      </div>

      <div className="text-center">
        <h1 className="font-display text-[54px] leading-none tracking-[0.35em] text-ivory">SOL</h1>
        <p className="mt-3 font-mono text-[9.5px] uppercase tracking-[0.32em] text-white/40">
          Interplanetary field guide
        </p>
      </div>

      <div className="mt-9 h-px w-64 overflow-hidden bg-white/10 sm:w-80">
        <div
          className="h-full bg-gradient-to-r from-ember via-ivory to-sky-300 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-3 font-mono text-[9.5px] uppercase tracking-[0.24em] text-white/38">
        Decoding planetary &amp; probe textures · <span className="tabular-nums text-white/70">{pct}%</span>
      </p>
    </div>
  );
}
