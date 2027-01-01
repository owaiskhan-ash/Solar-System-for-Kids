import { useMemo, useState } from "react";
import { useStore } from "@/store";
import { useCompareStore } from "@/lib/compareStore";
import { stopNarration, triggerFocusNarration, unlockVoiceAudio, useVoice } from "@/lib/voice";
import {
  ALL_COMPARE_IDS,
  COMPARE_PHYSICS,
  COMPARE_PRESETS,
  comparePair,
  formatCompareNumber,
  formatSiderealDay,
  jumpHeightMeters,
  weightOnWorldKg,
} from "@/data/comparePhysics";

export function CompareHUD() {
  const exitCompare = useStore((s) => s.exitCompare);
  const mode = useCompareStore((s) => s.mode);
  const setMode = useCompareStore((s) => s.setMode);
  const presetId = useCompareStore((s) => s.presetId);
  const applyPreset = useCompareStore((s) => s.applyPreset);
  const selectedIds = useCompareStore((s) => s.selectedIds);
  const addWorld = useCompareStore((s) => s.addWorld);
  const removeWorld = useCompareStore((s) => s.removeWorld);
  const fitHostId = useCompareStore((s) => s.fitHostId);
  const fitGuestId = useCompareStore((s) => s.fitGuestId);
  const fitStyle = useCompareStore((s) => s.fitStyle);
  const setFitHost = useCompareStore((s) => s.setFitHost);
  const setFitGuest = useCompareStore((s) => s.setFitGuest);
  const swapFitPair = useCompareStore((s) => s.swapFitPair);
  const setFitStyle = useCompareStore((s) => s.setFitStyle);
  const focusedId = useCompareStore((s) => s.focusedId);
  const diveTo = useCompareStore((s) => s.diveTo);
  const cinemaTour = useCompareStore((s) => s.cinemaTour);
  const toggleCinemaTour = useCompareStore((s) => s.toggleCinemaTour);
  const setCinemaTour = useCompareStore((s) => s.setCinemaTour);
  const showRuler = useCompareStore((s) => s.showRuler);
  const toggleRuler = useCompareStore((s) => s.toggleRuler);
  const showRings = useCompareStore((s) => s.showRings);
  const toggleRings = useCompareStore((s) => s.toggleRings);
  const align = useCompareStore((s) => s.align);
  const toggleAlign = useCompareStore((s) => s.toggleAlign);
  const earthWeightKg = useCompareStore((s) => s.earthWeightKg);
  const setEarthWeightKg = useCompareStore((s) => s.setEarthWeightKg);
  const voiceEnabled = useVoice((s) => s.enabled);
  const setVoiceEnabled = useVoice((s) => s.setEnabled);

  const [pickerOpen, setPickerOpen] = useState(false);
  // Start collapsed in Lineup mode so the 3D space cinema owns 95% of the viewport!
  const [dataDrawerOpen, setDataDrawerOpen] = useState(false);

  const showInspector = mode === "fit" || dataDrawerOpen;

  const fitMetrics = useMemo(
    () => comparePair(fitHostId, fitGuestId),
    [fitHostId, fitGuestId],
  );
  const hostPhys = COMPARE_PHYSICS[fitHostId] ?? COMPARE_PHYSICS.jupiter;
  const guestPhys = COMPARE_PHYSICS[fitGuestId] ?? COMPARE_PHYSICS.earth;

  const activeWorld = focusedId
    ? COMPARE_PHYSICS[focusedId]
    : COMPARE_PHYSICS[selectedIds.find((id) => id !== "sun") ?? selectedIds[0]] ??
      COMPARE_PHYSICS.earth;

  const availableToAdd = useMemo(
    () => ALL_COMPARE_IDS.filter((id) => !selectedIds.includes(id)),
    [selectedIds],
  );

  const earthRatio =
    activeWorld.equatorialRadiusKm / COMPARE_PHYSICS.earth.equatorialRadiusKm;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-3.5 sm:p-5">
      {/* Subtle top & bottom cinema gradient scrims for effortless text legibility */}
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-24 bg-gradient-to-b from-black/65 via-black/25 to-transparent" />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

      {/* ==================== SLEEK SINGLE-ROW TOP BAR ==================== */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Exit + Mode + Cinema Tour */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCinemaTour(false);
              exitCompare();
            }}
            className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3.5 py-1.5 font-mono text-[11px] text-white/90 backdrop-blur-xl transition hover:border-white/35 hover:bg-white/15"
          >
            <span>←</span>
            <span>Orbit</span>
          </button>

          <div className="flex items-center rounded-full border border-white/15 bg-black/45 p-0.5 backdrop-blur-xl">
            <button
              type="button"
              onClick={() => setMode("lineup")}
              className={`rounded-full px-3 py-1 font-mono text-[11px] transition ${
                mode === "lineup"
                  ? "bg-white/18 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
                  : "text-white/55 hover:text-white"
              }`}
            >
              1:1 Cinema
            </button>
            <button
              type="button"
              onClick={() => setMode("fit")}
              className={`rounded-full px-3 py-1 font-mono text-[11px] transition ${
                mode === "fit"
                  ? "bg-white/18 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
                  : "text-white/55 hover:text-white"
              }`}
            >
              Fit Inside
            </button>
          </div>

          {mode === "lineup" && (
            <button
              type="button"
              onClick={() => {
                unlockVoiceAudio();
                if (cinemaTour) {
                  setCinemaTour(false);
                  stopNarration();
                } else {
                  if (!voiceEnabled) setVoiceEnabled(true);
                  toggleCinemaTour();
                }
              }}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] backdrop-blur-xl transition ${
                cinemaTour
                  ? "border-amber-300/60 bg-amber-400/20 text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.25)]"
                  : "border-white/15 bg-black/45 text-white/80 hover:border-amber-300/45 hover:text-amber-100"
              }`}
            >
              <span>{cinemaTour ? "■" : "▶"}</span>
              <span>{cinemaTour ? "Stop Tour" : "Cinema Tour"}</span>
            </button>
          )}

          {mode === "lineup" && (
            <button
              type="button"
              onClick={() => {
                unlockVoiceAudio();
                const next = !voiceEnabled;
                setVoiceEnabled(next);
                if (next && focusedId) {
                  triggerFocusNarration(`compare:${focusedId}`, 150);
                }
              }}
              title="Toggle SOL AI Size Narration & Flashcards"
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono text-[10px] backdrop-blur-xl transition ${
                voiceEnabled
                  ? "border-sky-300/45 bg-sky-400/18 text-sky-100"
                  : "border-white/12 bg-black/40 text-white/55 hover:text-white"
              }`}
            >
              <span>{voiceEnabled ? "🔊" : "🔇"}</span>
              <span>{voiceEnabled ? "Voice" : "Muted"}</span>
            </button>
          )}
        </div>

        {/* Right: Clean Preset Selector + Subtle View Toggles */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <select
            aria-label="Comparison Preset"
            value={presetId ?? "custom"}
            onChange={(e) => {
              if (e.target.value !== "custom") applyPreset(e.target.value);
            }}
            className="cursor-pointer rounded-full border border-white/15 bg-black/55 px-3 py-1.5 font-mono text-[11px] text-white/90 outline-none backdrop-blur-xl transition hover:border-white/35"
          >
            {presetId === null && <option value="custom">Custom Lineup</option>}
            {COMPARE_PRESETS.map((p) => (
              <option key={p.id} value={p.id} className="bg-zinc-950 text-white">
                {p.label}
              </option>
            ))}
          </select>

          {mode === "lineup" && (
            <>
              <button
                type="button"
                onClick={toggleRuler}
                title="Toggle background scale graph and polar spin-axis rods"
                className={`rounded-full border px-2.5 py-1.5 font-mono text-[10px] backdrop-blur-xl transition ${
                  showRuler
                    ? "border-sky-300/45 bg-sky-400/18 text-sky-100"
                    : "border-white/12 bg-black/40 text-white/60 hover:text-white"
                }`}
              >
                Graph
              </button>
              <button
                type="button"
                onClick={toggleAlign}
                title="Switch between Centerline and Floor-Standing alignment"
                className="rounded-full border border-white/12 bg-black/40 px-2.5 py-1.5 font-mono text-[10px] text-white/65 backdrop-blur-xl transition hover:border-white/30 hover:text-white"
              >
                {align === "baseline" ? "Floor" : "Center"}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleRings}
            className={`rounded-full border px-2.5 py-1.5 font-mono text-[10px] backdrop-blur-xl transition ${
              showRings
                ? "border-amber-300/40 bg-amber-400/12 text-amber-100"
                : "border-white/12 bg-black/40 text-white/55 hover:text-white"
            }`}
          >
            Rings
          </button>

          {mode === "lineup" && (
            <button
              type="button"
              onClick={() => setDataDrawerOpen((v) => !v)}
              className={`rounded-full border px-3 py-1.5 font-mono text-[10px] backdrop-blur-xl transition ${
                dataDrawerOpen
                  ? "border-sky-300/50 bg-sky-400/20 text-sky-100"
                  : "border-white/15 bg-black/45 text-white/80 hover:border-white/35 hover:text-white"
              }`}
            >
              {dataDrawerOpen ? "Hide Data" : "Physics & Weight"}
            </button>
          )}
        </div>
      </div>

      {/* ==================== RIGHT COLLAPSIBLE PHYSICS / FIT CARD ==================== */}
      {showInspector && (
        <div className="pointer-events-auto my-auto ml-auto w-full max-w-[280px] rounded-2xl border border-white/14 bg-black/58 p-3.5 text-white shadow-2xl backdrop-blur-2xl">
          {mode === "fit" ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-sky-300/80">
                  How Many Fit Inside?
                </span>
                <button
                  type="button"
                  onClick={swapFitPair}
                  className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/75 hover:bg-white/15"
                >
                  ⇄ Swap
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-white/50">
                    Outer World
                  </span>
                  <select
                    value={fitHostId}
                    onChange={(e) => setFitHost(e.target.value)}
                    className="rounded-lg border border-white/15 bg-black/75 px-2 py-1.5 font-mono text-[11px] text-white outline-none focus:border-sky-400/60"
                  >
                    {ALL_COMPARE_IDS.map((id) => (
                      <option key={id} value={id}>
                        {COMPARE_PHYSICS[id].name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-white/50">
                    Inner World
                  </span>
                  <select
                    value={fitGuestId}
                    onChange={(e) => setFitGuest(e.target.value)}
                    className="rounded-lg border border-white/15 bg-black/75 px-2 py-1.5 font-mono text-[11px] text-white outline-none focus:border-sky-400/60"
                  >
                    {ALL_COMPARE_IDS.map((id) => (
                      <option key={id} value={id}>
                        {COMPARE_PHYSICS[id].name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                <button
                  type="button"
                  onClick={() => setFitStyle("packed")}
                  className={`rounded-lg py-1.5 font-mono text-[10px] font-medium transition ${
                    fitStyle === "packed"
                      ? "bg-sky-400/25 text-sky-100"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  3D Packed (FCC)
                </button>
                <button
                  type="button"
                  onClick={() => setFitStyle("diameter")}
                  className={`rounded-lg py-1.5 font-mono text-[10px] font-medium transition ${
                    fitStyle === "diameter"
                      ? "bg-sky-400/25 text-sky-100"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  Across Waist
                </button>
              </div>

              {fitMetrics.diameterRatio < 1 ? (
                <div className="rounded-xl border border-amber-300/25 bg-amber-400/10 p-2.5 text-xs text-amber-100">
                  {guestPhys.name} is larger than {hostPhys.name} — tap{" "}
                  <button type="button" onClick={swapFitPair} className="underline">
                    Swap
                  </button>{" "}
                  to pack {hostPhys.name} inside {guestPhys.name}!
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
                    <div className="font-mono text-[9px] uppercase text-white/50">Across Diameter</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-sky-200">
                      {formatCompareNumber(fitMetrics.diameterRatio)}×
                    </div>
                    <div className="text-[10px] text-white/55">{guestPhys.name}s wide</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
                    <div className="font-mono text-[9px] uppercase text-white/50">Total Volume</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-emerald-200">
                      {formatCompareNumber(fitMetrics.volumeRatio)}
                    </div>
                    <div className="text-[10px] text-white/55">melted fill</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
                    <div className="font-mono text-[9px] uppercase text-white/50">Rigid Spheres</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-amber-200">
                      ~{formatCompareNumber(fitMetrics.keplerPackedCount)}
                    </div>
                    <div className="text-[10px] text-white/55">74.05% Kepler limit</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
                    <div className="font-mono text-[9px] uppercase text-white/50">Mass Ratio</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-purple-200">
                      {formatCompareNumber(fitMetrics.massRatio)}×
                    </div>
                    <div className="text-[10px] text-white/55">heavier</div>
                  </div>
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-white/60">
                Solid spheres fill at most <strong className="text-white/90">74.05%</strong> of space
                (Kepler&apos;s FCC close-packing limit).
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeWorld.color }}
                  />
                  <span className="text-sm font-semibold">{activeWorld.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDataDrawerOpen(false)}
                  className="text-xs text-white/50 hover:text-white"
                  aria-label="Close Physics Drawer"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
                  <div className="text-[9px] uppercase text-white/45">Eq. Diameter</div>
                  <div className="font-semibold text-white">
                    {Math.round(activeWorld.equatorialRadiusKm * 2).toLocaleString("en-US")} km
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
                  <div className="text-[9px] uppercase text-white/45">vs. Earth</div>
                  <div className="font-semibold text-sky-200">
                    {formatCompareNumber(earthRatio)}× wide
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
                  <div className="text-[9px] uppercase text-white/45">Gravity</div>
                  <div className="font-semibold text-amber-200">
                    {activeWorld.gravityMs2.toFixed(2)} m/s²
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
                  <div className="text-[9px] uppercase text-white/45">Escape Speed</div>
                  <div className="font-semibold text-emerald-200">
                    {activeWorld.escapeVelocityKms.toFixed(1)} km/s
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
                  <div className="text-[9px] uppercase text-white/45">Axial Tilt</div>
                  <div className="font-semibold text-cyan-200">
                    {activeWorld.tiltDeg.toFixed(activeWorld.tiltDeg < 1 ? 2 : 1)}°
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
                  <div className="text-[9px] uppercase text-white/45">Sidereal Day</div>
                  <div className="font-semibold text-violet-200">
                    {formatSiderealDay(activeWorld.rotationHours)}
                  </div>
                </div>
              </div>

              <div className="border-t border-white/10 pt-2.5">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="uppercase tracking-wider text-white/55">Your Earth Weight</span>
                  <span className="font-semibold text-sky-200">{earthWeightKg} kg</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={120}
                  step={1}
                  value={earthWeightKg}
                  onChange={(e) => setEarthWeightKg(Number(e.target.value))}
                  className="mt-1.5 h-1.5 w-full cursor-pointer accent-sky-400"
                />
                <div className="mt-2 max-h-32 space-y-1 overflow-y-auto pr-1 font-mono text-[10px]">
                  {selectedIds.map((id) => {
                    const w = COMPARE_PHYSICS[id];
                    if (!w) return null;
                    const wt = weightOnWorldKg(earthWeightKg, id);
                    const jmp = jumpHeightMeters(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setCinemaTour(false);
                          diveTo(id);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left transition ${
                          focusedId === id ? "bg-sky-400/20 text-white" : "bg-white/[0.03] text-white/75 hover:bg-white/10"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: w.color }}
                          />
                          <span>{w.name}</span>
                        </span>
                        <span className="text-right">
                          <span className="font-semibold text-white">
                            {wt >= 100 ? Math.round(wt).toLocaleString("en-US") : wt.toFixed(1)} kg
                          </span>
                          <span className="ml-1.5 text-white/45">
                            · {jmp >= 10 ? `${Math.round(jmp)}m` : `${jmp.toFixed(1)}m`} jump
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== BOTTOM CINEMA LOWER-THIRD + FILMSTRIP DOCK ==================== */}
      {mode === "lineup" && (
        <div className="flex flex-col gap-3">
          {/* Editorial IMAX Documentary Title Card (bottom-left, floats cleanly over space) */}
          <div className="pointer-events-none flex items-end justify-between gap-4">
            <div className="max-w-md [text-shadow:0_2px_14px_rgba(0,0,0,0.9)]">
              <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-sky-200/80">
                {focusedId
                  ? activeWorld.kind === "star"
                    ? `1:1 True Scale · ${formatCompareNumber(earthRatio)}× Earth`
                    : `1:1 True Scale · ${formatCompareNumber(earthRatio)}× Earth`
                  : "1:1 True Scale Showcase"}
              </div>
              <div className="mt-0.5 flex items-baseline gap-3">
                <h2 className="text-2xl font-light tracking-[0.14em] text-white uppercase sm:text-3xl">
                  {focusedId ? activeWorld.name : "Solar System"}
                </h2>
                {focusedId && (
                  <span className="font-mono text-xs text-white/70">
                    {Math.round(activeWorld.equatorialRadiusKm * 2).toLocaleString("en-US")} km
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-white/70">
                {focusedId
                  ? `${activeWorld.scaleFact} · Tilt ${activeWorld.tiltDeg.toFixed(1)}° · Day ${formatSiderealDay(activeWorld.rotationHours)}`
                  : "Every world lined up 1:1 on the same axis against a true-scale km graph — click any world to dive in or launch Cinema Tour."}
              </p>
            </div>

            {focusedId && (
              <div className="pointer-events-auto flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockVoiceAudio();
                    if (!voiceEnabled) setVoiceEnabled(true);
                    triggerFocusNarration(`compare:${focusedId}`, 80);
                  }}
                  className="rounded-full border border-sky-300/40 bg-sky-400/18 px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-sky-100 backdrop-blur-xl transition hover:border-sky-300/75 hover:bg-sky-400/30"
                >
                  🔊 Size Facts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCinemaTour(false);
                    diveTo(null);
                  }}
                  className="rounded-full border border-white/20 bg-black/50 px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white/90 backdrop-blur-xl transition hover:border-white/45 hover:bg-white/15"
                >
                  Overview
                </button>
              </div>
            )}
          </div>

          {/* Sleek Floating Filmstrip Dock */}
          <div className="pointer-events-auto mx-auto flex max-w-full flex-col items-center gap-2">
            {pickerOpen && availableToAdd.length > 0 && (
              <div className="flex max-w-[92vw] flex-wrap justify-center gap-1.5 rounded-2xl border border-white/15 bg-black/80 p-2.5 shadow-2xl backdrop-blur-2xl">
                {availableToAdd.map((id) => {
                  const w = COMPARE_PHYSICS[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        addWorld(id);
                        if (selectedIds.length >= 8) setPickerOpen(false);
                      }}
                      className="flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 font-mono text-[10px] text-white/85 transition hover:border-sky-300/50 hover:bg-sky-400/20"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: w.color }}
                      />
                      <span>+ {w.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex max-w-[95vw] flex-wrap items-center justify-center gap-1 rounded-full border border-white/12 bg-black/50 px-2 py-1.5 backdrop-blur-2xl">
              <button
                type="button"
                onClick={() => {
                  setCinemaTour(false);
                  diveTo(null);
                }}
                className={`rounded-full px-2.5 py-1 font-mono text-[10px] transition ${
                  focusedId === null
                    ? "bg-white/18 text-white"
                    : "text-white/60 hover:text-white"
                }`}
              >
                All
              </button>

              {selectedIds.map((id) => {
                const w = COMPARE_PHYSICS[id];
                if (!w) return null;
                const active = focusedId === id;
                return (
                  <div
                    key={id}
                    className={`group flex items-center rounded-full font-mono text-[10px] transition ${
                      active
                        ? id === "sun"
                          ? "bg-amber-400/25 text-amber-100"
                          : "bg-sky-400/25 text-sky-100"
                        : "text-white/70 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        unlockVoiceAudio();
                        setCinemaTour(false);
                        diveTo(active ? null : id);
                      }}
                      className="flex items-center gap-1.5 py-1 pl-2.5 pr-1.5"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: w.color }}
                      />
                      <span>{w.name}</span>
                    </button>
                    {selectedIds.length > 2 && (
                      <button
                        type="button"
                        onClick={() => removeWorld(id)}
                        aria-label={`Remove ${w.name}`}
                        className="py-1 pl-0.5 pr-2 text-white/35 opacity-60 transition hover:text-rose-300 group-hover:opacity-100"
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}

              {selectedIds.length < 9 && (
                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  className="rounded-full px-2.5 py-1 font-mono text-[10px] text-white/65 transition hover:bg-white/10 hover:text-white"
                >
                  {pickerOpen ? "Done" : "+"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
