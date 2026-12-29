/**
 * SUN 4K HYPER-REAL DATA & SOLAR SCIENCE PARAMETERS
 * -------------------------------------------------
 * - Differential rotation (Snodgrass & Ulrich 1990):
 *     ω(φ) = 14.713 - 2.396 sin²φ - 1.787 sin⁴φ deg/day
 *     (equator ~24.5d sidereal, poles ~34.4d sidereal)
 * - Active sunspot regions positioned in realistic Butterfly-diagram latitudes (±10°–26°).
 * - Multi-spectral NASA SDO observation bands:
 *     0: Visible Photosphere (HMI 6173 Å / True Eye)
 *     1: Chromosphere (AIA 304 Å · He II · 50,000 K)
 *     2: Quiet Corona (AIA 171 Å · Fe IX · 600,000 K)
 *     3: Active Corona (AIA 193 Å · Fe XII · 1,200,000 K)
 *     4: Magnetogram (HMI Line-of-Sight B_los)
 */

export type SunSpectralBand = "photosphere" | "chromosphere" | "corona171" | "corona193" | "magnetogram";

export const SUN_BANDS: { id: SunSpectralBand; label: string; wavelength: string; hint: string }[] = [
  { id: "photosphere", label: "Visible", wavelength: "6173 Å", hint: "True-color boiling photosphere, granulation & sunspots" },
  { id: "chromosphere", label: "304 Å", wavelength: "He II", hint: "50,000 K chromosphere network, spicules & prominences" },
  { id: "corona171", label: "171 Å", wavelength: "Fe IX", hint: "600,000 K golden coronal loops & magnetic arches" },
  { id: "corona193", label: "193 Å", wavelength: "Fe XII", hint: "1.2M K active corona & dark coronal holes" },
  { id: "magnetogram", label: "Mag", wavelength: "HMI B", hint: "Bipolar magnetic polarity map (black/white fields)" },
];

export const SUN_BAND_INDEX: Record<SunSpectralBand, number> = {
  photosphere: 0,
  chromosphere: 1,
  corona171: 2,
  corona193: 3,
  magnetogram: 4,
};

export interface SunRegion {
  id: string;
  name: string;
  lat: number; // heliographic deg, +N
  lon: number; // heliographic deg, -180..180
  kind: "sunspot" | "prominence" | "granules" | "corona" | "pole";
  sizeKm?: number;
  blurb: string;
  /** Preferred orbital fly-to distance in solar radii */
  zoomR?: number;
}

/** Active regions synced directly with shader sunspot centers & 3D prominence arches. */
export const SUN_REGIONS: SunRegion[] = [
  {
    id: "ar3664",
    name: "AR 3664 Sunspot",
    lat: -18.0,
    lon: 28.0,
    kind: "sunspot",
    sizeKm: 200000,
    blurb: "Monster bipolar sunspot complex — dark 3,800 K umbra & filamentary penumbra spanning 15 Earths.",
    zoomR: 1.75,
  },
  {
    id: "ar3697",
    name: "AR 3697 Active Belt",
    lat: 16.5,
    lon: -62.0,
    kind: "sunspot",
    sizeKm: 130000,
    blurb: "Northern active-belt sunspot pair surrounded by bright magnetic faculae and hot plage.",
    zoomR: 1.85,
  },
  {
    id: "prominence-east",
    name: "Solar Prominence Arch",
    lat: 19.0,
    lon: 112.0,
    kind: "prominence",
    sizeKm: 160000,
    blurb: "3D magnetic plasma loop arching 110,000 km above the chromosphere along twisted field lines.",
    zoomR: 2.15,
  },
  {
    id: "supergranules",
    name: "Convection Granules",
    lat: 4.0,
    lon: -145.0,
    kind: "granules",
    sizeKm: 30000,
    blurb: "Boiling 1,000 km plasma convection cells rising inside 30,000 km supergranulation lanes.",
    zoomR: 1.55,
  },
  {
    id: "north-pole",
    name: "North Polar Plumes",
    lat: 74.0,
    lon: 15.0,
    kind: "pole",
    sizeKm: 350000,
    blurb: "Open magnetic field lines channeling fast solar wind (~750 km/s) and polar coronal plumes.",
    zoomR: 2.45,
  },
  {
    id: "limb-spicules",
    name: "Chromosphere Limb",
    lat: -12.0,
    lon: -118.0,
    kind: "corona",
    sizeKm: 12000,
    blurb: "Grazing limb view showing Eddington spectral limb darkening, faculae brightening & plasma spicules.",
    zoomR: 2.1,
  },
];

export interface SunProminenceSpec {
  id: string;
  lat1: number;
  lon1: number;
  lat2: number;
  lon2: number;
  apexHeight: number; // in solar radii above 1.0
  tubeRadius: number; // in solar radii
  twist: number;
  phase: number;
}

/** True 3D magnetic prominence & coronal loop arches anchored to active regions. */
export const SUN_PROMINENCES: SunProminenceSpec[] = [
  // Giant eastern prominence arch (featured landmark)
  { id: "prom-east-main", lat1: 14.0, lon1: 103.0, lat2: 24.5, lon2: 121.0, apexHeight: 0.165, tubeRadius: 0.015, twist: 0.18, phase: 0.0 },
  { id: "prom-east-sub", lat1: 16.0, lon1: 106.0, lat2: 22.0, lon2: 118.0, apexHeight: 0.11, tubeRadius: 0.009, twist: -0.12, phase: 1.7 },
  // AR 3664 active loops
  { id: "prom-ar3664-a", lat1: -21.5, lon1: 21.0, lat2: -14.5, lon2: 35.0, apexHeight: 0.105, tubeRadius: 0.011, twist: 0.22, phase: 2.4 },
  { id: "prom-ar3664-b", lat1: -19.5, lon1: 24.5, lat2: -16.0, lon2: 32.0, apexHeight: 0.068, tubeRadius: 0.007, twist: -0.15, phase: 4.1 },
  // AR 3697 northern loop
  { id: "prom-ar3697", lat1: 13.0, lon1: -69.0, lat2: 20.0, lon2: -54.0, apexHeight: 0.12, tubeRadius: 0.011, twist: 0.14, phase: 0.9 },
  // Western limb dramatic eruptive loop
  { id: "prom-west", lat1: -15.5, lon1: -124.0, lat2: -6.0, lon2: -109.0, apexHeight: 0.145, tubeRadius: 0.013, twist: -0.2, phase: 3.3 },
  // High-latitude filament arch
  { id: "prom-south", lat1: -34.0, lon1: 154.0, lat2: -24.0, lon2: 171.0, apexHeight: 0.095, tubeRadius: 0.009, twist: 0.16, phase: 5.0 },
];

/** Convert heliographic lat/lon to Three.js SphereGeometry local unit-sphere position. */
export function sunLatLonToLocal(latDeg: number, lonDeg: number, radius = 1): [number, number, number] {
  const u = (lonDeg + 180) / 360;
  const v = (90 - latDeg) / 180;
  const phi = u * Math.PI * 2;
  const theta = v * Math.PI;
  const x = -radius * Math.cos(phi) * Math.sin(theta);
  const y = radius * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return [x, y, z];
}
