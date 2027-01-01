import { usePhoton } from "@/lib/photon";
import { triggerFocusNarration, unlockVoiceAudio, useVoice } from "@/lib/voice";
import { startGrandTour, stopGrandTour } from "./VoiceNarrator";
import { useCompact } from "./useCompact";
import { Preferences, usePreferences } from "@/components/Preferences";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ALL_BODIES, BODIES, BODY_BY_ID, SUN_INFO, type BodyData, type BodyInfo } from "@/data/bodies";
import { EARTH_INTERIOR_LAYERS } from "@/data/earthInterior";
import { SUN_INTERIOR_LAYERS } from "@/data/sunInterior";
import { JUPITER_INTERIOR_LAYERS } from "@/data/jupiterInterior";
import { MARS_INTERIOR_LAYERS } from "@/data/marsInterior";
import { PLANET_INTERIORS } from "@/data/planetInteriors";
import { getPovEnv } from "@/data/pov";
import { DEEP_SPACE_PROBES, PROBES, TELESCOPES, type ProbeData } from "@/data/probes";
import { getHalleyLiveStats, HALLEY_COLOR, HALLEY_ID, HALLEY_INFO, HALLEY_PRESETS } from "@/data/halley";
import { getOumuamuaLiveStats, OUMUAMUA_COLOR, OUMUAMUA_ID, OUMUAMUA_INFO, OUMUAMUA_PRESETS } from "@/data/oumuamua";
import { clock, resetClockToNow, simDate } from "@/lib/clock";
import { AU_MILLION_KM, helioDistanceAu, type HelioOrbit } from "@/lib/orbit";
import { preloadSpacecraftGltf } from "@/components/probes/ProbeModels";
import { getSpacecraftLiveTelemetry } from "@/lib/spacecraftOrbit";
import { useStore, type Quality } from "@/store";
import { useCompareStore } from "@/lib/compareStore";
import { COMPARE_PHYSICS } from "@/data/comparePhysics";

/* ---------- helpers ---------- */
const MIN_LOG = Math.log10(1 / 86400); // real time
const MAX_LOG = Math.log10(400); // ~400 days / second
const sliderToScale = (s: number) => Math.pow(10, MIN_LOG + (MAX_LOG - MIN_LOG) * s);
const scaleToSlider = (v: number) => (Math.log10(Math.max(v, 1 / 86400)) - MIN_LOG) / (MAX_LOG - MIN_LOG);

function formatSpeed(ts: number) {
  const sec = ts * 86400;
  if (sec < 1.5) return "Real time";
  if (sec < 90) return `${sec.toFixed(0)} s / s`;
  if (sec < 5400) return `${(sec / 60).toFixed(0)} min / s`;
  if (sec < 86400 * 1.5) return `${(sec / 3600).toFixed(1)} h / s`;
  if (ts < 45) return `${ts.toFixed(1)} days / s`;
  if (ts < 365) return `${(ts / 30.44).toFixed(1)} months / s`;
  return `${(ts / 365.25).toFixed(2)} years / s`;
}

const PRESETS: { label: string; value: number }[] = [
  { label: "Real", value: 1 / 86400 },
  { label: "1 h/s", value: 1 / 24 },
  { label: "1 d/s", value: 1 },
  { label: "1 wk/s", value: 7 },
  { label: "1 mo/s", value: 30.44 },
  { label: "1 yr/s", value: 365.25 },
];

const Icon = {
  play: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
      <path d="M8 5v14l11-7z" />
    </svg>
  ),
  pause: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
      <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
    </svg>
  ),
  close: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" strokeWidth={2} strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 stroke-current" fill="none" strokeWidth={1.8} strokeLinecap="round">
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  ),
  search: (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 stroke-current" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  ),
  camera: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8.6h3l1.4-2.1h7.2L17 8.6h3v9.2a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 17.8Z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  ),
};

type NavSectionKey = "sun" | "planets" | "moons" | "dwarfs" | "telescopes" | "probes" | "deepSpace";

interface SearchEntry {
  id: string;
  name: string;
  fullName: string;
  category: "Star" | "Planet" | "Moon" | "Dwarf Planet" | "Comet" | "Interstellar" | "Telescope / ISS" | "Probe" | "Deep Space";
  badge: string;
  color: string;
  keywords: string;
}

/* ---------- pieces ---------- */
function ClockReadout() {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = window.setInterval(() => tick((t) => t + 1), 120);
    return () => window.clearInterval(h);
  }, []);
  const d = simDate();
  const date = d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const earthYears = (clock.days / 365.25).toFixed(2);
  return (
    <div className="max-w-[152px] font-mono text-[0.5625rem] leading-snug text-white/60 sm:max-w-none sm:text-[0.6875rem] sm:leading-relaxed">
      <div className="flex flex-col text-[0.6875rem] tabular-nums text-white/90 sm:block sm:text-sm">
        <span>{date}</span> <span className="text-white/50">{time}</span>
      </div>
      <div className="tabular-nums">J2000 + {earthYears} yr</div>
    </div>
  );
}

function Toggle({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label === "ACES" ? `ACES Filmic tone mapping is ${active ? "on" : "off"}` : undefined}
      className={`rounded-xl border px-2 py-1 font-mono text-[0.5625rem] uppercase tracking-[0.12em] transition sm:px-3 sm:text-[0.625rem] sm:tracking-[0.2em] ${
        active
          ? "border-sky-300/50 bg-sky-400/15 text-sky-100 shadow-[0_0_14px_rgba(80,170,255,0.25)]"
          : "border-white/10 bg-white/[0.03] text-white/45 hover:border-white/30 hover:text-white/80"
      }`}
    >
      {label}
    </button>
  );
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.25em] text-white/40">{title}</div>
      {children}
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/[0.06] py-1.5 last:border-b-0">
      <span className="shrink-0 whitespace-nowrap font-mono text-[0.59375rem] uppercase tracking-[0.16em] text-white/45">{k}</span>
      <span className="min-w-0 text-right text-[0.75rem] leading-snug tabular-nums text-white/88">{v}</span>
    </div>
  );
}

function NavDropdown({
  id,
  title,
  count,
  open,
  activeColor,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  count: number;
  open: boolean;
  activeColor: string | null;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`nav-section-${id}`}
        className={`flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left font-mono text-[0.5625rem] uppercase tracking-[0.2em] transition sm:px-2.5 ${
          open || activeColor ? "text-sky-200/85 hover:bg-white/[0.05]" : "text-white/50 hover:bg-white/[0.05] hover:text-white/85"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-block text-[0.5625rem] text-white/45 transition-transform duration-200 ${open ? "rotate-90 text-sky-300/80" : ""}`}
          >
            ▸
          </span>
          <span className="truncate">{title}</span>
          {!open && activeColor ? (
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: activeColor, boxShadow: `0 0 8px ${activeColor}` }}
            />
          ) : null}
        </span>
        <span className="ml-2 shrink-0 rounded-xl bg-white/[0.06] px-1.5 py-0.5 text-[0.5rem] tabular-nums text-white/45">
          {count}
        </span>
      </button>
      {open ? (
        <div id={`nav-section-${id}`} className="mt-0.5 flex flex-col gap-0.5 pl-1">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- main HUD ---------- */
interface CutawayLayerItem {
  index: number;
  id: string;
  name: string;
  tempC: string;
  metaLeft: string;
  metaRight: string;
  state: string;
  detail: string;
  summary: string;
  color: string;
}

function InteriorCutawayPanel({
  open,
  onToggle,
  title,
  radiusLabel,
  layers,
  activeLayer,
  onSelectLayer,
  accent,
}: {
  open: boolean;
  onToggle: () => void;
  title: string;
  radiusLabel: string;
  layers: CutawayLayerItem[];
  activeLayer: number;
  onSelectLayer: (idx: number) => void;
  accent: "amber" | "sky" | "orange";
}) {
  const btnCls =
    accent === "sky"
      ? open
        ? "border-sky-300/60 bg-sky-400/22 text-sky-100 shadow-[0_0_20px_rgba(125,211,252,0.28),inset_0_1px_0_rgba(255,255,255,0.3)]"
        : "border-sky-300/35 bg-sky-400/10 text-sky-100/90 hover:border-sky-300/55 hover:bg-sky-400/18"
      : accent === "orange"
        ? open
          ? "border-orange-300/60 bg-orange-400/22 text-orange-100 shadow-[0_0_20px_rgba(251,146,60,0.28),inset_0_1px_0_rgba(255,255,255,0.3)]"
          : "border-orange-300/35 bg-orange-400/10 text-orange-100/90 hover:border-orange-300/55 hover:bg-orange-400/18"
        : open
          ? "border-amber-300/60 bg-amber-400/22 text-amber-100 shadow-[0_0_20px_rgba(251,146,60,0.28),inset_0_1px_0_rgba(255,255,255,0.3)]"
          : "border-amber-300/35 bg-amber-400/10 text-amber-100/90 hover:border-amber-300/55 hover:bg-amber-400/18";
  const boxCls =
    accent === "sky"
      ? "border-sky-300/20"
      : accent === "orange"
        ? "border-orange-300/20"
        : "border-amber-300/20";
  const titleCls =
    accent === "sky"
      ? "text-sky-200/80"
      : accent === "orange"
        ? "text-orange-200/80"
        : "text-amber-200/80";
  const selCls =
    accent === "sky"
      ? "border-sky-300/45 bg-sky-400/14"
      : accent === "orange"
        ? "border-orange-300/45 bg-orange-400/14"
        : "border-amber-300/45 bg-amber-400/14";

  return (
    <div className="mt-2.5">
      <button
        type="button"
        aria-pressed={open}
        onClick={onToggle}
        className={`flex w-full items-center justify-center gap-2 rounded-full border py-2.5 font-mono text-[0.625rem] uppercase tracking-[0.24em] transition ${btnCls}`}
      >
        <span>{open ? "◉" : "◐"}</span>
        <span>{open ? "Close 3D Cutaway" : "Slice Inside · 3D Cutaway"}</span>
      </button>
      {open && (
        <div className={`mt-3 rounded-[16px] border bg-white/[0.035] p-3 ${boxCls}`}>
          <div className={`mb-2 flex items-center justify-between font-mono text-[0.5625rem] uppercase tracking-[0.2em] ${titleCls}`}>
            <span>{title}</span>
            <span className="text-white/40">{radiusLabel}</span>
          </div>
          <div className="space-y-1.5">
            {layers.map((layer) => {
              const sel = activeLayer === layer.index;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => onSelectLayer(sel ? -1 : layer.index)}
                  onMouseEnter={() => onSelectLayer(layer.index)}
                  onMouseLeave={() => onSelectLayer(-1)}
                  className={`block w-full rounded-[12px] border px-2.5 py-2 text-left transition ${
                    sel ? selCls : "border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-mono text-[0.65625rem] font-medium uppercase tracking-[0.12em] text-white">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: layer.color, boxShadow: `0 0 8px ${layer.color}` }}
                      />
                      {layer.name}
                    </span>
                    <span className={`shrink-0 font-mono text-[0.5625rem] tabular-nums ${titleCls}`}>
                      {layer.tempC}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[0.5625rem] text-white/50">
                    <span>{layer.metaLeft}</span>
                    <span>{layer.metaRight}</span>
                  </div>
                  <div className="mt-1 text-[0.71875rem] leading-snug text-white/75">
                    <span className="text-white/90">{layer.state}</span> · {layer.detail}
                  </div>
                  {sel && (
                    <p className="mt-1.5 border-t border-white/10 pt-1.5 text-[0.71875rem] leading-relaxed text-white/90">
                      {layer.summary}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function HUD() {
  const focus = useStore((s) => s.focus);
  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const timeScale = useStore((s) => s.timeScale);
  const setTimeScale = useStore((s) => s.setTimeScale);
  const paused = useStore((s) => s.paused);
  const setPaused = useStore((s) => s.setPaused);
  const showOrbits = useStore((s) => s.showOrbits);
  const showGravity = useStore(s => s.showGravity);
  const showLabels = useStore((s) => s.showLabels);
  const showAsteroids = useStore((s) => s.showAsteroids);
  const showEffects = useStore((s) => s.showEffects);
  const showFlare = useStore((s) => s.showFlare);
  const toggle = useStore((s) => s.toggle);
  const aces = useStore((s) => s.aces);
  const toggleAces = useStore((s) => s.toggleAces);
  const enterPov = useStore((s) => s.enterPov);
  const earthCutaway = useStore((s) => s.earthCutaway);
  const earthCutawayLayer = useStore((s) => s.earthCutawayLayer);
  const setEarthCutaway = useStore((s) => s.setEarthCutaway);
  const setEarthCutawayLayer = useStore((s) => s.setEarthCutawayLayer);
  const sunCutaway = useStore((s) => s.sunCutaway);
  const sunCutawayLayer = useStore((s) => s.sunCutawayLayer);
  const setSunCutaway = useStore((s) => s.setSunCutaway);
  const setSunCutawayLayer = useStore((s) => s.setSunCutawayLayer);
  const jupiterCutaway = useStore((s) => s.jupiterCutaway);
  const jupiterCutawayLayer = useStore((s) => s.jupiterCutawayLayer);
  const setJupiterCutaway = useStore((s) => s.setJupiterCutaway);
  const setJupiterCutawayLayer = useStore((s) => s.setJupiterCutawayLayer);
  const marsCutaway = useStore((s) => s.marsCutaway);
  const marsCutawayLayer = useStore((s) => s.marsCutawayLayer);
  const setMarsCutaway = useStore((s) => s.setMarsCutaway);
  const setMarsCutawayLayer = useStore((s) => s.setMarsCutawayLayer);
  const bodyCutawayId = useStore((s) => s.bodyCutawayId);
  const bodyCutawayLayer = useStore((s) => s.bodyCutawayLayer);
  const setBodyCutaway = useStore((s) => s.setBodyCutaway);
  const setBodyCutawayLayer = useStore((s) => s.setBodyCutawayLayer);
  const planetScale = useStore((s) => s.planetScale);
  const setPlanetScale = useStore((s) => s.setPlanetScale);
  const trueScale = useStore((s) => s.trueScale);
  const setTrueScale = useStore((s) => s.setTrueScale);
  const quality = useStore((s) => s.quality);
  const setQuality = useStore((s) => s.setQuality);
  const panelOpen = useStore((s) => s.panelOpen);
  const setPanelOpen = useStore((s) => s.setPanelOpen);
  const hudCards = useStore((s) => s.hudCards);
  const setHudCard = useStore((s) => s.setHudCard);
  const setAllHudCards = useStore((s) => s.setAllHudCards);
  const voiceEnabled = useVoice((s) => s.enabled);
  const toggleVoice = useVoice((s) => s.toggleEnabled);
  const ambientEnabled = useVoice((s) => s.ambientEnabled);
  const toggleAmbient = useVoice((s) => s.toggleAmbient);
  const tourActive = useVoice((s) => s.tourActive);

  function setVisibleCards(value: boolean) {
    if (!compact) return setAllHudCards(value);
    for (const key of ["time", "info"] as const) setHudCard(key, value);
  }

  // Subtle pulse on the "1:1 True scale" button until the user first tries it.
  // (No popup — nothing overlaps the Settings button or the canvas.)
  const [trueScaleHint, setTrueScaleHint] = useState(true);
  useEffect(() => {
    if (trueScale) setTrueScaleHint(false);
  }, [trueScale]);

  const [section,setSection] = useState<"View"|"Graphics">("View");
  const compact = useCompact();
  type Sheet = "Explore" | "Time" | "Info" | "Lab" | "Settings";
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [desktopSettings, setDesktopSettings] = useState(false);
  const settingsOpen = compact ? sheet === "Settings" : desktopSettings;
  const setSettingsOpen = (open: boolean) => compact ? setSheet(open ? "Settings" : null) : setDesktopSettings(open);
  useEffect(() => { setSheet(null); }, [compact]);
  useEffect(() => {
    if (!compact) return;
    return useStore.subscribe((next, prev) => {
      if (next.focus !== prev.focus) setSheet(null);
    });
  }, [compact]);
  useEffect(() => {
    if (!compact || !sheet) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        setSheet(null);
      }
    };
    window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
  }, [compact, sheet]);
  const [openSections, setOpenSections] = useState<Record<NavSectionKey, boolean>>({
    sun: true,
    planets: true,
    moons: false,
    dwarfs: false,
    telescopes: false,
    probes: false,
    deepSpace: true,
  });

  const toggleSection = (key: NavSectionKey) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  // Esc closes Settings first (capture phase, so it does not also leave the focused world).
  useEffect(() => {
    if (!settingsOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setSettingsOpen(false);
    };
    window.addEventListener("keydown", onEsc, true);
    return () => window.removeEventListener("keydown", onEsc, true);
  }, [settingsOpen]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const infoScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (infoScrollRef.current) infoScrollRef.current.scrollTop = 0;
  }, [focus]);

  const planets = useMemo(() => BODIES.filter((b) => b.kind === "planet"), []);
  const dwarfs = useMemo(() => BODIES.filter((b) => b.kind === "dwarf"), []);
  const moonsWithParent = useMemo(
    () =>
      BODIES.flatMap((parent) =>
        (parent.moons ?? []).map((m) => ({
          moon: m,
          parentName: parent.name,
        })),
      ),
    [],
  );

  // Auto-expand the corresponding dropdown whenever focus changes (from 3D click, search or tour).
  useEffect(() => {
    if (!focus) return;
    let target: NavSectionKey | null = null;
    if (focus === "sun") target = "sun";
    else if (planets.some((b) => b.id === focus)) target = "planets";
    else if (moonsWithParent.some((m) => m.moon.id === focus)) target = "moons";
    else if (dwarfs.some((b) => b.id === focus)) target = "dwarfs";
    else if (TELESCOPES.some((p) => p.id === focus)) target = "telescopes";
    else if (DEEP_SPACE_PROBES.some((p) => p.id === focus)) target = "probes";
    if (target) {
      setOpenSections((prev) => (prev[target!] ? prev : { ...prev, [target!]: true }));
    }
  }, [focus, planets, dwarfs, moonsWithParent]);

  const focused = useMemo(() => {
    if (!focus) return null;
    if (focus === "sun") return { name: "Sun", color: "#ffb347", info: SUN_INFO as BodyInfo, kind: "star" };
    const b = BODY_BY_ID.get(focus);
    return b ? { name: b.name, color: b.color, info: b.info, kind: b.kind } : null;
  }, [focus]);

  const probe = useMemo(() => (focus ? PROBES.find((p) => p.id === focus) ?? null : null), [focus]);

  /* ---------- Dynamic search index across every object in the app ---------- */
  const allSearchItems = useMemo<SearchEntry[]>(() => {
    const list: SearchEntry[] = [
      {
        id: "sun",
        name: "Sun",
        fullName: "Sun (Sol)",
        category: "Star",
        badge: "G2V",
        color: "#ffb347",
        keywords: "sun sol star solar center g2v",
      },
    ];
    for (const b of ALL_BODIES) {
      const parent =
        b.kind === "moon" ? BODIES.find((pb) => pb.moons?.some((m) => m.id === b.id)) : undefined;
      list.push({
        id: b.id,
        name: b.name,
        fullName: b.name,
        category: b.kind === "planet" ? "Planet" : b.kind === "dwarf" ? "Dwarf Planet" : "Moon",
        badge: parent ? parent.name : b.kind === "dwarf" ? "Dwarf" : "Planet",
        color: b.color,
        keywords: `${b.name} ${b.kind} ${b.info.type} ${parent ? parent.name + " moon satellite" : ""}`.toLowerCase(),
      });
    }
    for (const p of PROBES) {
      list.push({
        id: p.id,
        name: p.shortName,
        fullName: p.name,
        category: p.category === "telescope" ? "Telescope / ISS" : "Probe",
        badge: p.navBadge,
        color: p.accent,
        keywords: `${p.shortName} ${p.name} ${p.orbitBadge} ${p.agency} ${p.category} ${p.keywords.join(" ")}`.toLowerCase(),
      });
    }
    list.push({
      id: HALLEY_ID,
      name: "1P/Halley",
      fullName: "Halley's Comet (1P/Halley)",
      category: "Comet",
      badge: "76 yr",
      color: HALLEY_COLOR,
      keywords: "halley comet 1p periodic 1986 2061 giotto tail coma ice retrograde",
    });
    list.push({
      id: OUMUAMUA_ID,
      name: "1I/'Oumuamua",
      fullName: "1I/'Oumuamua (A/2017 U1)",
      category: "Interstellar",
      badge: "ISO",
      color: OUMUAMUA_COLOR,
      keywords: "oumuamua 1i 2017 u1 interstellar hyperbolic eso cigar alien comet asteroid",
    });
    list.push({
      id: "deep:blackhole",
      name: "Black Hole",
      fullName: "Kerr Black Hole (Deep Space)",
      category: "Deep Space",
      badge: "Kerr",
      color: "#f5b971",
      keywords: "black hole kerr event horizon singularity accretion disk deep space relativistic",
    });
    list.push({
      id: "deep:magnetar",
      name: "Magnetar",
      fullName: "Magnetar · SGR 1806-20 Class (Deep Space)",
      category: "Deep Space",
      badge: "10¹⁵ G",
      color: "#38d9ff",
      keywords: "magnetar neutron star sgr 1806 magnetic field starquake flare qed deep space",
    });
    list.push({
      id: "deep:pulsar",
      name: "Pulsar",
      fullName: "Crab / Vela / Millisecond Pulsar (Deep Space)",
      category: "Deep Space",
      badge: "30 Hz",
      color: "#9bb8ff",
      keywords: "pulsar crab vela millisecond psr b0531 b0833 j1748 lighthouse neutron star light cylinder radio gamma deep space",
    });
    return list;
  }, []);

  const searchResults = useMemo<SearchEntry[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return allSearchItems
      .map((item) => {
        if (!tokens.every((tk) => item.keywords.includes(tk))) return null;
        const nameLower = item.name.toLowerCase();
        const fullLower = item.fullName.toLowerCase();
        let score = 0;
        if (nameLower === q || item.id === q) score += 100;
        else if (nameLower.startsWith(q) || fullLower.startsWith(q)) score += 60;
        else if (fullLower.includes(q)) score += 35;
        if (item.category === "Telescope / ISS" || item.category === "Probe") score += 10;
        return { item, score };
      })
      .filter((x): x is { item: SearchEntry; score: number } => x !== null)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);
  }, [allSearchItems, searchQuery]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";

      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (!inInput && e.key === "/")) {
        e.preventDefault();
        if (compact) setSheet("Explore");
        else setHudCard("nav", true);
        window.requestAnimationFrame(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        });
        return;
      }

      if (inInput) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        if (tag === "BUTTON") return;
        e.preventDefault();
        setPaused(!useStore.getState().paused);
      }
      if (e.key === "o") toggle("showOrbits");
      if (!e.repeat && e.key.toLowerCase() === "g") toggle("showGravity");
      if (e.key === "l") toggle("showLabels");
      if (compact && e.key === "h") setSheet(prev => prev === "Explore" ? null : "Explore");
      else if (e.key === "h") {
        const cards = useStore.getState().hudCards;
        setHudCard("nav", !cards.nav);
      }
      if (e.key === "t" || e.key === "T") {
        const st = useStore.getState();
        if (st.viewMode === "orbit") st.toggleTrueScale();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPaused, toggle, setHudCard, compact]);

  const povBody = focus && focus !== "sun" ? getPovEnv(focus) : null;
  const orbitingSpacecraft = useMemo(
    () => (focus ? PROBES.filter((p) => p.nearBody === focus) : []),
    [focus],
  );
  const isSearching = searchQuery.trim().length > 0;
  const showLight = !isSearching || "light travel photon sun earth simulator".includes(searchQuery.trim().toLowerCase());
  const selectFromSearch = (id: string) => {
    setSheet(null);
    setHovered(null);
    searchInputRef.current?.blur();
    if (id === "deep:blackhole") {
      usePreferences.setState({ deepSpace: "blackhole" });
      return;
    }
    if (id === "deep:magnetar") {
      usePreferences.setState({ deepSpace: "magnetar" });
      return;
    }
    if (id === "deep:pulsar") {
      usePreferences.setState({ deepSpace: "pulsar" });
      return;
    }
    setFocus(id);
    triggerFocusNarration(id);
  };

  // Active highlight colors for collapsed dropdown indicators
  const showDetails = (id: string) => {
    if (id === "deep:blackhole") { usePreferences.setState({ deepSpace: "blackhole" }); return; }
    if (id === "deep:magnetar") { usePreferences.setState({ deepSpace: "magnetar" }); return; }
    if (id === "deep:pulsar") { usePreferences.setState({ deepSpace: "pulsar" }); return; }
    setFocus(id);
    triggerFocusNarration(id);
    if (compact) {
      if (!hudCards.info) setHudCard("info", true);
      setSheet("Info");
    }
  };
  const activeColors: Record<NavSectionKey, string | null> = {
    sun: focus === "sun" ? "#ffb347" : null,
    planets: planets.find((b) => b.id === focus)?.color ?? null,
    moons: moonsWithParent.find((m) => m.moon.id === focus)?.moon.color ?? null,
    dwarfs: dwarfs.find((b) => b.id === focus)?.color ?? null,
    telescopes: TELESCOPES.find((p) => p.id === focus)?.accent ?? null,
    probes: DEEP_SPACE_PROBES.find((p) => p.id === focus)?.accent ?? null,
    deepSpace: null,
  };

  return (
    <div className={`pointer-events-none fixed inset-0 z-20 select-none text-white ${compact ? "mobile-hud" : ""}`}>
      {compact && <>
        {sheet && <button className="sheet-dismiss" aria-label="Close panel" onClick={() => setSheet(null)} />}
        <div className="mobile-head">
          <button onClick={() => { setSheet(null); setFocus(null); }} aria-label="Solar system overview">
            {focus ? "← " + (focused?.name ?? probe?.shortName ?? "Overview") : "SOL"}
          </button>
          <button onClick={() => setTrueScale(!trueScale)} aria-pressed={trueScale} aria-label="Toggle true scale">
            {trueScale ? "1:1 True scale" : "Sightseeing"}
          </button>
        </div>
        <div className="mobile-dock" role="group" aria-label="Scene controls">
          {(["Explore","Time","Info","Settings"] as Sheet[]).map(name => {
            if (name === "Info" && (!focus || !hudCards.info)) return null;
            if (name === "Time" && !hudCards.time) return null;
            const active = name === sheet;
            return <button key={name} aria-expanded={active} onClick={() => {
              if (name === "Info") setPanelOpen(true);
              setSheet(active ? null : name);
            }}>{active ? Icon.close : name === "Explore" ? Icon.search : name === "Settings" ? Icon.settings :
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d={"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z" + (name === "Time" ? "M12 5v7l5 3" : "M12 10v7M12 6v2")} />
              </svg>}{name}</button>;
          })}
        </div>
      </>}
      {/* ---------- Title ---------- */}
      {!compact && hudCards.title ? (
      <header className="hud-legible pointer-events-none absolute left-3 top-4 flex flex-col gap-2 sm:left-6 sm:top-6 sm:gap-3">
        <div>
          <h1 className="font-display text-[2rem] font-extralight leading-none tracking-[0.38em] sm:text-[2.625rem] sm:tracking-[0.45em]">SOL</h1>
          <p className="mt-2 hidden font-mono text-[0.625rem] uppercase tracking-[0.32em] text-white/45 sm:block">
            Interactive Solar System · 4K · {TELESCOPES.length} Telescopes &amp; ISS · {DEEP_SPACE_PROBES.length} Probes
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ClockReadout />
          {!hudCards.nav && (
            <button
              type="button"
              onClick={() => {
                setHudCard("nav", true);
                window.requestAnimationFrame(() => searchInputRef.current?.focus());
              }}
              className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/55 px-2.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.18em] text-white/75 backdrop-blur-md transition hover:border-sky-300/50 hover:text-white"
              title="Open navigator & search (/)"
            >
              {Icon.search}
              <span>Search</span>
            </button>
          )}
        </div>
      </header>
      ) : null}

      {/* ---------- Top-right: standalone Scale switch + collapsible Settings ---------- */}
      <div className="hud-tools pointer-events-none absolute right-3 top-4 z-30 flex flex-col items-end gap-2 sm:right-6 sm:top-6">
        <div
          role="group"
          aria-label="Scale mode"
          title={
            trueScale
              ? "True to scale: 1000 scene units = 1 AU (149.6M km), exact 1:1 radii & orbits"
              : "Sightseeing scale: compressed distances and planet sizes so every world is easy to find"
          }
          className="vg-pill pointer-events-auto grid grid-cols-2 gap-1 p-1"
        >
          <button
            type="button"
            aria-pressed={!trueScale}
            onClick={() => setTrueScale(false)}
            className={`rounded-full px-3.5 py-1.5 font-sans text-[0.6875rem] font-medium tracking-wide transition ${
              !trueScale ? "bg-white/24 text-white shadow-[0_2px_10px_rgba(0,0,0,0.2),inset_0_1px_0.5px_rgba(255,255,255,0.6)]" : "text-white/55 hover:text-white"
            }`}
          >
            Sightseeing
          </button>
          <button
            type="button"
            aria-pressed={trueScale}
            onClick={() => setTrueScale(true)}
            className={`rounded-full px-3.5 py-1.5 font-sans text-[0.6875rem] font-medium tracking-wide transition ${
              trueScale
                ? "bg-sky-400/28 text-sky-50 shadow-[0_0_16px_rgba(56,189,248,0.35),inset_0_1px_0_rgba(255,255,255,0.32)]"
                : trueScaleHint
                  ? "tip-true-scale-pulse"
                  : "text-white/55 hover:text-white"
            }`}
          >
            1:1 True Scale
          </button>
        </div>

        <div className="vg-pill pointer-events-auto flex flex-wrap items-center justify-end gap-1 p-1">
          <button
            type="button"
            onClick={() => (tourActive ? stopGrandTour() : startGrandTour())}
            aria-pressed={tourActive}
            title={tourActive ? "Stop Auto-Guided Solar System Tour" : "Start Auto-Guided Tour (Sun → Mercury → Venus → Earth → Moon → ISS → Mars → Jupiter → Saturn → Uranus → Neptune)"}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-sans text-[0.6875rem] font-medium tracking-wide transition ${
              tourActive
                ? "bg-amber-400/25 text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.28),inset_0_1px_0_rgba(255,255,255,0.25)]"
                : "text-white/75 hover:bg-white/10 hover:text-amber-100"
            }`}
          >
            <span>{tourActive ? "■ Stop Tour" : "▶ Tour"}</span>
          </button>
          <button
            type="button"
            onClick={toggleAmbient}
            aria-pressed={ambientEnabled}
            title={ambientEnabled ? "Spacecraft Ambient Bed ON (auto-ducks during voice)" : "Spacecraft Ambient Bed OFF"}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 font-sans text-[0.6875rem] font-medium tracking-wide transition ${
              ambientEnabled
                ? "bg-cyan-400/20 text-cyan-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                : "text-white/50 hover:bg-white/10 hover:text-white"
            }`}
          >
            <span>{ambientEnabled ? "◉ Ambience" : "○ Ambience"}</span>
          </button>
          <button
            type="button"
            onClick={toggleVoice}
            aria-pressed={voiceEnabled}
            title={voiceEnabled ? "SOL AI Voice narration is ON (click to mute)" : "SOL AI Voice narration is OFF (click to enable)"}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-sans text-[0.6875rem] font-medium tracking-wide transition ${
              voiceEnabled
                ? "bg-sky-400/22 text-sky-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
                : "text-white/50 hover:bg-white/10 hover:text-white"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 stroke-current" fill="none" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H3v6h3l5 4V5Z" />
              {voiceEnabled ? (
                <>
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M18.5 5.5a9 9 0 0 1 0 13" />
                </>
              ) : (
                <path d="m16 9 5 6m0-6-5 6" />
              )}
            </svg>
            <span>{voiceEnabled ? "AI Voice" : "Muted"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(!settingsOpen)}
            aria-expanded={settingsOpen}
            aria-controls="settings-panel"
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-sans text-[0.6875rem] font-medium tracking-wide transition ${
              settingsOpen
                ? "bg-white/24 text-white shadow-[0_2px_10px_rgba(0,0,0,0.2),inset_0_1px_0.5px_rgba(255,255,255,0.6)]"
                : "text-white/75 hover:bg-white/10 hover:text-white"
            }`}
          >
            {Icon.settings}
            Settings
            <span className={`transition-transform ${settingsOpen ? "rotate-180" : ""}`}>▾</span>
          </button>
        </div>

        {settingsOpen && (
          <div
            id="settings-panel"
            className="hud-panel pointer-events-auto flex max-h-[calc(100dvh-155px)] w-[min(352px,calc(100vw-24px))] flex-col"
          >
            <div className="hud-scroll flex flex-col gap-4 p-4 sm:p-5">
            <Preferences />
            <div className="sol-tabs">
              {(["View","Graphics"] as const).map(tab =>
                <button key={tab} aria-pressed={section===tab} onClick={()=>setSection(tab)}>{tab}</button>)}
            </div>
            {section==="View" ? <>
            <SettingsGroup title="Planet size">
              <div className={`flex items-center gap-1.5 ${trueScale ? "opacity-40" : ""}`}>
                {([0.25, 0.5, 1] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={trueScale}
                    onClick={() => setPlanetScale(v)}
                    className={`rounded-xl px-1.5 py-0.5 font-mono text-[0.625rem] disabled:cursor-not-allowed ${
                      !trueScale && Math.abs(planetScale - v) < 0.01 ? "bg-white/15 text-white" : "text-white/50 hover:text-white"
                    }`}
                  >
                    {v}×
                  </button>
                ))}
                <input
                  type="range"
                  min={0.25}
                  max={6}
                  step={0.05}
                  disabled={trueScale}
                  value={trueScale ? 1 : planetScale}
                  onChange={(e) => setPlanetScale(parseFloat(e.target.value))}
                  className="slider min-w-0 flex-1 disabled:cursor-not-allowed"
                  aria-label="Planet size"
                />
                <span className="w-9 text-right font-mono text-[0.625rem] tabular-nums text-white/70">
                  {trueScale ? "1×" : `${Number(planetScale.toFixed(2))}×`}
                </span>
              </div>
              {trueScale && <p className="mt-1 text-[0.6875rem] text-white/45">Locked at 1× in True to scale.</p>}
            </SettingsGroup>

            <SettingsGroup title="Display">
              <button type="button" aria-pressed={showGravity} onClick={() => toggle("showGravity")} className="mb-2 flex min-h-10 w-full items-center justify-between border border-sky-300/25 px-3 font-mono text-xs text-sky-100 aria-pressed:bg-sky-400/20">
                <span>Spacetime gravity grid</span><span>{showGravity ? "ON" : "OFF"} {compact ? "" : "· G"}</span>
              </button>
              {showGravity && <p className="mb-3 text-xs leading-relaxed text-slate-300">Deeper dips show stronger gravitational potential. Depth is exaggerated. Zoom in on the Sun, a planet or the Moon to see its own well.</p>}
              <div className="grid grid-cols-3 gap-1.5">
                <Toggle label="Orbits" active={showOrbits} onClick={() => toggle("showOrbits")} />
                <Toggle label="Labels" active={showLabels} onClick={() => toggle("showLabels")} />
                <Toggle label="Belts" active={showAsteroids} onClick={() => toggle("showAsteroids")} />
                <Toggle label="FX" active={showEffects} onClick={() => toggle("showEffects")} />
                <Toggle label="Flare" active={showFlare} onClick={() => toggle("showFlare")} />
                <Toggle label="ACES" active={aces} onClick={() => toggleAces()} />
              </div>
            </SettingsGroup>

            <SettingsGroup title="HUD cards">
              <div className="grid grid-cols-3 gap-1.5">
                {!compact && <Toggle label="Title" active={hudCards.title} onClick={() => setHudCard("title", !hudCards.title)} />}
                {!compact && <Toggle label="Nav" active={hudCards.nav} onClick={() => setHudCard("nav", !hudCards.nav)} />}
                <Toggle label="Time" active={hudCards.time} onClick={() => setHudCard("time", !hudCards.time)} />
                <Toggle label="Info" active={hudCards.info} onClick={() => setHudCard("info", !hudCards.info)} />
                {!compact && <Toggle label="Credits" active={hudCards.credits} onClick={() => setHudCard("credits", !hudCards.credits)} />}
              </div>
              <div className="mt-2 flex gap-1.5">
                <button type="button" onClick={() => setVisibleCards(true)} className="rounded-xl border border-white/10 px-2 py-1 font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-white/55 transition hover:text-white">Show all</button>
                <button type="button" onClick={() => setVisibleCards(false)} className="rounded-xl border border-white/10 px-2 py-1 font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-white/55 transition hover:text-white">Hide all</button>
              </div>
              <p className="mt-1.5 text-[0.6875rem] leading-relaxed text-white/40">{compact ? "Explore and Settings stay available." : "Scale and Settings stay visible. H hides the navigator."}</p>
            </SettingsGroup>

            </> : <SettingsGroup title="Quality">
              <div className="grid grid-cols-3 gap-1">
                {(["balanced", "high", "ultra"] as Quality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    aria-pressed={quality === q}
                    onClick={() => setQuality(q)}
                    className={`rounded-xl py-1 font-mono text-[0.5625rem] uppercase tracking-[0.14em] transition ${
                      quality === q ? "bg-white/15 text-white" : "text-white/45 hover:text-white"
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </SettingsGroup>}
            </div>
          </div>
        )}
      </div>

      {/* ---------- Left: Search + 6 Collapsible Category Dropdowns ---------- */}
      {(!compact || sheet === "Explore") && <nav
        inert={!compact && !hudCards.nav}
        aria-label="Solar System, Telescopes and Probes Navigator"
        className={`pointer-events-auto absolute bottom-[140px] left-3 top-[204px] flex flex-col justify-start transition-all duration-500 sm:left-6 lg:top-[152px] ${
          compact || hudCards.nav ? "opacity-100" : "-translate-x-6 opacity-0 pointer-events-none"
        }`}
      >
        <div className="hud-panel flex max-h-full w-[224px] flex-col p-2.5 sm:w-[258px]">
          {/* Search input */}
          <div className="relative mb-2 shrink-0">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/45">
              {Icon.search}
            </span>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  if (searchQuery) setSearchQuery("");
                  else searchInputRef.current?.blur();
                  return;
                }
                if (e.key === "ArrowDown" && searchResults.length > 0) {
                  e.preventDefault();
                  const next = (selectedIndex + 1) % searchResults.length;
                  setSelectedIndex(next);
                  setHovered(searchResults[next].id);
                } else if (e.key === "ArrowUp" && searchResults.length > 0) {
                  e.preventDefault();
                  const prev = (selectedIndex - 1 + searchResults.length) % searchResults.length;
                  setSelectedIndex(prev);
                  setHovered(searchResults[prev].id);
                } else if (e.key === "Enter" && searchResults.length > 0) {
                  e.preventDefault();
                  const chosen = searchResults[Math.min(selectedIndex, searchResults.length - 1)];
                  if (chosen) selectFromSearch(chosen.id);
                }
              }}
              placeholder={`Search ${allSearchItems.length} objects…`}
              aria-label="Search Sun, planets, moons, dwarf planets, telescopes, ISS and probes"
              className="w-full rounded-[14px] border border-white/12 bg-white/[0.06] py-2 pl-9 pr-8 font-mono text-[0.65625rem] tracking-[0.04em] text-white placeholder:text-white/40 transition focus:border-sky-300/55 focus:bg-white/[0.09] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full font-mono text-[0.75rem] leading-none text-white/50 transition hover:bg-white/10 hover:text-white"
              >
                ×
              </button>
            ) : (
              <span className="pointer-events-none absolute right-2.5 top-1/2 hidden h-5 w-5 -translate-y-1/2 items-center justify-center rounded-md border border-white/15 bg-white/[0.04] font-mono text-[0.5625rem] leading-none text-white/40 sm:flex">
                /
              </span>
            )}
          </div>

          {/* Search results OR the 6 collapsible dropdowns */}
          <div className="hud-scroll flex flex-col gap-1 pr-1">
            {showLight && (
              <button
                type="button"
                className="flex w-full shrink-0 items-center justify-between gap-2 rounded-[12px] border border-sky-300/20 bg-sky-400/[0.08] px-2.5 py-2 text-left font-mono text-[0.65625rem] text-sky-100 transition hover:border-sky-300/40 hover:bg-sky-400/15"
                onClick={() => usePhoton.getState().start()}
              >
                <span className="shrink-0 whitespace-nowrap font-medium">☀ Light travel</span>
                <span className="truncate text-[0.5625rem] text-sky-200/75">1:1 · Sun → Earth</span>
              </button>
            )}
            <button
              type="button"
              className="mb-0.5 flex w-full shrink-0 items-center justify-between gap-2 rounded-[12px] border border-sky-300/25 bg-sky-400/[0.09] px-2.5 py-2 text-left font-mono text-[0.65625rem] text-sky-100 transition hover:border-sky-300/45 hover:bg-sky-400/18"
              onClick={() => useStore.getState().enterCompare()}
            >
              <span className="shrink-0 whitespace-nowrap font-medium">⚖ Size Compare</span>
              <span className="truncate text-[0.5625rem] text-sky-200/75">1:1 · 3D Scale</span>
            </button>
            {isSearching ? (
              searchResults.length > 0 || showLight ? (
                <>
                  <div className="shrink-0 px-2.5 pb-1 pt-0.5 font-mono text-[0.5rem] uppercase tracking-[0.22em] text-sky-200/55">
                    {searchResults.length} {searchResults.length === 1 ? "match" : "matches"} · Enter to fly
                  </div>
                  {searchResults.map((item, idx) => (
                    <NavButton onInfo={showDetails}
                      key={item.id}
                      id={item.id}
                      name={item.name}
                      badge={item.badge}
                      color={item.color}
                      active={focus === item.id || idx === selectedIndex}
                      onClick={() => selectFromSearch(item.id)}
                    />
                  ))}
                </>
              ) : (
                <div className="px-2.5 py-4 text-center font-mono text-[0.625rem] leading-relaxed text-white/40">
                  No match for &ldquo;{searchQuery}&rdquo;
                  <div className="mt-1 text-[0.5625rem] text-white/28">Try Voyager, JWST, Titan, Chandra…</div>
                </div>
              )
            ) : (
              <>
                <NavDropdown
                  id="sun"
                  title="Sun"
                  count={1}
                  open={openSections.sun}
                  activeColor={activeColors.sun}
                  onToggle={() => toggleSection("sun")}
                >
                  <NavButton onInfo={showDetails} id="sun" name="Sun" badge="G2V" color="#ffb347" active={focus === "sun"} onClick={() => { setSheet(null); setFocus("sun"); triggerFocusNarration("sun"); }} />
                </NavDropdown>

                <div className="my-0.5 h-px shrink-0 bg-white/[0.08]" />

                <NavDropdown
                  id="planets"
                  title="Planets"
                  count={planets.length}
                  open={openSections.planets}
                  activeColor={activeColors.planets}
                  onToggle={() => toggleSection("planets")}
                >
                  {planets.map((b) => (
                    <NavButton onInfo={showDetails} key={b.id} id={b.id} name={b.name} color={b.color} active={focus === b.id} onClick={() => { setSheet(null); setFocus(b.id); triggerFocusNarration(b.id); }} />
                  ))}
                </NavDropdown>

                <div className="my-0.5 h-px shrink-0 bg-white/[0.08]" />

                <NavDropdown
                  id="moons"
                  title="Moons"
                  count={moonsWithParent.length}
                  open={openSections.moons}
                  activeColor={activeColors.moons}
                  onToggle={() => toggleSection("moons")}
                >
                  {moonsWithParent.map(({ moon, parentName }) => (
                    <NavButton onInfo={showDetails}
                      key={moon.id}
                      id={moon.id}
                      name={moon.name}
                      badge={parentName}
                      color={moon.color}
                      active={focus === moon.id}
                      onClick={() => { setSheet(null); setFocus(moon.id); triggerFocusNarration(moon.id); }}
                      small
                    />
                  ))}
                </NavDropdown>

                <div className="my-0.5 h-px shrink-0 bg-white/[0.08]" />

                <NavDropdown
                  id="dwarfs"
                  title="Dwarf Planets"
                  count={dwarfs.length}
                  open={openSections.dwarfs}
                  activeColor={activeColors.dwarfs}
                  onToggle={() => toggleSection("dwarfs")}
                >
                  {dwarfs.map((b) => (
                    <NavButton onInfo={showDetails} key={b.id} id={b.id} name={b.name} color={b.color} active={focus === b.id} onClick={() => { setSheet(null); setFocus(b.id); triggerFocusNarration(b.id); }} small />
                  ))}
                </NavDropdown>

                <div className="my-0.5 h-px shrink-0 bg-white/[0.08]" />

                <div className="shrink-0 py-0.5">
                  <NavButton
                    onInfo={showDetails}
                    id={HALLEY_ID}
                    name="1P/Halley"
                    badge="Comet"
                    color={HALLEY_COLOR}
                    active={focus === HALLEY_ID}
                    onClick={() => { setSheet(null); setFocus(HALLEY_ID); triggerFocusNarration(HALLEY_ID); }}
                    small
                  />
                  <NavButton
                    onInfo={showDetails}
                    id={OUMUAMUA_ID}
                    name="1I/'Oumuamua"
                    badge="ISO"
                    color={OUMUAMUA_COLOR}
                    active={focus === OUMUAMUA_ID}
                    onClick={() => { setSheet(null); setFocus(OUMUAMUA_ID); triggerFocusNarration(OUMUAMUA_ID); }}
                    small
                  />
                </div>

                <div className="my-0.5 h-px shrink-0 bg-white/[0.08]" />

                <NavDropdown
                  id="telescopes"
                  title="Telescopes & ISS"
                  count={TELESCOPES.length}
                  open={openSections.telescopes}
                  activeColor={activeColors.telescopes}
                  onToggle={() => toggleSection("telescopes")}
                >
                  {TELESCOPES.map((p) => (
                    <NavButton onInfo={showDetails}
                      key={p.id}
                      id={p.id}
                      name={p.shortName}
                      badge={p.navBadge}
                      color={p.accent}
                      active={focus === p.id}
                      onClick={() => { setSheet(null); setFocus(p.id); triggerFocusNarration(p.id); }}
                      small
                    />
                  ))}
                </NavDropdown>

                <div className="my-0.5 h-px shrink-0 bg-white/[0.08]" />

                <NavDropdown
                  id="probes"
                  title="Probes"
                  count={DEEP_SPACE_PROBES.length}
                  open={openSections.probes}
                  activeColor={activeColors.probes}
                  onToggle={() => toggleSection("probes")}
                >
                  {DEEP_SPACE_PROBES.map((p) => (
                    <NavButton onInfo={showDetails}
                      key={p.id}
                      id={p.id}
                      name={p.shortName}
                      badge={p.navBadge}
                      color={p.accent}
                      active={focus === p.id}
                      onClick={() => { setSheet(null); setFocus(p.id); triggerFocusNarration(p.id); }}
                      small
                    />
                  ))}
                </NavDropdown>

                <div className="my-0.5 h-px shrink-0 bg-white/[0.08]" />

                <NavDropdown
                  id="deepSpace"
                  title="Deep Space"
                  count={3}
                  open={openSections.deepSpace}
                  activeColor={activeColors.deepSpace}
                  onToggle={() => toggleSection("deepSpace")}
                >
                  <button
                    type="button"
                    onClick={() => { unlockVoiceAudio(); setSheet(null); usePreferences.setState({ deepSpace: "blackhole" }); }}
                    className="group flex w-full shrink-0 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left font-mono text-[0.6875rem] tracking-[0.14em] text-amber-200/85 transition hover:bg-amber-300/10 hover:text-amber-100"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: "#f5b971", boxShadow: "0 0 8px #f5b971" }}
                    />
                    <span className="min-w-0 flex-1 truncate uppercase">Black Hole</span>
                    <span className="shrink-0 rounded-xl border border-amber-300/25 bg-amber-300/10 px-1.5 py-0.5 text-[0.5rem] uppercase tracking-[0.12em] text-amber-200/80">
                      Kerr
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { unlockVoiceAudio(); setSheet(null); usePreferences.setState({ deepSpace: "magnetar" }); }}
                    className="group flex w-full shrink-0 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left font-mono text-[0.6875rem] tracking-[0.14em] text-cyan-200/85 transition hover:bg-cyan-300/10 hover:text-cyan-100"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: "#38d9ff", boxShadow: "0 0 8px #38d9ff" }}
                    />
                    <span className="min-w-0 flex-1 truncate uppercase">Magnetar</span>
                    <span className="shrink-0 rounded-xl border border-cyan-300/25 bg-cyan-300/10 px-1.5 py-0.5 text-[0.5rem] uppercase tracking-[0.12em] text-cyan-200/80">
                      10¹⁵ G
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { unlockVoiceAudio(); setSheet(null); usePreferences.setState({ deepSpace: "pulsar" }); }}
                    className="group flex w-full shrink-0 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left font-mono text-[0.6875rem] tracking-[0.14em] text-blue-200/85 transition hover:bg-blue-300/10 hover:text-blue-100"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: "#9bb8ff", boxShadow: "0 0 8px #9bb8ff" }}
                    />
                    <span className="min-w-0 flex-1 truncate uppercase">Pulsar</span>
                    <span className="shrink-0 rounded-xl border border-blue-300/25 bg-blue-300/10 px-1.5 py-0.5 text-[0.5rem] uppercase tracking-[0.12em] text-blue-200/80">
                      30 Hz
                    </span>
                  </button>
                </NavDropdown>
              </>
            )}
          </div>

          <div className="my-1 h-px shrink-0 bg-white/10" />
          <button
            type="button"
            onClick={() => { setSheet(null); setFocus(null); }}
            className={`shrink-0 rounded-xl px-2.5 py-1 text-left font-mono text-[0.625rem] uppercase tracking-[0.2em] transition ${
              focus === null ? "bg-white/10 text-white" : "text-white/45 hover:bg-white/5 hover:text-white"
            }`}
          >
            ◎ Overview
          </button>
        </div>
      </nav>}

      {/* ---------- Bottom: time controls ---------- */}
      {hudCards.time && (!compact || sheet === "Time") ? (
      <div className="time-controls hud-panel pointer-events-auto absolute bottom-6 left-1/2 flex w-[min(720px,calc(100vw-48px))] -translate-x-1/2 flex-col gap-2 px-5 py-3">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:bg-white/15"
            title="Play / Pause (Space)"
          >
            {paused ? Icon.play : Icon.pause}
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-baseline justify-between">
              <span className="whitespace-nowrap font-mono text-[0.5rem] uppercase tracking-[0.12em] text-white/40 sm:text-[0.625rem] sm:tracking-[0.25em]">Time flow</span>
              <span className={`whitespace-nowrap font-mono text-[0.5625rem] tabular-nums sm:text-[0.6875rem] ${paused ? "text-amber-300" : "text-sky-200"}`}>
                {paused ? "Paused" : formatSpeed(timeScale)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.001}
              value={scaleToSlider(timeScale)}
              onChange={(e) => setTimeScale(sliderToScale(parseFloat(e.target.value)))}
              aria-label="Time speed" className="slider w-full"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              resetClockToNow();
            }}
            className="shrink-0 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/60 transition hover:border-white/40 hover:text-white"
            title="Jump to the current real date"
          >
            Now
          </button>
          <button
            type="button"
            onClick={() => (tourActive ? stopGrandTour() : startGrandTour())}
            className={`shrink-0 rounded-full border px-3.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.2em] transition ${
              tourActive
                ? "border-amber-300/50 bg-amber-400/15 text-amber-100"
                : "border-white/10 text-white/60 hover:border-white/40 hover:text-white"
            }`}
          >
            {tourActive ? "Stop tour" : "Tour"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => {
            const active = Math.abs(Math.log10(timeScale) - Math.log10(p.value)) < 0.02;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => setTimeScale(p.value)}
                className={`rounded-full px-2.5 py-1 font-mono text-[0.625rem] tracking-wider transition ${
                  active ? "bg-sky-400/20 text-sky-100" : "text-white/40 hover:bg-white/5 hover:text-white/80"
                }`}
              >
                {p.label}
              </button>
            );
          })}
          <span className="ml-auto hidden font-mono text-[0.625rem] text-white/30 md:inline">
            Drag · orbit &nbsp; Scroll · zoom &nbsp; / · search &nbsp; T · 1:1 scale &nbsp; Click · focus &nbsp; Esc · overview &nbsp; H · navigator
          </span>
        </div>
      </div>
      ) : null}

      {/* ---------- Right: info panel (worlds) ---------- */}
      {(!compact || sheet === "Info") && hudCards.info && focused && !probe && (
        <aside
          className={`pointer-events-auto absolute bottom-[146px] right-3 top-auto flex w-[min(340px,calc(100vw-24px))] flex-col transition-all duration-500 lg:top-[118px] ${
            panelOpen && !settingsOpen ? "translate-x-0 opacity-100" : "translate-x-[110%] opacity-0"
          }`}
        >
          <div style={{ "--accent": focused.color } as Record<string, string>} className="hud-panel vg-accent-card flex max-h-[46vh] flex-col lg:max-h-full">
            <div ref={infoScrollRef} className="hud-scroll p-4 sm:p-5">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[0.625rem] uppercase tracking-[0.26em] text-white/65">{focused.info.type}</div>
                <h2 className="font-display mt-1 text-3xl font-light tracking-[0.14em]" style={{ color: focused.color }}>
                  {focused.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => compact ? setSheet(null) : setPanelOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/70 transition hover:border-white/40 hover:bg-white/[0.12] hover:text-white"
                title="Close panel"
              >
                {Icon.close}
              </button>
            </div>
            <p className="text-[0.84rem] leading-relaxed text-white/95">{focused.info.description}</p>

            {povBody && (
              <button
                type="button"
                onClick={() => {
                  if (earthCutaway) setEarthCutaway(false);
                  if (jupiterCutaway) setJupiterCutaway(false);
                  if (marsCutaway) setMarsCutaway(false);
                  if (bodyCutawayId) setBodyCutaway(null);
                  enterPov(focus!);
                }}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-sky-300/35 bg-sky-400/18 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] font-mono text-[0.625rem] uppercase tracking-[0.25em] text-sky-100 transition hover:bg-sky-400/20"
              >
                {Icon.camera}
                {povBody.kind === "cloud" ? "Drift over the cloud tops" : `Stand on ${focused.name}`}
              </button>
            )}

            {focus && COMPARE_PHYSICS[focus] && (
              <button
                type="button"
                onClick={() => {
                  useCompareStore.getState().openForWorld(focus);
                  useStore.getState().enterCompare();
                }}
                className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full border border-white/18 bg-white/[0.07] py-2 font-mono text-[0.625rem] uppercase tracking-[0.22em] text-white/90 transition hover:border-sky-300/45 hover:bg-sky-400/15 hover:text-sky-100"
              >
                <span>⚖</span>
                <span>{focus === "earth" ? "Compare Size in 3D" : `Compare ${focused.name} vs. Earth`}</span>
              </button>
            )}

            {focus === "sun" && (
              <InteriorCutawayPanel
                open={sunCutaway}
                onToggle={() => setSunCutaway(!sunCutaway)}
                title="Solar Interior · NASA"
                radiusLabel="R☉ = 695,700 km"
                layers={SUN_INTERIOR_LAYERS.map((l) => ({
                  index: l.index,
                  id: l.id,
                  name: l.name,
                  tempC: l.tempC,
                  metaLeft: l.radiusKm,
                  metaRight: l.density,
                  state: l.state,
                  detail: l.physics,
                  summary: l.summary,
                  color: l.color,
                }))}
                activeLayer={sunCutawayLayer}
                onSelectLayer={setSunCutawayLayer}
                accent="amber"
              />
            )}
            {focus === "jupiter" && (
              <InteriorCutawayPanel
                open={jupiterCutaway}
                onToggle={() => setJupiterCutaway(!jupiterCutaway)}
                title="Jovian Interior · NASA Juno"
                radiusLabel="R_J = 69,911 km"
                layers={JUPITER_INTERIOR_LAYERS.map((l) => ({
                  index: l.index,
                  id: l.id,
                  name: l.name,
                  tempC: l.tempC,
                  metaLeft: l.radiusKm,
                  metaRight: l.pressure,
                  state: l.state,
                  detail: l.composition,
                  summary: l.summary,
                  color: l.color,
                }))}
                activeLayer={jupiterCutawayLayer}
                onSelectLayer={setJupiterCutawayLayer}
                accent="sky"
              />
            )}
            {focus && PLANET_INTERIORS[focus] && (() => {
              const cfg = PLANET_INTERIORS[focus];
              const isOpen = bodyCutawayId === focus;
              return (
                <InteriorCutawayPanel
                  open={isOpen}
                  onToggle={() => setBodyCutaway(isOpen ? null : focus)}
                  title={cfg.title}
                  radiusLabel={cfg.radiusLabel}
                  layers={cfg.layers.map((l) => ({
                    index: l.index,
                    id: l.id,
                    name: l.name,
                    tempC: l.tempC,
                    metaLeft: l.depthKm,
                    metaRight: l.radiusFrac,
                    state: l.state,
                    detail: l.composition,
                    summary: l.summary,
                    color: l.color,
                  }))}
                  activeLayer={bodyCutawayLayer}
                  onSelectLayer={setBodyCutawayLayer}
                  accent={cfg.accent}
                />
              );
            })()}
            {focus === "mars" && (
              <InteriorCutawayPanel
                open={marsCutaway}
                onToggle={() => setMarsCutaway(!marsCutaway)}
                title="Martian Interior · NASA InSight"
                radiusLabel="R_M = 3,390 km"
                layers={MARS_INTERIOR_LAYERS.map((l) => ({
                  index: l.index,
                  id: l.id,
                  name: l.name,
                  tempC: l.tempC,
                  metaLeft: l.radiusKm,
                  metaRight: l.pressureGPa,
                  state: l.state,
                  detail: l.composition,
                  summary: l.summary,
                  color: l.color,
                }))}
                activeLayer={marsCutawayLayer}
                onSelectLayer={setMarsCutawayLayer}
                accent="orange"
              />
            )}
            {focus === "earth" && (
              <InteriorCutawayPanel
                open={earthCutaway}
                onToggle={() => setEarthCutaway(!earthCutaway)}
                title="Internal Structure · PREM"
                radiusLabel="R = 6,371 km"
                layers={EARTH_INTERIOR_LAYERS.map((l) => ({
                  index: l.index,
                  id: l.id,
                  name: l.name,
                  tempC: l.tempC,
                  metaLeft: l.depthKm,
                  metaRight: l.pressureGPa,
                  state: l.state,
                  detail: l.composition,
                  summary: l.summary,
                  color: l.color,
                }))}
                activeLayer={earthCutawayLayer}
                onSelectLayer={setEarthCutawayLayer}
                accent="amber"
              />
            )}

            {orbitingSpacecraft.length > 0 && (
              <div className="mt-4">
                <div className="mb-1.5 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-sky-200/60">
                  Spacecraft near {focused.name}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {orbitingSpacecraft.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => { setSheet(null); setFocus(sp.id); triggerFocusNarration(sp.id); }}
                      className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-[0.6875rem] text-white/80 transition hover:border-white/45 hover:text-white"
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: sp.accent }} />
                      <span>{sp.shortName}</span>
                      <span className="font-mono text-[0.5625rem] text-white/40">{sp.navBadge}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="vg-stat">
                <div className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-white/65">Radius</div>
                <div className="mt-1 font-mono text-[0.78rem] font-medium leading-snug text-white">{focused.info.radiusKm.toLocaleString()} km</div>
              </div>
              <div className="vg-stat">
                <div className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-white/65">Temperature</div>
                <div className="mt-1 font-mono text-[0.75rem] font-medium leading-snug text-white">{focused.info.temp}</div>
              </div>
              <div className="vg-stat">
                <div className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-white/65">Gravity</div>
                <div className="mt-1 font-mono text-[0.75rem] font-medium leading-snug text-white">{focused.info.gravity}</div>
              </div>
              <div className="vg-stat">
                <div className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-white/65">Orbit</div>
                <div className="mt-1 font-mono text-[0.75rem] font-medium leading-snug text-white">{focused.info.year}</div>
              </div>
            </div>
            <div className="mt-3">
              <Row k="Mass" v={focused.info.mass} />
              <Row k={focused.kind === "dwarf" ? "Avg orbit" : "Distance"} v={focused.info.distance} />
              <LiveDistanceRow data={focus ? BODY_BY_ID.get(focus) ?? null : null} />
              <Row k="Rotation" v={focused.info.day} />
              <Row k={focused.kind === "star" ? "System" : "Satellites"} v={focused.info.moons} />
            </div>
            <ul className="mt-4 space-y-1.5">
              {focused.info.facts.map((f) => (
                <li key={f} className="flex gap-2 text-[0.8125rem] leading-relaxed text-white/92">
                  <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: focused.color }} />
                  {f}
                </li>
              ))}
            </ul>
            {focused.info.textureNote && (
              <p className="mt-3 font-mono text-[0.58rem] uppercase leading-relaxed tracking-[0.16em] text-white/55">{focused.info.textureNote}</p>
            )}
            {focus !== "sun" && (BODY_BY_ID.get(focus!)?.moons?.length ?? 0) > 0 && (
              <div className="mt-4">
                <div className="mb-1.5 flex items-baseline justify-between font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/40">
                  <span>Visit moons</span>
                  {parseInt(focused.info.moons, 10) > BODY_BY_ID.get(focus!)!.moons!.length ? (
                    <span className="tracking-normal text-white/28 normal-case">
                      {BODY_BY_ID.get(focus!)!.moons!.length} of {focused.info.moons.replace(" confirmed", "")} in 3D
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {BODY_BY_ID.get(focus!)!.moons!.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => { setSheet(null); setFocus(m.id); triggerFocusNarration(m.id); }}
                      className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[0.6875rem] text-white/70 transition hover:border-white/40 hover:text-white"
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {focused.kind === "moon" && (
              <button
                type="button"
                onClick={() => {
                  const parent = ALL_BODIES.find((b) => b.moons?.some((m) => m.id === focus));
                  if (parent) { setFocus(parent.id); triggerFocusNarration(parent.id); }
                }}
                className="mt-4 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-sky-200/70 transition hover:text-sky-100"
              >
                ← Back to parent planet
              </button>
            )}
            <button
              type="button"
              onClick={() => { setSheet(null); setFocus(null); }}
              className="mt-5 w-full rounded-full border border-white/25 bg-white/[0.1] py-2 font-mono text-[0.625rem] uppercase tracking-[0.24em] text-white/90 transition hover:border-white/50 hover:bg-white/[0.18] hover:text-white"
            >
              Exit focus · Esc
            </button>
            </div>
          </div>
        </aside>
      )}
      {(!compact || sheet === "Info") && hudCards.info && focused && !probe && !compact && !panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/70 backdrop-blur-md transition hover:text-white lg:right-6"
        >
          ◂ {focused.name}
        </button>
      )}

      {/* ---------- Right: info panel (spacecraft, telescopes & probes) ---------- */}
      {(!compact || sheet === "Info") && hudCards.info && probe && (
        <aside
          className={`pointer-events-auto absolute bottom-[146px] right-3 top-auto flex w-[min(358px,calc(100vw-24px))] flex-col transition-all duration-500 lg:top-[118px] ${
            panelOpen && !settingsOpen ? "translate-x-0 opacity-100" : "translate-x-[110%] opacity-0"
          }`}
        >
          <div style={{ "--accent": probe.accent } as Record<string, string>} className="hud-panel vg-accent-card flex max-h-[46vh] flex-col lg:max-h-full">
            <div ref={infoScrollRef} className="hud-scroll p-4 sm:p-5">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[0.59375rem] uppercase leading-relaxed tracking-[0.22em] text-white/50">
                  {probe.orbitBadge} · {probe.agency}
                </div>
                <h2 className="font-display mt-1 text-2xl font-light tracking-[0.1em] sm:text-[1.75rem] sm:leading-tight" style={{ color: probe.accent }}>
                  {probe.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => compact ? setSheet(null) : setPanelOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/70 transition hover:border-white/40 hover:bg-white/[0.12] hover:text-white"
                title="Close panel"
              >
                {Icon.close}
              </button>
            </div>
            <p className="text-[0.8125rem] leading-relaxed text-white/80">{probe.tagline}</p>
            <p className="mt-2 text-[0.75rem] leading-relaxed text-white/55">{probe.intro}</p>
            <p className="mt-3 font-mono text-[0.5625rem] uppercase leading-relaxed tracking-[0.18em] text-white/45">{probe.status}</p>

            {/* Live orbital telemetry readout */}
            <SpacecraftLiveRows probe={probe} />

            {/* 1:1 Physical Size Comparison Bar (sorted within category) */}
            <SpacecraftScaleComparison activeProbe={probe} onSelect={(id) => { setFocus(id); triggerFocusNarration(id); }} />

            <div className="mt-4">
              <div className="mb-1 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/40">Specifications</div>
              <Row k="Launched" v={probe.launched} />
              {probe.specs.map((s) => (
                <Row key={s.label} k={s.label} v={s.value} />
              ))}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/40">Mission log</div>
              <ul className="space-y-1.5">
                {probe.timeline.map((t) => (
                  <li key={t.date} className="flex gap-2 text-[0.8125rem] leading-relaxed text-white/92">
                    <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: probe.accent }} />
                    <span>
                      <span className="font-mono text-[0.625rem] uppercase tracking-[0.15em] text-white/45">{t.date}</span> · {t.text}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/40">Systems &amp; instruments</div>
              <ol className="space-y-2.5">
                {probe.parts.map((p, i) => (
                  <li key={p.id} className="text-[0.75rem] leading-snug text-white/65">
                    <span className="font-mono text-[0.625rem] text-white/40">{i + 1}.</span>{" "}
                    <span className="text-white/85">{p.label}</span> — {p.highlight}
                    <span className="block pl-4 text-white/50">{p.detail}</span>
                  </li>
                ))}
              </ol>
            </div>

            <p className="mt-4 font-mono text-[0.5625rem] uppercase leading-relaxed tracking-[0.18em] text-white/30">{probe.materialNote}</p>
            <p className="mt-2 font-mono text-[0.5625rem] uppercase leading-relaxed tracking-[0.18em] text-white/25">
              Display scale: {trueScale ? "1:1 exact AU/km orbital placement · miniature proportional spacecraft marker" : `follows Planet size (${Number(planetScale.toFixed(2))}×)`}.
            </p>
            <p className="mt-2 font-mono text-[0.5625rem] uppercase leading-relaxed tracking-[0.18em] text-white/25">{probe.imageNote}</p>

            {probe.nearBody && (
              <button
                type="button"
                onClick={() => { setSheet(null); setFocus(probe.nearBody!); triggerFocusNarration(probe.nearBody!); }}
                className="mt-4 block font-mono text-[0.625rem] uppercase tracking-[0.2em] text-sky-200/75 transition hover:text-sky-100"
              >
                ← Visit {BODY_BY_ID.get(probe.nearBody)?.name ?? probe.nearBody}
              </button>
            )}

            <button
              type="button"
              onClick={() => { setSheet(null); setFocus(null); }}
              className="mt-4 w-full rounded-full border border-white/15 bg-white/[0.05] py-2 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/60 transition hover:border-white/40 hover:text-white"
            >
              Exit focus · Esc
            </button>
            </div>
          </div>
        </aside>
      )}
      {(!compact || sheet === "Info") && hudCards.info && probe && !compact && !panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/70 backdrop-blur-md transition hover:text-white lg:right-6"
        >
          ◂ {probe.shortName}
        </button>
      )}

      {/* ---------- 1P/Halley Comet Dossier Panel ---------- */}
      {(!compact || sheet === "Info") && hudCards.info && focus === HALLEY_ID && (compact || panelOpen) && (
        <aside className="hud-panel pointer-events-auto absolute bottom-20 left-3 right-3 top-auto flex max-h-[60dvh] flex-col lg:bottom-auto lg:left-auto lg:right-6 lg:top-1/2 lg:max-h-[82vh] lg:w-[332px] lg:-translate-y-1/2">
          <div className="hud-scroll p-5">
            <HalleyInfoPanel
              onClose={() => { setSheet(null); setPanelOpen(false); }}
              onExit={() => { setSheet(null); setFocus(null); }}
              onViewFromEarth={(days) => {
                clock.days = days;
                setSheet(null);
                enterPov("earth");
              }}
            />
          </div>
        </aside>
      )}
      {(!compact || sheet === "Info") && hudCards.info && focus === HALLEY_ID && !compact && !panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-sky-200 backdrop-blur-md transition hover:text-white lg:right-6"
        >
          ◂ 1P/Halley
        </button>
      )}

      {/* ---------- 1I/'Oumuamua Dossier Panel ---------- */}
      {(!compact || sheet === "Info") && hudCards.info && focus === OUMUAMUA_ID && (compact || panelOpen) && (
        <aside className="hud-panel pointer-events-auto absolute bottom-20 left-3 right-3 top-auto flex max-h-[60dvh] flex-col lg:bottom-auto lg:left-auto lg:right-6 lg:top-1/2 lg:max-h-[82vh] lg:w-[332px] lg:-translate-y-1/2">
          <div className="hud-scroll p-5">
            <OumuamuaInfoPanel
              onClose={() => { setSheet(null); setPanelOpen(false); }}
              onExit={() => { setSheet(null); setFocus(null); }}
            />
          </div>
        </aside>
      )}
      {(!compact || sheet === "Info") && hudCards.info && focus === OUMUAMUA_ID && !compact && !panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-amber-200 backdrop-blur-md transition hover:text-white lg:right-6"
        >
          ◂ 1I/&#39;Oumuamua
        </button>
      )}

      {/* Labs intentionally hidden */}

      {/* ---------- credits ---------- */}
      {hudCards.credits ? (
      <div className="absolute bottom-6 right-6 hidden text-right font-mono text-[0.5625rem] uppercase leading-relaxed tracking-[0.2em] text-white/25 2xl:block">
        Models &amp; 4K PBR · NASA 3D Resources
        <br />
        Ephemeris · JPL Horizons &amp; NORAD SGP4
      </div>
      ) : null}
    </div>
  );
}

function NavButton({
  onInfo,
  id,
  name,
  badge,
  color,
  active,
  onClick,
  small,
}: {
  id: string;
  name: string;
  badge?: string;
  color: string;
  active: boolean;
  onClick: () => void;
  onInfo: (id: string) => void;
  small?: boolean;
}) {
  const hovered = useStore((s) => s.hovered);
  const setHovered = useStore((s) => s.setHovered);
  const hot = active || hovered === id;
  return (
    <div
      onMouseEnter={() => {
        preloadSpacecraftGltf(id);
        setHovered(id);
      }}
      onMouseLeave={() => setHovered(null)}
      className={`group flex w-full items-center rounded-xl px-2 py-1 text-left transition sm:px-2.5 ${
        active ? "bg-white/12" : "hover:bg-white/[0.06]"
      }`}
    >
      <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <span
          className="h-2 w-2 shrink-0 rounded-full transition"
          style={{
            background: color,
            boxShadow: hot ? `0 0 10px 2px ${color}99` : "none",
            transform: hot ? "scale(1.35)" : "scale(1)",
          }}
        />
        <span
          className={`truncate font-mono uppercase tracking-[0.15em] transition ${small ? "text-[0.59375rem]" : "text-[0.65625rem]"} ${
            hot ? "text-white" : "text-white/65"
          }`}
        >
          {name}
        </span>
        {badge ? (
          <span className="ml-auto shrink-0 font-mono text-[0.5rem] uppercase tracking-[0.1em] text-white/35">
            {badge}
          </span>
        ) : null}
      </button>
      <button
        type="button"
        title={`All details for ${name}`}
        aria-label={`Info about ${name}`}
        onClick={(e) => {
          e.stopPropagation();
          onInfo(id);
        }}
        className={`ml-1.5 grid h-[17px] w-[17px] shrink-0 place-items-center rounded-xl border font-mono text-[0.59375rem] italic leading-none transition ${
          hot ? "border-white/40 text-white/85" : "border-white/15 text-white/35 hover:border-white/40 hover:text-white"
        }`}
      >
        i
      </button>
    </div>
  );
}

/** Live heliocentric distance from the simulation clock (updates once per second). */
function LiveDistanceRow({ data }: { data: BodyData | null }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!data || data.orbit.kind !== "helio") return;
    const h = window.setInterval(() => tick((t) => t + 1), 1000);
    return () => window.clearInterval(h);
  }, [data]);
  if (!data || data.orbit.kind !== "helio") return null;
  const dAu = helioDistanceAu(data.orbit as HelioOrbit, clock.days);
  const mkm = dAu * AU_MILLION_KM;
  const kmTxt = mkm >= 1000 ? `${Number((mkm / 1000).toFixed(2))}B km` : `${Number(mkm.toFixed(1))}M km`;
  return <Row k="Now from Sun" v={`${dAu.toFixed(2)} AU · ${kmTxt}`} />;
}

/** Live spacecraft telemetry computed from SGP4 / JPL Horizons state vectors. */
function SpacecraftLiveRows({ probe }: { probe: ProbeData }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = window.setInterval(() => tick((t) => t + 1), 500);
    return () => window.clearInterval(h);
  }, [probe.id]);
  const tel = getSpacecraftLiveTelemetry(probe.id, clock.days);
  return (
    <div className="mt-4 rounded-[16px] border border-white/10 bg-white/[0.035] px-3.5 py-2.5">
      <div className="mb-1.5 flex items-center justify-between font-mono text-[0.5625rem] uppercase tracking-[0.22em] text-sky-200/75">
        <span>Live orbital telemetry</span>
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
      </div>
      <Row k={tel.primaryLabel} v={tel.primaryValue} />
      <Row k="Velocity" v={tel.speedValue} />
      <Row k="From Sun" v={tel.sunDistValue} />
      <Row k="Light time" v={tel.signalValue} />
      <Row k="Sunlight" v={tel.illuminationValue} />
    </div>
  );
}

/** 1:1 physical span comparison within the active spacecraft category, sorted largest to smallest. */
function SpacecraftScaleComparison({
  activeProbe,
  onSelect,
}: {
  activeProbe: ProbeData;
  onSelect: (id: string) => void;
}) {
  const group = useMemo(() => {
    const list = activeProbe.category === "probe" ? DEEP_SPACE_PROBES : TELESCOPES;
    return [...list].sort((a, b) => b.spanMeters - a.spanMeters);
  }, [activeProbe.category]);
  const maxSpan = group[0]?.spanMeters ?? 109.0;

  return (
    <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.025] p-3">
      <div className="mb-2 flex items-baseline justify-between font-mono text-[0.5625rem] uppercase tracking-[0.22em] text-white/45">
        <span>1:1 Span ({activeProbe.category === "probe" ? "Probes" : "Telescopes & ISS"})</span>
        <span className="text-white/30">Metres</span>
      </div>
      <div className="space-y-1.5">
        {group.map((p) => {
          const pct = Math.max((p.spanMeters / maxSpan) * 100, 3.5);
          const isCurrent = p.id === activeProbe.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(p.id)}
              className={`group block w-full rounded-xl px-1.5 py-1 text-left transition ${
                isCurrent ? "bg-white/[0.07]" : "hover:bg-white/[0.04]"
              }`}
            >
              <div className="mb-1 flex items-baseline justify-between gap-2 font-mono text-[0.59375rem]">
                <span className={`shrink-0 ${isCurrent ? "text-white" : "text-white/60 group-hover:text-white/90"}`}>
                  {p.shortName}
                </span>
                <span className="truncate tabular-nums text-white/50">{p.dimensionsLabel}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-xl bg-white/[0.07]">
                <div
                  className="h-full rounded-xl transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    background: p.accent,
                    opacity: isCurrent ? 1 : 0.55,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}


function HalleyInfoPanel({
  onClose,
  onExit,
  onViewFromEarth,
}: {
  onClose: () => void;
  onExit: () => void;
  onViewFromEarth: (days: number) => void;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = window.setInterval(() => tick((t) => t + 1), 500);
    return () => window.clearInterval(h);
  }, []);
  const stats = getHalleyLiveStats(clock.days);

  return (
    <div>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="font-mono text-[0.5625rem] uppercase tracking-[0.25em] text-sky-300/80">
            {HALLEY_INFO.subtitle}
          </div>
          <h2 className="font-display mt-0.5 text-2xl font-light tracking-[0.06em]" style={{ color: HALLEY_COLOR }}>
            {HALLEY_INFO.title}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl p-1 text-white/40 transition hover:text-white"
          aria-label="Collapse panel"
        >
          {Icon.close}
        </button>
      </div>

      <p className="text-[0.8125rem] leading-relaxed text-white/80">{HALLEY_INFO.tagline}</p>
      <p className="mt-2 text-[0.75rem] leading-relaxed text-white/55">{HALLEY_INFO.intro}</p>

      {/* Date jumps to great apparitions */}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => { clock.days = HALLEY_PRESETS[0].days; tick((t) => t + 1); }}
          className="rounded-xl border border-sky-300/35 bg-sky-400/10 py-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-sky-100 transition hover:bg-sky-400/20"
        >
          1986
        </button>
        <button
          type="button"
          onClick={() => { clock.days = HALLEY_PRESETS[2].days; tick((t) => t + 1); }}
          className="rounded-xl border border-sky-300/35 bg-sky-400/10 py-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-sky-100 transition hover:bg-sky-400/20"
        >
          2061
        </button>
        <button
          type="button"
          onClick={() => { resetClockToNow(); tick((t) => t + 1); }}
          className="rounded-xl border border-white/15 bg-white/5 py-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-white/75 transition hover:bg-white/15"
        >
          Now
        </button>
      </div>

      {/* Earth Sky POV shortcut */}
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onViewFromEarth(HALLEY_PRESETS[0].days)}
          className="rounded-xl border border-amber-200/30 bg-amber-300/10 py-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-amber-100 transition hover:bg-amber-300/20"
        >
          Earth sky · 1986
        </button>
        <button
          type="button"
          onClick={() => onViewFromEarth(HALLEY_PRESETS[2].days)}
          className="rounded-xl border border-amber-200/30 bg-amber-300/10 py-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-amber-100 transition hover:bg-amber-300/20"
        >
          Earth sky · 2061
        </button>
      </div>

      {/* Live orbital telemetry */}
      <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
        <div className="mb-1 flex items-center justify-between font-mono text-[0.5625rem] uppercase tracking-[0.22em] text-sky-200/70">
          <span>Live comet telemetry</span>
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" />
        </div>
        <Row k="From Sun (r)" v={`${stats.rAu.toFixed(3)} AU`} />
        <Row k="From Earth (Δ)" v={`${stats.earthAu.toFixed(3)} AU`} />
        <Row k="Speed" v={`${stats.speedKmS.toFixed(1)} km/s (${stats.status})`} />
        <Row k="Activity" v={`${Math.round(stats.activity * 100)}%`} />
        <Row k="Est. magnitude" v={`${stats.estMag >= 0 ? "+" : ""}${stats.estMag.toFixed(1)}`} />
        <Row k="Earth view" v={stats.visibility} />
      </div>

      <div className="mt-4">
        <div className="mb-1 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/40">Orbital &amp; physical</div>
        {HALLEY_INFO.specs.map((s) => (
          <Row key={s.label} k={s.label} v={s.value} />
        ))}
      </div>

      <div className="mt-4">
        <div className="mb-1.5 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/40">Apparition log</div>
        <ul className="space-y-1.5">
          {HALLEY_INFO.timeline.map((t) => (
            <li key={t.date} className="flex gap-2 text-[0.8125rem] leading-relaxed text-white/92">
              <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: HALLEY_COLOR }} />
              <span>
                <span className="font-mono text-[0.625rem] uppercase tracking-[0.15em] text-white/45">{t.date}</span> · {t.text}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <button
        type="button"
        onClick={onExit}
        className="mt-4 w-full rounded-full border border-white/15 bg-white/[0.05] py-2 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/60 transition hover:border-white/40 hover:text-white"
      >
        Exit focus · Esc
      </button>
    </div>
  );
}


function OumuamuaInfoPanel({
  onClose,
  onExit,
}: {
  onClose: () => void;
  onExit: () => void;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((v) => v + 1), 500);
    return () => window.clearInterval(t);
  }, []);
  const stats = getOumuamuaLiveStats(clock.days);

  return (
    <div>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="font-mono text-[0.5625rem] uppercase tracking-[0.25em] text-amber-300/80">
            {OUMUAMUA_INFO.subtitle}
          </div>
          <h2 className="font-display mt-0.5 text-2xl font-light tracking-[0.06em]" style={{ color: OUMUAMUA_COLOR }}>
            {OUMUAMUA_INFO.title}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl p-1 text-white/40 transition hover:text-white"
          aria-label="Collapse panel"
        >
          {Icon.close}
        </button>
      </div>

      <p className="text-[0.8125rem] leading-relaxed text-white/80">{OUMUAMUA_INFO.tagline}</p>
      <p className="mt-2 text-[0.75rem] leading-relaxed text-white/55">{OUMUAMUA_INFO.intro}</p>

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => { clock.days = OUMUAMUA_PRESETS[0].days; tick((v) => v + 1); }}
          className="rounded-xl border border-amber-300/35 bg-amber-400/10 py-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-amber-100 transition hover:bg-amber-400/20"
        >
          2017 Peri
        </button>
        <button
          type="button"
          onClick={() => { clock.days = OUMUAMUA_PRESETS[1].days; tick((v) => v + 1); }}
          className="rounded-xl border border-amber-300/35 bg-amber-400/10 py-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-amber-100 transition hover:bg-amber-400/20"
        >
          2017 Close
        </button>
        <button
          type="button"
          onClick={() => { resetClockToNow(); tick((v) => v + 1); }}
          className="rounded-xl border border-white/15 bg-white/5 py-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-white/75 transition hover:bg-white/15"
        >
          Now
        </button>
      </div>

      <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
        <div className="mb-1 flex items-center justify-between font-mono text-[0.5625rem] uppercase tracking-[0.22em] text-amber-200/70">
          <span>Live interstellar telemetry</span>
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
        </div>
        <Row k="From Sun (r)" v={`${stats.rAu.toFixed(3)} AU`} />
        <Row k="From Earth (Δ)" v={`${stats.earthAu.toFixed(3)} AU`} />
        <Row k="Speed" v={`${stats.speedKmS.toFixed(1)} km/s (${stats.status})`} />
      </div>

      <div className="mt-4">
        <div className="mb-1 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/40">Physical &amp; orbital</div>
        {OUMUAMUA_INFO.specs.map((s) => (
          <Row key={s.label} k={s.label} v={s.value} />
        ))}
      </div>

      <div className="mt-4">
        <div className="mb-1.5 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/40">Encounter log</div>
        <ul className="space-y-1.5">
          {OUMUAMUA_INFO.timeline.map((t) => (
            <li key={t.date} className="flex gap-2 text-[0.8125rem] leading-relaxed text-white/92">
              <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: OUMUAMUA_COLOR }} />
              <span>
                <span className="font-mono text-[0.625rem] uppercase tracking-[0.15em] text-white/45">{t.date}</span> · {t.text}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <button
        type="button"
        onClick={onExit}
        className="mt-4 w-full rounded-full border border-white/15 bg-white/[0.05] py-2 font-mono text-[0.625rem] uppercase tracking-[0.25em] text-white/60 transition hover:border-white/40 hover:text-white"
      >
        Exit focus · Esc
      </button>
    </div>
  );
}
