/**
 * MARS 4K HYPER-REAL DATA & REAL NASA MOLA LANDMARKS
 * --------------------------------------------------
 * - Topography: NASA Mars Global Surveyor MOLA MEGDR 16 ppd (5760×2880, ~600M laser shots)
 *     Global elevation range: -8,177 m (Hellas Planitia) to +21,171 m (Olympus Mons)
 *     Datum: GMM3 Martian areoid (0 m sits at normalized alpha = 8200 / 29400 ≈ 0.2789)
 * - Atmosphere: Thin CO₂ (~6.1 mbar, H = 11.1 km) laden with iron-oxide Mie dust:
 *     Daytime sky = dusty butterscotch / salmon-amber (long-λ aerosol scattering)
 *     Sunset / twilight = iconic cerulean-blue glow around the Sun (forward Mie blue phase)
 * - Aurora: MAVEN / EMM Hope / Perseverance (2025) 557.7 nm green atomic-oxygen discrete aurora
 *     concentrated above ancient magnetized southern highlands (~30°S–65°S, 150°E–210°E).
 * - Coordinates match Three.js SphereGeometry UV mapping: u = (lon + 180) / 360, v = (90 - lat) / 180.
 */

export type MarsLayerMode = "full" | "albedo" | "elevation" | "normal" | "ice" | "ao" | "atmosphere";

export const MARS_LAYERS: { id: MarsLayerMode; label: string; hint: string }[] = [
  { id: "full", label: "Full 4K", hint: "Full physical 4K Mars: MOLA 3D relief, dusty sky, ice clouds & blue sunset" },
  { id: "albedo", label: "Albedo", hint: "Bicubic 4K NASA Viking/MRO color mosaic with 3D micro-regolith" },
  { id: "elevation", label: "MOLA", hint: "Official NASA MGS MOLA laser altimetry elevation (−8.2 km to +21.2 km)" },
  { id: "normal", label: "Normal", hint: "4K MOLA tangent-space volcano, canyon & crater normals" },
  { id: "ice", label: "Ice & Rock", hint: "Polar CO₂/H₂O ice caps & exposed dark volcanic basalt bedrock" },
  { id: "ao", label: "Cavity AO", hint: "MOLA canyon, crater & caldera ambient occlusion depth" },
  { id: "atmosphere", label: "Dust Sky", hint: "Martian CO₂ + iron-oxide Mie dust shell & blue twilight scatter" },
];

export const MARS_LAYER_INDEX: Record<MarsLayerMode, number> = {
  full: 0,
  albedo: 1,
  elevation: 2,
  normal: 3,
  ice: 4,
  ao: 5,
  atmosphere: 6,
};

export const MARS_DATUM_NORM = 8200 / 29400; // ≈ 0.27891 (0 m areoid inside [-8200 m, +21200 m])

export interface MarsLandmark {
  id: string;
  name: string;
  lat: number; // deg +N
  lon: number; // deg +E (-180..180)
  elevKm: number; // MOLA elevation above areoid (km)
  elevLabel: string;
  kind: "volcano" | "canyon" | "basin" | "rover" | "polar";
  blurb: string;
  zoomR?: number;
}

export const MARS_LANDMARKS: MarsLandmark[] = [
  {
    id: "olympus-mons",
    name: "Olympus Mons",
    lat: 18.65,
    lon: -133.8,
    elevKm: 21.2,
    elevLabel: "+21.2 km",
    kind: "volcano",
    blurb: "Tallest volcano in the Solar System — 21.9 km relief, 600 km wide shield, 8 km basal cliffs & 6 nested calderas.",
    zoomR: 1.46,
  },
  {
    id: "valles-marineris",
    name: "Valles Marineris",
    lat: -11.6,
    lon: -70.5,
    elevKm: -5.5,
    elevLabel: "−7 km deep",
    kind: "canyon",
    blurb: "4,000 km tectonic rift system (Melas & Coprates Chasmata) — 10× longer and 4× deeper than the Grand Canyon.",
    zoomR: 1.48,
  },
  {
    id: "tharsis-montes",
    name: "Tharsis Montes",
    lat: 1.5,
    lon: -112.9,
    elevKm: 14.1,
    elevLabel: "+14–18 km",
    kind: "volcano",
    blurb: "Ascraeus, Pavonis & Arsia Mons — three colossal shield volcanoes marching 1,500 km across the Tharsis Bulge.",
    zoomR: 1.62,
  },
  {
    id: "noctis-labyrinthus",
    name: "Noctis Labyrinthus",
    lat: -6.8,
    lon: -101.2,
    elevKm: 5.6,
    elevLabel: "+5.6 km",
    kind: "canyon",
    blurb: "Labyrinth of the Night — fractured volcanic plateau of intersecting graben canyons feeding Valles Marineris.",
    zoomR: 1.52,
  },
  {
    id: "hellas-planitia",
    name: "Hellas Planitia",
    lat: -42.4,
    lon: 70.5,
    elevKm: -7.2,
    elevLabel: "−8.2 km",
    kind: "basin",
    blurb: "2,300 km giant impact basin reaching −8.2 km below datum — the lowest point and densest air on Mars.",
    zoomR: 1.74,
  },
  {
    id: "jezero-crater",
    name: "Jezero · Perseverance",
    lat: 18.38,
    lon: 77.58,
    elevKm: -2.6,
    elevLabel: "−2.6 km",
    kind: "rover",
    blurb: "45 km ancient river-delta lakebed on Isidis Planitia's rim — home to NASA's Perseverance rover & Ingenuity.",
    zoomR: 1.48,
  },
  {
    id: "gale-crater",
    name: "Gale · Curiosity",
    lat: -5.4,
    lon: 137.8,
    elevKm: -1.7,
    elevLabel: "5.5 km peak",
    kind: "rover",
    blurb: "154 km impact crater crowned by layered 5.5 km Mount Sharp (Aeolis Mons), explored by NASA's Curiosity rover.",
    zoomR: 1.48,
  },
  {
    id: "elysium-mons",
    name: "Elysium Mons",
    lat: 25.02,
    lon: 147.21,
    elevKm: 14.1,
    elevLabel: "+14.1 km",
    kind: "volcano",
    blurb: "Second-largest volcanic province on Mars, towering 12.6 km above the smooth eastern northern lowlands.",
    zoomR: 1.55,
  },
  {
    id: "syrtis-major",
    name: "Syrtis Major",
    lat: 8.4,
    lon: 69.5,
    elevKm: 1.7,
    elevLabel: "+1.7 km",
    kind: "basin",
    blurb: "Iconic dark volcanic basalt shield & wind-swept plain — the first Martian feature ever drawn by Christiaan Huygens (1659).",
    zoomR: 1.62,
  },
  {
    id: "alba-mons",
    name: "Alba Mons",
    lat: 41.0,
    lon: -110.5,
    elevKm: 6.8,
    elevLabel: "+6.8 km",
    kind: "volcano",
    blurb: "Broadest volcano by area in the Solar System (1,600 km wide), ringed by sweeping Alba Fossae fracture arcs.",
    zoomR: 1.62,
  },
  {
    id: "planum-boreum",
    name: "Planum Boreum (N)",
    lat: 85.5,
    lon: 15.0,
    elevKm: -2.0,
    elevLabel: "3 km ice",
    kind: "polar",
    blurb: "North polar layered water-ice dome carved by 500 km spiral katabatic wind troughs and Chasma Boreale.",
    zoomR: 1.78,
  },
  {
    id: "planum-australe",
    name: "Planum Australe (S)",
    lat: -84.5,
    lon: -40.0,
    elevKm: 4.0,
    elevLabel: "+4.0 km",
    kind: "polar",
    blurb: "Permanent CO₂ dry-ice & water-ice south polar cap crowning the heavily cratered southern highlands.",
    zoomR: 1.78,
  },
];

/** Convert Martian geographic lat/lon to Three.js SphereGeometry local unit-sphere position. */
export function marsLatLonToLocal(latDeg: number, lonDeg: number, radius = 1): [number, number, number] {
  const u = (lonDeg + 180) / 360;
  const v = (90 - latDeg) / 180;
  const phi = u * Math.PI * 2;
  const theta = v * Math.PI;
  const x = -radius * Math.cos(phi) * Math.sin(theta);
  const y = radius * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return [x, y, z];
}
