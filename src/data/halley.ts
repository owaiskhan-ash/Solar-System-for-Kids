import { Vector3 } from "three";
import { BODY_BY_ID } from "@/data/bodies";
import {
  AU_KM,
  helioDistanceAu,
  helioPosition,
  kmToTrueUnits,
  type HelioOrbit,
} from "@/lib/orbit";

/**
 * 1P/Halley osculating heliocentric ecliptic elements (JPL#75, DE441, IAU76/J2000).
 *
 * Three osculating epoch sets are blended by epoch window so Jupiter/Saturn
 * perturbations are honored across the 1986 apparition, the 2023 aphelion /
 * present day, and the 2061 apparition (avoiding the ~2 AU 2-body drift that
 * occurs over 60 years from a single J2000 fit).
 *
 * `orbit.ts` conventions:
 *   peri = Ω + ω
 *   L0   = M_J2000 + Ω + ω
 */

/** 1986-Feb-09.0 TDB osculating elements (exact perihelion 1986-02-09 11:13 UTC). */
export const HALLEY_ORBIT_1986: HelioOrbit = {
  kind: "helio",
  a: 17.94283564,
  e: 0.96727923,
  i: 162.242224,
  node: 58.859936,
  peri: 170.725484, // 58.859936 + 111.865548
  L0: 236.52469894,
  period: 27760.99611,
};

/** J2000.0 (2000-Jan-01 12:00 TDB) osculating elements. */
export const HALLEY_ORBIT_J2000: HelioOrbit = {
  kind: "helio",
  a: 17.9215074123436,
  e: 0.967270202449048,
  i: 162.1960426230816,
  node: 59.5078653556394,
  peri: 171.9574873842074, // 59.5078653556394 + 112.449622028568
  L0: 237.80638795677925, // 65.84890057257185 + peri
  period: 27711.51256,
};

/** 2061-Jul-28.0 TDB osculating elements (exact perihelion 2061-07-28 17:20 UTC). */
export const HALLEY_ORBIT_2061: HelioOrbit = {
  kind: "helio",
  a: 17.73562563,
  e: 0.96657677,
  i: 161.965121,
  node: 59.392316,
  peri: 171.44442, // 59.392316 + 112.052104
  L0: -125.3178882,
  period: 27281.49693,
};

/** Days since J2000 for key Halley apparitions (UTC). */
export const HALLEY_DATES = {
  peri1986: -5074.032639, // 1986-02-09 11:13 UTC (r = 0.5871 AU)
  close1986: -5013.59375, // 1986-04-10 21:45 UTC (Δ = 0.4172 AU, dawn sky)
  aph2023: 8742.540972, // 2023-12-09 00:59 UTC (r = 35.14 AU)
  peri2061: 22489.222222, // 2061-07-28 17:20 UTC (r = 0.5928 AU)
  close2061: 22489.96875, // 2061-07-29 11:15 UTC (Δ = 0.4774 AU, dusk sky)
} as const;

export const HALLEY_PRESETS = [
  { id: "1986", label: "1986 Apparition", shortLabel: "1986", days: HALLEY_DATES.close1986, detail: "Apr 10, 1986 · Δ 0.42 AU" },
  { id: "1986-peri", label: "1986 Perihelion", shortLabel: "1986 Peri", days: HALLEY_DATES.peri1986, detail: "Feb 9, 1986 · r 0.59 AU" },
  { id: "2061", label: "2061 Return", shortLabel: "2061", days: HALLEY_DATES.close2061, detail: "Jul 29, 2061 · Δ 0.48 AU" },
  { id: "2061-peri", label: "2061 Perihelion", shortLabel: "2061 Peri", days: HALLEY_DATES.peri2061, detail: "Jul 28, 2061 · r 0.59 AU" },
] as const;

/** Real nucleus dimensions (Giotto mission, km). */
export const HALLEY_NUCLEUS_KM = {
  length: 14.42,
  width: 7.4,
  height: 7.4,
  meanRadius: 5.5,
  albedo: 0.04,
} as const;

export const HALLEY_ID = "halley";
export const HALLEY_COLOR = "#78c8ff";

/** Pick the closest osculating JPL#75 element set for a given simulation day. */
export function getHalleyOrbit(days: number): HelioOrbit {
  // 1993-01-01 ~ -2557 d; 2040-01-01 ~ +14610 d
  if (days < -2557) return HALLEY_ORBIT_1986;
  if (days > 14610) return HALLEY_ORBIT_2061;
  return HALLEY_ORBIT_J2000;
}

/** Exact heliocentric distance in AU for simulation time. */
export function halleyDistanceAu(days: number): number {
  return helioDistanceAu(getHalleyOrbit(days), days);
}

/** Heliocentric scene position (compressed visual or 1:1 true scale). */
export function halleyHelioPosition(days: number, out: Vector3, trueScale = false): Vector3 {
  return helioPosition(getHalleyOrbit(days), days, out, trueScale);
}

const _velA = new Vector3();
const _velB = new Vector3();
const _velAu = new Vector3();

/**
 * Finite-difference heliocentric velocity in km/s (true-scale frame).
 * Matches the right-handed ecliptic frame returned by `helioPosition`.
 */
export function halleyHelioVelocityKmS(days: number, out: Vector3): Vector3 {
  const dtDays = 0.02; // ~29 minutes
  const o = getHalleyOrbit(days);
  helioPosition(o, days - dtDays, _velA, true);
  helioPosition(o, days + dtDays, _velB, true);
  // 1 true-scale unit = 0.001 AU = AU_KM / 1000 km
  const unitsToKm = AU_KM / 1000;
  const invSec = 1 / (2 * dtDays * 86400);
  return out.copy(_velB).sub(_velA).multiplyScalar(unitsToKm * invSec);
}

/**
 * Smooth sublimation activity factor in [0, 1].
 * Water-ice outgassing turns on sharply inside ~5 AU → 2.5 AU and peaks at perihelion (0.587 AU).
 */
export function halleyActivity(rAu: number): number {
  const clampedR = Math.max(rAu, 0.587);
  // 1 - smoothstep(2.5, 5.0, rAu)
  const t = Math.min(1, Math.max(0, (clampedR - 2.5) / 2.5));
  const waterOnset = 1 - t * t * (3 - 2 * t);
  const inverseSq = Math.min(1, Math.pow(0.587 / clampedR, 2.15));
  return Math.max(0, Math.min(1, inverseSq * waterOnset));
}

/**
 * Compute physical tail lengths (in AU) as a function of heliocentric distance.
 * At perihelion (0.587 AU): ion tail ~0.67 AU (~100M km), dust tail ~0.12 AU (~18M km).
 */
export function halleyTailLengthsAu(rAu: number): { ionAu: number; dustAu: number; comaKm: number } {
  const act = halleyActivity(rAu);
  // Even far out, leave a very faint residual glow inside ~8 AU
  const farT = Math.max(0, 1 - Math.max(0, rAu - 4.5) / 4.5);
  const ionAu = 0.67 * Math.pow(act, 0.85) + 0.015 * farT;
  const dustAu = 0.13 * Math.pow(act, 0.9) + 0.006 * farT;
  const comaKm = 100_000 * Math.pow(act, 0.72) + 800 * farT;
  return { ionAu, dustAu, comaKm };
}

/**
 * Compute aberration-tilted ion-tail direction in heliocentric world space.
 * Solar wind flows radially outward at w_r ≈ 500 km/s; Halley's tangential velocity
 * causes the plasma tail to lag behind the exact anti-solar vector by
 *   ε = atan(v_t / (w_r - v_r))  (~5°–8° near perihelion).
 */
const _rHat = new Vector3();
const _vKmS = new Vector3();
export function halleyIonTailDir(days: number, cometTruePos: Vector3, out: Vector3): Vector3 {
  _rHat.copy(cometTruePos).normalize();
  halleyHelioVelocityKmS(days, _vKmS);
  const wSolarWindKmS = 500;
  // Wind velocity relative to the comet: w * rHat - v_comet
  out.copy(_rHat).multiplyScalar(wSolarWindKmS).sub(_vKmS);
  if (out.lengthSq() < 1e-6) return out.copy(_rHat);
  return out.normalize();
}

const _earthPos = new Vector3();
const _halleyPos = new Vector3();
const _sunToEarth = new Vector3();
const _earthToHalley = new Vector3();

export interface HalleyLiveStats {
  rAu: number;
  earthAu: number;
  speedKmS: number;
  activity: number;
  estMag: number;
  elongDeg: number;
  status: "Inbound" | "Outbound";
  visibility: string;
}

/** Live orbital, photometric & Earth-visibility stats for HUD readouts. */
export function getHalleyLiveStats(days: number): HalleyLiveStats {
  halleyHelioPosition(days, _halleyPos, true);
  const rAu = _halleyPos.length() / 1000;
  const earth = BODY_BY_ID.get("earth");
  if (earth && earth.orbit.kind === "helio") {
    helioPosition(earth.orbit, days, _earthPos, true);
  } else {
    _earthPos.set(1000, 0, 0);
  }
  const earthAu = _earthPos.distanceTo(_halleyPos) / 1000;

  halleyHelioVelocityKmS(days, _velAu);
  const speedKmS = _velAu.length();
  const rDot = _velAu.dot(_halleyPos.clone().normalize());
  const status = rDot < 0 ? "Inbound" : "Outbound";

  // Solar elongation (angle Sun–Earth–Comet)
  _sunToEarth.copy(_earthPos).negate().normalize();
  _earthToHalley.copy(_halleyPos).sub(_earthPos).normalize();
  const elongDeg = (Math.acos(Math.max(-1, Math.min(1, _sunToEarth.dot(_earthToHalley)))) * 180) / Math.PI;

  const activity = halleyActivity(rAu);

  // Standard cometary visual magnitude law: m = H + 5*log10(Δ) + 2.5*n*log10(r)
  // Calibrated to Halley's observed 1986 peak (+2.2 on Apr 10) & 2061 projection (−0.3 on Jul 29)
  const estMag = 3.1 + 5 * Math.log10(Math.max(earthAu, 0.05)) + 2.5 * 3.2 * Math.log10(Math.max(rAu, 0.4));

  let visibility: string;
  if (rAu > 5.0) visibility = "Deep space (dormant)";
  else if (estMag <= 1.5 && elongDeg >= 18) visibility = "Brilliant naked-eye";
  else if (estMag <= 3.5 && elongDeg >= 20) visibility = "Naked-eye comet";
  else if (estMag <= 6.0 && elongDeg >= 15) visibility = "Binoculars / dark sky";
  else if (elongDeg < 15) visibility = "Lost in solar glare";
  else visibility = "Telescope target";

  return { rAu, earthAu, speedKmS, activity, estMag, elongDeg, status, visibility };
}

/** Visual nucleus base radius in scene units (inspectable in orbit view, linear km in true scale). */
export function halleyNucleusRadius(trueScale: boolean, planetScale: number): number {
  if (trueScale) return kmToTrueUnits(HALLEY_NUCLEUS_KM.meanRadius);
  return 0.42 * planetScale;
}

export const HALLEY_INFO = {
  title: "1P/Halley",
  subtitle: "Short-period comet · JPL#75",
  tagline: "The most famous periodic comet in human history — visiting the inner Solar System every 75–76 years.",
  intro:
    "Nucleus imaged by ESA's Giotto probe (1986): a dark, potato-shaped icy world with albedo ~0.04 (darker than coal). Inside ~5 AU, solar heating vaporizes water ice, erupting sunward geyser jets into a glowing 100,000 km coma and two distinct tails.",
  specs: [
    { label: "Dimensions", value: "14.4 × 7.4 × 7.4 km" },
    { label: "Orbital period", value: "75.9 years (retrograde)" },
    { label: "Inclination", value: "162.2° to ecliptic" },
    { label: "Perihelion / Aphelion", value: "0.587 AU / 35.14 AU" },
    { label: "Eccentricity", value: "0.9673" },
    { label: "Rotation", value: "2.2 d tumble (7.4 d prec.)" },
    { label: "Albedo", value: "0.03–0.04 (carbonaceous)" },
    { label: "Next return", value: "Jul 28, 2061" },
  ],
  timeline: [
    { date: "240 BCE", text: "Earliest confirmed historical record by Chinese astronomers." },
    { date: "1705", text: "Edmond Halley proves 1531, 1607 & 1682 comets are one returning body." },
    { date: "1986 Feb–Apr", text: "Giotto flyby at 596 km; closest Earth approach Apr 10 (0.417 AU)." },
    { date: "2023 Dec 9", text: "Passed aphelion at 35.14 AU — now inbound toward the Sun." },
    { date: "2061 Jul 28–29", text: "Next perihelion (0.593 AU) and Earth approach (0.477 AU, est. mag −0.3)." },
  ],
} as const;
