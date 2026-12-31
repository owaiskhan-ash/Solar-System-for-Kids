/**
 * Verified Mars Internal Structure Dataset (NASA InSight Seismic Mission)
 * Sources: NASA InSight SEIS Mission, Khan et al. (Nature, Oct 2023),
 *          Samuel et al. (Nature, Oct 2023), & Knapmeyer-Endrun et al. (Science, 2021).
 * Mars mean radius R_M = 3,389.5 km.
 */

export interface MarsInteriorLayer {
  index: number;
  id: "liquid_core" | "molten_silicate" | "silicate_mantle" | "basaltic_crust";
  name: string;
  shortName: string;
  rMinFrac: number;
  rMaxFrac: number;
  radiusKm: string;
  pressureGPa: string;
  tempC: string;
  state: string;
  composition: string;
  summary: string;
  color: string;
  pinPos: [number, number, number];
}

export const MARS_MEAN_RADIUS_KM = 3389.5;

export const MARS_INTERIOR_LAYERS: MarsInteriorLayer[] = [
  {
    index: 0,
    id: "liquid_core",
    name: "Liquid Fe–Ni–S Core",
    shortName: "Liquid Core",
    rMinFrac: 0.0,
    rMaxFrac: 0.487,
    radiusKm: "0 – ~1,650 km (~49% R_M)",
    pressureGPa: "20 – 42 GPa",
    tempC: "1,800 – 2,200 °C",
    state: "Fully liquid metal alloy",
    composition: "Molten Iron–Nickel + 9–15 wt% S, C, O, H",
    summary:
      "InSight marsquake reflections revealed a surprisingly large, completely liquid iron core spanning nearly half of Mars's radius—with no active dynamo since ~3.8–4.0 billion years ago.",
    color: "#fbbf24",
    pinPos: [0.30, 0.08, 0.44],
  },
  {
    index: 1,
    id: "molten_silicate",
    name: "Molten Silicate Layer",
    shortName: "Molten Silicate",
    rMinFrac: 0.487,
    rMaxFrac: 0.54,
    radiusKm: "~1,650 – 1,800 km (~150 km)",
    pressureGPa: "18 – 22 GPa",
    tempC: "1,700 – 1,900 °C",
    state: "Fully & partially molten magma",
    composition: "Radioactive-enriched liquid iron-silicate rock",
    summary:
      "Discovered in 2023 from InSight seismic waves, this ~150 km glowing magma blanket wraps the core like a thermal insulator—trapping heat and preventing the core convection needed for a magnetic field.",
    color: "#f97316",
    pinPos: [0.54, 0.16, 0.03],
  },
  {
    index: 2,
    id: "silicate_mantle",
    name: "Silicate Mantle",
    shortName: "Mantle",
    rMinFrac: 0.54,
    rMaxFrac: 0.968,
    radiusKm: "~1,800 – 3,340 km (~1,400 km)",
    pressureGPa: "0.5 – 18 GPa",
    tempC: "400 – 1,500 °C",
    state: "Solid iron-rich rock (stagnant lid)",
    composition: "Olivine, pyroxene & garnet (no bridgmanite)",
    summary:
      "Cooler and thicker-lidded than Earth's mantle, with no plate tectonics. Ancient rising plumes punched through the stationary crust in one spot for eons to build giant volcanoes like Olympus Mons.",
    color: "#b45309",
    pinPos: [0.04, 0.66, 0.54],
  },
  {
    index: 3,
    id: "basaltic_crust",
    name: "Layered Basaltic Crust",
    shortName: "Crust",
    rMinFrac: 0.968,
    rMaxFrac: 1.0,
    radiusKm: "24 – 72 km thick (~50 km avg)",
    pressureGPa: "< 0.5 GPa",
    tempC: "-63 °C → +400 °C",
    state: "2–3 layered fractured basalt",
    composition: "Iron-oxide dust, impact megaregolith & basalt",
    summary:
      "InSight detected 2 to 3 distinct crustal sub-layers—thinner beneath the northern lowlands and thicker under the ancient southern highlands—still trembling with marsquakes along tectonic faults.",
    color: "#fb7185",
    pinPos: [0.58, 0.82, 0.03],
  },
];
