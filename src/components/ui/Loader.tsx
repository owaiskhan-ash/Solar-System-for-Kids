import { useEffect, useState } from "react";
import { useProgress } from "@react-three/drei";

export function Loader() {
  const { active, progress } = useProgress();
  const [done, setDone] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!active && progress >= 100) {
      const t = window.setTimeout(() => setDone(true), 500);
      const h = window.setTimeout(() => setHidden(true), 1600);
      return () => {
        window.clearTimeout(t);
        window.clearTimeout(h);
      };
    }
  }, [active, progress]);

  // Safety net: never trap the visitor behind the splash.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDone(true);
      setHidden(true);
    }, 16000);
    return () => window.clearTimeout(t);
  }, []);

  if (hidden) return null;
  const pct = Math.round(progress);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black transition-opacity duration-1000 ${done ? "pointer-events-none opacity-0" : "opacity-100"}`}
    >
      <div className="relative mb-10 h-40 w-40">
        <div className="absolute inset-0 animate-[spin_14s_linear_infinite] rounded-full border border-white/10" />
        <div className="absolute inset-4 animate-[spin_9s_linear_infinite_reverse] rounded-full border border-dashed border-white/15" />
        <div className="absolute inset-10 animate-[spin_5s_linear_infinite] rounded-full border border-white/20" />
        <div className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-amber-200 via-orange-400 to-red-600 shadow-[0_0_60px_18px_rgba(255,150,40,0.45)]" />
        <div className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400 shadow-[0_0_12px_3px_rgba(80,160,255,0.8)]" />
      </div>
      <h1 className="font-display text-5xl font-light tracking-[0.5em] text-white">SOL</h1>
      <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.35em] text-white/50">Decoding 4K planetary textures</p>
      <div className="mt-8 h-px w-72 overflow-hidden bg-white/10">
        <div className="h-full bg-gradient-to-r from-sky-400 via-white to-amber-300 transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-3 font-mono text-xs tabular-nums text-white/60">{pct}%</p>
    </div>
  );
}
