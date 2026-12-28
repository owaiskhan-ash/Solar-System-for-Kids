import { create } from "zustand";
import type { Mesh, Object3D, Vector3 } from "three";
import type { BodyData } from "@/data/bodies";
import { getPovEnv } from "@/data/pov";
import type { MoonLayerMode } from "@/data/moon";

export type Quality = "ultra" | "high" | "balanced";
export type ViewMode = "orbit" | "pov";
export type ToggleKey = "showOrbits" | "showLabels" | "showAsteroids" | "showEffects" | "showFlare" | "showGravityGrid";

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
  showLabels: boolean;
  showAsteroids: boolean;
  showEffects: boolean;
  showFlare: boolean;
  /** Curved spacetime "bowling-ball trampoline" grid beneath the ecliptic. */
  showGravityGrid: boolean;
  toggle: (key: ToggleKey) => void;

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
}

const clampScale = (v: number) =>
  Math.min(MAX_PLANET_SCALE, Math.max(MIN_PLANET_SCALE, Number.isFinite(v) ? v : 1));

export const useStore = create<SolarState>((set, get) => ({
  focus: null,
  setFocus: (id) => {
    const s = get();
    if (s.viewMode === "pov") {
      if (id && getPovEnv(id)) s.enterPov(id);
      else if (!id) s.exitPov();
      return;
    }
    set({ focus: id, panelOpen: true });
  },

  timeScale: 1 / 86400, // Real time (matches the "Real" preset, original default)
  setTimeScale: (v) => set({ timeScale: v }),
  paused: false,
  setPaused: (v) => set({ paused: v }),

  showOrbits: true,
  showLabels: true,
  showAsteroids: true,
  showEffects: true,
  showFlare: true,
  showGravityGrid: true,
  toggle: (key) => set((s) => ({ [key]: !s[key] }) as Partial<SolarState>),

  planetScale: 1,
  setPlanetScale: (v) => set({ planetScale: clampScale(v) }),

  trueScale: false,
  setTrueScale: (v) => set({ trueScale: Boolean(v) }),
  toggleTrueScale: () => set((s) => ({ trueScale: !s.trueScale })),

  quality: "ultra",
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
