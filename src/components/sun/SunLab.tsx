import { useState } from "react";
import { SUN_BANDS, SUN_REGIONS, type SunSpectralBand } from "@/data/sun";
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
          ? "border-amber-300/55 bg-amber-300/15 text-amber-100 shadow-[0_0_12px_rgba(255,190,90,0.28)]"
          : "border-white/10 bg-white/[0.03] text-white/50 hover:border-white/30 hover:text-white/90"
      }`}
    >
      {children}
    </button>
  );
}

const KIND_DOT: Record<string, string> = {
  sunspot: "#fb923c",
  prominence: "#f43f5e",
  granules: "#fde047",
  corona: "#f59e0b",
  pole: "#7dd3fc",
};

/**
 * SUN 4K LAB — Interactive Solar Dynamics Observatory (SDO) deck (Sun focus only).
 */
export function SunLab() {
  const focus = useStore((s) => s.focus);
  const sunBand = useStore((s) => s.sunBand);
  const sunGranulation = useStore((s) => s.sunGranulation);
  const sunSunspots = useStore((s) => s.sunSunspots);
  const sunCorona = useStore((s) => s.sunCorona);
  const sunProminences = useStore((s) => s.sunProminences);
  const sunCompare = useStore((s) => s.sunCompare);
  const sunAutoOrbit = useStore((s) => s.sunAutoOrbit);
  const sunLabels = useStore((s) => s.sunLabels);
  const setSunLab = useStore((s) => s.setSunLab);
  const gotoSunRegion = useStore((s) => s.gotoSunRegion);

  const [open, setOpen] = useState(true);
  const [showRegions, setShowRegions] = useState(true);

  const showLabs = useStore((s) => s.hudCards.labs);
  if (focus !== "sun" || !showLabs) return null;

  return (
    <div className="lab-controls pointer-events-auto absolute bottom-[150px] left-3 right-3 z-20 sm:right-auto md:bottom-6 md:left-6 md:w-[300px]">
      <div className="mx-auto w-full max-w-[300px] md:mx-0 md:max-w-none">
        <div className="hud-panel overflow-hidden rounded-none border border-amber-200/20 bg-black/65 shadow-[0_8px_40px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left"
          >
            <span>
              <span className="font-mono text-[9px] uppercase tracking-[0.28em] text-amber-200/85">
                ☀ Sun · Photosphere Lab
              </span>
              <span className="mt-0.5 block font-mono text-[8px] uppercase tracking-[0.14em] text-white/40">
                29 Dec 2026 · NOAA activity replay
              </span>
            </span>
            <span className="font-mono text-sm text-white/50">{open ? "–" : "+"}</span>
          </button>

          {open ? (
            <div className="max-h-[48vh] space-y-3.5 overflow-y-auto px-4 pb-4">
              <div className="text-[11px] leading-relaxed text-amber-50/85">
                <a className="underline" href="https://services.swpc.noaa.gov/json/solar_regions.json" target="_blank" rel="noreferrer">NOAA</a> · 6 groups, 12 spots. Spot radii enlarged 2.5×. Positions within groups are modeled.
                <br/><a className="underline" href="https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json" target="_blank" rel="noreferrer">GOES-18</a> · C3.0 flare, 05:07–05:27 UTC at 60×. Full-disk flux drives the flash. Flare location, loops and colors are simulated.
                <button className="block mt-2 text-amber-300" onClick={() => gotoSunRegion(SUN_REGIONS[0].lat,SUN_REGIONS[0].lon,2.1)}>View flare close up →</button>
              </div>
              <div>
                <div className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">
                  Simulated SDO bands
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SUN_BANDS.map((b) => (
                    <Pill
                      key={b.id}
                      title={`${b.wavelength} — ${b.hint}`}
                      active={sunBand === b.id}
                      onClick={() => setSunLab({ sunBand: b.id as SunSpectralBand })}
                    >
                      {b.label}
                    </Pill>
                  ))}
                </div>
              </div>

              {/* Photosphere & Magnetics sliders */}
              <div className="space-y-2.5">
                <div className="font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">
                  Photosphere &amp; Corona
                </div>
                <Slider
                  label="Granulation"
                  value={sunGranulation}
                  min={0}
                  max={1.6}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setSunLab({ sunGranulation: v })}
                  hint="3D spherical convection cell sharpness"
                />
                <Slider
                  label="Sunspots & Faculae"
                  value={sunSunspots}
                  min={0}
                  max={1.6}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setSunLab({ sunSunspots: v })}
                  hint="Active region umbra, penumbral fibrils & limb faculae"
                />
                <Slider
                  label="3D Prominences"
                  value={sunProminences}
                  min={0}
                  max={1.8}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setSunLab({ sunProminences: v })}
                  hint="3D magnetic plasma arches above active belts"
                />
                <Slider
                  label="Corona & Spicules"
                  value={sunCorona}
                  min={0.2}
                  max={1.8}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => setSunLab({ sunCorona: v })}
                  hint="Chromosphere spicule limb & K-corona streamers"
                />
              </div>

              {/* View toggles */}
              <div className="flex flex-wrap gap-1.5">
                <Pill
                  active={sunCompare}
                  onClick={() => setSunLab({ sunCompare: !sunCompare })}
                  title="Split-screen: classic flat texture vs 4K hyper-real photosphere"
                >
                  Compare
                </Pill>
                <Pill
                  active={sunAutoOrbit}
                  onClick={() => setSunLab({ sunAutoOrbit: !sunAutoOrbit })}
                  title="Slow cinematic orbit around the Sun"
                >
                  Auto-orbit
                </Pill>
                <Pill
                  active={sunLabels}
                  onClick={() => setSunLab({ sunLabels: !sunLabels })}
                  title="Show 3D solar region pins"
                >
                  Pins
                </Pill>
                <Pill
                  active={false}
                  onClick={() =>
                    setSunLab({
                      sunBand: "photosphere",
                      sunGranulation: 1.0,
                      sunSunspots: 1,
                      sunCorona: 1.0,
                      sunProminences: 1.0,
                      sunCompare: false,
                    })
                  }
                  title="Restore solar science defaults"
                >
                  Reset
                </Pill>
              </div>

              {/* Fly to Solar Regions */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowRegions((v) => !v)}
                  className="mb-1.5 flex w-full items-center justify-between font-mono text-[9px] uppercase tracking-[0.25em] text-white/40"
                >
                  <span>Inspect solar regions · {SUN_REGIONS.length}</span>
                  <span>{showRegions ? "–" : "+"}</span>
                </button>
                {showRegions ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    {SUN_REGIONS.map((reg) => (
                      <button
                        key={reg.id}
                        type="button"
                        title={reg.blurb}
                        onClick={() => gotoSunRegion(reg.lat, reg.lon, reg.zoomR)}
                        className="group flex items-center gap-2 rounded-none border border-white/10 bg-white/[0.03] px-2 py-1.5 text-left transition hover:border-amber-200/45 hover:bg-amber-200/5"
                      >
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: KIND_DOT[reg.kind], boxShadow: `0 0 6px ${KIND_DOT[reg.kind]}` }}
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] text-white/85 group-hover:text-white">
                            {reg.name}
                          </span>
                          <span className="block font-mono text-[8px] uppercase tracking-[0.12em] text-white/35">
                            {reg.kind}
                            {reg.sizeKm ? ` · ${(reg.sizeKm / 1000).toFixed(0)}k km` : ""}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <p className="font-mono text-[8px] uppercase leading-relaxed tracking-[0.13em] text-white/30">
                4096×2048 bicubic · 320×224 mesh · zoom-adaptive 3D plasma (zero pixelation)
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
