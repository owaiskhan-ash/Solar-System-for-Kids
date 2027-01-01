import { create } from "zustand";
import { COMPARE_PHYSICS, COMPARE_PRESETS, type CompareAlign } from "@/data/comparePhysics";

export type CompareMode = "lineup" | "fit";
export type FitStyle = "diameter" | "packed";

interface CompareState {
  mode: CompareMode;
  setMode: (m: CompareMode) => void;

  /** Active preset ID (or null if user customized the lineup). */
  presetId: string | null;
  applyPreset: (presetId: string) => void;

  /** Worlds shown in Side-by-Side 1:1 Lineup mode (2–9 worlds). */
  selectedIds: string[];
  addWorld: (id: string) => void;
  removeWorld: (id: string) => void;
  setLineup: (ids: string[]) => void;

  /** Host (outer translucent shell) and Guest (inner spheres) for "How Many Fit Inside?" mode. */
  fitHostId: string;
  fitGuestId: string;
  fitStyle: FitStyle;
  setFitHost: (id: string) => void;
  setFitGuest: (id: string) => void;
  swapFitPair: () => void;
  setFitStyle: (s: FitStyle) => void;

  /** Tap-to-Dive camera focus target in Lineup mode (null = full lineup overview). */
  focusedId: string | null;
  focusNonce: number;
  diveTo: (id: string | null) => void;

  /** Guided exponential scale flythrough (smallest -> largest -> 90° Sun pivot). */
  cinemaTour: boolean;
  tourSkipNonce: number;
  setCinemaTour: (v: boolean) => void;
  toggleCinemaTour: () => void;
  skipTourNext: () => void;

  /** Visual toggles. */
  showRuler: boolean;
  toggleRuler: () => void;
  showRings: boolean;
  toggleRings: () => void;
  align: CompareAlign;
  toggleAlign: () => void;

  /** Interactive kid-friendly weight comparator (kg on Earth). */
  earthWeightKg: number;
  setEarthWeightKg: (kg: number) => void;

  /** Open Compare pre-loaded with a specific world alongside Earth. */
  openForWorld: (id: string) => void;
}

export const useCompareStore = create<CompareState>((set, get) => ({
  mode: "lineup",
  setMode: (mode) =>
    set((s) => ({
      mode,
      cinemaTour: false,
      focusedId: null,
      focusNonce: s.focusNonce + 1,
    })),

  presetId: "solar-system",
  applyPreset: (presetId) => {
    const p = COMPARE_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    set((s) => ({
      presetId: p.id,
      mode: p.mode ?? "lineup",
      cinemaTour: false,
      selectedIds: [...p.ids],
      fitHostId: p.fitHostId ?? s.fitHostId,
      fitGuestId: p.fitGuestId ?? s.fitGuestId,
      focusedId: null,
      focusNonce: s.focusNonce + 1,
    }));
  },

  selectedIds: ["sun", "jupiter", "saturn", "uranus", "neptune", "earth", "venus", "mars", "mercury"],
  addWorld: (id) => {
    if (!COMPARE_PHYSICS[id]) return;
    const cur = get().selectedIds;
    if (cur.includes(id) || cur.length >= 9) return;
    const next = [...cur, id].sort(
      (a, b) =>
        (COMPARE_PHYSICS[b]?.equatorialRadiusKm ?? 0) -
        (COMPARE_PHYSICS[a]?.equatorialRadiusKm ?? 0),
    );
    set((s) => ({
      selectedIds: next,
      presetId: null,
      cinemaTour: false,
      focusedId: null,
      focusNonce: s.focusNonce + 1,
    }));
  },
  removeWorld: (id) => {
    const cur = get().selectedIds;
    if (cur.length <= 2) return;
    const next = cur.filter((x) => x !== id);
    set((s) => ({
      selectedIds: next,
      presetId: null,
      cinemaTour: false,
      focusedId: s.focusedId === id ? null : s.focusedId,
      focusNonce: s.focusNonce + 1,
    }));
  },
  setLineup: (ids) =>
    set((s) => ({
      selectedIds: ids,
      presetId: null,
      cinemaTour: false,
      focusedId: null,
      focusNonce: s.focusNonce + 1,
    })),

  fitHostId: "jupiter",
  fitGuestId: "earth",
  fitStyle: "packed",
  setFitHost: (fitHostId) => {
    if (!COMPARE_PHYSICS[fitHostId]) return;
    set((s) => ({
      fitHostId,
      presetId: null,
      focusNonce: s.focusNonce + 1,
    }));
  },
  setFitGuest: (fitGuestId) => {
    if (!COMPARE_PHYSICS[fitGuestId]) return;
    set((s) => ({
      fitGuestId,
      presetId: null,
      focusNonce: s.focusNonce + 1,
    }));
  },
  swapFitPair: () =>
    set((s) => ({
      fitHostId: s.fitGuestId,
      fitGuestId: s.fitHostId,
      presetId: null,
      focusNonce: s.focusNonce + 1,
    })),
  setFitStyle: (fitStyle) => set({ fitStyle }),

  focusedId: null,
  focusNonce: 0,
  diveTo: (focusedId) => set((s) => ({ focusedId, focusNonce: s.focusNonce + 1 })),

  cinemaTour: false,
  tourSkipNonce: 0,
  setCinemaTour: (cinemaTour) => set({ cinemaTour }),
  toggleCinemaTour: () =>
    set((s) => {
      if (s.cinemaTour) return { cinemaTour: false };
      return { mode: "lineup", cinemaTour: true };
    }),
  skipTourNext: () =>
    set((s) => (s.cinemaTour ? { tourSkipNonce: s.tourSkipNonce + 1 } : s)),

  showRuler: true,
  toggleRuler: () => set((s) => ({ showRuler: !s.showRuler })),
  showRings: true,
  toggleRings: () => set((s) => ({ showRings: !s.showRings, focusNonce: s.focusNonce + 1 })),
  align: "center",
  toggleAlign: () => set((s) => ({ align: s.align === "baseline" ? "center" : "baseline" })),

  earthWeightKg: 35,
  setEarthWeightKg: (earthWeightKg) =>
    set({ earthWeightKg: Math.max(5, Math.min(200, Math.round(earthWeightKg))) }),

  openForWorld: (id) => {
    if (!COMPARE_PHYSICS[id]) return;
    const isEarth = id === "earth";
    const pair = isEarth ? ["earth", "mars", "moon"] : [id, "earth"];
    pair.sort(
      (a, b) =>
        (COMPARE_PHYSICS[b]?.equatorialRadiusKm ?? 0) -
        (COMPARE_PHYSICS[a]?.equatorialRadiusKm ?? 0),
    );
    const host = pair[0];
    const guest = pair[pair.length - 1];
    set((s) => ({
      mode: "lineup",
      presetId: null,
      cinemaTour: false,
      selectedIds: pair,
      fitHostId: host,
      fitGuestId: guest,
      focusedId: null,
      focusNonce: s.focusNonce + 1,
    }));
  },
}));
