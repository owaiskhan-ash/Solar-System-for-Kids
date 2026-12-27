import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStore, type Quality } from "@/store";
import { cn } from "@/utils/cn";
import {
  IconChevronDown,
  IconInfo,
  IconLogo,
  IconOrrery,
  IconProbe,
  IconSliders,
  IconX,
} from "./Icons";

const QUALITIES: { id: Quality; label: string }[] = [
  { id: "balanced", label: "Balanced" },
  { id: "high", label: "High" },
  { id: "ultra", label: "Ultra" },
];

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        "relative h-[20px] w-[36px] shrink-0 rounded-full p-[3px] transition-colors duration-300",
        checked ? "bg-ember/90" : "bg-white/15",
      )}
    >
      <span
        className={cn(
          "block h-[14px] w-[14px] rounded-full shadow-sm transition-transform duration-300",
          checked ? "translate-x-4 bg-void" : "translate-x-0 bg-white/80",
        )}
      />
    </button>
  );
}

function Row({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-[7px]">
      <div className="min-w-0">
        <div className="text-[12.5px] leading-tight text-white/85">{label}</div>
        {hint ? <div className="mt-0.5 text-[10.5px] leading-tight text-white/38">{hint}</div> : null}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="eyebrow mb-1.5 mt-4 first:mt-0">{children}</div>;
}

export function TopBar() {
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  const aces = useStore((s) => s.aces);
  const toggleAces = useStore((s) => s.toggleAces);

  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const showAsteroids = useStore((s) => s.showAsteroids);
  const showEffects = useStore((s) => s.showEffects);
  const showFlare = useStore((s) => s.showFlare);
  const toggle = useStore((s) => s.toggle);
  const quality = useStore((s) => s.quality);
  const setQuality = useStore((s) => s.setQuality);
  const planetScale = useStore((s) => s.planetScale);
  const setPlanetScale = useStore((s) => s.setPlanetScale);

  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [tab]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const systemTab = tab === "system";

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 px-4 pt-4 sm:px-6 sm:pt-5">
      <div className="relative mx-auto grid max-w-[1780px] grid-cols-[1fr_auto] items-center gap-x-3 gap-y-3 sm:grid-cols-[1fr_auto_1fr]">
        {/* Brand */}
        <div className="pointer-events-auto flex select-none items-center gap-2.5 sm:gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-black/30 text-ember">
            <IconLogo className="anim-spin-slow h-[26px] w-[26px]" />
          </span>
          <div className="leading-none">
            <div className="font-display text-[27px] tracking-[0.27em] text-ivory sm:text-[29px]">SOL</div>
            <div className="mt-1 hidden font-mono text-[8.5px] uppercase tracking-[0.25em] text-white/38 sm:block">
              Interplanetary field guide
            </div>
          </div>
        </div>

        {/* Tabs */}
        <nav
          className="glass-soft pointer-events-auto order-3 col-span-2 flex w-full items-center gap-1 justify-self-start rounded-full p-1 sm:order-none sm:col-span-1 sm:w-auto sm:justify-self-center"
          aria-label="Primary sections"
        >
          <button
            type="button"
            onClick={() => setTab("system")}
            aria-current={systemTab ? "page" : undefined}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] transition duration-300 sm:flex-none sm:px-5",
              systemTab
                ? "bg-ivory text-void shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
                : "text-white/50 hover:text-white",
            )}
          >
            <IconOrrery className="h-[17px] w-[17px]" />
            Orrery
          </button>
          <button
            type="button"
            onClick={() => setTab("probes")}
            aria-current={!systemTab ? "page" : undefined}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] transition duration-300 sm:flex-none sm:px-5",
              !systemTab
                ? "bg-ivory text-void shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
                : "text-white/50 hover:text-white",
            )}
          >
            <IconProbe className="h-[17px] w-[17px]" />
            Probes
            <span
              className={cn(
                "hidden rounded-full px-1.5 py-0.5 font-mono text-[8px] leading-none tracking-normal sm:inline-block",
                !systemTab ? "bg-void/10 text-void/65" : "bg-white/10 text-white/45",
              )}
            >
              04
            </span>
          </button>
        </nav>

        {/* ACES + settings */}
        <div className="pointer-events-auto relative flex items-center justify-self-end gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={aces}
            aria-label="ACES Filmic tone mapping"
            title={`ACES Filmic tone mapping is ${aces ? "on" : "off"} — click to toggle`}
            onClick={toggleAces}
            className={cn(
              "glass-soft glass-hover flex h-9 items-center gap-2 rounded-full pl-3 pr-2.5",
              aces ? "border-ember/25" : "",
            )}
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/80">ACES</span>
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.16em] text-white/36 md:inline">
              Filmic
            </span>
            <span
              className={cn(
                "relative h-[16px] w-[28px] shrink-0 rounded-full p-[2px] transition-colors duration-300",
                aces ? "bg-ember/90" : "bg-white/15",
              )}
            >
              <span
                className={cn(
                  "block h-3 w-3 rounded-full shadow transition-transform duration-300",
                  aces ? "translate-x-3 bg-void" : "translate-x-0 bg-white/80",
                )}
              />
            </span>
          </button>

          <button
            type="button"
            aria-expanded={open}
            aria-label="View settings"
            title="View settings"
            onClick={() => setOpen((v) => !v)}
            className={cn(
              "glass-soft glass-hover grid h-9 w-9 place-items-center rounded-full text-white/70",
              open ? "border-white/25 text-white" : "",
            )}
          >
            <IconSliders className="h-[17px] w-[17px]" />
          </button>

          {open ? (
            <div
              ref={popRef}
              className="glass anim-rise pointer-events-auto absolute right-0 top-[calc(100%+12px)] z-50 max-h-[min(74dvh,620px)] w-[300px] max-w-[calc(100vw-32px)] overflow-y-auto rounded-[22px] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="eyebrow">Observation deck</div>
                  <h2 className="mt-1 font-display text-[25px] leading-none">View settings</h2>
                </div>
                <button
                  type="button"
                  aria-label="Close view settings"
                  onClick={() => setOpen(false)}
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-white/55 transition hover:border-white/25 hover:text-white"
                >
                  <IconX className="h-4 w-4" />
                </button>
              </div>

              <div className="hairline my-4" />

              <SectionLabel>{systemTab ? "Orrery layers" : "Presentation"}</SectionLabel>
              <div className="divide-y divide-white/[0.06]">
                {systemTab ? (
                  <>
                    <Row label="Orbital paths" checked={showOrbits} onChange={() => toggle("showOrbits")} />
                    <Row label="World labels" checked={showLabels} onChange={() => toggle("showLabels")} />
                    <Row label="Asteroid belts" checked={showAsteroids} onChange={() => toggle("showAsteroids")} />
                    <Row
                      label="Cinematic FX"
                      hint="Bloom, god rays, grain & vignette"
                      checked={showEffects}
                      onChange={() => toggle("showEffects")}
                    />
                    <Row label="Lens flare" checked={showFlare} onChange={() => toggle("showFlare")} />
                  </>
                ) : (
                  <Row
                    label="Cinematic FX"
                    hint="Bloom, grain & vignette in the inspection bay"
                    checked={showEffects}
                    onChange={() => toggle("showEffects")}
                  />
                )}
              </div>

              <SectionLabel>Render quality</SectionLabel>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/8 bg-black/25 p-1">
                {QUALITIES.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setQuality(q.id)}
                    className={cn(
                      "rounded-lg py-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] transition",
                      quality === q.id ? "bg-white/12 text-white" : "text-white/42 hover:text-white/80",
                    )}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-white/35">
                Ultra renders up to 2× device pixels and adds multisampling + deeper bloom. Switch to Balanced on
                older hardware.
              </p>

              {systemTab ? (
                <>
                  <SectionLabel>World scale</SectionLabel>
                  <div className="flex items-center gap-3">
                    <input
                      aria-label="Planet size scale"
                      type="range"
                      min={1}
                      max={6}
                      step={0.1}
                      value={planetScale}
                      onChange={(e) => setPlanetScale(parseFloat(e.target.value))}
                      className="slider min-w-0 flex-1"
                    />
                    <span className="w-9 text-right font-mono text-[10px] tabular-nums text-white/70">
                      {planetScale.toFixed(1)}×
                    </span>
                  </div>
                  <p className="mt-2 text-[10.5px] leading-relaxed text-white/35">
                    Enlarges bodies for visibility without changing their orbital paths. Moons grow with their
                    parent. Also changes the scale of surface terrain detail.
                  </p>
                </>
              ) : null}

              <div className="mt-5 flex items-start gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember/80" />
                <p className="text-[10.5px] leading-relaxed text-white/45">
                  ACES Filmic is applied in the final post pass. Turn it off above to compare the raw linear
                  image — no curve, no highlight roll-off.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

/** Small inline disclosure used by the POV HUD. */
export function SelectShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("glass-soft glass-hover relative flex h-9 items-center gap-2 rounded-full pl-3 pr-2", className)}>
      {children}
      <IconChevronDown className="pointer-events-none h-3.5 w-3.5 text-white/45" />
    </div>
  );
}
