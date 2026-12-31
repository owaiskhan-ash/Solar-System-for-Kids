import { create } from "zustand";
import type { GenesisStats } from "./solSim";

export type GenesisCameraPreset = "overview" | "edge" | "closeup";
export type GenesisTrackTarget = "free" | "earth" | "jupiter" | "saturn";
export type GenesisEventType = "theia" | "comets" | "rogue";
export type GenesisColorGrade = "imax" | "jwst" | "cassini" | "natural";

const COLOR_GRADE_ORDER: GenesisColorGrade[] = ["imax", "jwst", "cassini", "natural"];

/** Live mutable world coordinates updated per-frame by GenesisStage for zero-rerender camera tracking */
export const genesisTrackPos = {
  active: false,
  x: 0,
  y: 0,
  z: 0,
  rad: 2.0,
};

export interface ProjectedWorldLabel {
  id: string;
  name: string;
  x: number;
  y: number;
  visible: boolean;
  accent: string;
}

export const MAX_PROJECTED_LABELS = 11;

/** Zero-rerender shared label projection slots updated at 60 FPS inside GenesisStage */
export const genesisProjectedLabels: ProjectedWorldLabel[] = Array.from(
  { length: MAX_PROJECTED_LABELS },
  (_, i) => ({
    id: `lbl-${i}`,
    name: "",
    x: -1000,
    y: -1000,
    visible: false,
    accent: "#fcd34d",
  })
);

export interface TrackedWorldTelemetry {
  name: string;
  au: number;
  velKmS: number;
  tempK: number;
  regime: string;
}

export interface GenesisChapter {
  index: number;
  id: string;
  t: number;
  ageGa: number;
  shortLabel: string;
  title: string;
  subtitle: string;
}

export const GENESIS_CHAPTERS: GenesisChapter[] = [
  {
    index: 0,
    id: "cloud",
    t: 0.03,
    ageGa: -4.6,
    shortLabel: "Cloud",
    title: "Molecular Cloud",
    subtitle: "Cold turbulent dust & ice nebula begins gravitational collapse",
  },
  {
    index: 1,
    id: "protostar",
    t: 0.14,
    ageGa: -4.599,
    shortLabel: "Protostar",
    title: "Protostar & T-Tauri Jets",
    subtitle: "Spinning core ignites fusion and blasts bipolar magnetic jets",
  },
  {
    index: 2,
    id: "frost",
    t: 0.24,
    ageGa: -4.595,
    shortLabel: "Frost Line",
    title: "Frost Line & Boulders",
    subtitle: "Inner silicates & outer icy boulders collide, chip & clump",
  },
  {
    index: 3,
    id: "cores",
    t: 0.34,
    ageGa: -4.59,
    shortLabel: "Cores",
    title: "Planetesimals & Cores",
    subtitle: "Giant planet cores rapidly accrete & carve dust gaps",
  },
  {
    index: 4,
    id: "chaos",
    t: 0.44,
    ageGa: -4.57,
    shortLabel: "Chaos",
    title: "Oligarchic Chaos",
    subtitle: "20+ glowing molten protoplanets cross orbits & collide violently",
  },
  {
    index: 5,
    id: "theia",
    t: 0.54,
    ageGa: -4.51,
    shortLabel: "Theia",
    title: "Theia & Moon Formation",
    subtitle: "Molten Roche-limit debris ring swirls around proto-Earth to coalesce into the Moon",
  },
  {
    index: 6,
    id: "belts",
    t: 0.64,
    ageGa: -4.45,
    shortLabel: "Belts",
    title: "Grand Tack & Belts",
    subtitle: "Giant planets sculpt the Main Asteroid Belt, Saturn's rings & Kuiper Belt",
  },
  {
    index: 7,
    id: "bombard",
    t: 0.74,
    ageGa: -4.0,
    shortLabel: "Bombard",
    title: "Late Heavy Bombardment",
    subtitle: "Icy comets pummel inner worlds as Earth's oceans condense",
  },
  {
    index: 8,
    id: "today",
    t: 0.86,
    ageGa: 0.0,
    shortLabel: "Today",
    title: "Present Day (SOL)",
    subtitle: "Eight stable worlds, Moon, rings & belts — ready for 4K exploration",
  },
  {
    index: 9,
    id: "death",
    t: 0.93,
    ageGa: 5.5,
    shortLabel: "Solar Death",
    title: "Red Giant → White Dwarf",
    subtitle: "Sun swells to engulf Mercury & Venus, then sheds a planetary nebula",
  },
];

export function getGenesisEpoch(t: number): GenesisChapter {
  const idx = Math.min(9, Math.max(0, Math.floor(Math.min(0.9999, Math.max(0, t)) * 10)));
  return GENESIS_CHAPTERS[idx];
}

const AGE_STOPS: [number, number][] = [
  [0.0, -4.6],
  [0.1, -4.599],
  [0.2, -4.595],
  [0.3, -4.59],
  [0.4, -4.57],
  [0.5, -4.51],
  [0.6, -4.45],
  [0.7, -4.0],
  [0.8, -1.2],
  [0.86, 0.0],
  [0.95, 5.4],
  [1.0, 8.0],
];

export function formatCosmicAge(t: number): string {
  const x = Math.max(0, Math.min(1, t));
  for (let i = 0; i < AGE_STOPS.length - 1; i++) {
    const [t0, a0] = AGE_STOPS[i];
    const [t1, a1] = AGE_STOPS[i + 1];
    if (x <= t1) {
      const u = (x - t0) / Math.max(1e-6, t1 - t0);
      const age = a0 + (a1 - a0) * u;
      if (Math.abs(age) < 0.015) return "Present Day (0.00 Ga)";
      const sign = age > 0 ? "+" : "";
      return `${sign}${age.toFixed(3)} Ga`;
    }
  }
  return "+8.000 Ga";
}

interface GenesisStore {
  timelineT: number;
  setTimelineT: (t: number) => void;
  playing: boolean;
  setPlaying: (v: boolean) => void;
  togglePlaying: () => void;
  autoAdvance: boolean;
  toggleAutoAdvance: () => void;
  speed: number;
  setSpeed: (s: number) => void;
  cameraPreset: GenesisCameraPreset;
  cameraNonce: number;
  setCameraPreset: (preset: GenesisCameraPreset) => void;
  trackTarget: GenesisTrackTarget;
  trackNonce: number;
  setTrackTarget: (target: GenesisTrackTarget) => void;
  showOverlays: boolean;
  toggleShowOverlays: () => void;
  showLabels: boolean;
  toggleShowLabels: () => void;
  colorGrade: GenesisColorGrade;
  cycleColorGrade: () => void;
  spawnMode: boolean;
  toggleSpawnMode: () => void;
  audioEnabled: boolean;
  toggleAudio: () => void;
  cinemaTour: boolean;
  toggleCinemaTour: () => void;
  setCinemaTour: (v: boolean) => void;
  eventAction: { type: GenesisEventType; nonce: number } | null;
  fireEvent: (type: GenesisEventType) => void;
  eventBanner: string | null;
  setEventBanner: (msg: string | null) => void;
  seed: number;
  resetNonce: number;
  resetSim: (newSeed?: number) => void;
  stats: GenesisStats;
  setStats: (s: GenesisStats) => void;
  trackedTelemetry: TrackedWorldTelemetry | null;
  setTrackedTelemetry: (t: TrackedWorldTelemetry | null) => void;
  wasmReady: boolean;
  setWasmReady: (v: boolean) => void;
}

export const useGenesisStore = create<GenesisStore>((set) => ({
  timelineT: 0.22,
  setTimelineT: (t) => set({ timelineT: Math.max(0, Math.min(1, t)) }),
  playing: true,
  setPlaying: (v) => set({ playing: v }),
  togglePlaying: () => set((s) => ({ playing: !s.playing })),
  autoAdvance: false,
  toggleAutoAdvance: () => set((s) => ({ autoAdvance: !s.autoAdvance })),
  speed: 0.5,
  setSpeed: (speed) => set({ speed }),
  cameraPreset: "overview",
  cameraNonce: 0,
  setCameraPreset: (cameraPreset) =>
    set((s) => ({
      cameraPreset,
      trackTarget: "free",
      cameraNonce: s.cameraNonce + 1,
    })),
  trackTarget: "free",
  trackNonce: 0,
  setTrackTarget: (trackTarget) =>
    set((s) => ({
      trackTarget,
      // Returning to free mode resumes the last selected camera preset.
      cameraNonce: s.cameraNonce + (trackTarget === "free" ? 1 : 0),
      trackNonce: s.trackNonce + 1,
    })),
  showOverlays: false,
  toggleShowOverlays: () => set((s) => ({ showOverlays: !s.showOverlays })),
  showLabels: false,
  toggleShowLabels: () => set((s) => ({ showLabels: !s.showLabels })),
  colorGrade: "imax",
  cycleColorGrade: () =>
    set((s) => {
      const next = COLOR_GRADE_ORDER[(COLOR_GRADE_ORDER.indexOf(s.colorGrade) + 1) % COLOR_GRADE_ORDER.length];
      return { colorGrade: next };
    }),
  spawnMode: false,
  toggleSpawnMode: () => set((s) => ({ spawnMode: !s.spawnMode, eventBanner: !s.spawnMode ? 'Click anywhere in the disk to spawn a Keplerian Protoplanet / Ice World' : null })),
  audioEnabled: false,
  toggleAudio: () => set((s) => ({ audioEnabled: !s.audioEnabled })),
  cinemaTour: false,
  toggleCinemaTour: () =>
    set((s) => ({
      cinemaTour: !s.cinemaTour,
      playing: true,
      eventBanner: !s.cinemaTour ? "Starting Guided Cosmic Documentary Tour..." : null,
    })),
  setCinemaTour: (cinemaTour) => set({ cinemaTour }),
  eventAction: null,
  fireEvent: (type) =>
    set((s) => ({
      eventAction: { type, nonce: (s.eventAction?.nonce ?? 0) + 1 },
      playing: true,
    })),
  eventBanner: null,
  setEventBanner: (eventBanner) => set({ eventBanner }),
  seed: 42,
  resetNonce: 0,
  resetSim: (newSeed) =>
    set((s) => ({
      seed: newSeed !== undefined ? newSeed : s.seed,
      resetNonce: s.resetNonce + 1,
      playing: true,
    })),
  stats: {
    total: 0,
    alive: 0,
    protoplanets: 0,
    mergers: 0,
    fragments: 0,
    maxBodyMass: 0,
    stepMs: 0,
  },
  setStats: (stats) => set({ stats }),
  trackedTelemetry: null,
  setTrackedTelemetry: (trackedTelemetry) => set({ trackedTelemetry }),
  wasmReady: false,
  setWasmReady: (wasmReady) => set({ wasmReady }),
}));
