/**
 * Verified Jupiter Internal Structure Dataset (NASA Juno Mission)
 * Sources: NASA Science (science.nasa.gov/jupiter/jupiter-facts/),
 *          NASA Space Place, & Juno gravity interior models (Wahl et al., Militzer et al.).
 * Jupiter mean radius R_J = 69,911 km (equatorial 71,492 km, polar 66,854 km).
 */

export interface JupiterInteriorLayer {
  index: number;
  id: "dilute_core" | "metallic_h" | "helium_rain" | "molecular_h" | "cloud_decks";
  name: string;
  shortName: string;
  rMinFrac: number;
  rMaxFrac: number;
  radiusKm: string;
  pressure: string;
  tempC: string;
  state: string;
  composition: string;
  summary: string;
  color: string;
  pinPos: [number, number, number];
}

export const JUPITER_MEAN_RADIUS_KM = 69911;

export const JUPITER_INTERIOR_LAYERS: JupiterInteriorLayer[] = [
  {
    index: 0,
    id: "dilute_core",
    name: "Dilute Fuzzy Core",
    shortName: "Fuzzy Core",
    rMinFrac: 0.0,
    rMaxFrac: 0.36,
    radiusKm: "0 – ~25,000 km (~36% R_J)",
    pressure: "40 – 100M atm",
    tempC: "20,000 – 24,000 °C",
    state: "Partially dissolved heavy-element soup",
    composition: "7–25 M⊕ rock & ice mixed into H–He",
    summary:
      "NASA's Juno gravity measurements revealed Jupiter lacks a sharp solid core—instead, heavy rocks and ices are partially dissolved into a giant, swirling 'fuzzy' core extending up to half the planet's radius.",
    color: "#fde68a",
    pinPos: [0.18, 0.04, 0.27],
  },
  {
    index: 1,
    id: "metallic_h",
    name: "Liquid Metallic Hydrogen",
    shortName: "Metallic H",
    rMinFrac: 0.36,
    rMaxFrac: 0.78,
    radiusKm: "~25,000 – 54,500 km",
    pressure: "2 – 40M atm",
    tempC: "10,000 – 20,000 °C",
    state: "Electrically conducting liquid metal",
    composition: "Pressure-ionized H⁺ + free electrons (~75% mass)",
    summary:
      "Crushed past 2 million atmospheres, hydrogen strips its electrons and turns into a swirling liquid metal. Driven by Jupiter's 9.9-hour spin, it powers the Solar System's strongest planetary magnetic dynamo.",
    color: "#7dd3fc",
    pinPos: [0.54, 0.22, 0.03],
  },
  {
    index: 2,
    id: "helium_rain",
    name: "Helium Rain Layer",
    shortName: "Helium Rain",
    rMinFrac: 0.78,
    rMaxFrac: 0.84,
    radiusKm: "~54,500 – 58,700 km",
    pressure: "1 – 2M atm",
    tempC: "5,000 – 10,000 °C",
    state: "Immiscible phase-separation zone",
    composition: "Condensing Helium & Neon droplets in H₂",
    summary:
      "At this pressure boundary, helium separates from metallic hydrogen like oil from water, forming dense droplets that rain inward—releasing heat that helps Jupiter radiate 1.6× more energy than it gets from the Sun.",
    color: "#c4b5fd",
    pinPos: [0.73, 0.33, 0.03],
  },
  {
    index: 3,
    id: "molecular_h",
    name: "Molecular Hydrogen",
    shortName: "Molecular H₂",
    rMinFrac: 0.84,
    rMaxFrac: 0.998,
    radiusKm: "~58,700 – 69,750 km",
    pressure: "10 – 1M atm",
    tempC: "100 – 5,000 °C",
    state: "Supercritical H₂–He fluid",
    composition: "~89% H₂, ~10% He + deep 3,000 km jet roots",
    summary:
      "With no ocean surface, gas smoothly compresses into a dense, hot supercritical liquid. Juno found Jupiter's striped zonal winds plunge ~3,000 km deep into this churning molecular envelope.",
    color: "#d97706",
    pinPos: [0.04, 0.74, 0.56],
  },
  {
    index: 4,
    id: "cloud_decks",
    name: "Ammonia & Water Clouds",
    shortName: "Cloud Decks",
    rMinFrac: 0.998,
    rMaxFrac: 1.0,
    radiusKm: "Top ~150 km weather layer",
    pressure: "0.5 – 10 bar",
    tempC: "-145 °C → +20 °C",
    state: "Three stacked storm decks",
    composition: "NH₃ ice, NH₄SH tawny clouds & deep H₂O storms",
    summary:
      "Bright white ammonia-ice zones, reddish ammonium hydrosulfide belts, and deep water thunderheads—all driven by internal heat and ferocious 500+ km/h equatorial jet streams.",
    color: "#fed7aa",
    pinPos: [0.56, 0.84, 0.03],
  },
];
