import { create } from "zustand";
import type { Mesh, Object3D, Vector3 } from "three";
import type { BodyData } from "@/data/bodies";

export type Quality = "ultra" | "high" | "balanced";
export type ViewMode = "orbit" | "pov";
export type Tab = "system" | "probes";
export type ToggleKey = "showOrbits" | "showLabels" | "showAsteroids" | "showEffects" | "showFlare";

/** What a surface POV session would like the clock to do while you're standing there. */
const POV_TIME_SCALE = 1 / 1440; // one simulated minute per real second

let savedTimeScale: number | null = null;

interface SolarState {
  tab: Tab;
  setTab: (tab: Tab) => void;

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
  toggle: (key: ToggleKey) => void;

  planetScale: number;
  setPlanetScale: (v: number) => void;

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
}

export const useStore = create<SolarState>((set, get) => ({
  tab: "system",
  setTab: (tab) => {
    if (tab === "probes" && get().viewMode === "pov") get().exitPov();
    set({ tab, hovered: null });
  },

  focus: "earth",
  setFocus: (id) => {
    const s = get();
    if (s.viewMode === "pov") {
      if (id) s.enterPov(id);
      else s.exitPov();
      return;
    }
    set({ focus: id, panelOpen: true });
  },

  timeScale: 1 / 24, // one hour per second — a good sightseeing default
  setTimeScale: (v) => set({ timeScale: v }),
  paused: false,
  setPaused: (v) => set({ paused: v }),

  showOrbits: true,
  showLabels: true,
  showAsteroids: true,
  showEffects: true,
  showFlare: true,
  toggle: (key) => set((s) => ({ [key]: !s[key] }) as Partial<SolarState>),

  planetScale: 1,
  setPlanetScale: (v) => set({ planetScale: v }),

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
}));

/** Registry of live scene objects so the camera rig / flare can find bodies by id. */
export interface RegistryEntry {
  object: Object3D;
  getRadius: () => number;
  /** Exact analytic world position for the current simulation time */
  getPosition: (out: Vector3) => Vector3;
  data: BodyData | null;
}
export const registry = new Map<string, RegistryEntry>();
