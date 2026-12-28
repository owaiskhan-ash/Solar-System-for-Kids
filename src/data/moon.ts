/**
 * MOON-ONLY HYPER-REAL RESEARCH NOTES (agentic swarm: Researcher)
 * ------------------------------------------------------------------
 * Source science baked into this module:
 * - NASA SVS CGI Moon Kit (Ernie Wright, 2019/2025): LROC WAC color mosaic
 *   (Hapke-normalized, 643/566/415nm -> RGB, white-balanced to human vision)
 *   + LOLA laser-altimeter DEM (ldem_16, 16 px/deg) for elevation/normals.
 *   Community builds (MoonClaw, threejs_synthetic_moon, Proj.ENZYLA) derive
 *   normal maps from LOLA via centered finite differences with U-wrap, and
 *   exaggerate relief ~3x so it reads at globe scale.
 * - Hapke photometric model: lunar regolith shows a strong opposition surge
 *   (brightness spike at zero phase angle) + rough, backscattering grains.
 *   We approximate with an opposition lobe + Oren-Nayar-style rough diffuse.
 * - Scales: Moon radius 1737.4 km. Largest relief (South Pole-Aitken basin
 *   depth ~13 km, crater depths 1-4 km) is ~0.2-0.7% of radius. We exaggerate
 *   ~3-4x (like MoonClaw's 3x) for legibility at globe scale.
 * - Landmark coordinates below are selenographic lat (+N) / lon East (+E),
 *   -180..180, matching the equirectangular texture layout (u=(lon+180)/360).
 */

export interface MoonLandmark {
  id: string;
  name: string;
  lat: number; // deg, +N
  lon: number; // deg East, -180..180 (0 = near-side center)
  kind: "crater" | "maria" | "landing" | "basin";
  sizeKm?: number;
  blurb: string;
}

export const MOON_LANDMARKS: MoonLandmark[] = [
  { id: "tycho", name: "Tycho", lat: -43.3, lon: -11.4, kind: "crater", sizeKm: 85, blurb: "Young ray crater — bright ejecta rays span 1,500 km." },
  { id: "copernicus", name: "Copernicus", lat: 9.6, lon: -20.1, kind: "crater", sizeKm: 93, blurb: "Terraced walls & central peaks, ~800M years old." },
  { id: "kepler", name: "Kepler", lat: 8.1, lon: -38.0, kind: "crater", sizeKm: 32, blurb: "Bright ray system over Oceanus Procellarum." },
  { id: "aristarchus", name: "Aristarchus", lat: 23.7, lon: -47.4, kind: "crater", sizeKm: 40, blurb: "Brightest large formation — young highland crater." },
  { id: "plato", name: "Plato", lat: 51.6, lon: -9.4, kind: "crater", sizeKm: 101, blurb: "Dark lava-flooded floor in the lunar Alps foothills." },
  { id: "clavius", name: "Clavius", lat: -58.4, lon: -14.4, kind: "crater", sizeKm: 225, blurb: "Giant walled plain with craterlets-in-crater chain." },
  { id: "apollo11", name: "Apollo 11", lat: 0.67, lon: 23.47, kind: "landing", blurb: "Mare Tranquillitatis — first footprints, 20 Jul 1969." },
  { id: "apollo12", name: "Apollo 12", lat: -3.0, lon: -23.4, kind: "landing", blurb: "Ocean of Storms — precision landing, Nov 1969." },
  { id: "mare-imbrium", name: "Mare Imbrium", lat: 32.8, lon: -15.6, kind: "maria", sizeKm: 1145, blurb: "Sea of Showers — vast basalt plain from ancient impact." },
  { id: "spa", name: "South Pole-Aitken", lat: -53.0, lon: 169.0, kind: "basin", sizeKm: 2500, blurb: "Largest known impact basin — 13 km deep, far side." },
];

export type MoonLayerMode = "full" | "albedo" | "height" | "normal" | "roughness" | "ao";

export const MOON_LAYERS: { id: MoonLayerMode; label: string; hint: string }[] = [
  { id: "full", label: "Full", hint: "Hyper-real composite" },
  { id: "albedo", label: "Albedo", hint: "Base color map" },
  { id: "height", label: "Height", hint: "Displacement field" },
  { id: "normal", label: "Normal", hint: "Surface normals" },
  { id: "roughness", label: "Rough", hint: "Roughness map" },
  { id: "ao", label: "AO", hint: "Cavity occlusion" },
];

export const MOON_LAYER_INDEX: Record<MoonLayerMode, number> = {
  full: 0,
  albedo: 1,
  height: 2,
  normal: 3,
  roughness: 4,
  ao: 5,
};

/** Convert selenographic lat/lon to Three.js SphereGeometry local position (unit sphere). */
export function moonLatLonToLocal(latDeg: number, lonDeg: number, radius = 1): [number, number, number] {
  const u = (lonDeg + 180) / 360;
  const v = (90 - latDeg) / 180;
  const phi = u * Math.PI * 2;
  const theta = v * Math.PI;
  const x = -radius * Math.cos(phi) * Math.sin(theta);
  const y = radius * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return [x, y, z];
}
