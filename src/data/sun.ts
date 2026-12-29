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
  { id: "photosphere", label: "Visible", wavelength: "6173 Å", hint: "Illustrative boiling photosphere, granulation & sunspots" },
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

// NOAA SWPC solar_regions.json, 2026-12-29. West-positive central meridian distance.
// Region number, latitude, CMD, area in millionths of a hemisphere, spot count.
export const regions = [[4600, 6, -30, 90, 1], [4597, -10, 4, 70, 6], [4601, 6, -43, 40, 1], [4599, -5, -10, 10, 1], [4598, 17, 23, 10, 1], [4602, 19, -49, 10, 2]];

// GOES-18 XRS long channel (0.1–0.8 nm), µW/m² at one-minute cadence,
// 05:07–05:27 UTC. SWPC json/goes/primary/xrays-1-day.json.
// Full-disk flux gives no location. Crossfade back to baseline between replays.
const flux = [0.439,0.444,0.457,0.47,0.482,0.499,0.542,0.749,1.293,1.941,2.598,2.934,3.038,3.058,2.979,2.81,2.579,2.354,2.146,1.936,1.752,0.439];
export function flareLevel(seconds: number) {
  const t = seconds % 24;
  const f = Math.min(t,20) + Math.max(0,t-20)/4;
  const i = Math.floor(f);
  return (flux[i] + (flux[i+1]-flux[i])*(f-i) - flux[0]) / (3.058-flux[0]);
}

export const SUN_REGIONS: SunRegion[] = [
  ...regions.map(([id,lat,lon,area,count]): SunRegion => ({
    id: 'ar'+id, name: 'AR '+id+' · '+count+(count===1?' spot':' spots'),
    lat,lon,kind:'sunspot',zoomR:1.65,
    blurb: 'NOAA group area '+area+' millionths of a solar hemisphere. Spot shapes enlarged for visibility.',
  })),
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

/** Illustrative 3D magnetic prominence & coronal loop arches anchored to active regions. */
export const SUN_PROMINENCES: SunProminenceSpec[] = [
  // Giant eastern prominence arch (featured landmark)
  { id: "prom-east-main", lat1: 14.0, lon1: 103.0, lat2: 24.5, lon2: 121.0, apexHeight: 0.165, tubeRadius: 0.015, twist: 0.18, phase: 0.0 },
  { id: "prom-east-sub", lat1: 16.0, lon1: 106.0, lat2: 22.0, lon2: 118.0, apexHeight: 0.11, tubeRadius: 0.009, twist: -0.12, phase: 1.7 },
  ...regions.flatMap(([id,lat,lon,area],i) =>
    [1,0.78,0.56].map((scale,j) => {
      const span = (2 + Math.sqrt(area)*0.55)*scale;
      return { id:'loop-'+id+'-'+j, lat1:lat-span*0.45,lon1:lon-span,
        lat2:lat+span*0.45,lon2:lon+span,apexHeight:span*0.016,
        tubeRadius:0.0025*scale,twist:(j-1)*0.32,phase:i+j*1.8 };
    })),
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
