import { useState } from "react";
import { MARS_LANDMARKS, MARS_LAYERS, type MarsLayerMode } from "@/data/mars";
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
          ? "border-orange-300/55 bg-orange-400/15 text-orange-100 shadow-[0_0_12px_rgba(251,146,60,0.28)]"
          : "border-white/10 bg-white/[0.03] text-white/50 hover:border-white/30 hover:text-white/90"
      }`}
    >
      {children}
    </button>
  );
}

const KIND_DOT: Record<string, string> = {
  volcano: "#fb7185",
  canyon: "#fbbf24",
  basin: "#c084fc",
  rover: "#34d399",
  polar: "#67e8f9",
};

/**
 * MARS 4K LAB — Hyper-real NASA MOLA inspection & exploration deck (Mars focus only).
 */
export function MarsLab() {
  const focus = useStore((s) => s.focus);
  const marsLayer = useStore((s) => s.marsLayer);
  const marsRelief = useStore((s) => s.marsRelief);
  const marsDust = useStore((s) => s.marsDust);
  const marsClouds = useStore((s) => s.marsClouds);
  const marsAtmo = useStore((s) => s.marsAtmo);
  const marsAurora = useStore((s) => s.marsAurora);
  const marsCompare = useStore((s) => s.marsCompare);
  const marsAutoOrbit = useStore((s) => s.marsAutoOrbit);
  const marsLabels = useStore((s) => s.marsLabels);
  const setMarsLab = useStore((s) => s.setMarsLab);
  const gotoMarsLandmark = useStore((s) => s.gotoMarsLandmark);

  const [open, setOpen] = useState(true);
  const [showLandmarks, setShowLandmarks] = useState(true);

  const showLabs = useStore((s) => s.hudCards.labs);
  if (focus !== "mars" || !showLabs) return null;

  return (
    <div className="lab-controls pointer-events-auto absolute bottom-[150px] left-3 right-3 z-20 sm:right-auto md:bottom-6 md:left-6 md:w-[300px]">
      <div className="mx-auto w-full max-w-[300px] md:mx-0 md:max-w-none">
        <div className="hud-panel overflow-hidden rounded-none border border-orange-300/25 bg-black/65 shadow-[0_8px_40px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left"
          >
            <span>
              <span className="font-mono text-[9px] uppercase tracking-[0.28em] text-orange-200/90">
                ◉ Mars 4K Lab · MOLA Hyper-Real
              </span>
              <span className="mt-0.5 block font-mono text-[8px] uppercase tracking-[0.14em] text-white/40">
                NASA MOLA 16ppd · 21.9 km Relief · Dusty Sky · Blue Sunset
              </span>
            </span>
            <span className="font-mono text-sm text-white/50">{open ? "–" : "+"}</span>
          </button>

          {open ? (
            <div className="max-h-[48vh] space-y-3.5 overflow-y-auto px-4 pb-4">
              {/* Inspection layers */}
              <div>
                <div className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">
                  4K Science Layers
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MARS_LAYERS.map((l) => (
                    <Pill
                      key={l.id}
                      title={l.hint}
                      active={marsLayer === l.id}
                      onClick={() => setMarsLab({ marsLayer: l.id as MarsLayerMode })}
                    >
                      {l.label}
                    </Pill>
                  ))}
                </div>
              </div>

              {/* Topography, Dust & Sky Sliders */}
              <div className="space-y-2.5">
                <div className="font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">
                  Topography, Dust &amp; Sky
                </div>
                <Slider
                  label="MOLA Relief"
                  value={marsRelief}
                  min={0}
                  max={2.5}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setMarsLab({ marsRelief: v })}
                  hint="Real NASA MGS MOLA 16-ppd vertex displacement & tangent normal depth (Olympus Mons +21.2 km to Hellas −8.2 km)"
                />
                <Slider
                  label="Dust Storms"
                  value={marsDust}
                  min={0}
                  max={1.5}
                  step={0.05}
                  format={(v) => (v < 0.2 ? "Clear" : v < 0.65 ? `${Math.round(v * 100)}%` : `Storm ${Math.round(v * 100)}%`)}
                  onChange={(v) => setMarsLab({ marsDust: v })}
                  hint="Suspended iron-oxide dust & planet-encircling dust storms (Olympus Mons pokes above the storm deck!)"
                />
                <Slider
                  label="Ice Clouds"
                  value={marsClouds}
                  min={0}
                  max={1.5}
                  step={0.05}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => setMarsLab({ marsClouds: v })}
                  hint="High-altitude water-ice/CO₂ aphelion cirrus & Olympus/Arsia Mons orographic plumes"
                />
                <Slider
                  label="Dusty Air · Sunset"
                  value={marsAtmo}
                  min={0}
                  max={1.8}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setMarsLab({ marsAtmo: v })}
                  hint="Martian CO₂ + Mie dust butterscotch limb & cerulean-blue twilight sunset glow"
                />
                <Slider
                  label="Crustal Aurora"
                  value={marsAurora}
                  min={0}
                  max={1.8}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setMarsLab({ marsAurora: v })}
                  hint="MAVEN & Perseverance (2025) 557.7 nm green oxygen discrete aurora over southern magnetized highlands"
                />
              </div>

              {/* View toggles */}
              <div className="flex flex-wrap gap-1.5">
                <Pill
                  active={marsCompare}
                  onClick={() => setMarsLab({ marsCompare: !marsCompare })}
                  title="Split-screen: classic flat shader vs 4K MOLA hyper-real Mars"
                >
                  Compare
                </Pill>
                <Pill
                  active={marsAutoOrbit}
                  onClick={() => setMarsLab({ marsAutoOrbit: !marsAutoOrbit })}
                  title="Slow cinematic orbit around Mars"
                >
                  Auto-orbit
                </Pill>
                <Pill
                  active={marsLabels}
                  onClick={() => setMarsLab({ marsLabels: !marsLabels })}
                  title="Show 3D Martian landmark pins"
                >
                  Pins
                </Pill>
                <Pill
                  active={false}
                  onClick={() =>
                    setMarsLab({
                      marsLayer: "full",
                      marsRelief: 1.25,
                      marsDust: 0.3,
                      marsClouds: 0.8,
                      marsAtmo: 1.0,
                      marsAurora: 0.45,
                      marsCompare: false,
                    })
                  }
                  title="Restore physical Mars defaults"
                >
                  Reset
                </Pill>
              </div>

              {/* Fly to 4K MOLA Landmarks */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowLandmarks((v) => !v)}
                  className="mb-1.5 flex w-full items-center justify-between font-mono text-[9px] uppercase tracking-[0.25em] text-white/40"
                >
                  <span>Fly to 4K landmarks · {MARS_LANDMARKS.length}</span>
                  <span>{showLandmarks ? "–" : "+"}</span>
                </button>
                {showLandmarks ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    {MARS_LANDMARKS.map((lm) => (
                      <button
                        key={lm.id}
                        type="button"
                        title={`${lm.blurb} (${Math.abs(lm.lat).toFixed(1)}°${lm.lat >= 0 ? "N" : "S"}, ${Math.abs(lm.lon).toFixed(1)}°${lm.lon >= 0 ? "E" : "W"})`}
                        onClick={() => gotoMarsLandmark(lm.lat, lm.lon, lm.zoomR)}
                        className="group flex items-center gap-2 rounded-none border border-white/10 bg-white/[0.03] px-2 py-1.5 text-left transition hover:border-orange-300/45 hover:bg-orange-300/5"
                      >
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: KIND_DOT[lm.kind], boxShadow: `0 0 6px ${KIND_DOT[lm.kind]}` }}
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] text-white/85 group-hover:text-white">
                            {lm.name}
                          </span>
                          <span className="block font-mono text-[8px] uppercase tracking-[0.1em] text-white/35">
                            {lm.elevLabel}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <p className="font-mono text-[8px] uppercase leading-relaxed tracking-[0.13em] text-white/30">
                4096×2048 bicubic · NASA MGS MOLA 16ppd DEM · 384×256 displaced mesh
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
