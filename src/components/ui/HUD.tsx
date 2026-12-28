import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ALL_BODIES, BODIES, BODY_BY_ID, SUN_INFO, type BodyData, type BodyInfo } from "@/data/bodies";
import { getPovEnv } from "@/data/pov";
import { DEEP_SPACE_PROBES, PROBES, TELESCOPES, type ProbeData } from "@/data/probes";
import { clock, resetClockToNow, simDate } from "@/lib/clock";
import { AU_MILLION_KM, helioDistanceAu, type HelioOrbit } from "@/lib/orbit";
import { preloadSpacecraftGltf } from "@/components/probes/ProbeModels";
import { GRAVITY_BODIES, earthRatio, gravityColor, gravityStrength } from "@/components/GravityGrid";
import { getSpacecraftLiveTelemetry } from "@/lib/spacecraftOrbit";
import { useStore, type Quality } from "@/store";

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

type NavSectionKey = "sun" | "planets" | "moons" | "dwarfs" | "telescopes" | "probes";

interface SearchEntry {
  id: string;
  name: string;
  fullName: string;
  category: "Star" | "Planet" | "Moon" | "Dwarf Planet" | "Telescope / ISS" | "Probe";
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
    <div className="max-w-[152px] font-mono text-[9px] leading-snug text-white/60 sm:max-w-none sm:text-[11px] sm:leading-relaxed">
      <div className="flex flex-col text-[11px] tabular-nums text-white/90 sm:block sm:text-sm">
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
      className={`rounded-full border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] transition sm:px-3 sm:text-[10px] sm:tracking-[0.2em] ${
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
      <div className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">{title}</div>
      {children}
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/[0.06] py-1.5">
      <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">{k}</span>
      <span className="text-right text-[12px] text-white/85">{v}</span>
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
        className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left font-mono text-[9px] uppercase tracking-[0.2em] transition sm:px-2.5 ${
          open || activeColor ? "text-sky-200/85 hover:bg-white/[0.05]" : "text-white/50 hover:bg-white/[0.05] hover:text-white/85"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-block text-[9px] text-white/45 transition-transform duration-200 ${open ? "rotate-90 text-sky-300/80" : ""}`}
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
        <span className="ml-2 shrink-0 rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[8px] tabular-nums text-white/45">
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
export function HUD() {
  const focus = useStore((s) => s.focus);
  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);
  const timeScale = useStore((s) => s.timeScale);
  const setTimeScale = useStore((s) => s.setTimeScale);
  const paused = useStore((s) => s.paused);
  const setPaused = useStore((s) => s.setPaused);
  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const showAsteroids = useStore((s) => s.showAsteroids);
  const showEffects = useStore((s) => s.showEffects);
  const showFlare = useStore((s) => s.showFlare);
  const toggle = useStore((s) => s.toggle);
  const aces = useStore((s) => s.aces);
  const toggleAces = useStore((s) => s.toggleAces);
  const enterPov = useStore((s) => s.enterPov);
  const planetScale = useStore((s) => s.planetScale);
  const setPlanetScale = useStore((s) => s.setPlanetScale);
  const trueScale = useStore((s) => s.trueScale);
  const setTrueScale = useStore((s) => s.setTrueScale);
  const showGravityGrid = useStore((s) => s.showGravityGrid);
  const quality = useStore((s) => s.quality);
  const setQuality = useStore((s) => s.setQuality);
  const tour = useStore((s) => s.tour);
  const setTour = useStore((s) => s.setTour);
  const panelOpen = useStore((s) => s.panelOpen);
  const setPanelOpen = useStore((s) => s.setPanelOpen);

  // "1:1 True scale" pitch popup. It intentionally has no backdrop, no ✕ and no Esc
  // dismissal — the ONLY way to close it is to press a True-scale button.
  const [trueScaleTip, setTrueScaleTip] = useState(true);
  useEffect(() => {
    if (trueScale) setTrueScaleTip(false);
  }, [trueScale]);
  const activateTrueScale = () => {
    setTrueScale(true);
    setTrueScaleTip(false);
  };

  const [menuOpen, setMenuOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<NavSectionKey, boolean>>({
    sun: true,
    planets: true,
    moons: false,
    dwarfs: false,
    telescopes: false,
    probes: false,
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
        setMenuOpen(true);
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
      if (e.key === "l") toggle("showLabels");
      if (e.key === "g") toggle("showGravityGrid");
      if (e.key === "h") setMenuOpen((m) => !m);
      if (e.key === "t" || e.key === "T") {
        const st = useStore.getState();
        if (st.viewMode === "orbit") st.toggleTrueScale();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPaused, toggle]);

  const povBody = focus && focus !== "sun" ? getPovEnv(focus) : null;
  const orbitingSpacecraft = useMemo(
    () => (focus ? PROBES.filter((p) => p.nearBody === focus) : []),
    [focus],
  );
  const isSearching = searchQuery.trim().length > 0;

  const selectFromSearch = (id: string) => {
    setFocus(id);
    setHovered(null);
    searchInputRef.current?.blur();
  };

  // Active highlight colors for collapsed dropdown indicators
  const activeColors: Record<NavSectionKey, string | null> = {
    sun: focus === "sun" ? "#ffb347" : null,
    planets: planets.find((b) => b.id === focus)?.color ?? null,
    moons: moonsWithParent.find((m) => m.moon.id === focus)?.moon.color ?? null,
    dwarfs: dwarfs.find((b) => b.id === focus)?.color ?? null,
    telescopes: TELESCOPES.find((p) => p.id === focus)?.accent ?? null,
    probes: DEEP_SPACE_PROBES.find((p) => p.id === focus)?.accent ?? null,
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none text-white">
      {/* ---------- Title ---------- */}
      <header className="hud-legible pointer-events-none absolute left-3 top-4 flex flex-col gap-2 sm:left-6 sm:top-6 sm:gap-3">
        <div>
          <h1 className="font-display text-[32px] font-extralight leading-none tracking-[0.38em] sm:text-[42px] sm:tracking-[0.45em]">SOL</h1>
          <p className="mt-2 hidden font-mono text-[10px] uppercase tracking-[0.32em] text-white/45 sm:block">
            Interactive Solar System · 4K · {TELESCOPES.length} Telescopes &amp; ISS · {DEEP_SPACE_PROBES.length} Probes
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ClockReadout />
          {!menuOpen && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(true);
                window.requestAnimationFrame(() => searchInputRef.current?.focus());
              }}
              className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/75 backdrop-blur-md transition hover:border-sky-300/50 hover:text-white"
              title="Open navigator & search (/)"
            >
              {Icon.search}
              <span>Search</span>
            </button>
          )}
        </div>
      </header>

      {/* ---------- Top-right: standalone Scale switch + collapsible Settings ---------- */}
      <div className="pointer-events-none absolute right-3 top-4 z-30 flex flex-col items-end gap-2 sm:right-6 sm:top-6">
        <div className="pointer-events-none relative flex flex-col items-end">
          <div
            role="group"
            aria-label="Scale mode"
            title={
              trueScale
                ? "True to scale: 1000 scene units = 1 AU (149.6M km), exact 1:1 radii & orbits"
                : "Sightseeing scale: compressed distances and planet sizes so every world is easy to find"
            }
            className="pointer-events-auto grid grid-cols-2 overflow-hidden rounded-full border border-white/15 bg-black/60 backdrop-blur-md"
          >
            <button
              type="button"
              aria-pressed={!trueScale}
              onClick={() => setTrueScale(false)}
              className={`px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] transition sm:text-[10px] ${
                !trueScale ? "bg-white/15 text-white" : "text-white/50 hover:text-white"
              }`}
            >
              Sightseeing
            </button>
            <button
              type="button"
              aria-pressed={trueScale}
              aria-describedby={trueScaleTip ? "true-scale-tip" : undefined}
              onClick={activateTrueScale}
              className={`px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] transition sm:text-[10px] ${
                trueScale
                  ? "bg-sky-400/25 text-sky-100 shadow-[0_0_12px_rgba(80,170,255,0.3)]"
                  : trueScaleTip
                    ? "tip-true-scale-pulse"
                    : "text-white/50 hover:text-white"
              }`}
            >
              1:1 True scale
            </button>
          </div>

          {/* ---------- Tooltip popup: closes ONLY via a True-scale button ---------- */}
          {trueScaleTip && !trueScale ? (
            <div
              id="true-scale-tip"
              role="note"
              aria-live="polite"
              className="anim-tip-float pointer-events-none absolute right-0 top-full z-40 mt-3 w-[292px] rounded-2xl border border-sky-300/30 bg-gradient-to-b from-sky-950/90 via-slate-950/90 to-black/85 p-4 shadow-[0_18px_60px_rgba(2,132,199,0.35)] backdrop-blur-xl sm:w-[320px]"
            >
              {/* caret */}
              <span
                aria-hidden="true"
                className="anim-tip-caret absolute -top-[9px] right-10 h-4 w-4 rotate-45 border-l border-t border-sky-300/40 bg-sky-950/90"
              />
              <div className="flex items-center gap-2">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-sky-400/20 text-sky-200">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 stroke-current" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
                    <circle cx="12" cy="12" r="3.2" />
                  </svg>
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.3em] text-sky-200/80">
                  Reality check
                </span>
              </div>
              <h3 className="font-display mt-2 text-lg font-light leading-snug tracking-[0.08em] text-sky-50">
                The Solar System,<br />at its <span className="text-sky-300">real size</span>
              </h3>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-sky-100/75">
                Sightseeing shrinks the 4-light-minute gap between worlds. <strong className="text-sky-200">1:1 True scale</strong> restores
                reality — 1,000 units = 1 AU, exact radii &amp; orbits: the Sun yawns 109× wider than Earth,
                Mercury skims 58M km away, and every moon orbit becomes mathematically honest.
              </p>
              {/* pointer-events-auto CTA — the only clickable dismissal (acts as the True-scale switch) */}
              <button
                type="button"
                onClick={activateTrueScale}
                className="pointer-events-auto mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-sky-300/40 bg-sky-400/15 py-2 font-mono text-[10px] uppercase tracking-[0.25em] text-sky-100 transition hover:border-sky-300/70 hover:bg-sky-400/25 hover:shadow-[0_0_24px_rgba(56,189,248,0.35)]"
              >
                1:1 True scale
                <span aria-hidden="true">→</span>
              </button>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-center font-mono text-[8px] uppercase tracking-[0.18em] text-white/35">
                <span className="inline-block h-1 w-1 animate-ping rounded-full bg-sky-300/80" />
                Locked open — closes only via True&nbsp;scale
              </p>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setSettingsOpen((v) => !v)}
          aria-expanded={settingsOpen}
          aria-controls="settings-panel"
          className={`pointer-events-auto flex items-center gap-2 rounded-full border px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.2em] backdrop-blur-md transition ${
            settingsOpen
              ? "border-sky-300/50 bg-sky-400/15 text-sky-100"
              : "border-white/15 bg-black/55 text-white/75 hover:border-white/40 hover:text-white"
          }`}
        >
          {Icon.settings}
          Settings
          <span className={`transition-transform ${settingsOpen ? "rotate-180" : ""}`}>▾</span>
        </button>

        {settingsOpen && (
          <div
            id="settings-panel"
            className="pointer-events-auto flex max-h-[calc(100vh-240px)] w-[min(300px,calc(100vw-24px))] flex-col gap-4 overflow-y-auto rounded-2xl border border-white/12 bg-black/80 p-4 backdrop-blur-xl"
          >
            <SettingsGroup title="Planet size">
              <div className={`flex items-center gap-1.5 ${trueScale ? "opacity-40" : ""}`}>
                {([0.25, 0.5, 1] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={trueScale}
                    onClick={() => setPlanetScale(v)}
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] disabled:cursor-not-allowed ${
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
                <span className="w-9 text-right font-mono text-[10px] tabular-nums text-white/70">
                  {trueScale ? "1×" : `${Number(planetScale.toFixed(2))}×`}
                </span>
              </div>
              {trueScale && <p className="mt-1 text-[11px] text-white/45">Locked at 1× in True to scale.</p>}
            </SettingsGroup>

            <SettingsGroup title="Display">
              <div className="grid grid-cols-4 gap-1.5">
                <Toggle label="Orbits" active={showOrbits} onClick={() => toggle("showOrbits")} />
                <Toggle label="Labels" active={showLabels} onClick={() => toggle("showLabels")} />
                <Toggle label="Belts" active={showAsteroids} onClick={() => toggle("showAsteroids")} />
                <Toggle label="Grid" active={showGravityGrid} onClick={() => toggle("showGravityGrid")} />
                <Toggle label="FX" active={showEffects} onClick={() => toggle("showEffects")} />
                <Toggle label="Flare" active={showFlare} onClick={() => toggle("showFlare")} />
                <Toggle label="ACES" active={aces} onClick={() => toggleAces()} />
              </div>
              <p className="mt-2 font-mono text-[8px] uppercase leading-relaxed tracking-[0.14em] text-white/30">
                Deeper wells mean stronger surface gravity. Zoom in to see moons.
                <span className="mt-1 flex justify-between text-[9px] tracking-normal">
                  <span className="text-violet-300">Weaker</span>
                  <span className="text-white/80">Earth = 1×</span>
                  <span className="text-amber-300">Stronger</span>
                </span>
                <span className="mt-1 block h-1 rounded-full bg-gradient-to-r from-[#b598ff] via-[#65e4ff] to-[#ffb451]" />
              </p>
            </SettingsGroup>

            <SettingsGroup title="Quality">
              <div className="grid grid-cols-3 gap-1">
                {(["balanced", "high", "ultra"] as Quality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    aria-pressed={quality === q}
                    onClick={() => setQuality(q)}
                    className={`rounded-full py-1 font-mono text-[9px] uppercase tracking-[0.14em] transition ${
                      quality === q ? "bg-white/15 text-white" : "text-white/45 hover:text-white"
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </SettingsGroup>
          </div>
        )}
      </div>

      {/* ---------- Left: Search + 6 Collapsible Category Dropdowns ---------- */}
      <nav
        aria-label="Solar System, Telescopes and Probes Navigator"
        className={`pointer-events-auto absolute bottom-[140px] left-3 top-[204px] flex flex-col justify-start transition-all duration-500 sm:left-6 lg:top-[152px] ${
          menuOpen ? "opacity-100" : "-translate-x-6 opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex max-h-full w-[212px] flex-col rounded-2xl border border-white/12 bg-black/55 p-2 backdrop-blur-xl sm:w-[250px]">
          {/* Search input */}
          <div className="relative mb-1.5 shrink-0">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40">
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
              className="w-full rounded-xl border border-white/12 bg-white/[0.05] py-1.5 pl-8 pr-7 font-mono text-[10px] tracking-[0.06em] text-white placeholder:text-white/35 focus:border-sky-300/55 focus:bg-white/[0.08] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 font-mono text-[11px] leading-none text-white/45 transition hover:text-white"
              >
                ×
              </button>
            ) : (
              <span className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-white/15 px-1 py-0.5 font-mono text-[8px] leading-none text-white/35 sm:inline">
                /
              </span>
            )}
          </div>

          {/* Search results OR the 6 collapsible dropdowns */}
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-0.5">
            {isSearching ? (
              searchResults.length > 0 ? (
                <>
                  <div className="shrink-0 px-2.5 pb-1 pt-0.5 font-mono text-[8px] uppercase tracking-[0.22em] text-sky-200/55">
                    {searchResults.length} {searchResults.length === 1 ? "match" : "matches"} · Enter to fly
                  </div>
                  {searchResults.map((item, idx) => (
                    <NavButton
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
                <div className="px-2.5 py-4 text-center font-mono text-[10px] leading-relaxed text-white/40">
                  No match for &ldquo;{searchQuery}&rdquo;
                  <div className="mt-1 text-[9px] text-white/28">Try Voyager, JWST, Titan, Chandra…</div>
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
                  <NavButton id="sun" name="Sun" badge="G2V" color="#ffb347" active={focus === "sun"} onClick={() => setFocus("sun")} />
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
                    <NavButton key={b.id} id={b.id} name={b.name} color={b.color} active={focus === b.id} onClick={() => setFocus(b.id)} />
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
                    <NavButton
                      key={moon.id}
                      id={moon.id}
                      name={moon.name}
                      badge={parentName}
                      color={moon.color}
                      active={focus === moon.id}
                      onClick={() => setFocus(moon.id)}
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
                    <NavButton key={b.id} id={b.id} name={b.name} color={b.color} active={focus === b.id} onClick={() => setFocus(b.id)} small />
                  ))}
                </NavDropdown>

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
                    <NavButton
                      key={p.id}
                      id={p.id}
                      name={p.shortName}
                      badge={p.navBadge}
                      color={p.accent}
                      active={focus === p.id}
                      onClick={() => setFocus(p.id)}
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
                    <NavButton
                      key={p.id}
                      id={p.id}
                      name={p.shortName}
                      badge={p.navBadge}
                      color={p.accent}
                      active={focus === p.id}
                      onClick={() => setFocus(p.id)}
                      small
                    />
                  ))}
                </NavDropdown>
              </>
            )}
          </div>

          <div className="my-1 h-px shrink-0 bg-white/10" />
          <button
            type="button"
            onClick={() => setFocus(null)}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-left font-mono text-[10px] uppercase tracking-[0.2em] transition ${
              focus === null ? "bg-white/10 text-white" : "text-white/45 hover:bg-white/5 hover:text-white"
            }`}
          >
            ◎ Overview
          </button>
        </div>
      </nav>

      {/* ---------- Bottom: time controls ---------- */}
      <div className="pointer-events-auto absolute bottom-6 left-1/2 flex w-[min(720px,calc(100vw-48px))] -translate-x-1/2 flex-col gap-2 rounded-2xl border border-white/10 bg-black/45 px-5 py-3 backdrop-blur-md">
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
              <span className="whitespace-nowrap font-mono text-[8px] uppercase tracking-[0.12em] text-white/40 sm:text-[10px] sm:tracking-[0.25em]">Time flow</span>
              <span className={`whitespace-nowrap font-mono text-[9px] tabular-nums sm:text-[11px] ${paused ? "text-amber-300" : "text-sky-200"}`}>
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
              className="slider w-full"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              resetClockToNow();
            }}
            className="shrink-0 rounded-full border border-white/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/60 transition hover:border-white/40 hover:text-white"
            title="Jump to the current real date"
          >
            Now
          </button>
          <button
            type="button"
            onClick={() => setTour(!tour)}
            className={`shrink-0 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] transition ${
              tour
                ? "border-amber-300/50 bg-amber-400/15 text-amber-100"
                : "border-white/10 text-white/60 hover:border-white/40 hover:text-white"
            }`}
          >
            {tour ? "Stop tour" : "Tour"}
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
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] tracking-wider transition ${
                  active ? "bg-sky-400/20 text-sky-100" : "text-white/40 hover:bg-white/5 hover:text-white/80"
                }`}
              >
                {p.label}
              </button>
            );
          })}
          <span className="ml-auto hidden font-mono text-[10px] text-white/30 md:inline">
            Drag · orbit &nbsp; Scroll · zoom &nbsp; / · search &nbsp; T · 1:1 scale &nbsp; Click · focus &nbsp; Esc · overview &nbsp; H · hide menu
          </span>
        </div>
      </div>

      {/* ---------- Right: info panel (worlds) ---------- */}
      {focused && !probe && (
        <aside
          className={`pointer-events-auto absolute bottom-[146px] right-3 top-auto flex w-[min(340px,calc(100vw-24px))] flex-col transition-all duration-500 lg:top-[118px] ${
            panelOpen && !settingsOpen ? "translate-x-0 opacity-100" : "translate-x-[110%] opacity-0"
          }`}
        >
          <div ref={infoScrollRef} className="max-h-[44vh] overflow-y-auto rounded-2xl border border-white/10 bg-black/55 p-4 backdrop-blur-xl sm:p-5 lg:max-h-full">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/40">{focused.info.type}</div>
                <h2 className="font-display mt-1 text-3xl font-light tracking-[0.15em]" style={{ color: focused.color }}>
                  {focused.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="rounded-full border border-white/10 p-1.5 text-white/60 transition hover:border-white/40 hover:text-white"
                title="Close panel"
              >
                {Icon.close}
              </button>
            </div>
            <p className="text-[13px] leading-relaxed text-white/75">{focused.info.description}</p>

            {povBody && (
              <button
                type="button"
                onClick={() => enterPov(focus!)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-sky-300/30 bg-sky-400/10 py-2.5 font-mono text-[10px] uppercase tracking-[0.25em] text-sky-100 transition hover:bg-sky-400/20"
              >
                {Icon.camera}
                {povBody.kind === "cloud" ? "Drift over the cloud tops" : `Stand on ${focused.name}`}
              </button>
            )}

            {orbitingSpacecraft.length > 0 && (
              <div className="mt-4">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-sky-200/60">
                  Spacecraft near {focused.name}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {orbitingSpacecraft.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setFocus(sp.id)}
                      className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/80 transition hover:border-white/45 hover:text-white"
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: sp.accent }} />
                      <span>{sp.shortName}</span>
                      <span className="font-mono text-[9px] text-white/40">{sp.navBadge}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4">
              <Row k="Radius" v={`${focused.info.radiusKm.toLocaleString()} km`} />
              <Row k="Mass" v={focused.info.mass} />
              <Row k={focused.kind === "dwarf" ? "Avg orbit" : "Distance"} v={focused.info.distance} />
              <LiveDistanceRow data={focus ? BODY_BY_ID.get(focus) ?? null : null} />
              <Row k="Orbit" v={focused.info.year} />
              <Row k="Rotation" v={focused.info.day} />
              <Row k="Temperature" v={focused.info.temp} />
              <Row k="Gravity" v={focused.info.gravity} />
              <Row k={focused.kind === "star" ? "System" : "Satellites"} v={focused.info.moons} />
            </div>
            <ul className="mt-4 space-y-1.5">
              {focused.info.facts.map((f) => (
                <li key={f} className="flex gap-2 text-[12px] leading-snug text-white/65">
                  <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: focused.color }} />
                  {f}
                </li>
              ))}
            </ul>
            <GravityComparison activeId={focus ?? ""} onSelect={setFocus} />
            {focused.info.textureNote && (
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.2em] text-white/30">{focused.info.textureNote}</p>
            )}
            {focus !== "sun" && (BODY_BY_ID.get(focus!)?.moons?.length ?? 0) > 0 && (
              <div className="mt-4">
                <div className="mb-1.5 flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">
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
                      onClick={() => setFocus(m.id)}
                      className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-white/70 transition hover:border-white/40 hover:text-white"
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
                  if (parent) setFocus(parent.id);
                }}
                className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-sky-200/70 transition hover:text-sky-100"
              >
                ← Back to parent planet
              </button>
            )}
            <button
              type="button"
              onClick={() => setFocus(null)}
              className="mt-5 w-full rounded-xl border border-white/10 py-2 font-mono text-[10px] uppercase tracking-[0.25em] text-white/60 transition hover:border-white/40 hover:text-white"
            >
              Exit focus · Esc
            </button>
          </div>
        </aside>
      )}
      {focused && !probe && !panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-black/50 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/70 backdrop-blur-md transition hover:text-white lg:right-6"
        >
          ◂ {focused.name}
        </button>
      )}

      {/* ---------- Right: info panel (spacecraft, telescopes & probes) ---------- */}
      {probe && (
        <aside
          className={`pointer-events-auto absolute bottom-[146px] right-3 top-auto flex w-[min(358px,calc(100vw-24px))] flex-col transition-all duration-500 lg:top-[118px] ${
            panelOpen && !settingsOpen ? "translate-x-0 opacity-100" : "translate-x-[110%] opacity-0"
          }`}
        >
          <div ref={infoScrollRef} className="max-h-[46vh] overflow-y-auto rounded-2xl border border-white/12 bg-black/60 p-4 backdrop-blur-xl sm:p-5 lg:max-h-full">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/45">
                  {probe.orbitBadge} · {probe.agency}
                </div>
                <h2 className="font-display mt-1 text-2xl font-light tracking-[0.12em] sm:text-3xl" style={{ color: probe.accent }}>
                  {probe.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="rounded-full border border-white/10 p-1.5 text-white/60 transition hover:border-white/40 hover:text-white"
                title="Close panel"
              >
                {Icon.close}
              </button>
            </div>
            <p className="text-[13px] leading-relaxed text-white/80">{probe.tagline}</p>
            <p className="mt-2 text-[12px] leading-relaxed text-white/55">{probe.intro}</p>
            <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-white/45">{probe.status}</p>

            {/* Live orbital telemetry readout */}
            <SpacecraftLiveRows probe={probe} />

            {/* 1:1 Physical Size Comparison Bar (sorted within category) */}
            <SpacecraftScaleComparison activeProbe={probe} onSelect={(id) => setFocus(id)} />

            <div className="mt-4">
              <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">Specifications</div>
              <Row k="Launched" v={probe.launched} />
              {probe.specs.map((s) => (
                <Row key={s.label} k={s.label} v={s.value} />
              ))}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">Mission log</div>
              <ul className="space-y-1.5">
                {probe.timeline.map((t) => (
                  <li key={t.date} className="flex gap-2 text-[12px] leading-snug text-white/65">
                    <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: probe.accent }} />
                    <span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-white/45">{t.date}</span> · {t.text}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">Systems &amp; instruments</div>
              <ol className="space-y-2.5">
                {probe.parts.map((p, i) => (
                  <li key={p.id} className="text-[12px] leading-snug text-white/65">
                    <span className="font-mono text-[10px] text-white/40">{i + 1}.</span>{" "}
                    <span className="text-white/85">{p.label}</span> — {p.highlight}
                    <span className="block pl-4 text-white/50">{p.detail}</span>
                  </li>
                ))}
              </ol>
            </div>

            <p className="mt-4 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-white/30">{probe.materialNote}</p>
            <p className="mt-2 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-white/25">
              Display scale: {trueScale ? "1:1 exact AU/km orbital placement · miniature proportional spacecraft marker" : `follows Planet size (${Number(planetScale.toFixed(2))}×)`}.
            </p>
            <p className="mt-2 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-white/25">{probe.imageNote}</p>

            {probe.nearBody && (
              <button
                type="button"
                onClick={() => setFocus(probe.nearBody!)}
                className="mt-4 block font-mono text-[10px] uppercase tracking-[0.2em] text-sky-200/75 transition hover:text-sky-100"
              >
                ← Visit {BODY_BY_ID.get(probe.nearBody)?.name ?? probe.nearBody}
              </button>
            )}

            <button
              type="button"
              onClick={() => setFocus(null)}
              className="mt-4 w-full rounded-xl border border-white/10 py-2 font-mono text-[10px] uppercase tracking-[0.25em] text-white/60 transition hover:border-white/40 hover:text-white"
            >
              Exit focus · Esc
            </button>
          </div>
        </aside>
      )}
      {probe && !panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-black/50 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/70 backdrop-blur-md transition hover:text-white lg:right-6"
        >
          ◂ {probe.shortName}
        </button>
      )}

      {/* ---------- credits ---------- */}
      <div className="absolute bottom-6 right-6 hidden text-right font-mono text-[9px] uppercase leading-relaxed tracking-[0.2em] text-white/25 2xl:block">
        Models &amp; 4K PBR · NASA 3D Resources
        <br />
        Ephemeris · JPL Horizons &amp; NORAD SGP4
      </div>
    </div>
  );
}

function NavButton({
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
  small?: boolean;
}) {
  const hovered = useStore((s) => s.hovered);
  const setHovered = useStore((s) => s.setHovered);
  const setFocus = useStore((s) => s.setFocus);
  const hot = active || hovered === id;
  return (
    <div
      onMouseEnter={() => {
        preloadSpacecraftGltf(id);
        setHovered(id);
      }}
      onMouseLeave={() => setHovered(null)}
      className={`group flex w-full items-center rounded-lg px-2 py-1 text-left transition sm:px-2.5 ${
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
          className={`truncate font-mono uppercase tracking-[0.15em] transition ${small ? "text-[9.5px]" : "text-[10.5px]"} ${
            hot ? "text-white" : "text-white/65"
          }`}
        >
          {name}
        </span>
        {badge ? (
          <span className="ml-auto shrink-0 font-mono text-[8px] uppercase tracking-[0.1em] text-white/35">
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
          setFocus(id);
        }}
        className={`ml-1.5 grid h-[17px] w-[17px] shrink-0 place-items-center rounded-full border font-mono text-[9.5px] italic leading-none transition ${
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
    <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
      <div className="mb-1 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.22em] text-sky-200/70">
        <span>Live orbital telemetry</span>
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
      </div>
      <Row k={tel.primaryLabel} v={tel.primaryValue} />
      <Row k="Velocity" v={tel.speedValue} />
      <Row k="From Sun" v={tel.sunDistValue} />
      <Row k="Light time" v={tel.signalValue} />
      <div className="flex items-baseline justify-between gap-4 pt-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">Sunlight</span>
        <span className="text-right text-[11.5px] text-white/85">{tel.illuminationValue}</span>
      </div>
    </div>
  );
}

/** Surface-gravity comparison across all 24 modelled worlds. Bars and wells share a compressed scale. */
function GravityComparison({ activeId, onSelect }: { activeId: string; onSelect: (id: string) => void }) {
  const current = GRAVITY_BODIES.find((b) => b.id === activeId);
  return (
    <div className="mt-4">
      <div className="mb-1.5 flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">
        <span>Surface gravity · all worlds</span>
        <span className="tracking-normal text-white/28 normal-case">Earth = 1×</span>
      </div>
      <div className="space-y-[3px]">
        {current && (
          <p className="mb-3 rounded-lg bg-white/5 px-3 py-2 text-xs text-white/80">
            {current.name} has{" "}
            <strong style={{ color: gravityColor(current.g).getStyle() }}>
              {earthRatio(current.g)}
            </strong>{" "}Earth’s surface gravity.
          </p>
        )}
        {GRAVITY_BODIES.map((b) => {
          const pct = Math.max(gravityStrength(b.g) * 100, 1.4);
          const barColor = gravityColor(b.g).getStyle();
          const isActive = b.id === activeId;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelect(b.id)}
              title={`${b.name} — ${b.g} m/s²`}
              className={`group flex w-full items-center gap-2 rounded-md px-1.5 py-[3px] text-left transition ${
                isActive ? "bg-white/10" : "hover:bg-white/[0.04]"
              }`}
            >
              <span className={`w-[62px] shrink-0 truncate text-[10px] ${isActive ? "text-white" : "text-white/60 group-hover:text-white/85"}`}>
                {b.name}
              </span>
              <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                <span
                  className="block h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, background: barColor, opacity: isActive ? 1 : 0.6 }}
                />
              </span>
              <span className={`w-[64px] shrink-0 text-right font-mono text-[9px] tabular-nums ${isActive ? "text-white/90" : "text-white/45"}`}>
                {b.g < 0.01 ? b.g.toFixed(3) : b.g.toFixed(2)} m/s²
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 font-mono text-[8px] uppercase leading-relaxed tracking-[0.14em] text-white/28">
        Longer bars and deeper wells mean stronger gravity. The scale is compressed so small moons stay visible.
      </p>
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
      <div className="mb-2 flex items-baseline justify-between font-mono text-[9px] uppercase tracking-[0.22em] text-white/45">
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
              className={`group block w-full rounded-lg px-1.5 py-1 text-left transition ${
                isCurrent ? "bg-white/[0.07]" : "hover:bg-white/[0.04]"
              }`}
            >
              <div className="mb-1 flex items-baseline justify-between gap-2 font-mono text-[9.5px]">
                <span className={`shrink-0 ${isCurrent ? "text-white" : "text-white/60 group-hover:text-white/90"}`}>
                  {p.shortName}
                </span>
                <span className="truncate tabular-nums text-white/50">{p.dimensionsLabel}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full transition-all duration-300"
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
