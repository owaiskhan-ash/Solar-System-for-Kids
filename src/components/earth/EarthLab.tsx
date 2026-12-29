import { useState } from "react";
import { EARTH_LANDMARKS, EARTH_LAYERS, type EarthLayerMode } from "@/data/earth";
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
          ? "border-sky-300/55 bg-sky-400/15 text-sky-100 shadow-[0_0_12px_rgba(80,175,255,0.28)]"
          : "border-white/10 bg-white/[0.03] text-white/50 hover:border-white/30 hover:text-white/90"
      }`}
    >
      {children}
    </button>
  );
}

const KIND_DOT: Record<string, string> = {
  mountain: "#fde68a",
  coast: "#2dd4bf",
  biome: "#86efac",
  polar: "#67e8f9",
  city: "#fb923c",
};

/**
 * EARTH 4K LAB — Hyper-real Earth inspection & exploration deck (Earth focus only).
 */
export function EarthLab() {
  const focus = useStore((s) => s.focus);
  const earthLayer = useStore((s) => s.earthLayer);
  const earthRelief = useStore((s) => s.earthRelief);
  const earthClouds = useStore((s) => s.earthClouds);
  const earthAtmo = useStore((s) => s.earthAtmo);
  const earthAurora = useStore((s) => s.earthAurora);
  const earthNight = useStore((s) => s.earthNight);
  const earthCompare = useStore((s) => s.earthCompare);
  const earthAutoOrbit = useStore((s) => s.earthAutoOrbit);
  const earthLabels = useStore((s) => s.earthLabels);
  const setEarthLab = useStore((s) => s.setEarthLab);
  const gotoEarthLandmark = useStore((s) => s.gotoEarthLandmark);

  const [open, setOpen] = useState(true);
  const [showLandmarks, setShowLandmarks] = useState(true);

  const showLabs = useStore((s) => s.hudCards.labs);
  if (focus !== "earth" || !showLabs) return null;

  return (
    <div className="lab-controls pointer-events-auto absolute bottom-[150px] left-3 right-3 z-20 sm:right-auto md:bottom-6 md:left-6 md:w-[300px]">
      <div className="mx-auto w-full max-w-[300px] md:mx-0 md:max-w-none">
        <div className="hud-panel overflow-hidden rounded-none border border-sky-200/20 bg-black/65 shadow-[0_8px_40px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left"
          >
            <span>
              <span className="font-mono text-[9px] uppercase tracking-[0.28em] text-sky-200/85">
                ◉ Earth 4K Lab · Hyper-Real
              </span>
              <span className="mt-0.5 block font-mono text-[8px] uppercase tracking-[0.14em] text-white/40">
                Bicubic 4K · Rayleigh/Mie/Ozone · Bathymetry · Aurora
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
                  {EARTH_LAYERS.map((l) => (
                    <Pill
                      key={l.id}
                      title={l.hint}
                      active={earthLayer === l.id}
                      onClick={() => setEarthLab({ earthLayer: l.id as EarthLayerMode })}
                    >
                      {l.label}
                    </Pill>
                  ))}
                </div>
              </div>

              {/* Atmosphere, Relief & Surface Sliders */}
              <div className="space-y-2.5">
                <div className="font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">
                  Surface, Clouds &amp; Sky
                </div>
                <Slider
                  label="Mountain Relief"
                  value={earthRelief}
                  min={0}
                  max={2.0}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setEarthLab({ earthRelief: v })}
                  hint="4K continental topography vertex displacement & normal depth"
                />
                <Slider
                  label="Cloud Deck"
                  value={earthClouds}
                  min={0}
                  max={1.3}
                  step={0.05}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => setEarthLab({ earthClouds: v })}
                  hint="Self-shadowed 4K cloud cover & cast ground shadows"
                />
                <Slider
                  label="Rayleigh / Mie Air"
                  value={earthAtmo}
                  min={0}
                  max={1.6}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setEarthLab({ earthAtmo: v })}
                  hint="Physical atmospheric scattering, ozone twilight & ocean sky reflection"
                />
                <Slider
                  label="Polar Aurora"
                  value={earthAurora}
                  min={0}
                  max={1.8}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setEarthLab({ earthAurora: v })}
                  hint="Thermospheric Aurora Borealis & Australis ovals"
                />
                <Slider
                  label="City Lights"
                  value={earthNight}
                  min={0}
                  max={2.0}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setEarthLab({ earthNight: v })}
                  hint="4K Black Marble night lights & cloud-bottom metropolitan scatter"
                />
              </div>

              {/* View toggles */}
              <div className="flex flex-wrap gap-1.5">
                <Pill
                  active={earthCompare}
                  onClick={() => setEarthLab({ earthCompare: !earthCompare })}
                  title="Split-screen: classic flat shader vs 4K hyper-real Earth"
                >
                  Compare
                </Pill>
                <Pill
                  active={earthAutoOrbit}
                  onClick={() => setEarthLab({ earthAutoOrbit: !earthAutoOrbit })}
                  title="Slow cinematic orbit around Earth"
                >
                  Auto-orbit
                </Pill>
                <Pill
                  active={earthLabels}
                  onClick={() => setEarthLab({ earthLabels: !earthLabels })}
                  title="Show 3D geographic landmark pins"
                >
                  Pins
                </Pill>
                <Pill
                  active={false}
                  onClick={() =>
                    setEarthLab({
                      earthLayer: "full",
                      earthRelief: 1.0,
                      earthClouds: 1.0,
                      earthAtmo: 1.0,
                      earthAurora: 0.9,
                      earthNight: 1.15,
                      earthCompare: false,
                    })
                  }
                  title="Restore physical Earth defaults"
                >
                  Reset
                </Pill>
              </div>

              {/* Fly to 4K Landmarks */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowLandmarks((v) => !v)}
                  className="mb-1.5 flex w-full items-center justify-between font-mono text-[9px] uppercase tracking-[0.25em] text-white/40"
                >
                  <span>Fly to 4K landmarks · {EARTH_LANDMARKS.length}</span>
                  <span>{showLandmarks ? "–" : "+"}</span>
                </button>
                {showLandmarks ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    {EARTH_LANDMARKS.map((lm) => (
                      <button
                        key={lm.id}
                        type="button"
                        title={`${lm.blurb} (${Math.abs(lm.lat).toFixed(1)}°${lm.lat >= 0 ? "N" : "S"}, ${Math.abs(lm.lon).toFixed(1)}°${lm.lon >= 0 ? "E" : "W"})`}
                        onClick={() => gotoEarthLandmark(lm.lat, lm.lon, lm.zoomR)}
                        className="group flex items-center gap-2 rounded-none border border-white/10 bg-white/[0.03] px-2 py-1.5 text-left transition hover:border-sky-300/45 hover:bg-sky-300/5"
                      >
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: KIND_DOT[lm.kind], boxShadow: `0 0 6px ${KIND_DOT[lm.kind]}` }}
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] text-white/85 group-hover:text-white">
                            {lm.name}
                          </span>
                          <span className="block font-mono text-[8px] uppercase tracking-[0.12em] text-white/35">
                            {lm.kind}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <p className="font-mono text-[8px] uppercase leading-relaxed tracking-[0.13em] text-white/30">
                4096×2048 bicubic · 384×256 displaced mesh · zoom-adaptive 3D micro-detail
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
