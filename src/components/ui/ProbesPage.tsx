import { useRef, useState } from "react";
import { useProgress } from "@react-three/drei";
import { ProbeStage } from "@/components/probes/ProbeStage";
import { PROBES, getProbe, type ProbeId } from "@/data/probes";
import { useStore } from "@/store";
import { cn } from "@/utils/cn";
import { IconArrowLeft, IconExpand, IconHotspots, IconRotate, IconX } from "./Icons";

type Framing = "portrait" | "full";

/** The stage viewport: canvas + floating controls + part card. */
function ProbeViewport({
  probeId,
  framing,
  setFraming,
  selectedPart,
  setSelectedPart,
  showHotspots,
  setShowHotspots,
  autoRotate,
  setAutoRotate,
}: {
  probeId: ProbeId;
  framing: Framing;
  setFraming: (f: Framing) => void;
  selectedPart: string | null;
  setSelectedPart: (id: string | null) => void;
  showHotspots: boolean;
  setShowHotspots: (v: boolean) => void;
  autoRotate: boolean;
  setAutoRotate: (v: boolean) => void;
}) {
  const probe = getProbe(probeId);
  const frame = framing === "portrait" ? probe.portrait : probe.full;
  const part = probe.parts.find((p) => p.id === selectedPart) ?? null;
  const { active } = useProgress();

  return (
    <div className="absolute inset-0 overflow-hidden">
      <ProbeStage
        probe={probe}
        frame={frame}
        showHotspots={showHotspots}
        autoRotate={autoRotate}
        selectedPart={selectedPart}
        onSelectPart={setSelectedPart}
      />

      {/* top-left view controls */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center gap-1.5 sm:inset-x-5 sm:top-4">
        <div className="glass-soft pointer-events-auto flex items-center gap-0.5 rounded-full p-1">
          {(["portrait", "full"] as Framing[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFraming(f)}
              aria-pressed={framing === f}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-full px-3 font-mono text-[9px] uppercase tracking-[0.14em] transition duration-200",
                framing === f ? "bg-ivory text-void" : "text-white/55 hover:text-white",
              )}
            >
              <IconExpand className="h-3.5 w-3.5" />
              {f === "portrait" ? "Portrait" : "Full span"}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowHotspots(!showHotspots)}
          aria-pressed={showHotspots}
          title="Show numbered part markers on the model"
          className={cn(
            "glass-soft glass-hover pointer-events-auto flex h-10 items-center gap-1.5 rounded-full px-3.5 font-mono text-[9px] uppercase tracking-[0.14em]",
            showHotspots ? "border-ember/35 text-ember" : "text-white/50",
          )}
        >
          <IconHotspots className="h-4 w-4" />
          <span className="hidden sm:inline">Hotspots</span>
        </button>

        <button
          type="button"
          onClick={() => setAutoRotate(!autoRotate)}
          aria-pressed={autoRotate}
          title="Slowly rotate the camera around the spacecraft"
          className={cn(
            "glass-soft glass-hover pointer-events-auto flex h-10 items-center gap-1.5 rounded-full px-3.5 font-mono text-[9px] uppercase tracking-[0.14em]",
            autoRotate ? "border-ember/35 text-ember" : "text-white/50",
          )}
        >
          <IconRotate className="h-4 w-4" />
          <span className="hidden sm:inline">Turntable</span>
        </button>
      </div>

      {/* material badge */}
      <div className="glass-soft pointer-events-none absolute right-5 top-4 z-20 hidden items-center gap-2 rounded-full px-3 py-2 sm:flex">
        <span className="h-1.5 w-1.5 rounded-full bg-ember" />
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/65">4K PBR materials</span>
        <span className="font-mono text-[9px] text-white/25">·</span>
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/40">
          {probe.index} / {String(PROBES.length).padStart(2, "0")}
        </span>
      </div>

      {/* loading veil while textures decode */}
      {active ? (
        <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-void/45 backdrop-blur-[3px]">
          <div className="glass anim-fade flex items-center gap-3 rounded-full px-4 py-2.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-ember" />
            <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-white/70">
              Preparing {probe.shortName} · 4K materials
            </span>
          </div>
        </div>
      ) : null}

      {/* selected part card */}
      {part ? (
        <div className="glass anim-rise pointer-events-auto absolute bottom-3 left-3 z-20 w-[min(340px,calc(100%-1.5rem))] rounded-[20px] p-3.5 sm:bottom-5 sm:left-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono text-[8.5px] uppercase tracking-[0.2em] text-white/38">
                {part.kicker} · {probe.shortName}
              </div>
              <div className="mt-1 text-[13.5px] font-medium leading-tight text-ivory">{part.label}</div>
            </div>
            <button
              type="button"
              aria-label="Close part details"
              onClick={() => setSelectedPart(null)}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/12 text-white/55 transition hover:border-white/25 hover:text-white"
            >
              <IconX className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-1.5 font-mono text-[9px] uppercase leading-relaxed tracking-[0.1em] text-ember/85">
            {part.highlight}
          </div>
          <p className="mt-2 max-h-[26dvh] overflow-y-auto text-[11.5px] leading-relaxed text-white/65">{part.detail}</p>
        </div>
      ) : null}

      {/* watermark */}
      <div className="pointer-events-none absolute bottom-5 right-6 z-10 hidden text-right lg:block">
        <div className="font-display text-[34px] italic leading-none text-white/16">{probe.shortName}</div>
        <div className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.22em] text-white/24">
          Drag to orbit · scroll to zoom
        </div>
      </div>
    </div>
  );
}

/** One probe's dossier in the editorial column. */
function Dossier({
  probeId,
  selectedPart,
  onSelectPart,
}: {
  probeId: ProbeId;
  selectedPart: string | null;
  onSelectPart: (id: string | null) => void;
}) {
  const probe = getProbe(probeId);
  return (
    <article key={probe.id} className="anim-fade">
      <div className="flex items-center gap-2.5">
        <span className="h-[2px] w-6 rounded-full" style={{ background: probe.accent }} />
        <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-white/42">
          Probe {probe.index} · {probe.agency}
        </span>
      </div>

      <h2 className="mt-3 font-display text-[52px] leading-[0.86] tracking-[-0.018em] text-ivory sm:text-[60px]">
        {probe.name}
      </h2>
      <div className="mt-2.5 font-display text-[22px] italic leading-none text-white/72">{probe.epithet}</div>

      <div className="mt-4 inline-flex max-w-full items-start gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5">
        <span className="mt-[5px] h-1.5 w-1.5 shrink-0 animate-pulse rounded-full" style={{ background: probe.accent }} />
        <span className="font-mono text-[8.5px] uppercase leading-relaxed tracking-[0.12em] text-white/55">
          {probe.status}
        </span>
      </div>

      <p className="mt-4 text-[14px] leading-relaxed text-white/74">{probe.tagline}</p>
      <p className="mt-3 text-[12.5px] leading-relaxed text-white/50">{probe.intro}</p>

      <div className="mt-7 flex items-center gap-3">
        <span className="eyebrow text-white/38">By the numbers</span>
        <span className="hairline flex-1" />
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-x-7 gap-y-3.5 sm:grid-cols-2">
        {probe.specs.map((s) => (
          <div key={s.label} className="min-w-0 border-t border-white/[0.06] pt-2.5">
            <dt className="font-mono text-[8.5px] uppercase leading-none tracking-[0.16em] text-white/32">{s.label}</dt>
            <dd className="mt-1.5 text-[11.5px] leading-snug text-white/82">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 flex items-center gap-3">
        <span className="eyebrow text-white/38">What you&apos;re looking at</span>
        <span className="hairline flex-1" />
        <span className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-white/26">Tap a marker</span>
      </div>
      <ol className="mt-3 space-y-1.5">
        {probe.parts.map((p, i) => {
          const open = selectedPart === p.id;
          return (
            <li
              key={p.id}
              className={cn(
                "overflow-hidden rounded-2xl border transition duration-300",
                open ? "border-white/18 bg-white/[0.055]" : "border-white/[0.07] bg-white/[0.02] hover:border-white/15",
              )}
            >
              <button
                type="button"
                onClick={() => onSelectPart(open ? null : p.id)}
                aria-expanded={open}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
              >
                <span
                  className={cn(
                    "grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-[9.5px] font-medium leading-none transition",
                    open ? "text-void" : "bg-white/8 text-white/70",
                  )}
                  style={open ? { background: probe.accent } : undefined}
                >
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium leading-tight text-white/88">{p.label}</span>
                  <span className="mt-1 block truncate font-mono text-[8.5px] uppercase tracking-[0.12em] text-white/36">
                    {p.kicker}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 font-mono text-[13px] leading-none text-white/40 transition-transform duration-300",
                    open ? "rotate-45" : "",
                  )}
                  aria-hidden="true"
                >
                  +
                </span>
              </button>
              {open ? (
                <div className="anim-fade px-3 pb-3.5 pl-12">
                  <div className="font-mono text-[9px] uppercase leading-relaxed tracking-[0.1em] text-ember/85">
                    {p.highlight}
                  </div>
                  <p className="mt-2 text-[12px] leading-relaxed text-white/65">{p.detail}</p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="mt-8 flex items-center gap-3">
        <span className="eyebrow text-white/38">Mission log</span>
        <span className="hairline flex-1" />
      </div>
      <ol className="mt-4 space-y-3.5 border-l border-white/10 pl-4">
        {probe.timeline.map((t) => (
          <li key={t.date} className="relative">
            <span
              className="absolute -left-[21px] top-[5px] h-[7px] w-[7px] rounded-full border border-void"
              style={{ background: probe.accent }}
            />
            <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/45">{t.date}</div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-white/68">{t.text}</p>
          </li>
        ))}
      </ol>

      <div className="mt-8 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3.5">
        <div className="eyebrow text-white/35">Materials in this model</div>
        <p className="mt-2 text-[11.5px] leading-relaxed text-white/55">{probe.materialNote}</p>
        <p className="mt-2.5 text-[10.5px] leading-relaxed text-white/32">{probe.imageNote}</p>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-white/28">Sources</span>
        <span className="text-[10.5px] leading-relaxed text-white/36">
          NASA/JPL mission fact sheets · NASA NSSDCA · ESA Cassini–Huygens · JPL press kits
        </span>
      </div>
    </article>
  );
}

/** The full "Probes" section: editorial column + product-shot viewport. */
export function ProbesPage() {
  const [probeId, setProbeId] = useState<ProbeId>("voyager");
  const [framing, setFraming] = useState<Framing>("portrait");
  const [selectedPart, setSelectedPart] = useState<string | null>(null);
  const [showHotspots, setShowHotspots] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);

  const mainRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const setTab = useStore((s) => s.setTab);
  const probe = getProbe(probeId);

  const chooseProbe = (id: ProbeId) => {
    if (id === probeId) return;
    setProbeId(id);
    setFraming("portrait");
    setSelectedPart(null);
    setShowHotspots(true);
    setAutoRotate(false);
    panelRef.current?.scrollTo({ top: 0 });
    mainRef.current?.scrollTo({ top: 0 });
  };

  return (
    <main ref={mainRef} className="fixed inset-0 z-10 overflow-y-auto bg-void lg:overflow-hidden">
      {/* ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(120% 80% at 78% 42%, rgba(64,86,130,0.24) 0%, rgba(10,13,22,0) 58%), radial-gradient(90% 70% at 8% 0%, rgba(243,193,124,0.10) 0%, rgba(4,5,10,0) 60%), linear-gradient(180deg,#05070d 0%,#04050a 100%)",
        }}
      />

      <div className="relative flex min-h-full flex-col lg:grid lg:h-full lg:min-h-0 lg:grid-cols-[minmax(390px,34%)_minmax(0,1fr)]">
        {/* stage — first on mobile, right column on desktop */}
        <section
          aria-label="Spacecraft viewport"
          className="relative order-1 mt-[112px] h-[47dvh] min-h-[300px] w-full shrink-0 overflow-hidden border-y border-white/[0.07] bg-[#05070c] lg:order-none lg:col-start-2 lg:row-start-1 lg:mt-0 lg:h-full lg:min-h-0 lg:border-0"
        >
          <div className="absolute inset-0 lg:top-[84px]">
            <ProbeViewport
              probeId={probeId}
              framing={framing}
              setFraming={setFraming}
              selectedPart={selectedPart}
              setSelectedPart={setSelectedPart}
              showHotspots={showHotspots}
              setShowHotspots={setShowHotspots}
              autoRotate={autoRotate}
              setAutoRotate={setAutoRotate}
            />
          </div>
        </section>

        {/* editorial column */}
        <div
          ref={panelRef}
          className="relative order-2 min-w-0 px-5 pb-24 pt-6 sm:px-7 lg:order-none lg:col-start-1 lg:row-start-1 lg:h-full lg:overflow-y-auto lg:pb-14 lg:pl-8 lg:pr-7 lg:pt-[100px]"
        >
          <div className="mx-auto w-full max-w-[560px]">
            <div className="eyebrow">Spacecraft gallery · {String(PROBES.length).padStart(2, "0")} missions</div>
            <h1 className="mt-2.5 font-display text-[50px] leading-[0.88] tracking-[-0.018em] text-ivory sm:text-[58px]">
              The machines <span className="italic text-ember">we sent.</span>
            </h1>
            <p className="mt-3.5 max-w-[470px] text-[13px] leading-relaxed text-white/55">
              Four historic spacecraft, rebuilt from their published dimensions as PBR models you can orbit, zoom
              and take apart. Every surface is driven by a 4096² material map; the same ACES Filmic switch in the
              header applies here as in the orrery.
            </p>

            {/* probe selector */}
            <div className="sticky top-[112px] z-30 -mx-2 mt-6 bg-void/70 px-2 py-2 backdrop-blur-xl lg:top-[72px]">
              <div className="glass-soft flex gap-1.5 overflow-x-auto rounded-[18px] p-1.5 no-scrollbar">
                {PROBES.map((p) => {
                  const active = p.id === probeId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => chooseProbe(p.id)}
                      aria-pressed={active}
                      className={cn(
                        "group flex min-w-[98px] flex-1 shrink-0 flex-col items-start gap-1 rounded-[13px] border px-3 py-2 text-left transition duration-300",
                        active
                          ? "border-white/18 bg-white/[0.09]"
                          : "border-transparent hover:border-white/10 hover:bg-white/[0.04]",
                      )}
                    >
                      <span className="flex w-full items-center justify-between">
                        <span
                          className="font-mono text-[8.5px] tracking-[0.16em]"
                          style={{ color: active ? p.accent : "rgba(255,255,255,0.32)" }}
                        >
                          {p.index}
                        </span>
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full transition",
                            active ? "opacity-100" : "opacity-0 group-hover:opacity-40",
                          )}
                          style={{ background: p.accent }}
                        />
                      </span>
                      <span
                        className={cn(
                          "whitespace-nowrap text-[11.5px] font-medium leading-none transition",
                          active ? "text-ivory" : "text-white/50 group-hover:text-white/80",
                        )}
                      >
                        {p.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-7">
              <Dossier probeId={probeId} selectedPart={selectedPart} onSelectPart={setSelectedPart} />
            </div>

            <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-5">
              <button
                type="button"
                onClick={() => setTab("system")}
                className="glass-soft glass-hover flex items-center gap-2 rounded-full px-4 py-2.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-white/65 hover:text-white"
              >
                <IconArrowLeft className="h-4 w-4" />
                Back to the orrery
              </button>
              <span className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-white/24">
                {probe.shortName} · {probe.index} / {String(PROBES.length).padStart(2, "0")}
              </span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
