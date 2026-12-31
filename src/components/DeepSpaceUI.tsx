import type { PointerEvent } from "react";

export function DossierRow({ k, v, accent }: { k: string; v: string; accent?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/[0.07] py-1">
      <span className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-white/40">{k}</span>
      <span className="text-right text-[0.6875rem] tabular-nums" style={{ color: accent ?? "rgba(255,255,255,0.88)" }}>
        {v}
      </span>
    </div>
  );
}

export function SmoothSlider({
  label,
  value,
  min,
  max,
  step = "any",
  display,
  onChange,
  hint,
  accentClass = "accent-sky-300",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number | "any";
  display: string;
  onChange: (v: number) => void;
  hint?: string;
  accentClass?: string;
}) {
  const stop = (e: PointerEvent) => e.stopPropagation();
  return (
    <label className="block select-none" title={hint} onPointerDown={stop} onPointerMove={stop}>
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-white/45">{label}</span>
        <span className="font-mono text-[0.625rem] tabular-nums text-white/80">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className={`mt-1 h-4 w-full cursor-pointer touch-none ${accentClass}`}
      />
    </label>
  );
}
