/**
 * Verified Earth Internal Structure Dataset
 * Sources: NASA Science (Earth Facts), USGS (Interior of the Earth), and PREM (Preliminary Reference Earth Model).
 * Earth mean radius R_E = 6,371 km.
 */

export interface EarthInteriorLayer {
  index: number;
  id: "inner_core" | "outer_core" | "lower_mantle" | "upper_mantle" | "crust";
  name: string;
  shortName: string;
  rMinFrac: number; // Normalized inner radius (0..1 of R_E)
  rMaxFrac: number; // Normalized outer radius (0..1 of R_E)
  depthKm: string;
  thicknessKm: string;
  tempC: string;
  pressureGPa: string;
  state: string;
  composition: string;
  summary: string;
  color: string;
  pinPos: [number, number, number]; // Local unit-sphere position along the XY/ZY cut edge
}

export const EARTH_MEAN_RADIUS_KM = 6371;

export const EARTH_INTERIOR_LAYERS: EarthInteriorLayer[] = [
  {
    index: 0,
    id: "inner_core",
    name: "Inner Core",
    shortName: "Inner Core",
    rMinFrac: 0.0,
    rMaxFrac: 0.192, // 1,221 km / 6,371 km
    depthKm: "5,150 – 6,371 km",
    thicknessKm: "1,221 km radius",
    tempC: "5,400 – 6,000 °C",
    pressureGPa: "330 – 364 GPa",
    state: "Solid crystal",
    composition: "Iron (~85%), Nickel (~10%) & light elements",
    summary:
      "As hot as the Sun's surface, yet crushed solid by 3.6 million atmospheres of pressure. Slowly crystallizes and grows by ~1 mm per year.",
    color: "#fff4c2",
    pinPos: [0.14, 0.03, 0.23],
  },
  {
    index: 1,
    id: "outer_core",
    name: "Outer Core",
    shortName: "Outer Core",
    rMinFrac: 0.192, // 1,221 km
    rMaxFrac: 0.546, // 3,480 km / 6,371 km
    depthKm: "2,891 – 5,150 km",
    thicknessKm: "2,259 km",
    tempC: "4,000 – 5,500 °C",
    pressureGPa: "136 – 330 GPa",
    state: "Convecting liquid metal",
    composition: "Molten Iron–Nickel alloy + ~10% Sulfur & Oxygen",
    summary:
      "Turbulent liquid iron swirling around the inner core powers Earth's geodynamo, creating the magnetic shield that deflects solar wind.",
    color: "#ffb347",
    pinPos: [0.38, 0.15, 0.03],
  },
  {
    index: 2,
    id: "lower_mantle",
    name: "Lower Mantle",
    shortName: "Lower Mantle",
    rMinFrac: 0.546, // 3,480 km (Gutenberg discontinuity)
    rMaxFrac: 0.896, // 5,711 km (660 km discontinuity)
    depthKm: "660 – 2,891 km",
    thicknessKm: "2,231 km",
    tempC: "1,600 – 4,000 °C",
    pressureGPa: "24 – 136 GPa",
    state: "Solid high-pressure rock",
    composition: "Bridgmanite (Mg,Fe)SiO₃ perovskite & ferropericlase",
    summary:
      "Makes up ~56% of Earth's volume. Superheated thermal plumes rise slowly from the Core–Mantle D″ boundary over tens of millions of years.",
    color: "#e85d2a",
    pinPos: [0.64, 0.36, 0.03],
  },
  {
    index: 3,
    id: "upper_mantle",
    name: "Upper Mantle",
    shortName: "Upper Mantle",
    rMinFrac: 0.896, // 5,711 km
    rMaxFrac: 0.9945, // 6,336 km (Moho avg)
    depthKm: "35 – 660 km",
    thicknessKm: "~625 km",
    tempC: "500 – 1,600 °C",
    pressureGPa: "1 – 24 GPa",
    state: "Ductile solid (Asthenosphere)",
    composition: "Peridotite (olivine & pyroxene) + Transition Zone",
    summary:
      "Slowly flowing ductile rock beneath the rigid tectonic plates. Drives continental drift, subduction, and feeds surface volcanism.",
    color: "#9e3318",
    pinPos: [0.04, 0.72, 0.62],
  },
  {
    index: 4,
    id: "crust",
    name: "Crust & Oceans",
    shortName: "Crust",
    rMinFrac: 0.9945,
    rMaxFrac: 1.0,
    depthKm: "0 – 35 km avg",
    thicknessKm: "5–10 km ocean · 30–70 km land",
    tempC: "15 – 500 °C",
    pressureGPa: "< 1 GPa",
    state: "Rigid rock + liquid H₂O",
    composition: "Basaltic ocean floor, granitic continents & oceans",
    summary:
      "Thinner than an eggshell in proportion (<1% of Earth's volume), separated from the mantle by the Mohorovičić (Moho) discontinuity.",
    color: "#7dd3fc",
    pinPos: [0.56, 0.84, 0.03],
  },
];
