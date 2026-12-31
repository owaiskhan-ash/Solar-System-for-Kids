import { create } from "zustand";
import type { Mesh, Object3D, Vector3 } from "three";
import type { BodyData } from "@/data/bodies";
import { getPovEnv } from "@/data/pov";
import type { MoonLayerMode } from "@/data/moon";
import type { SunSpectralBand } from "@/data/sun";
import type { EarthLayerMode } from "@/data/earth";
import type { MarsLayerMode } from "@/data/mars";

export type Quality = "ultra" | "high" | "balanced";
export type ViewMode = "orbit" | "pov" | "genesis";
export type ToggleKey = "showGravity" | "showOrbits" | "showLabels" | "showAsteroids" | "showEffects" | "showFlare";
export type HudCardKey = "title" | "nav" | "time" | "info" | "labs" | "credits";
export type HudCards = Record<HudCardKey, boolean>;

export const HUD_CARD_DEFAULTS: HudCards = {
  title: true,
  nav: true,
  time: true,
  info: true,
  labs: false,
  credits: true,
};

function readHudCards(): HudCards {
  try {
    const raw = localStorage.getItem("sol.hud");
    if (!raw) return { ...HUD_CARD_DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<HudCards>;
    return { ...HUD_CARD_DEFAULTS, ...parsed };
  } catch {
    return { ...HUD_CARD_DEFAULTS };
  }
}

function writeHudCards(cards: HudCards) {
  try {
    localStorage.setItem("sol.hud", JSON.stringify(cards));
  } catch {
    /* session only */
  }
}

export const MIN_PLANET_SCALE = 0.25;
export const MAX_PLANET_SCALE = 6;

/** Slow time in surface POV to 1 simulated minute per real second so the Sun visibly moves. */
const POV_TIME_SCALE = 1 / 1440;

let savedTimeScale: number | null = null;

interface SolarState {
  focus: string | null;
  setFocus: (id: string | null) => void;

  timeScale: number; // simulated days per real second
  setTimeScale: (v: number) => void;
  paused: boolean;
  setPaused: (v: boolean) => void;

  showOrbits: boolean;
  showGravity: boolean;
  showLabels: boolean;
  showAsteroids: boolean;
  showEffects: boolean;
  showFlare: boolean;
  /** Curved spacetime "bowling-ball trampoline" grid beneath the ecliptic. */
  toggle: (key: ToggleKey) => void;

  /** Which HUD cards are visible. Settings itself always stays available. */
  hudCards: HudCards;
  setHudCard: (key: HudCardKey, value: boolean) => void;
  setAllHudCards: (value: boolean) => void;

  /** Planet size multiplier in visual mode (0.25–6). Locked to 1× in True to scale. */
  planetScale: number;
  setPlanetScale: (v: number) => void;

  /** True to scale: linear AU distances + real km radii + real km moon orbits (1:1). */
  trueScale: boolean;
  setTrueScale: (v: boolean) => void;
  toggleTrueScale: () => void;

  quality: Quality;
  setQuality: (q: Quality) => void;

  /** ACES Filmic tone mapping. Off = linear/identity transform. */
  aces: boolean;
  toggleAces: () => void;

  tour: boolean;
  setTour: (v: boolean) => void;

  sunMesh: Mesh | null;
  hovered: string | null;
  setHovered: (id: string | null) => void;

  panelOpen: boolean;
  setPanelOpen: (v: boolean) => void;

  viewMode: ViewMode;
  povBody: string | null;
  enterPov: (id: string) => void;
  exitPov: () => void;
  enterGenesis: () => void;
  exitGenesis: () => void;

  /** Moon-only hyper-real controls */
  moonRelief: number;
  moonDetail: number;
  moonRoughness: number;
  moonTerminator: number;
  moonEarthshine: number;
  moonLayer: MoonLayerMode;
  moonCompare: boolean;
  moonAutoOrbit: boolean;
  moonLabels: boolean;
  moonGoto: { lat: number; lon: number; nonce: number } | null;
  setMoonLab: (patch: Partial<Pick<SolarState, "moonRelief" | "moonDetail" | "moonRoughness" | "moonTerminator" | "moonEarthshine" | "moonLayer" | "moonCompare" | "moonAutoOrbit" | "moonLabels">>) => void;
  gotoMoonLandmark: (lat: number, lon: number) => void;

  /** Sun 4K Hyper-real controls */
  sunBand: SunSpectralBand;
  sunGranulation: number;
  sunSunspots: number;
  sunCorona: number;
  sunProminences: number;
  sunCompare: boolean;
  sunAutoOrbit: boolean;
  sunLabels: boolean;
  sunGoto: { lat: number; lon: number; zoomR?: number; nonce: number } | null;
  setSunLab: (
    patch: Partial<
      Pick<
        SolarState,
        "sunBand" | "sunGranulation" | "sunSunspots" | "sunCorona" | "sunProminences" | "sunCompare" | "sunAutoOrbit" | "sunLabels"
      >
    >,
  ) => void;
  gotoSunRegion: (lat: number, lon: number, zoomR?: number) => void;
  sunCutaway: boolean;
  sunCutawayLayer: number;
  setSunCutaway: (on: boolean) => void;
  setSunCutawayLayer: (idx: number) => void;
  jupiterCutaway: boolean;
  jupiterCutawayLayer: number;
  setJupiterCutaway: (on: boolean) => void;
  setJupiterCutawayLayer: (idx: number) => void;
  marsCutaway: boolean;
  marsCutawayLayer: number;
  setMarsCutaway: (on: boolean) => void;
  setMarsCutawayLayer: (idx: number) => void;
  bodyCutawayId: string | null;
  bodyCutawayLayer: number;
  setBodyCutaway: (id: string | null) => void;
  setBodyCutawayLayer: (idx: number) => void;

  /** Earth 4K Hyper-real controls */
  earthLayer: EarthLayerMode;
  earthRelief: number;
  earthClouds: number;
  earthAtmo: number;
  earthAurora: number;
  earthNight: number;
  earthCompare: boolean;
  earthCutaway: boolean;
  earthCutawayLayer: number;
  setEarthCutaway: (on: boolean) => void;
  setEarthCutawayLayer: (idx: number) => void;
  earthAutoOrbit: boolean;
  earthLabels: boolean;
  earthGoto: { lat: number; lon: number; zoomR?: number; nonce: number } | null;
  setEarthLab: (
    patch: Partial<
      Pick<
        SolarState,
        | "earthLayer"
        | "earthRelief"
        | "earthClouds"
        | "earthAtmo"
        | "earthAurora"
        | "earthNight"
        | "earthCompare"
        | "earthAutoOrbit"
        | "earthLabels"
      >
    >,
  ) => void;
  gotoEarthLandmark: (lat: number, lon: number, zoomR?: number) => void;

  /** Mars 4K MOLA Hyper-real controls */
  marsLayer: MarsLayerMode;
  marsRelief: number;
  marsDust: number;
  marsClouds: number;
  marsAtmo: number;
  marsAurora: number;
  marsCompare: boolean;
  marsAutoOrbit: boolean;
  marsLabels: boolean;
  marsGoto: { lat: number; lon: number; zoomR?: number; nonce: number } | null;
  setMarsLab: (
    patch: Partial<
      Pick<
        SolarState,
        | "marsLayer"
        | "marsRelief"
        | "marsDust"
        | "marsClouds"
        | "marsAtmo"
        | "marsAurora"
        | "marsCompare"
        | "marsAutoOrbit"
        | "marsLabels"
      >
    >,
  ) => void;
  gotoMarsLandmark: (lat: number, lon: number, zoomR?: number) => void;
}

const clampScale = (v: number) =>
  Math.min(MAX_PLANET_SCALE, Math.max(MIN_PLANET_SCALE, Number.isFinite(v) ? v : 1));

// Choose once per page load. A narrow window or touchscreen on a laptop
// should not override a desktop pointer or reset a manual quality choice.
function initialQuality(): Quality {
  const device = globalThis.navigator;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(device?.userAgent ?? "") ||
      (device?.platform === "MacIntel" && device.maxTouchPoints > 1)) return "balanced";
  return globalThis.matchMedia?.("(any-pointer: fine)").matches ? "ultra" : "balanced";
}

export const useStore = create<SolarState>((set, get) => ({
  focus: null,
  setFocus: (id) => {
    const s = get();
    if (s.viewMode === "pov") {
      if (id && getPovEnv(id)) s.enterPov(id);
      else if (!id) s.exitPov();
      return;
    }
    set({ focus: id, panelOpen: true, ...(id !== s.focus ? { bodyCutawayId: null, bodyCutawayLayer: -1 } : {}) });
  },

  timeScale: 1 / 86400, // Real time (matches the "Real" preset, original default)
  setTimeScale: (v) => set({ timeScale: v }),
  paused: false,
  setPaused: (v) => set({ paused: v }),

  showOrbits: true,
  showGravity: false,
  showLabels: !globalThis.matchMedia?.("(max-width: 1023px), (max-height: 580px)").matches,
  showAsteroids: true,
  showEffects: true,
  showFlare: true,
  toggle: (key) => set((s) => ({ [key]: !s[key] }) as Partial<SolarState>),

  hudCards: readHudCards(),
  setHudCard: (key, value) =>
    set((s) => {
      const hudCards = { ...s.hudCards, [key]: value };
      writeHudCards(hudCards);
      return { hudCards };
    }),
  setAllHudCards: (value) =>
    set(() => {
      const hudCards = {
        title: value,
        nav: value,
        time: value,
        info: value,
        labs: false,
        credits: value,
      };
      writeHudCards(hudCards);
      return { hudCards };
    }),

  planetScale: 1,
  setPlanetScale: (v) => set({ planetScale: clampScale(v) }),

  trueScale: false,
  setTrueScale: (v) => set({ trueScale: Boolean(v) }),
  toggleTrueScale: () => set((s) => ({ trueScale: !s.trueScale })),

  quality: initialQuality(),
  setQuality: (q) => set({ quality: q }),

  aces: true,
  toggleAces: () => set((s) => ({ aces: !s.aces })),

  tour: false,
  setTour: (v) => set({ tour: v }),

  sunMesh: null,
  hovered: null,
  setHovered: (id) => set({ hovered: id }),

  panelOpen: true,
  setPanelOpen: (v) => set({ panelOpen: v }),

  viewMode: "orbit",
  povBody: null,
  enterPov: (id) => {
    if (!getPovEnv(id)) return;
    const s = get();
    if (s.viewMode === "orbit") savedTimeScale = s.timeScale;
    set({
      viewMode: "pov",
      povBody: id,
      focus: id,
      panelOpen: false,
      tour: false,
      hovered: null,
      timeScale: s.timeScale > POV_TIME_SCALE ? POV_TIME_SCALE : s.timeScale,
    });
  },
  exitPov: () => {
    if (get().viewMode !== "pov") return;
    if (savedTimeScale !== null) {
      const ts = savedTimeScale;
      savedTimeScale = null;
      set({ viewMode: "orbit", timeScale: ts, panelOpen: true });
    } else {
      set({ viewMode: "orbit", panelOpen: true });
    }
  },
  enterGenesis: () => {
    set({
      viewMode: "genesis",
      panelOpen: false,
      tour: false,
      hovered: null,
    });
  },
  exitGenesis: () => {
    if (get().viewMode !== "genesis") return;
    set({ viewMode: "orbit", panelOpen: true });
  },

  moonRelief: 0,
  moonDetail: 0,
  moonRoughness: 0.2,
  moonTerminator: 0.28,
  moonEarthshine: 0.015,
  moonLayer: "full",
  moonCompare: false,
  moonAutoOrbit: false,
  moonLabels: true,
  moonGoto: null,
  setMoonLab: (patch) => set(patch),
  gotoMoonLandmark: (lat, lon) =>
    set((s) => ({ moonGoto: { lat, lon, nonce: (s.moonGoto?.nonce ?? 0) + 1 } })),

  sunBand: "photosphere",
  sunGranulation: 1.0,
  sunSunspots: 1,
  sunCorona: 1.0,
  sunProminences: 1.0,
  sunCompare: false,
  sunAutoOrbit: false,
  sunLabels: false,
  sunGoto: null,
  setSunLab: (patch) => set(patch),
  gotoSunRegion: (lat, lon, zoomR) =>
    set((s) => ({ sunGoto: { lat, lon, zoomR, nonce: (s.sunGoto?.nonce ?? 0) + 1 } })),

  earthLayer: "full",
  earthRelief: 1.0,
  earthClouds: 1.0,
  earthAtmo: 1.0,
  earthAurora: 0.9,
  earthNight: 1.15,
  earthCompare: false,
  sunCutaway: false,
  sunCutawayLayer: -1,
  setSunCutaway: (on) => set({ sunCutaway: on, sunCutawayLayer: on ? -1 : -1 }),
  setSunCutawayLayer: (idx) => set({ sunCutawayLayer: idx }),
  jupiterCutaway: false,
  jupiterCutawayLayer: -1,
  setJupiterCutaway: (on) => set({ jupiterCutaway: on, jupiterCutawayLayer: -1 }),
  setJupiterCutawayLayer: (idx) => set({ jupiterCutawayLayer: idx }),
  marsCutaway: false,
  marsCutawayLayer: -1,
  setMarsCutaway: (on) => set({ marsCutaway: on, marsCutawayLayer: -1 }),
  setMarsCutawayLayer: (idx) => set({ marsCutawayLayer: idx }),
  bodyCutawayId: null,
  bodyCutawayLayer: -1,
  setBodyCutaway: (id) => set({ bodyCutawayId: id, bodyCutawayLayer: -1 }),
  setBodyCutawayLayer: (idx) => set({ bodyCutawayLayer: idx }),
  earthCutaway: false,
  earthCutawayLayer: -1,
  setEarthCutaway: (on) => set({ earthCutaway: on, earthCutawayLayer: on ? -1 : -1 }),
  setEarthCutawayLayer: (idx) => set({ earthCutawayLayer: idx }),
  earthAutoOrbit: false,
  earthLabels: true,
  earthGoto: null,
  setEarthLab: (patch) => set(patch),
  gotoEarthLandmark: (lat, lon, zoomR) =>
    set((s) => ({ earthGoto: { lat, lon, zoomR, nonce: (s.earthGoto?.nonce ?? 0) + 1 } })),

  marsLayer: "full",
  marsRelief: 1.25,
  marsDust: 0.3,
  marsClouds: 0,
  marsAtmo: 1.0,
  marsAurora: 0.45,
  marsCompare: false,
  marsAutoOrbit: false,
  marsLabels: true,
  marsGoto: null,
  setMarsLab: (patch) => set(patch),
  gotoMarsLandmark: (lat, lon, zoomR) =>
    set((s) => ({ marsGoto: { lat, lon, zoomR, nonce: (s.marsGoto?.nonce ?? 0) + 1 } })),
}));

/** Registry of live scene objects so the camera rig / flare can find bodies by id. */
export interface RegistryEntry {
  object: Object3D;
  getRadius: () => number;
  /** Position in scene coordinates (i.e. after the floating-origin shift). */
  getPosition: (out: Vector3) => Vector3;
  /** Position inside the heliocentric group (pure heliocentric scene units, Sun at origin). */
  getHelioPosition?: (out: Vector3) => Vector3;
  data: BodyData | null;
}
export const registry = new Map<string, RegistryEntry>();
