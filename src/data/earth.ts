/**
 * EARTH 4K HYPER-REAL DATA & GEOGRAPHIC LANDMARKS
 * -----------------------------------------------
 * - Real-world NASA Blue Marble / Black Marble / GEBCO-inspired 4K PBR pipeline
 * - Physical Rayleigh + Mie + Ozone atmospheric scattering constants:
 *     Rayleigh β_R = (5.802, 13.558, 33.1) × 10⁻⁶ m⁻¹, H_R = 8.0 km
 *     Mie      β_M = 3.996 × 10⁻⁶ m⁻¹, g = 0.78,       H_M = 1.2 km
 *     Ozone    β_O = (0.650, 1.881, 0.085) × 10⁻⁶ m⁻¹ (25 km Chappuis band)
 * - Geomagnetic poles for Aurora Borealis & Australis ovals:
 *     North ~80.7°N, 72.7°W  |  South ~80.7°S, 107.3°E
 * - Coordinates match Three.js SphereGeometry UV mapping: u=(lon+180)/360, v=(90-lat)/180.
 */

export type EarthLayerMode = "full" | "albedo" | "relief" | "normal" | "ocean" | "night" | "atmosphere";

export const EARTH_LAYERS: { id: EarthLayerMode; label: string; hint: string }[] = [
  { id: "full", label: "Full 4K", hint: "Full physical 4K Earth: Rayleigh/Mie air, oceans, clouds & aurora" },
  { id: "albedo", label: "Albedo", hint: "Bicubic 4K Blue Marble surface with 3D micro-biomes" },
  { id: "relief", label: "Relief", hint: "4K continental elevation & mountain topography" },
  { id: "normal", label: "Normal", hint: "4K tangent-space mountain & ocean wave normals" },
  { id: "ocean", label: "Ocean", hint: "4K coastline water mask & shallow coastal bathymetry" },
  { id: "night", label: "Night", hint: "4K Black Marble city lights & twilight scatter" },
  { id: "atmosphere", label: "Atmo", hint: "Physical Rayleigh + Mie + Ozone scattering shell" },
];

export const EARTH_LAYER_INDEX: Record<EarthLayerMode, number> = {
  full: 0,
  albedo: 1,
  relief: 2,
  normal: 3,
  ocean: 4,
  night: 5,
  atmosphere: 6,
};

export interface EarthLandmark {
  id: string;
  name: string;
  lat: number; // deg +N
  lon: number; // deg +E (-180..180)
  kind: "mountain" | "coast" | "biome" | "polar" | "city";
  blurb: string;
  zoomR?: number;
}

export const EARTH_LANDMARKS: EarthLandmark[] = [
  {
    id: "himalayas",
    name: "Himalayas & Everest",
    lat: 28.0,
    lon: 86.9,
    kind: "mountain",
    blurb: "Highest mountain belt on Earth — 8,849 m peaks rising above the Tibetan Plateau.",
    zoomR: 1.55,
  },
  {
    id: "nile-sahara",
    name: "Nile Delta & Sahara",
    lat: 28.5,
    lon: 31.2,
    kind: "city",
    blurb: "The glowing ribbon of the Nile cutting through the Sahara into the Mediterranean Sea.",
    zoomR: 1.6,
  },
  {
    id: "alps-med",
    name: "Alps & Mediterranean",
    lat: 45.8,
    lon: 9.2,
    kind: "mountain",
    blurb: "Snow-crested Alpine arc overlooking Italy, the Adriatic and Europe's city-light tapestry.",
    zoomR: 1.62,
  },
  {
    id: "grand-canyon",
    name: "Rockies & West Coast",
    lat: 36.1,
    lon: -112.1,
    kind: "mountain",
    blurb: "Colorado Plateau, Rocky Mountain cordillera and California coastal shelves.",
    zoomR: 1.65,
  },
  {
    id: "amazon-andes",
    name: "Andes & Amazon",
    lat: -13.2,
    lon: -71.5,
    kind: "biome",
    blurb: "7,000 km Andean spine dropping straight into the emerald canopy of the Amazon rainforest.",
    zoomR: 1.65,
  },
  {
    id: "gbr",
    name: "Great Barrier Reef",
    lat: -18.3,
    lon: 147.7,
    kind: "coast",
    blurb: "Turquoise shallow continental shelf stretching 2,300 km along Queensland's Coral Sea.",
    zoomR: 1.6,
  },
  {
    id: "japan",
    name: "Japan & Pacific Ring",
    lat: 35.4,
    lon: 138.7,
    kind: "city",
    blurb: "Volcanic island arc illuminated by Tokyo–Osaka night lights against the deep Pacific trench.",
    zoomR: 1.6,
  },
  {
    id: "greenland-aurora",
    name: "Greenland & Aurora",
    lat: 70.5,
    lon: -42.0,
    kind: "polar",
    blurb: "2 km Greenland ice dome beneath the shimmering emerald Aurora Borealis oval.",
    zoomR: 1.85,
  },
  {
    id: "caribbean",
    name: "Bahamas & Caribbean",
    lat: 23.5,
    lon: -76.5,
    kind: "coast",
    blurb: "Shallow carbonate sandbanks glowing vivid turquoise beside deep Atlantic ocean currents.",
    zoomR: 1.55,
  },
  {
    id: "antarctica",
    name: "Antarctica Ice Sheet",
    lat: -77.5,
    lon: 165.0,
    kind: "polar",
    blurb: "Ross Ice Shelf & Transantarctic Mountains crowned by the southern Aurora Australis.",
    zoomR: 1.9,
  },
];

/** Convert geographic lat/lon to Three.js SphereGeometry local unit-sphere position. */
export function earthLatLonToLocal(latDeg: number, lonDeg: number, radius = 1): [number, number, number] {
  const u = (lonDeg + 180) / 360;
  const v = (90 - latDeg) / 180;
  const phi = u * Math.PI * 2;
  const theta = v * Math.PI;
  const x = -radius * Math.cos(phi) * Math.sin(theta);
  const y = radius * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return [x, y, z];
}
