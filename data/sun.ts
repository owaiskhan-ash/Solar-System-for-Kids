/** Solar rendering provenance and physically measured photosphere constants. */
export const SOLAR_TEXTURE_CREDIT =
  "NASA/GSFC SVS · SOHO/MDI white-light continuum synoptic map (NASA & ESA), ID 3505";

/** HMI 6173 Å quadratic limb-darkening law: I(μ)=1−u−v+uμ+vμ² (Allen 1976). */
export const SOLAR_LIMB_DARKENING = { u: 0.836, v: -0.204 } as const;

/** Snodgrass & Ulrich (1990): ω(φ)=A+B sin²φ+C sin⁴φ, degrees/day. */
export const SOLAR_DIFFERENTIAL_ROTATION = { a: 14.713, b: -2.396, c: -1.787 } as const;

export interface SolarProminence {
  id: string;
  lat1: number;
  lon1: number;
  lat2: number;
  lon2: number;
  height: number;
  radius: number;
  phase: number;
}

/** Small, realistic limb/active-region plasma loops (radii are in solar radii). */
export const SOLAR_PROMINENCES: SolarProminence[] = [
  { id: "ar-east", lat1: 10, lon1: 104, lat2: 21, lon2: 119, height: 0.105, radius: 0.0048, phase: 0.4 },
  { id: "ar-west", lat1: -18, lon1: -125, lat2: -7, lon2: -108, height: 0.09, radius: 0.0042, phase: 2.1 },
  { id: "ar-north", lat1: 13, lon1: -69, lat2: 20, lon2: -55, height: 0.075, radius: 0.0038, phase: 4.2 },
  { id: "ar-south", lat1: -22, lon1: 22, lat2: -14, lon2: 36, height: 0.065, radius: 0.0035, phase: 5.4 },
];

export function solarLatLonToLocal(latDeg: number, lonDeg: number, radius = 1): [number, number, number] {
  const phi = ((lonDeg + 180) / 360) * Math.PI * 2;
  const theta = ((90 - latDeg) / 180) * Math.PI;
  return [
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta),
  ];
}
