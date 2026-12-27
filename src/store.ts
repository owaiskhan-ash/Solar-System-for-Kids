import { create } from "zustand";
import type { Mesh, Object3D, Vector3 } from "three";
import type { BodyData } from "@/data/bodies";

export type Quality = "ultra" | "high" | "balanced";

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
  toggle: (
    key: "showOrbits" | "showLabels" | "showAsteroids" | "showEffects" | "showFlare",
  ) => void;

  planetScale: number;
  setPlanetScale: (v: number) => void;

  quality: Quality;
  setQuality: (q: Quality) => void;

  tour: boolean;
  setTour: (v: boolean) => void;

  sunMesh: Mesh | null;
  hovered: string | null;
  setHovered: (id: string | null) => void;

  panelOpen: boolean;
  setPanelOpen: (v: boolean) => void;
}

export const useStore = create<SolarState>((set) => ({
  focus: null,
  setFocus: (id) => set({ focus: id, panelOpen: true }),

  timeScale: 1,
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

  tour: false,
  setTour: (v) => set({ tour: v }),

  sunMesh: null,
  hovered: null,
  setHovered: (id) => set({ hovered: id }),

  panelOpen: true,
  setPanelOpen: (v) => set({ panelOpen: v }),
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
