import { BODIES, SUN_INFO, sunTex, type BodyData } from "./bodies";

/**
 * Exact NASA NSSDC / JPL Planetary Fact Sheet physical constants for 3D Size Comparison.
 * All radii are in km, mass in kg, density in kg/m³, gravity in m/s², escape velocity in km/s.
 */
export interface CompareWorldPhysics {
  id: string;
  name: string;
  kind: "star" | "planet" | "moon" | "dwarf";
  color: string;
  /** Equatorial radius in km (1-bar level for gas/ice giants). */
  equatorialRadiusKm: number;
  /** Polar radius in km (1-bar level for gas/ice giants). */
  polarRadiusKm: number;
  /** Volumetric mean radius in km = (R_e^2 * R_p)^(1/3). */
  meanRadiusKm: number;
  /** Geometric flattening f = (R_e - R_p) / R_e. */
  flattening: number;
  /** Mass in kg. */
  massKg: number;
  /** Mean bulk density in kg/m³. */
  densityKgM3: number;
  /** Mean surface (or 1-bar) gravitational acceleration in m/s². */
  gravityMs2: number;
  /** Escape velocity in km/s. */
  escapeVelocityKms: number;
  /** Axial tilt (IAU obliquity to orbit) in degrees (0°–180°). */
  tiltDeg: number;
  /** Sidereal rotation period in Earth hours (negative = retrograde). */
  rotationHours: number;
  /** Outer ring radius in equatorial planet radii (0 if no prominent rings). */
  ringOuterRadii: number;
  /** Fun one-line scale fact shown in Compare HUD. */
  scaleFact: string;
}

/** CODATA 2018 standard Earth gravity (m/s²). */
export const STANDARD_EARTH_G = 9.80665;

/** Kepler / Hales Face-Centered Cubic (FCC) maximum rigid sphere packing density: π / (3√2). */
export const KEPLER_FCC_DENSITY = Math.PI / (3 * Math.SQRT2); // ≈ 0.740480489693061

/** Normalized scene radius of the largest world in any lineup. */
export const COMPARE_MAX_RADIUS = 18;

export const COMPARE_PHYSICS: Record<string, CompareWorldPhysics> = {
  sun: {
    id: "sun",
    name: "Sun",
    kind: "star",
    color: "#ffb444",
    equatorialRadiusKm: 695700,
    polarRadiusKm: 695693,
    meanRadiusKm: 695700,
    flattening: 0.00001,
    massKg: 1.9884e30,
    densityKgM3: 1408,
    gravityMs2: 274.0,
    escapeVelocityKms: 617.6,
    tiltDeg: 7.25,
    rotationHours: 609.12,
    ringOuterRadii: 0,
    scaleFact: "Holds 99.86% of the entire Solar System's mass — 109 Earths wide!",
  },
  jupiter: {
    id: "jupiter",
    name: "Jupiter",
    kind: "planet",
    color: "#d8a878",
    equatorialRadiusKm: 71492,
    polarRadiusKm: 66854,
    meanRadiusKm: 69911,
    flattening: 0.06487,
    massKg: 1.89813e27,
    densityKgM3: 1326,
    gravityMs2: 25.92,
    escapeVelocityKms: 59.5,
    tiltDeg: 3.13,
    rotationHours: 9.925,
    ringOuterRadii: 0,
    scaleFact: "Spins so fast (9.9 h day) that its equator bulges 4,638 km wider than its poles.",
  },
  saturn: {
    id: "saturn",
    name: "Saturn",
    kind: "planet",
    color: "#e6c98a",
    equatorialRadiusKm: 60268,
    polarRadiusKm: 54364,
    meanRadiusKm: 58232,
    flattening: 0.09796,
    massKg: 5.6832e26,
    densityKgM3: 687,
    gravityMs2: 11.19,
    escapeVelocityKms: 35.5,
    tiltDeg: 26.73,
    rotationHours: 10.656,
    ringOuterRadii: 2.32,
    scaleFact: "Most oblate planet (9.8% flattened) and less dense than liquid water (687 kg/m³).",
  },
  uranus: {
    id: "uranus",
    name: "Uranus",
    kind: "planet",
    color: "#8fd8e8",
    equatorialRadiusKm: 25559,
    polarRadiusKm: 24973,
    meanRadiusKm: 25362,
    flattening: 0.02293,
    massKg: 8.6811e25,
    densityKgM3: 1270,
    gravityMs2: 9.01,
    escapeVelocityKms: 21.3,
    tiltDeg: 97.77,
    rotationHours: -17.24,
    ringOuterRadii: 2.0,
    scaleFact: "Four Earths wide and rolls on its side at a 97.8° axial tilt.",
  },
  neptune: {
    id: "neptune",
    name: "Neptune",
    kind: "planet",
    color: "#5282ff",
    equatorialRadiusKm: 24764,
    polarRadiusKm: 24341,
    meanRadiusKm: 24622,
    flattening: 0.01708,
    massKg: 1.02409e26,
    densityKgM3: 1638,
    gravityMs2: 11.27,
    escapeVelocityKms: 23.5,
    tiltDeg: 28.32,
    rotationHours: 16.11,
    ringOuterRadii: 0,
    scaleFact: "Slightly smaller than Uranus but 18% heavier and denser.",
  },
  earth: {
    id: "earth",
    name: "Earth",
    kind: "planet",
    color: "#56a8ff",
    equatorialRadiusKm: 6378.137,
    polarRadiusKm: 6356.752,
    meanRadiusKm: 6371.0,
    flattening: 0.003353,
    massKg: 5.9722e24,
    densityKgM3: 5513,
    gravityMs2: 9.80665,
    escapeVelocityKms: 11.186,
    tiltDeg: 23.44,
    rotationHours: 23.9345,
    ringOuterRadii: 0,
    scaleFact: "The densest planet in the Solar System (5,513 kg/m³) and our 1.0× benchmark.",
  },
  venus: {
    id: "venus",
    name: "Venus",
    kind: "planet",
    color: "#e8c07a",
    equatorialRadiusKm: 6051.8,
    polarRadiusKm: 6051.8,
    meanRadiusKm: 6051.8,
    flattening: 0.0,
    massKg: 4.8673e24,
    densityKgM3: 5243,
    gravityMs2: 8.87,
    escapeVelocityKms: 10.36,
    tiltDeg: 177.36,
    rotationHours: -5832.5,
    ringOuterRadii: 0,
    scaleFact: "Earth's near-twin in size (95% width), yet practically a perfect sphere due to its slow spin.",
  },
  mars: {
    id: "mars",
    name: "Mars",
    kind: "planet",
    color: "#d96b43",
    equatorialRadiusKm: 3396.2,
    polarRadiusKm: 3376.2,
    meanRadiusKm: 3389.5,
    flattening: 0.00589,
    massKg: 6.4169e23,
    densityKgM3: 3934,
    gravityMs2: 3.73,
    escapeVelocityKms: 5.03,
    tiltDeg: 25.19,
    rotationHours: 24.6229,
    ringOuterRadii: 0,
    scaleFact: "Just over half Earth's width — yet its total land area equals all of Earth's continents.",
  },
  ganymede: {
    id: "ganymede",
    name: "Ganymede",
    kind: "moon",
    color: "#a89d8e",
    equatorialRadiusKm: 2631.2,
    polarRadiusKm: 2631.2,
    meanRadiusKm: 2631.2,
    flattening: 0.0,
    massKg: 1.4819e23,
    densityKgM3: 1936,
    gravityMs2: 1.428,
    escapeVelocityKms: 2.741,
    tiltDeg: 0.2,
    rotationHours: 171.71,
    ringOuterRadii: 0,
    scaleFact: "Largest moon in the Solar System — wider than the planet Mercury!",
  },
  titan: {
    id: "titan",
    name: "Titan",
    kind: "moon",
    color: "#e2a957",
    equatorialRadiusKm: 2574.7,
    polarRadiusKm: 2574.7,
    meanRadiusKm: 2574.7,
    flattening: 0.0,
    massKg: 1.3452e23,
    densityKgM3: 1880,
    gravityMs2: 1.352,
    escapeVelocityKms: 2.639,
    tiltDeg: 0.3,
    rotationHours: 382.68,
    ringOuterRadii: 0,
    scaleFact: "Bigger than Mercury with a thick nitrogen haze and liquid methane seas.",
  },
  mercury: {
    id: "mercury",
    name: "Mercury",
    kind: "planet",
    color: "#a8a39d",
    equatorialRadiusKm: 2440.5,
    polarRadiusKm: 2438.3,
    meanRadiusKm: 2439.7,
    flattening: 0.0009,
    massKg: 3.301e23,
    densityKgM3: 5429,
    gravityMs2: 3.7,
    escapeVelocityKms: 4.3,
    tiltDeg: 0.034,
    rotationHours: 1407.6,
    ringOuterRadii: 0,
    scaleFact: "Smallest planet, smaller than Ganymede and Titan, yet more than twice as heavy!",
  },
  callisto: {
    id: "callisto",
    name: "Callisto",
    kind: "moon",
    color: "#8a8278",
    equatorialRadiusKm: 2410.3,
    polarRadiusKm: 2410.3,
    meanRadiusKm: 2410.3,
    flattening: 0.0,
    massKg: 1.0759e23,
    densityKgM3: 1834,
    gravityMs2: 1.235,
    escapeVelocityKms: 2.44,
    tiltDeg: 0.2,
    rotationHours: 400.54,
    ringOuterRadii: 0,
    scaleFact: "Almost the exact same diameter as Mercury (99%) — the most heavily cratered world.",
  },
  io: {
    id: "io",
    name: "Io",
    kind: "moon",
    color: "#e6c453",
    equatorialRadiusKm: 1821.6,
    polarRadiusKm: 1815.7,
    meanRadiusKm: 1821.6,
    flattening: 0.0032,
    massKg: 8.932e22,
    densityKgM3: 3528,
    gravityMs2: 1.796,
    escapeVelocityKms: 2.558,
    tiltDeg: 0.05,
    rotationHours: 42.46,
    ringOuterRadii: 0,
    scaleFact: "Slightly larger than Earth's Moon and the most volcanically active body known.",
  },
  moon: {
    id: "moon",
    name: "Moon",
    kind: "moon",
    color: "#c8cbd0",
    equatorialRadiusKm: 1738.1,
    polarRadiusKm: 1736.0,
    meanRadiusKm: 1737.4,
    flattening: 0.0012,
    massKg: 7.346e22,
    densityKgM3: 3344,
    gravityMs2: 1.62,
    escapeVelocityKms: 2.38,
    tiltDeg: 6.68,
    rotationHours: 655.72,
    ringOuterRadii: 0,
    scaleFact: "27% of Earth's width — the largest moon relative to its host planet.",
  },
  europa: {
    id: "europa",
    name: "Europa",
    kind: "moon",
    color: "#d4ccb8",
    equatorialRadiusKm: 1560.8,
    polarRadiusKm: 1560.8,
    meanRadiusKm: 1560.8,
    flattening: 0.0,
    massKg: 4.8e22,
    densityKgM3: 3013,
    gravityMs2: 1.314,
    escapeVelocityKms: 2.025,
    tiltDeg: 0.1,
    rotationHours: 85.23,
    ringOuterRadii: 0,
    scaleFact: "Smaller than our Moon, yet hides twice as much liquid water as all of Earth's oceans.",
  },
  triton: {
    id: "triton",
    name: "Triton",
    kind: "moon",
    color: "#c7b8c2",
    equatorialRadiusKm: 1353.4,
    polarRadiusKm: 1353.4,
    meanRadiusKm: 1353.4,
    flattening: 0.0,
    massKg: 2.139e22,
    densityKgM3: 2061,
    gravityMs2: 0.779,
    escapeVelocityKms: 1.455,
    tiltDeg: 0.0,
    rotationHours: -141.05,
    ringOuterRadii: 0,
    scaleFact: "Captured Kuiper Belt giant — bigger than Pluto and orbits Neptune backwards.",
  },
  pluto: {
    id: "pluto",
    name: "Pluto",
    kind: "dwarf",
    color: "#d6bfa9",
    equatorialRadiusKm: 1188.3,
    polarRadiusKm: 1188.3,
    meanRadiusKm: 1188.3,
    flattening: 0.0,
    massKg: 1.303e22,
    densityKgM3: 1854,
    gravityMs2: 0.62,
    escapeVelocityKms: 1.21,
    tiltDeg: 122.53,
    rotationHours: -153.29,
    ringOuterRadii: 0,
    scaleFact: "Only 2,377 km across — smaller than our Moon and narrower than Australia.",
  },
  eris: {
    id: "eris",
    name: "Eris",
    kind: "dwarf",
    color: "#d9dde3",
    equatorialRadiusKm: 1163,
    polarRadiusKm: 1163,
    meanRadiusKm: 1163,
    flattening: 0.0,
    massKg: 1.6466e22,
    densityKgM3: 2430,
    gravityMs2: 0.82,
    escapeVelocityKms: 1.38,
    tiltDeg: 78,
    rotationHours: 25.9,
    ringOuterRadii: 0,
    scaleFact: "Nearly Pluto's twin in width, yet 27% heavier because it's mostly rock.",
  },
  haumea: {
    id: "haumea",
    name: "Haumea",
    kind: "dwarf",
    color: "#cfd6e0",
    equatorialRadiusKm: 816,
    polarRadiusKm: 513,
    meanRadiusKm: 780,
    flattening: 0.371,
    massKg: 4.006e21,
    densityKgM3: 2018,
    gravityMs2: 0.401,
    escapeVelocityKms: 0.809,
    tiltDeg: 126,
    rotationHours: 3.915,
    ringOuterRadii: 0,
    scaleFact: "Spins once every 3.9 hours — stretching itself into a cosmic rugby ball!",
  },
  makemake: {
    id: "makemake",
    name: "Makemake",
    kind: "dwarf",
    color: "#c99573",
    equatorialRadiusKm: 715,
    polarRadiusKm: 715,
    meanRadiusKm: 715,
    flattening: 0.0,
    massKg: 3.1e21,
    densityKgM3: 1700,
    gravityMs2: 0.5,
    escapeVelocityKms: 0.74,
    tiltDeg: 29,
    rotationHours: 22.83,
    ringOuterRadii: 0,
    scaleFact: "Roughly two-thirds the width of Pluto, coated in frozen methane.",
  },
  charon: {
    id: "charon",
    name: "Charon",
    kind: "moon",
    color: "#9e9893",
    equatorialRadiusKm: 606,
    polarRadiusKm: 606,
    meanRadiusKm: 606,
    flattening: 0.0,
    massKg: 1.586e21,
    densityKgM3: 1702,
    gravityMs2: 0.288,
    escapeVelocityKms: 0.59,
    tiltDeg: 0,
    rotationHours: 153.29,
    ringOuterRadii: 0,
    scaleFact: "Half the diameter of Pluto — they orbit a shared point in open space.",
  },
  ceres: {
    id: "ceres",
    name: "Ceres",
    kind: "dwarf",
    color: "#9e9b95",
    equatorialRadiusKm: 482,
    polarRadiusKm: 446,
    meanRadiusKm: 469.7,
    flattening: 0.0747,
    massKg: 9.3835e20,
    densityKgM3: 2162,
    gravityMs2: 0.28,
    escapeVelocityKms: 0.51,
    tiltDeg: 4.0,
    rotationHours: 9.074,
    ringOuterRadii: 0,
    scaleFact: "Largest object in the Asteroid Belt — holds about a third of the belt's total mass.",
  },
  phobos: {
    id: "phobos",
    name: "Phobos",
    kind: "moon",
    color: "#8c7f72",
    equatorialRadiusKm: 13.0,
    polarRadiusKm: 9.1,
    meanRadiusKm: 11.27,
    flattening: 0.3,
    massKg: 1.0659e16,
    densityKgM3: 1876,
    gravityMs2: 0.0057,
    escapeVelocityKms: 0.0114,
    tiltDeg: 0,
    rotationHours: 7.654,
    ringOuterRadii: 0,
    scaleFact: "Only ~22 km wide — you could jump 1 km high (or almost into orbit!) off Phobos.",
  },
  deimos: {
    id: "deimos",
    name: "Deimos",
    kind: "moon",
    color: "#9b8f82",
    equatorialRadiusKm: 7.8,
    polarRadiusKm: 5.1,
    meanRadiusKm: 6.2,
    flattening: 0.34,
    massKg: 1.4762e15,
    densityKgM3: 1471,
    gravityMs2: 0.003,
    escapeVelocityKms: 0.0056,
    tiltDeg: 0,
    rotationHours: 30.3,
    ringOuterRadii: 0,
    scaleFact: "Just ~12 km across — small enough to fit inside a single large city!",
  },
};

/** Ordered list of all 24 comparable worlds from largest to smallest. */
export const ALL_COMPARE_IDS: string[] = Object.values(COMPARE_PHYSICS)
  .sort((a, b) => b.equatorialRadiusKm - a.equatorialRadiusKm)
  .map((w) => w.id);

export interface ComparePreset {
  id: string;
  label: string;
  subtitle: string;
  ids: string[];
  mode?: "lineup" | "fit";
  fitHostId?: string;
  fitGuestId?: string;
}

export const COMPARE_PRESETS: ComparePreset[] = [
  {
    id: "solar-system",
    label: "Sun + 8 Planets",
    subtitle: "Planets on X-axis · Sun on Stellar Z-axis",
    ids: ["sun", "jupiter", "saturn", "uranus", "neptune", "earth", "venus", "mars", "mercury"],
  },
  {
    id: "rocky",
    label: "Rocky Worlds",
    subtitle: "Earth · Venus · Mars · Mercury · Moon",
    ids: ["earth", "venus", "mars", "mercury", "moon"],
  },
  {
    id: "sun-giants",
    label: "Sun vs. Giants",
    subtitle: "Feel the Sun's 109× Earth width",
    ids: ["sun", "jupiter", "saturn", "earth"],
  },
  {
    id: "earth-moons",
    label: "Earth & Big Moons",
    subtitle: "Ganymede & Titan rival Mercury!",
    ids: ["earth", "ganymede", "titan", "callisto", "io", "moon", "europa"],
  },
  {
    id: "dwarfs",
    label: "Dwarf Worlds",
    subtitle: "Moon · Pluto · Eris · Haumea · Ceres",
    ids: ["moon", "pluto", "eris", "haumea", "makemake", "ceres"],
  },
  {
    id: "jupiter-earth-fit",
    label: "Earths in Jupiter",
    subtitle: "11 wide · 1,321 by volume",
    ids: ["jupiter", "earth"],
    mode: "fit",
    fitHostId: "jupiter",
    fitGuestId: "earth",
  },
];

/** Flatten BODIES + moons into a fast lookup map by ID. */
const BODY_DATA_MAP: Map<string, BodyData> = new Map();
for (const b of BODIES) {
  BODY_DATA_MAP.set(b.id, b);
  if (b.moons) {
    for (const m of b.moons) BODY_DATA_MAP.set(m.id, m);
  }
}

export function getCompareBodyData(id: string): BodyData | null {
  return BODY_DATA_MAP.get(id) ?? null;
}

export function getCompareThumbnailInfo(id: string) {
  if (id === "sun") {
    return { name: "Sun", map: sunTex, color: "#ffb444", info: SUN_INFO };
  }
  const b = BODY_DATA_MAP.get(id);
  return b ? { name: b.name, map: b.map, color: b.color, info: b.info } : null;
}

/* -------------------- Exact Oblate Spheroid & Packing Math -------------------- */

/** Exact oblate spheroid volume in km³: V = (4/3) π R_e² R_p. */
export function oblateVolumeKm3(w: CompareWorldPhysics): number {
  return (4 / 3) * Math.PI * w.equatorialRadiusKm * w.equatorialRadiusKm * w.polarRadiusKm;
}

/** Exact oblate spheroid surface area in km². */
export function oblateSurfaceAreaKm2(w: CompareWorldPhysics): number {
  const a = w.equatorialRadiusKm;
  const c = w.polarRadiusKm;
  if (Math.abs(a - c) < 1e-3 || c >= a) {
    return 4 * Math.PI * a * a;
  }
  const e2 = 1 - (c * c) / (a * a);
  const e = Math.sqrt(e2);
  return 2 * Math.PI * a * a * (1 + ((1 - e2) / e) * Math.atanh(e));
}

export interface PairComparisonMetrics {
  diameterRatio: number;
  volumeRatio: number;
  /** Rigid spheres using Kepler FCC close-packing density η = π/(3√2) ≈ 74.05%. */
  keplerPackedCount: number;
  massRatio: number;
  surfaceAreaRatio: number;
  gravityRatio: number;
}

export function comparePair(hostId: string, guestId: string): PairComparisonMetrics {
  const host = COMPARE_PHYSICS[hostId] ?? COMPARE_PHYSICS.jupiter;
  const guest = COMPARE_PHYSICS[guestId] ?? COMPARE_PHYSICS.earth;
  const diameterRatio = host.equatorialRadiusKm / guest.equatorialRadiusKm;
  const volumeRatio = oblateVolumeKm3(host) / oblateVolumeKm3(guest);
  // Finite-size boundary correction for small diameter ratios (below ~3×, FCC lattice loses boundary shells)
  const rawKepler = volumeRatio * KEPLER_FCC_DENSITY;
  const keplerPackedCount =
    diameterRatio < 1.0
      ? 0
      : diameterRatio < 2.0
        ? 1
        : Math.max(1, Math.floor(rawKepler));
  return {
    diameterRatio,
    volumeRatio,
    keplerPackedCount,
    massRatio: host.massKg / guest.massKg,
    surfaceAreaRatio: oblateSurfaceAreaKm2(host) / oblateSurfaceAreaKm2(guest),
    gravityRatio: host.gravityMs2 / guest.gravityMs2,
  };
}

/** Weight on a world (kg-equivalent) given Earth weight in kg. */
export function weightOnWorldKg(earthWeightKg: number, worldId: string): number {
  const w = COMPARE_PHYSICS[worldId];
  if (!w) return earthWeightKg;
  return earthWeightKg * (w.gravityMs2 / STANDARD_EARTH_G);
}

/** Vertical jump height in meters assuming a standard 0.45 m vertical jump on Earth. */
export function jumpHeightMeters(worldId: string, earthJumpM = 0.45): number {
  const w = COMPARE_PHYSICS[worldId];
  if (!w || w.gravityMs2 <= 0) return earthJumpM;
  return earthJumpM * (STANDARD_EARTH_G / w.gravityMs2);
}

/* -------------------- 1:1 Lineup Layout & Frustum Bounds -------------------- */

export type CompareAlign = "center" | "baseline";

export interface LineupPlacement {
  id: string;
  physics: CompareWorldPhysics;
  /** Which corridor axis this world sits on: "x" = Planetary Wing (+X), "z" = Stellar Wing (-Z). */
  axis: "x" | "z";
  /** Scene X coordinate. */
  x: number;
  /** Scene Y coordinate (0 in center mode; resting above floorY in baseline mode). */
  y: number;
  /** Scene Z coordinate (0 for planets/moons/dwarfs; negative Z for Sun and future stars). */
  z: number;
  /** Normalized equatorial radius in scene units. */
  radius: number;
  /** Polar radius in scene units = radius * (1 - flattening). */
  polarRadius: number;
  /** Effective horizontal footprint including rings when showRings=true. */
  footprintRadius: number;
  /** Collision-free callout label placement: "below" or "above" the world. */
  labelPlacement: "below" | "above";
  /** Vertical tier offset (0, 1, 2) so tight small-planet labels never collide. */
  labelTier: number;
}

export interface LineupLayout {
  items: LineupPlacement[];
  /** Scale factor: scene units per km (100% uniform 1:1 across every world including the Sun). */
  unitsPerKm: number;
  /** Largest world equatorial radius in km. */
  maxRadiusKm: number;
  /** Largest rendered body radius in scene units (used to place the scale graph cleanly behind). */
  maxBodyRadius: number;
  /** Leftmost X coordinate of the lineup. */
  minX: number;
  /** Rightmost X coordinate of the lineup. */
  maxX: number;
  /** Total span of the lineup along X in scene units. */
  totalWidth: number;
  /** Max vertical height of the lineup (2 * maxBodyRadius). */
  maxHeight: number;
  /** Baseline Y coordinate for the scale graph floor. */
  floorY: number;
  /** Nice round km interval for scale graph major grid lines. */
  tickKm: number;
  /** Legacy flag kept false now that Sun & planets share the same X-axis. */
  hasStellarWing: boolean;
  stellarAxisX: number;
  stellarEndZ: number;
}

function niceTickKm(spanKm: number): number {
  const rough = spanKm / 6;
  const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(rough, 1))));
  const norm = rough / pow10;
  const mult = norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10;
  return mult * pow10;
}

export function computeLineupLayout(
  ids: string[],
  showRings: boolean,
  align: CompareAlign = "center",
): LineupLayout {
  const valid = ids
    .map((id) => COMPARE_PHYSICS[id])
    .filter((w): w is CompareWorldPhysics => Boolean(w));
  const list = valid.length > 0 ? valid : [COMPARE_PHYSICS.earth, COMPARE_PHYSICS.mars];

  // Sort largest -> smallest so Sun sits cleanly on the left, followed by planets in exact 1:1 order
  const sorted = [...list].sort((a, b) => b.equatorialRadiusKm - a.equatorialRadiusKm);

  // Normalize 1:1 scale so the largest non-star world = COMPARE_MAX_RADIUS
  // (keeps planets crisp at macro zoom while the Sun renders at its exact 9.73x Jupiter / 109.1x Earth scale!)
  const nonStars = sorted.filter((w) => w.kind !== "star");
  const refList = nonStars.length > 0 ? nonStars : sorted;
  let refMaxRadiusKm = 1;
  for (const w of refList) {
    if (w.equatorialRadiusKm > refMaxRadiusKm) refMaxRadiusKm = w.equatorialRadiusKm;
  }
  const unitsPerKm = COMPARE_MAX_RADIUS / refMaxRadiusKm;

  let maxRadiusKm = 1;
  for (const w of sorted) {
    if (w.equatorialRadiusKm > maxRadiusKm) maxRadiusKm = w.equatorialRadiusKm;
  }
  const maxBodyRadius = maxRadiusKm * unitsPerKm;
  const floorY = -maxBodyRadius * 1.04;

  const items: LineupPlacement[] = sorted.map((physics) => {
    const radius = physics.equatorialRadiusKm * unitsPerKm;
    const polarRadius = physics.polarRadiusKm * unitsPerKm;
    const ringFactor = showRings && physics.ringOuterRadii > 1 ? physics.ringOuterRadii : 1;
    const ringDrop =
      showRings && physics.ringOuterRadii > 1
        ? radius * physics.ringOuterRadii * Math.sin((Math.min(physics.tiltDeg, 90) * Math.PI) / 180)
        : 0;
    const baseClear = Math.max(polarRadius, ringDrop * 0.92);
    const y = align === "baseline" ? floorY + baseClear : 0;
    return {
      id: physics.id,
      physics,
      axis: "x",
      x: 0,
      y,
      z: 0,
      radius,
      polarRadius,
      footprintRadius: radius * ringFactor,
      labelPlacement: "below",
      labelTier: 0,
    };
  });

  // Lay out ALL worlds (including Sun!) left-to-right along the exact same X-axis (z = 0)
  let cursorX = 0;
  for (let i = 0; i < items.length; i++) {
    const cur = items[i];
    if (i === 0) {
      cur.x = 0;
      cursorX = cur.footprintRadius;
    } else {
      const prev = items[i - 1];
      // Keep the gap proportional to the smaller neighbor so Jupiter sits right beside the Sun's glowing limb
      // instead of drifting across an empty void, while small rocky worlds still breathe cleanly.
      const gap =
        prev.physics.kind === "star"
          ? Math.max(cur.footprintRadius * 0.55, COMPARE_MAX_RADIUS * 0.55)
          : Math.max(
              0.28 * Math.max(prev.radius, cur.radius),
              1.15 * Math.min(prev.radius, cur.radius),
              COMPARE_MAX_RADIUS * 0.38,
            );
      cur.x = cursorX + gap + cur.footprintRadius;
      cursorX = cur.x + cur.footprintRadius;
    }
  }

  let minX = -maxBodyRadius;
  let maxX = maxBodyRadius;
  if (items.length > 0) {
    minX = items[0].x - items[0].footprintRadius;
    maxX = items[items.length - 1].x + items[items.length - 1].footprintRadius;
    const midX = (minX + maxX) * 0.5;
    for (const item of items) item.x -= midX;
    minX -= midX;
    maxX -= midX;
  }

  // Collision-free label assignment: alternate above/below whenever neighbors are close
  const totalWidth = Math.max(maxX - minX, maxBodyRadius * 2);
  const crowdThresh = totalWidth * 0.125;
  let flipAbove = false;
  let crowdRun = 0;
  for (let i = 0; i < items.length; i++) {
    const cur = items[i];
    const prev = i > 0 ? items[i - 1] : null;
    if (cur.physics.kind === "star") {
      cur.labelPlacement = "below";
      cur.labelTier = 0;
      flipAbove = false;
      crowdRun = 0;
    } else if (prev && cur.x - prev.x < crowdThresh) {
      flipAbove = !flipAbove;
      cur.labelPlacement = flipAbove ? "above" : "below";
      cur.labelTier = Math.floor(crowdRun / 2) % 2;
      crowdRun += 1;
    } else {
      flipAbove = false;
      crowdRun = 0;
      cur.labelPlacement = "below";
      cur.labelTier = 0;
    }
  }

  return {
    items,
    unitsPerKm,
    maxRadiusKm,
    maxBodyRadius,
    minX,
    maxX,
    totalWidth,
    maxHeight: maxBodyRadius * 2,
    floorY,
    tickKm: niceTickKm(maxRadiusKm * 2),
    hasStellarWing: false,
    stellarAxisX: 0,
    stellarEndZ: 0,
  };
}

/* -------------------- 3D Fit-Inside Lattice Generator (Diameter & FCC) -------------------- */

export interface FitInsideLattice {
  /** Normalized host equatorial radius (always COMPARE_MAX_RADIUS). */
  hostRadius: number;
  /** Normalized host polar radius. */
  hostPolarRadius: number;
  /** Guest visual radius in scene units. */
  guestRadius: number;
  /** Flat array of [x, y, z] positions for GPU InstancedMesh. */
  positions: Float32Array;
  /** Number of rendered spheres in `positions`. */
  renderedCount: number;
  /** Whether the visual count was capped for 60 FPS (e.g. 1.3M Earths in the Sun). */
  capped: boolean;
  /** Exact NASA physics metrics for this pair. */
  metrics: PairComparisonMetrics;
}

const MAX_RENDERED_PACKED = 1600;

export function generateFitInsideLattice(
  hostId: string,
  guestId: string,
  style: "diameter" | "packed",
): FitInsideLattice {
  const host = COMPARE_PHYSICS[hostId] ?? COMPARE_PHYSICS.jupiter;
  const guest = COMPARE_PHYSICS[guestId] ?? COMPARE_PHYSICS.earth;
  const metrics = comparePair(host.id, guest.id);

  const hostRadius = COMPARE_MAX_RADIUS;
  const hostPolarRadius = hostRadius * (1 - host.flattening);
  const rawGuestR = hostRadius * (guest.equatorialRadiusKm / host.equatorialRadiusKm);

  // If guest is bigger than or equal to host, render a single sphere at center
  if (rawGuestR >= hostRadius * 0.999) {
    return {
      hostRadius,
      hostPolarRadius,
      guestRadius: Math.min(rawGuestR, hostRadius * 1.5),
      positions: new Float32Array([0, 0, 0]),
      renderedCount: 1,
      capped: false,
      metrics,
    };
  }

  if (style === "diameter") {
    const count = Math.max(1, Math.min(Math.floor(metrics.diameterRatio), 220));
    const visualR = rawGuestR;
    const positions = new Float32Array(count * 3);
    const span = (count - 1) * (visualR * 2);
    const startX = -span * 0.5;
    for (let i = 0; i < count; i++) {
      positions[i * 3] = startX + i * visualR * 2;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = 0;
    }
    return {
      hostRadius,
      hostPolarRadius,
      guestRadius: visualR,
      positions,
      renderedCount: count,
      capped: metrics.diameterRatio > 220,
      metrics,
    };
  }

  // 3D Face-Centered Cubic (FCC) close-packing inside the oblate host ellipsoid!
  // For extreme ratios like Sun vs Earth (109× wide → 965k spheres), we gracefully
  // pick a display sphere radius that yields ~1,200 crisp visible spheres filling the volume
  // while displaying the exact analytical Kepler & volume counts in the HUD.
  let packR = rawGuestR;
  let capped = false;
  const minDisplayR = hostRadius / 13.5; // ~1,200–1,600 spheres max for locked 60 FPS
  if (packR < minDisplayR) {
    packR = minDisplayR;
    capped = true;
  }

  // FCC lattice basis for spheres of diameter d = 2 * packR:
  // Nearest-neighbor spacing = d; cubic unit cell side a = d * sqrt(2).
  // 4 basis sites per cubic cell: (0,0,0), (0, 0.5, 0.5), (0.5, 0, 0.5), (0.5, 0.5, 0).
  const d = packR * 2;
  const cell = d * Math.SQRT2;
  const basis: [number, number, number][] = [
    [0, 0, 0],
    [0, 0.5, 0.5],
    [0.5, 0, 0.5],
    [0.5, 0.5, 0],
  ];

  // Safe inner oblate ellipsoid bounds so every sphere sits cleanly inside the host shell
  const rx = Math.max(hostRadius - packR * 1.04, 0.001);
  const ry = Math.max(hostPolarRadius - packR * 1.04, 0.001);
  const maxIdx = Math.ceil(hostRadius / cell) + 1;

  const pts: number[] = [];
  for (let ix = -maxIdx; ix <= maxIdx; ix++) {
    for (let iy = -maxIdx; iy <= maxIdx; iy++) {
      for (let iz = -maxIdx; iz <= maxIdx; iz++) {
        for (let b = 0; b < 4; b++) {
          const x = (ix + basis[b][0]) * cell;
          const y = (iy + basis[b][1]) * cell;
          const z = (iz + basis[b][2]) * cell;
          const norm = (x * x) / (rx * rx) + (y * y) / (ry * ry) + (z * z) / (rx * rx);
          if (norm <= 1.0) {
            pts.push(x, y, z);
            if (pts.length / 3 >= MAX_RENDERED_PACKED) {
              capped = true;
              break;
            }
          }
        }
        if (pts.length / 3 >= MAX_RENDERED_PACKED) break;
      }
      if (pts.length / 3 >= MAX_RENDERED_PACKED) break;
    }
    if (pts.length / 3 >= MAX_RENDERED_PACKED) break;
  }

  if (pts.length === 0) {
    pts.push(0, 0, 0);
  }

  return {
    hostRadius,
    hostPolarRadius,
    guestRadius: packR,
    positions: new Float32Array(pts),
    renderedCount: pts.length / 3,
    capped,
    metrics,
  };
}

/** Format large numbers cleanly for kids and scientists (e.g., 1,304,000 or 11.2×). */
export function formatCompareNumber(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000) return Math.round(v).toLocaleString("en-US");
  if (v >= 100) return Math.round(v).toLocaleString("en-US");
  if (v >= 10) return v.toFixed(1);
  if (v >= 1) return v.toFixed(2);
  if (v >= 0.01) return v.toFixed(2);
  return v.toExponential(1);
}

/** Reference showcase speed: 1 Earth sidereal day (23.9345 h) = 12.0 real seconds. */
export const COMPARE_EARTH_DAY_SECONDS = 12.0;

/**
 * Exact relative angular spin rate (rad/s) around a body's local tilted +Y north-pole axis.
 * Uses the IAU obliquity convention: bodies with tiltDeg > 90° (Venus 177.36°, Uranus 97.77°,
 * Pluto 122.53°, Haumea 126°) already have their +Y pole flipped below the ecliptic, so a
 * positive local spin produces true retrograde rotation in world space.
 */
export function compareSpinRadPerSec(w: CompareWorldPhysics): number {
  const absH = Math.max(Math.abs(w.rotationHours), 0.1);
  const earthOmega = (Math.PI * 2) / COMPARE_EARTH_DAY_SECONDS;
  const mag = earthOmega * (23.9345 / absH);
  // Only negate local spin when obliquity <= 90° yet body rotates retrograde (e.g. Triton)
  const localSign = w.tiltDeg <= 90 && w.rotationHours < 0 ? -1 : 1;
  return localSign * mag;
}

/** Human-readable sidereal day string with retrograde indicator (↺). */
export function formatSiderealDay(hours: number): string {
  const retro = hours < 0 ? " ↺" : "";
  const absH = Math.abs(hours);
  if (absH >= 48) {
    const days = absH / 24;
    return `${days >= 100 ? Math.round(days) : days.toFixed(1)} d${retro}`;
  }
  return `${absH.toFixed(1)} h${retro}`;
}
