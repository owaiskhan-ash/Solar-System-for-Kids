import { useState } from "react";
import { MOON_LANDMARKS, MOON_LAYERS, type MoonLayerMode } from "@/data/moon";
import { useStore } from "@/store";

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  hint?: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-white/45">{label}</span>
        <span className="font-mono text-[10px] tabular-nums text-white/80">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="slider mt-1.5 w-full"
        title={hint}
      />
    </div>
  );
}

function Pill({
  active,
  onClick,
  children,
  title,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`rounded-none border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] transition ${
        active
          ? "border-amber-200/50 bg-amber-200/15 text-amber-100 shadow-[0_0_12px_rgba(255,220,150,0.25)]"
          : "border-white/10 bg-white/[0.03] text-white/45 hover:border-white/30 hover:text-white/85"
      }`}
    >
      {children}
    </button>
  );
}

const KIND_DOT: Record<string, string> = {
  crater: "#fde68a",
  maria: "#a5b4fc",
  landing: "#7dd3fc",
  basin: "#c4b5fd",
};

/**
 * MOON LAB — hyper-real Moon control deck (Moon focus only).
 * Lives bottom-left; the centered time dock stays clear on wide screens.
 */
export function MoonLab() {
  const focus = useStore((s) => s.focus);
  const moonRelief = useStore((s) => s.moonRelief);
  const moonDetail = useStore((s) => s.moonDetail);
  const moonRoughness = useStore((s) => s.moonRoughness);
  const moonTerminator = useStore((s) => s.moonTerminator);
  const moonEarthshine = useStore((s) => s.moonEarthshine);
  const moonLayer = useStore((s) => s.moonLayer);
  const moonCompare = useStore((s) => s.moonCompare);
  const moonAutoOrbit = useStore((s) => s.moonAutoOrbit);
  const moonLabels = useStore((s) => s.moonLabels);
  const setMoonLab = useStore((s) => s.setMoonLab);
  const gotoMoonLandmark = useStore((s) => s.gotoMoonLandmark);
  const [open, setOpen] = useState(true);
  const [showLandmarks, setShowLandmarks] = useState(true);

  const showLabs = useStore((s) => s.hudCards.labs);
  if (focus !== "moon" || !showLabs) return null;

  return (
    <div className="pointer-events-auto absolute bottom-[150px] left-3 right-3 z-20 sm:right-auto md:bottom-6 md:left-6 md:w-[288px]">
      <div className="mx-auto w-full max-w-[288px] md:mx-0 md:max-w-none">
      <div className="hud-panel overflow-hidden rounded-none border border-amber-100/15 bg-black/60 shadow-[0_8px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl">
        {/* header */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left"
        >
          <span>
            <span className="font-mono text-[9px] uppercase tracking-[0.3em] text-amber-100/70">
              ◐ Moon Lab · Hyper-real
            </span>
            <span className="mt-0.5 block font-mono text-[8px] uppercase tracking-[0.15em] text-white/35">
              LROC-style albedo · LOLA-style relief · Hapke light
            </span>
          </span>
          <span className="font-mono text-sm text-white/50">{open ? "–" : "+"}</span>
        </button>

        {open ? (
          <div className="max-h-[46vh] space-y-4 overflow-y-auto px-4 pb-4">
            {/* layers */}
            <div>
              <div className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">
                Texture layers
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MOON_LAYERS.map((l) => (
                  <Pill
                    key={l.id}
                    title={l.hint}
                    active={moonLayer === l.id}
                    onClick={() => setMoonLab({ moonLayer: l.id as MoonLayerMode })}
                  >
                    {l.label}
                  </Pill>
                ))}
              </div>
            </div>

            {/* relief & depth */}
            <div className="space-y-3">
              <div className="font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">
                Relief &amp; depth
              </div>
              <Slider label="Relief" value={moonRelief} min={0} max={2} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => setMoonLab({ moonRelief: v })} hint="True silhouette displacement strength" />
              <Slider label="Micro detail" value={moonDetail} min={0} max={2} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => setMoonLab({ moonDetail: v })} hint="Crater + regolith normal detail" />
            </div>

            {/* surface & light */}
            <div className="space-y-3">
              <div className="font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">
                Surface &amp; light
              </div>
              <Slider label="Roughness" value={moonRoughness} min={0.2} max={1.5} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => setMoonLab({ moonRoughness: v })} hint="Regolith roughness response" />
              <Slider label="Terminator" value={moonTerminator} min={0.02} max={0.35} step={0.01} format={(v) => v.toFixed(2)} onChange={(v) => setMoonLab({ moonTerminator: v })} hint="Day/night line softness (airless = hard)" />
              <Slider label="Earthshine" value={moonEarthshine} min={0} max={0.12} step={0.005} format={(v) => v.toFixed(3)} onChange={(v) => setMoonLab({ moonEarthshine: v })} hint="Faint blue night-side fill" />
            </div>

            {/* view toggles */}
            <div className="flex flex-wrap gap-1.5">
              <Pill active={moonCompare} onClick={() => setMoonLab({ moonCompare: !moonCompare })} title="Split screen: classic flat shading vs hyper-real">
                Compare
              </Pill>
              <Pill active={moonAutoOrbit} onClick={() => setMoonLab({ moonAutoOrbit: !moonAutoOrbit })} title="Slow cinematic orbit around the Moon">
                Auto-orbit
              </Pill>
              <Pill active={moonLabels} onClick={() => setMoonLab({ moonLabels: !moonLabels })} title="Show 3D landmark pins on the surface">
                Pins
              </Pill>
              <Pill
                active={false}
                onClick={() =>
                  setMoonLab({
                    moonRelief: 0,
                    moonDetail: 0,
                    moonRoughness: 0.2,
                    moonTerminator: 0.28,
                    moonEarthshine: 0.015,
                    moonLayer: "full",
                    moonCompare: false,
                  })
                }
                title="Restore researched defaults"
              >
                Reset
              </Pill>
            </div>

            {/* landmarks */}
            <div>
              <button
                type="button"
                onClick={() => setShowLandmarks((v) => !v)}
                className="mb-1.5 flex w-full items-center justify-between font-mono text-[9px] uppercase tracking-[0.25em] text-white/40"
              >
                <span>Fly to landmarks · {MOON_LANDMARKS.length}</span>
                <span>{showLandmarks ? "–" : "+"}</span>
              </button>
              {showLandmarks ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {MOON_LANDMARKS.map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      title={`${lm.blurb} (${Math.abs(lm.lat).toFixed(1)}°${lm.lat >= 0 ? "N" : "S"}, ${Math.abs(lm.lon).toFixed(1)}°${lm.lon >= 0 ? "E" : "W"})`}
                      onClick={() => gotoMoonLandmark(lm.lat, lm.lon)}
                      className="group flex items-center gap-2 rounded-none border border-white/10 bg-white/[0.03] px-2 py-1.5 text-left transition hover:border-amber-200/40 hover:bg-amber-100/5"
                    >
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ background: KIND_DOT[lm.kind], boxShadow: `0 0 6px ${KIND_DOT[lm.kind]}` }}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] text-white/80 group-hover:text-white">
                          {lm.name}
                        </span>
                        <span className="block font-mono text-[8px] uppercase tracking-[0.12em] text-white/35">
                          {lm.kind}
                          {lm.sizeKm ? ` · ${lm.sizeKm.toLocaleString()} km` : ""}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <p className="font-mono text-[8px] uppercase leading-relaxed tracking-[0.14em] text-white/28">
              Moon only · 2K seamless detail maps · 384×256 displaced mesh · NASA LROC/LOLA-inspired pipeline
            </p>
          </div>
        ) : null}
      </div>
      </div>
    </div>
  );
}
