/**
 * High-precision orbital mechanics, attitude kinematics, eclipse shadow math
 * and live telemetry for all 15 spacecraft (11 Telescopes & ISS + 4 Deep-Space Probes):
 *
 * Telescopes & ISS:
 *   - ISS (25544), Hubble (20580), Fermi (33053): LEO · SGP4 TLEs + secular J2 continuation
 *   - Chandra (-151, 63.5 h HEO) & TESS (-95, 13.7 d lunar-resonant HEO): JPL Horizons tables
 *   - SOHO (-21): Sun–Earth L1 halo · JPL Horizons table (Sun-facing attitude)
 *   - JWST (-170) & Roman (-211): Sun–Earth L2 halo · JPL Horizons tables
 *   - Kepler (-227) & Spitzer (-79): Earth-trailing heliocentric · JPL Horizons tables
 *   - WMAP: Heliocentric graveyard (~1.07 AU, 404.29 d Keplerian period)
 *
 * Deep-Space Probes:
 *   - Voyager 1: Interstellar escape (~172.8 AU, 16.88 km/s) · JPL Horizons 2026-12-27 state vector
 *   - New Horizons: Outbound Kuiper Belt (~66.4 AU, 13.53 km/s) · JPL Horizons 2026-12-27 state vector
 *   - Juno: Polar Jupiter orbit (a = 2,946,315 km, T = 32.68 d) · JPL Horizons 2026-12-27 state vector
 *   - Cassini–Huygens: Historic Saturn mission orbit (a = 450,000 km, T = 3.56 d exact Keplerian)
 */

import * as THREE from "three";
import { propagate, twoline2satrec, type EciVec3 } from "satellite.js";
import { BODY_BY_ID } from "@/data/bodies";
import type { ProbeId } from "@/data/probes";
import { J2000_MS } from "@/lib/clock";
import { ephemTable, TLE_DATA } from "@/lib/ephemerisTables";
import {
  AU_KM,
  auToUnits,
  bodyRadiusUnits,
  helioPath,
  helioPosition,
  kmToTrueUnits,
  type HelioOrbit,
} from "@/lib/orbit";

const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;
const OBLIQUITY_RAD = 23.4392911 * DEG;
const COS_EPS = Math.cos(OBLIQUITY_RAD);
const SIN_EPS = Math.sin(OBLIQUITY_RAD);
const EARTH_RADIUS_KM = 6371.0;
const EARTH_EQUATOR_KM = 6378.137;
const EARTH_MU_KM3_S2 = 398600.4418;
const EARTH_J2 = 1.08262668e-3;
const LIGHT_SPEED_KM_S = 299792.458;

/** Reference epoch 2026-12-27 00:00 TDB in days since J2000.0 (JPL Horizons state vectors). */
const EPOCH_DAYS = 9856.5;

const VOYAGER_POS_AU = new THREE.Vector3(-32.2770826, 99.4887468, 137.5060887);
const VOYAGER_VEL_AU_DAY = new THREE.Vector3(-0.00182148, 0.00561442, 0.00775984);

const NH_POS_AU = new THREE.Vector3(21.10856, 2.3170474, 62.9043532);
const NH_VEL_AU_DAY = new THREE.Vector3(0.00248426, 0.00027269, 0.00740319);

// Juno relative to Jupiter (2026-12-27 JPL Horizons state vectors -> exact Keplerian period 32.68 d)
const JUNO_H_AXIS = new THREE.Vector3(-0.900297, -0.178319, 0.397073).normalize();
const JUNO_R_VEC_KM = new THREE.Vector3(1.1680321e6, -5.2310036e6, 2.9915443e5);
const JUNO_A_KM = 2_946_315;
const JUNO_PERIOD_DAYS = 32.68;
const JUNO_U0 = JUNO_R_VEC_KM.clone().normalize();
const JUNO_V0 = new THREE.Vector3().crossVectors(JUNO_H_AXIS, JUNO_U0).normalize();

// Cassini representative historic Saturn equatorial orbit: a = 450,000 km -> exact Kepler T = 3.56 days
const CASSINI_A_KM = 450_000;
const CASSINI_PERIOD_DAYS = 3.56;
const SATURN_TILT_RAD = 26.73 * DEG;

// Galileo representative historic Jupiter equatorial tour orbit: a = 1,400,000 km -> exact Kepler T = 10.67 days
const GALILEO_A_KM = 1_400_000;
const GALILEO_PERIOD_DAYS = 10.67;
const JUPITER_TILT_RAD = 3.13 * DEG;

/* ------------------------------------------------------------------ */
/*  Per-spacecraft orbit configuration                                 */
/* ------------------------------------------------------------------ */

export type OrbitKind = "leo" | "heo" | "l1" | "l2" | "helio" | "planetOrbit" | "escape";

export interface SpacecraftConfig {
  id: ProbeId;
  kind: OrbitKind;
  nearBody: "earth" | "jupiter" | "saturn" | null;
  tle?: "iss" | "hubble" | "fermi";
  ephem?: "jwst" | "kepler" | "spitzer" | "roman" | "tess" | "chandra" | "soho";
  /** True orbital period (days) used for HEO / L1 / L2 orbit-ring sampling. */
  ringPeriodDays?: number;
  /** Analytic heliocentric Keplerian orbit (strictly obeying Kepler's 3rd Law). */
  fallbackHelio?: HelioOrbit;
  /** Base radius in compressed Sightseeing mode at planetScale = 1. */
  baseR: number;
  /** Miniature proportional marker radius in True to scale mode (1000 units = 1 AU). */
  trueR: number;
  /** Visual orbit multiplier of Earth's rendered radius for circular LEO craft. */
  leoMult?: number;
}

export const SPACECRAFT_CFG: Record<ProbeId, SpacecraftConfig> = {
  // Telescopes & ISS (11)
  iss: { id: "iss", kind: "leo", nearBody: "earth", tle: "iss", baseR: 0.088, trueR: 0.00056, leoMult: 1.19 },
  hubble: { id: "hubble", kind: "leo", nearBody: "earth", tle: "hubble", baseR: 0.052, trueR: 0.00032, leoMult: 1.36 },
  fermi: { id: "fermi", kind: "leo", nearBody: "earth", tle: "fermi", baseR: 0.055, trueR: 0.00009, leoMult: 1.44 },
  chandra: { id: "chandra", kind: "heo", nearBody: "earth", ephem: "chandra", ringPeriodDays: 2.646, baseR: 0.062, trueR: 0.00012 },
  tess: { id: "tess", kind: "heo", nearBody: "earth", ephem: "tess", ringPeriodDays: 13.7, baseR: 0.036, trueR: 0.00004 },
  soho: { id: "soho", kind: "l1", nearBody: "earth", ephem: "soho", ringPeriodDays: 180, baseR: 0.09, trueR: 0.0018 },
  jwst: { id: "jwst", kind: "l2", nearBody: "earth", ephem: "jwst", ringPeriodDays: 168, baseR: 0.25, trueR: 0.0046 },
  roman: { id: "roman", kind: "l2", nearBody: "earth", ephem: "roman", ringPeriodDays: 168, baseR: 0.14, trueR: 0.0024 },
  kepler: {
    id: "kepler",
    kind: "helio",
    nearBody: null,
    ephem: "kepler",
    baseR: 0.42,
    trueR: 0.0075,
    fallbackHelio: { kind: "helio", a: 1.0133, e: 0.036116, i: 0.4474, node: 100.1, peri: 34.14, L0: 147.85, period: 372.57 },
  },
  spitzer: {
    id: "spitzer",
    kind: "helio",
    nearBody: null,
    ephem: "spitzer",
    baseR: 0.36,
    trueR: 0.006,
    // Exact vis-viva from Horizons (-79): a = 1.0142 AU -> P = 365.25636 * 1.0142^1.5 = 373.07 d
    fallbackHelio: { kind: "helio", a: 1.0142, e: 0.011, i: 1.13, node: 80.2, peri: 235.0, L0: 210.0, period: 373.07 },
  },
  wmap: {
    id: "wmap",
    kind: "helio",
    nearBody: null,
    baseR: 0.38,
    trueR: 0.0062,
    // Exact Kepler's 3rd Law: a = 1.07 AU -> P = 365.25636 * 1.07^1.5 = 404.29 d
    fallbackHelio: { kind: "helio", a: 1.07, e: 0.06, i: 0.5, node: 100.0, peri: 200.0, L0: 250.0, period: 404.29 },
  },

  // Historic Deep-Space Probes (6)
  voyager: { id: "voyager", kind: "escape", nearBody: null, baseR: 1.15, trueR: 0.021 },
  cassini: { id: "cassini", kind: "planetOrbit", nearBody: "saturn", ringPeriodDays: CASSINI_PERIOD_DAYS, baseR: 1.25, trueR: 0.022 },
  juno: { id: "juno", kind: "planetOrbit", nearBody: "jupiter", ringPeriodDays: JUNO_PERIOD_DAYS, baseR: 1.48, trueR: 0.028 },
  newhorizons: { id: "newhorizons", kind: "escape", nearBody: null, baseR: 0.72, trueR: 0.011 },
  parker: {
    id: "parker",
    kind: "helio",
    nearBody: null,
    baseR: 0.65,
    trueR: 0.012,
    // Post-7th Venus flyby (q = 0.0459 AU, Q = 0.727 AU -> a = 0.3865 AU, e = 0.8812, P = 87.77 d)
    fallbackHelio: { kind: "helio", a: 0.3865, e: 0.8812, i: 3.4, node: 40.0, peri: 155.0, L0: 20.0, period: 87.77 },
  },
  galileo: {
    id: "galileo",
    kind: "planetOrbit",
    nearBody: "jupiter",
    ringPeriodDays: GALILEO_PERIOD_DAYS,
    baseR: 1.32,
    trueR: 0.024,
  },
};

/* ------------------------------------------------------------------ */
/*  SGP4 LEO propagation + secular J2 fallback                         */
/* ------------------------------------------------------------------ */

const SATRECS = {
  iss: twoline2satrec(TLE_DATA.iss[0], TLE_DATA.iss[1]),
  hubble: twoline2satrec(TLE_DATA.hubble[0], TLE_DATA.hubble[1]),
  fermi: twoline2satrec(TLE_DATA.fermi[0], TLE_DATA.fermi[1]),
};

interface LeoFallback {
  epochDays: number;
  aKm: number;
  e: number;
  incRad: number;
  raan0Rad: number;
  argp0Rad: number;
  m0Rad: number;
  meanMotionRadDay: number;
  raanDotRadDay: number;
  argpDotRadDay: number;
}

function buildLeoFallback(l1: string, l2: string): LeoFallback {
  const yr = parseInt(l1.slice(18, 20), 10);
  const year = yr < 57 ? 2000 + yr : 1900 + yr;
  const doy = parseFloat(l1.slice(20, 32));
  const epochDays = (Date.UTC(year, 0, 1) + (doy - 1) * 86400000 - J2000_MS) / 86400000;
  const incRad = parseFloat(l2.slice(8, 16)) * DEG;
  const raan0Rad = parseFloat(l2.slice(17, 25)) * DEG;
  const e = parseFloat("0." + l2.slice(26, 33).trim());
  const argp0Rad = parseFloat(l2.slice(34, 42)) * DEG;
  const m0Rad = parseFloat(l2.slice(43, 51)) * DEG;
  const revPerDay = parseFloat(l2.slice(52, 63));
  const n = (revPerDay * TWO_PI) / 86400;
  const aKm = Math.cbrt(EARTH_MU_KM3_S2 / (n * n));
  const p = aKm * (1 - e * e);
  const j2 = 1.5 * EARTH_J2 * Math.pow(EARTH_EQUATOR_KM / p, 2) * (revPerDay * TWO_PI);
  const c = Math.cos(incRad);
  return {
    epochDays,
    aKm,
    e,
    incRad,
    raan0Rad,
    argp0Rad,
    m0Rad,
    meanMotionRadDay: revPerDay * TWO_PI,
    raanDotRadDay: -j2 * c,
    argpDotRadDay: 0.5 * j2 * (5 * c * c - 1),
  };
}

const FALLBACKS = {
  iss: buildLeoFallback(TLE_DATA.iss[0], TLE_DATA.iss[1]),
  hubble: buildLeoFallback(TLE_DATA.hubble[0], TLE_DATA.hubble[1]),
  fermi: buildLeoFallback(TLE_DATA.fermi[0], TLE_DATA.fermi[1]),
};

function eciToScene(eci: EciVec3<number>, out: THREE.Vector3): THREE.Vector3 {
  return out.set(eci.x, -eci.y * SIN_EPS + eci.z * COS_EPS, -(eci.y * COS_EPS + eci.z * SIN_EPS));
}

export function leoGeocentricStateKm(
  tleKey: "iss" | "hubble" | "fermi",
  days: number,
  outPosKm: THREE.Vector3,
  outVelKmS?: THREE.Vector3,
): THREE.Vector3 {
  const fb = FALLBACKS[tleKey];
  const dtDays = days - fb.epochDays;
  if (Math.abs(dtDays) <= 60) {
    const pv = propagate(SATRECS[tleKey], new Date(J2000_MS + days * 86400000));
    if (pv && pv.position && typeof pv.position !== "boolean") {
      eciToScene(pv.position, outPosKm);
      if (outVelKmS && pv.velocity && typeof pv.velocity !== "boolean") eciToScene(pv.velocity, outVelKmS);
      else if (outVelKmS) outVelKmS.set(0, 0, 7.6);
      return outPosKm;
    }
  }
  const raan = fb.raan0Rad + fb.raanDotRadDay * dtDays;
  const argp = fb.argp0Rad + fb.argpDotRadDay * dtDays;
  let M = (fb.m0Rad + fb.meanMotionRadDay * dtDays) % TWO_PI;
  if (M < 0) M += TWO_PI;
  let E = M + fb.e * Math.sin(M);
  for (let k = 0; k < 5; k++) E -= (E - fb.e * Math.sin(E) - M) / (1 - fb.e * Math.cos(E));
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sq = Math.sqrt(1 - fb.e * fb.e);
  const rKm = fb.aKm * (1 - fb.e * cosE);
  const xO = fb.aKm * (cosE - fb.e);
  const yO = fb.aKm * sq * sinE;
  const cO = Math.cos(raan);
  const sO = Math.sin(raan);
  const cW = Math.cos(argp);
  const sW = Math.sin(argp);
  const cI = Math.cos(fb.incRad);
  const sI = Math.sin(fb.incRad);
  const px = cO * cW - sO * sW * cI;
  const py = sO * cW + cO * sW * cI;
  const pz = sW * sI;
  const qx = -cO * sW - sO * cW * cI;
  const qy = -sO * sW + cO * cW * cI;
  const qz = cW * sI;
  eciToScene({ x: px * xO + qx * yO, y: py * xO + qy * yO, z: pz * xO + qz * yO }, outPosKm);
  if (outVelKmS) {
    const vf = Math.sqrt(EARTH_MU_KM3_S2 * fb.aKm) / rKm;
    const vx = -vf * sinE;
    const vy = vf * sq * cosE;
    eciToScene({ x: px * vx + qx * vy, y: py * vx + qy * vy, z: pz * vx + qz * vy }, outVelKmS);
  }
  return outPosKm;
}

/* ------------------------------------------------------------------ */
/*  Horizons Hermite table evaluator (clamped / periodic continuation) */
/* ------------------------------------------------------------------ */

function evalTable(
  tbl: Float32Array,
  days: number,
  outPosKm: THREE.Vector3,
  outVelKmS?: THREE.Vector3,
  periodicDays?: number,
): void {
  const n = Math.floor(tbl.length / 7);
  const t0 = tbl[0];
  const t1 = tbl[(n - 1) * 7];
  let qDays = days;
  // For short HEO/L1/L2 Horizons tables, wrap cleanly by an integer number of orbital periods
  // if the user scrubs the simulation clock years away, so orbits stay closed instead of flying off to infinity.
  if ((qDays < t0 || qDays > t1) && periodicDays && t1 - t0 >= periodicDays * 0.9) {
    // Wrap strictly into one continuous period inside [t0, t0 + periodicDays] (never modulo-jump by span)
    const maxP = Math.min(t1 - t0, periodicDays);
    const wrapped = ((((qDays - t0) % maxP) + maxP) % maxP);
    qDays = t0 + wrapped;
  } else if (qDays < t0 || qDays > t1) {
    const o = qDays < t0 ? 0 : (n - 1) * 7;
    const dt = qDays - tbl[o];
    outPosKm.set(tbl[o + 1] + tbl[o + 4] * dt, tbl[o + 2] + tbl[o + 5] * dt, tbl[o + 3] + tbl[o + 6] * dt);
    if (outVelKmS) outVelKmS.set(tbl[o + 4] / 86400, tbl[o + 5] / 86400, tbl[o + 6] / 86400);
    return;
  }

  let lo = 0;
  let hi = n - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (qDays < tbl[mid * 7]) hi = mid - 1;
    else if (qDays > tbl[(mid + 1) * 7]) lo = mid + 1;
    else {
      lo = mid;
      break;
    }
  }
  const idx = Math.min(Math.max(lo, 0), n - 2);
  const a = idx * 7;
  const b = (idx + 1) * 7;
  const dt = Math.max(tbl[b] - tbl[a], 1e-6);
  const u = THREE.MathUtils.clamp((qDays - tbl[a]) / dt, 0, 1);
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  outPosKm.set(
    h00 * tbl[a + 1] + h10 * dt * tbl[a + 4] + h01 * tbl[b + 1] + h11 * dt * tbl[b + 4],
    h00 * tbl[a + 2] + h10 * dt * tbl[a + 5] + h01 * tbl[b + 2] + h11 * dt * tbl[b + 5],
    h00 * tbl[a + 3] + h10 * dt * tbl[a + 6] + h01 * tbl[b + 3] + h11 * dt * tbl[b + 6],
  );
  if (outVelKmS) {
    const inv = 1 / 86400;
    outVelKmS.set(
      (((6 * u2 - 6 * u) / dt) * tbl[a + 1] + (3 * u2 - 4 * u + 1) * tbl[a + 4] + ((-6 * u2 + 6 * u) / dt) * tbl[b + 1] + (3 * u2 - 2 * u) * tbl[b + 4]) * inv,
      (((6 * u2 - 6 * u) / dt) * tbl[a + 2] + (3 * u2 - 4 * u + 1) * tbl[a + 5] + ((-6 * u2 + 6 * u) / dt) * tbl[b + 2] + (3 * u2 - 2 * u) * tbl[b + 5]) * inv,
      (((6 * u2 - 6 * u) / dt) * tbl[a + 3] + (3 * u2 - 4 * u + 1) * tbl[a + 6] + ((-6 * u2 + 6 * u) / dt) * tbl[b + 3] + (3 * u2 - 2 * u) * tbl[b + 6]) * inv,
    );
  }
}

/** Shared radial compression for HEO orbits (Chandra & TESS) so the spacecraft ALWAYS lies on its orbit curve. */
function heoCompressedUnits(rKm: number, earthVisualR: number): number {
  // Smooth power-law mapping from perigee (~16,000 km -> 1.65 R_Earth) to TESS apogee (~380,000 km -> 4.0 R_Earth)
  const norm = Math.max(rKm / 10_000, 1.0);
  return earthVisualR * (1.28 + 0.72 * Math.pow(norm, 0.36));
}

/** Shared radial compression for L1/L2 halo orbits (SOHO, JWST, Roman). */
function lagrangeCompressedUnits(rKm: number, earthVisualR: number): number {
  return (earthVisualR * 6.4 + 2.8) * (rKm / 1_550_000);
}

/** Exact Keplerian heliocentric position (km) & centered finite-difference velocity (km/s). */
function evalFallbackHelioKm(orbit: HelioOrbit, days: number, outPosKm: THREE.Vector3, outVelKmS?: THREE.Vector3): void {
  const scale = AU_KM / 1000;
  helioPosition(orbit, days, outPosKm, true).multiplyScalar(scale);
  if (outVelKmS) {
    const dt = 0.02;
    const pPlus = helioPosition(orbit, days + dt, new THREE.Vector3(), true).multiplyScalar(scale);
    const pMinus = helioPosition(orbit, days - dt, new THREE.Vector3(), true).multiplyScalar(scale);
    outVelKmS.copy(pPlus).sub(pMinus).multiplyScalar(1 / (2 * dt * 86400));
  }
}

function escapePositionAu(pos0: THREE.Vector3, vel: THREE.Vector3, days: number, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(vel).multiplyScalar(days - EPOCH_DAYS).add(pos0);
}

/* ------------------------------------------------------------------ */
/*  Unified scene positions & radii                                    */
/* ------------------------------------------------------------------ */

export function probeRadiusUnits(id: ProbeId, trueScale: boolean, planetScale: number): number {
  const c = SPACECRAFT_CFG[id];
  return trueScale ? c.trueR : c.baseR * planetScale;
}

const _parentHelio = new THREE.Vector3();
const _geoKm = new THREE.Vector3();
const _helioKm = new THREE.Vector3();
const _earthTrue = new THREE.Vector3();
const _loc = new THREE.Vector3();
const _au = new THREE.Vector3();

/** Position inside the heliocentric coordinate system (Sun at origin, scene units). */
export function probeHelioPosition(
  id: ProbeId,
  days: number,
  trueScale: boolean,
  ps: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const cfg = SPACECRAFT_CFG[id];

  if (cfg.kind === "escape") {
    const pos0 = id === "voyager" ? VOYAGER_POS_AU : NH_POS_AU;
    const vel = id === "voyager" ? VOYAGER_VEL_AU_DAY : NH_VEL_AU_DAY;
    escapePositionAu(pos0, vel, days, _au);
    const rAu = _au.length();
    return out.copy(_au).normalize().multiplyScalar(auToUnits(rAu, trueScale));
  }

  if (cfg.kind === "planetOrbit") {
    if (id === "cassini") {
      const saturn = BODY_BY_ID.get("saturn")!;
      if (saturn.orbit.kind === "helio") helioPosition(saturn.orbit, days, _parentHelio, trueScale);
      const r = trueScale ? kmToTrueUnits(CASSINI_A_KM) : saturn.radius * ps * 4.6;
      const a = (((days - EPOCH_DAYS) * 360) / CASSINI_PERIOD_DAYS) * DEG;
      const cx = Math.cos(a) * r;
      const cz = -Math.sin(a) * r;
      _loc.set(cx * Math.cos(SATURN_TILT_RAD), cx * Math.sin(SATURN_TILT_RAD), cz);
      return out.copy(_parentHelio).add(_loc);
    }
    const jupiter = BODY_BY_ID.get("jupiter")!;
    if (jupiter.orbit.kind === "helio") helioPosition(jupiter.orbit, days, _parentHelio, trueScale);
    if (id === "galileo") {
      const r = trueScale ? kmToTrueUnits(GALILEO_A_KM) : jupiter.radius * ps * 3.1;
      const a = (((days - EPOCH_DAYS) * 360) / GALILEO_PERIOD_DAYS) * DEG;
      const cx = Math.cos(a) * r;
      const cz = -Math.sin(a) * r;
      _loc.set(cx * Math.cos(JUPITER_TILT_RAD), cx * Math.sin(JUPITER_TILT_RAD), cz);
      return out.copy(_parentHelio).add(_loc);
    }
    const r = trueScale ? kmToTrueUnits(JUNO_A_KM) : jupiter.radius * ps * 2.4;
    const a = (((days - EPOCH_DAYS) * 360) / JUNO_PERIOD_DAYS) * DEG;
    _loc.copy(JUNO_U0).multiplyScalar(Math.cos(a)).addScaledVector(JUNO_V0, Math.sin(a)).multiplyScalar(r);
    return out.copy(_parentHelio).add(_loc);
  }

  const earth = BODY_BY_ID.get("earth")!;
  if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, _parentHelio, trueScale);

  if (cfg.kind === "leo") {
    leoGeocentricStateKm(cfg.tle!, days, _geoKm);
    if (trueScale) return out.copy(_parentHelio).addScaledVector(_geoKm, 1000 / AU_KM);
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    return out.copy(_parentHelio).add(_geoKm.normalize().multiplyScalar(earthVisualR * (cfg.leoMult ?? 1.3)));
  }

  if (cfg.kind === "heo") {
    evalTable(ephemTable(cfg.ephem!), days, _geoKm, undefined, cfg.ringPeriodDays);
    if (trueScale) return out.copy(_parentHelio).addScaledVector(_geoKm, 1000 / AU_KM);
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const rUnits = heoCompressedUnits(_geoKm.length(), earthVisualR);
    return out.copy(_parentHelio).add(_geoKm.normalize().multiplyScalar(rUnits));
  }

  if (cfg.kind === "l1" || cfg.kind === "l2") {
    evalTable(ephemTable(cfg.ephem!), days, _geoKm, undefined, cfg.ringPeriodDays);
    if (trueScale) return out.copy(_parentHelio).addScaledVector(_geoKm, 1000 / AU_KM);
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const rUnits = lagrangeCompressedUnits(_geoKm.length(), earthVisualR);
    return out.copy(_parentHelio).add(_geoKm.normalize().multiplyScalar(rUnits));
  }

  // Heliocentric observatories (Kepler, Spitzer, WMAP)
  if (cfg.ephem) {
    const tbl = ephemTable(cfg.ephem);
    const n = Math.floor(tbl.length / 7);
    if (days >= tbl[0] && days <= tbl[(n - 1) * 7]) {
      evalTable(tbl, days, _helioKm);
    } else if (cfg.fallbackHelio) {
      evalFallbackHelioKm(cfg.fallbackHelio, days, _helioKm);
    } else {
      evalTable(tbl, days, _helioKm);
    }
  } else if (cfg.fallbackHelio) {
    evalFallbackHelioKm(cfg.fallbackHelio, days, _helioKm);
  }
  const rAu = _helioKm.length() / AU_KM;
  return out.copy(_helioKm).normalize().multiplyScalar(auToUnits(rAu, trueScale));
}

/* ------------------------------------------------------------------ */
/*  Attitude kinematics                                                */
/* ------------------------------------------------------------------ */

const _sunDir = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _posKm = new THREE.Vector3();
const _velKm = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0);

const CYGNUS_DIR = new THREE.Vector3(
  Math.cos(64.8 * DEG) * Math.cos(309 * DEG),
  Math.sin(64.8 * DEG),
  -Math.cos(64.8 * DEG) * Math.sin(309 * DEG),
).normalize();

export function computeSpacecraftQuaternion(
  id: ProbeId,
  days: number,
  helioPosUnits: THREE.Vector3,
  outQuat: THREE.Quaternion,
): THREE.Quaternion {
  const cfg = SPACECRAFT_CFG[id];
  _sunDir.copy(helioPosUnits).negate();
  if (_sunDir.lengthSq() < 1e-12) _sunDir.set(-1, 0, 0);
  else _sunDir.normalize();

  // Deep-space procedural probes (Voyager, Cassini, Juno, New Horizons)
  if (cfg.kind === "escape" || cfg.kind === "planetOrbit") {
    const spin = id === "juno" ? (days * 0.9) % TWO_PI : (days * 0.05) % TWO_PI;
    const tiltX = id === "cassini" ? 0.12 : 0.05;
    return outQuat.setFromEuler(new THREE.Euler(tiltX, spin, 0, "XYZ"));
  }

  if (cfg.kind === "leo" || cfg.kind === "heo") {
    if (cfg.kind === "leo") leoGeocentricStateKm(cfg.tle!, days, _posKm, _velKm);
    else evalTable(ephemTable(cfg.ephem!), days, _posKm, _velKm, cfg.ringPeriodDays);
    _yAxis.copy(_posKm).normalize();
    _zAxis.copy(_velKm).addScaledVector(_yAxis, -_velKm.dot(_yAxis)).normalize();
    if (_zAxis.lengthSq() < 1e-8) _zAxis.set(0, 0, 1);
    _xAxis.crossVectors(_yAxis, _zAxis).normalize();
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
    return outQuat.setFromRotationMatrix(_mat4);
  }

  // Sun–Earth L1 (SOHO): 12 solar instruments on +Z stare continuously AT the Sun!
  if (cfg.kind === "l1") {
    _zAxis.copy(_sunDir);
    const ref = Math.abs(_zAxis.y) < 0.9 ? _upY : _xAxis.set(1, 0, 0);
    _xAxis.crossVectors(ref, _zAxis).normalize();
    _yAxis.crossVectors(_zAxis, _xAxis).normalize();
    _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
    return outQuat.setFromRotationMatrix(_mat4);
  }

  // Sun–Earth L2 (JWST, Roman): sunshield hot side (-Y) locked toward Sun, boresight (+Z) anti-Sunward
  if (cfg.kind === "l2") {
    _yAxis.copy(_sunDir).negate();
    const sweep = (days * 0.0172) % TWO_PI;
    const ref = Math.abs(_yAxis.y) < 0.9 ? _upY : _xAxis.set(1, 0, 0);
    _xAxis.crossVectors(ref, _yAxis).normalize();
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    const c = Math.cos(sweep);
    const s = Math.sin(sweep);
    const rx = _xAxis.x * c + _zAxis.x * s;
    const ry = _xAxis.y * c + _zAxis.y * s;
    const rz = _xAxis.z * c + _zAxis.z * s;
    _xAxis.set(rx, ry, rz).normalize();
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
    return outQuat.setFromRotationMatrix(_mat4);
  }

  // Heliocentric observatories (Kepler, Spitzer, WMAP)
  if (id === "kepler") _zAxis.copy(CYGNUS_DIR);
  else if (id === "spitzer") _zAxis.copy(_sunDir).negate().addScaledVector(_upY, 0.25).normalize();
  else _zAxis.copy(_sunDir).negate().addScaledVector(_upY, 0.6).normalize();
  _yAxis.copy(_sunDir).addScaledVector(_zAxis, -_sunDir.dot(_zAxis));
  if (_yAxis.lengthSq() < 1e-6) _yAxis.set(1, 0, 0);
  else _yAxis.normalize();
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();
  _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
  return outQuat.setFromRotationMatrix(_mat4);
}

/** Solar illumination factor for Earth-orbiting spacecraft (Earth umbra/penumbra shadow). */
export function leoSunlightFactor(id: ProbeId, days: number): number {
  const cfg = SPACECRAFT_CFG[id];
  if (cfg.kind !== "leo" && cfg.kind !== "heo") return 1.0;
  const earth = BODY_BY_ID.get("earth")!;
  if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, _earthTrue, true);
  const toSun = _sunDir.copy(_earthTrue).negate().normalize();
  if (cfg.kind === "leo") leoGeocentricStateKm(cfg.tle!, days, _posKm);
  else evalTable(ephemTable(cfg.ephem!), days, _posKm, undefined, cfg.ringPeriodDays);
  const along = _posKm.dot(toSun);
  if (along >= 0) return 1.0;
  const perpKm = Math.sqrt(Math.max(0, _posKm.lengthSq() - along * along));
  return THREE.MathUtils.smoothstep(perpKm, EARTH_RADIUS_KM - 60, EARTH_RADIUS_KM + 110);
}

/* ------------------------------------------------------------------ */
/*  Orbit path lines (guaranteed consistent with probeHelioPosition)   */
/* ------------------------------------------------------------------ */

export function getSpacecraftOrbitPoints(id: ProbeId, days: number, trueScale: boolean, ps: number): THREE.Vector3[] {
  const cfg = SPACECRAFT_CFG[id];
  const pts: THREE.Vector3[] = [];

  if (cfg.kind === "escape") {
    // Draw a subtle outbound trajectory segment (-15 yr .. +10 yr) through deep space
    const pos0 = id === "voyager" ? VOYAGER_POS_AU : NH_POS_AU;
    const vel = id === "voyager" ? VOYAGER_VEL_AU_DAY : NH_VEL_AU_DAY;
    const steps = 40;
    const tmp = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const t = days + (i / steps - 0.65) * (365.25 * 22);
      escapePositionAu(pos0, vel, t, tmp);
      const rAu = Math.max(tmp.length(), 1);
      pts.push(tmp.clone().normalize().multiplyScalar(auToUnits(rAu, trueScale)));
    }
    return pts;
  }

  if (cfg.kind === "planetOrbit") {
    const steps = 128;
    const parent = BODY_BY_ID.get(cfg.nearBody!)!;
    const pHelio = new THREE.Vector3();
    if (parent.orbit.kind === "helio") helioPosition(parent.orbit, days, pHelio, trueScale);
    if (id === "cassini") {
      const r = trueScale ? kmToTrueUnits(CASSINI_A_KM) : parent.radius * ps * 4.6;
      const cosT = Math.cos(SATURN_TILT_RAD);
      const sinT = Math.sin(SATURN_TILT_RAD);
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * TWO_PI;
        const cx = Math.cos(a) * r;
        const cz = -Math.sin(a) * r;
        pts.push(pHelio.clone().add(new THREE.Vector3(cx * cosT, cx * sinT, cz)));
      }
      return pts;
    }
    if (id === "galileo") {
      const r = trueScale ? kmToTrueUnits(GALILEO_A_KM) : parent.radius * ps * 3.1;
      const cosT = Math.cos(JUPITER_TILT_RAD);
      const sinT = Math.sin(JUPITER_TILT_RAD);
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * TWO_PI;
        const cx = Math.cos(a) * r;
        const cz = -Math.sin(a) * r;
        pts.push(pHelio.clone().add(new THREE.Vector3(cx * cosT, cx * sinT, cz)));
      }
      return pts;
    }
    const r = trueScale ? kmToTrueUnits(JUNO_A_KM) : parent.radius * ps * 2.4;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * TWO_PI;
      const loc = JUNO_U0.clone().multiplyScalar(Math.cos(a)).addScaledVector(JUNO_V0, Math.sin(a)).multiplyScalar(r);
      pts.push(pHelio.clone().add(loc));
    }
    return pts;
  }

  const earth = BODY_BY_ID.get("earth")!;
  const eh = new THREE.Vector3();
  if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, eh, trueScale);

  if (cfg.kind === "leo") {
    const periodDays = TWO_PI / FALLBACKS[cfg.tle!].meanMotionRadDay;
    const steps = 128;
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const tmp = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const t = days + (i / steps - 0.5) * periodDays;
      leoGeocentricStateKm(cfg.tle!, t, tmp);
      pts.push(
        trueScale
          ? eh.clone().addScaledVector(tmp, 1000 / AU_KM)
          : eh.clone().add(tmp.normalize().multiplyScalar(earthVisualR * (cfg.leoMult ?? 1.3))),
      );
    }
    return pts;
  }

  if (cfg.kind === "heo") {
    // Sample one exact HEO revolution for THIS spacecraft (Chandra = 2.646 d, TESS = 13.7 d)
    // using the exact same radial compression as probeHelioPosition so the spacecraft stays ON its curve!
    const period = cfg.ringPeriodDays ?? 13.7;
    const steps = 112;
    const tmp = new THREE.Vector3();
    const eThen = new THREE.Vector3();
    const qRot = new THREE.Quaternion();
    const curAnti = eh.clone().normalize();
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const tbl = ephemTable(cfg.ephem!);
    const t0 = tbl[0];
    const t1 = tbl[(Math.floor(tbl.length / 7) - 1) * 7];
    const span = Math.max(0, t1 - t0);
    const loopPeriod = Math.min(period, span > 0 ? span : period);
    const baseStart = (days - loopPeriod * 0.5 >= t0 && days + loopPeriod * 0.5 <= t1) ? days - loopPeriod * 0.5 : t0;
    for (let i = 0; i < steps; i++) {
      const t = baseStart + (i / steps) * loopPeriod;
      if (earth.orbit.kind === "helio") helioPosition(earth.orbit, t, eThen, trueScale);
      qRot.setFromUnitVectors(eThen.normalize(), curAnti);
      evalTable(tbl, t, tmp);
      tmp.applyQuaternion(qRot);
      if (trueScale) pts.push(eh.clone().addScaledVector(tmp, 1000 / AU_KM));
      else {
        const units = heoCompressedUnits(tmp.length(), earthVisualR);
        pts.push(eh.clone().add(tmp.normalize().multiplyScalar(units)));
      }
    }
    if (pts.length > 0) pts.push(pts[0].clone());
    return pts;
  }

  if (cfg.kind === "l1" || cfg.kind === "l2") {
    const period = cfg.ringPeriodDays ?? 168;
    const steps = 120;
    const tmp = new THREE.Vector3();
    const eThen = new THREE.Vector3();
    const qRot = new THREE.Quaternion();
    const curAnti = eh.clone().normalize();
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const tbl = ephemTable(cfg.ephem!);
    const t0 = tbl[0];
    const t1 = tbl[(Math.floor(tbl.length / 7) - 1) * 7];
    const span = Math.max(0, t1 - t0);
    const loopPeriod = Math.min(period, span > 0 ? span : period);
    const baseStart = (days - loopPeriod * 0.5 >= t0 && days + loopPeriod * 0.5 <= t1) ? days - loopPeriod * 0.5 : t0;
    for (let i = 0; i < steps; i++) {
      const t = baseStart + (i / steps) * loopPeriod;
      if (earth.orbit.kind === "helio") helioPosition(earth.orbit, t, eThen, trueScale);
      qRot.setFromUnitVectors(eThen.normalize(), curAnti);
      evalTable(tbl, t, tmp);
      tmp.applyQuaternion(qRot);
      if (trueScale) pts.push(eh.clone().addScaledVector(tmp, 1000 / AU_KM));
      else {
        const units = lagrangeCompressedUnits(tmp.length(), earthVisualR);
        pts.push(eh.clone().add(tmp.normalize().multiplyScalar(units)));
      }
    }
    if (pts.length > 0) pts.push(pts[0].clone());
    return pts;
  }

  // Heliocentric observatories & probes (Kepler, Spitzer, WMAP, Parker)
  // Always use ONE continuous source per curve — never mix table + fallback mid-loop.
  const steps = 240;
  const tmp = new THREE.Vector3();
  const period = cfg.fallbackHelio?.period ?? 372.57;
  const tbl = cfg.ephem ? ephemTable(cfg.ephem) : null;
  const tblT0 = tbl ? tbl[0] : 0;
  const tblT1 = tbl ? tbl[(Math.floor(tbl.length / 7) - 1) * 7] : -1;
  const useTable = Boolean(tbl && days >= tblT0 && days + period <= tblT1);
  if (useTable && tbl) {
    for (let i = 0; i < steps; i++) {
      const t = days + (i / steps) * period;
      evalTable(tbl, t, tmp);
      const rAu = tmp.length() / AU_KM;
      pts.push(tmp.clone().normalize().multiplyScalar(auToUnits(rAu, trueScale)));
    }
    if (pts.length > 0) pts.push(pts[0].clone());
    return pts;
  }
  if (cfg.fallbackHelio) {
    return helioPath(cfg.fallbackHelio, 360, trueScale);
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/*  Live telemetry (scientifically accurate across all 15 craft)       */
/* ------------------------------------------------------------------ */

export interface SpacecraftTelemetry {
  primaryLabel: string;
  primaryValue: string;
  speedValue: string;
  sunDistValue: string;
  signalValue: string;
  illuminationValue: string;
}

const _tGeo = new THREE.Vector3();
const _tVel = new THREE.Vector3();
const _tEarthKm = new THREE.Vector3();
const _tEarthVelKmS = new THREE.Vector3();

function formatLightTime(distKm: number): string {
  const sec = distKm / LIGHT_SPEED_KM_S;
  if (sec < 1) return `${(sec * 1000).toFixed(1)} ms one-way`;
  if (sec < 120) return `${sec.toFixed(2)} s one-way (${(sec * 2).toFixed(1)} s RTT)`;
  if (sec < 7200) return `${(sec / 60).toFixed(1)} min one-way`;
  return `${(sec / 3600).toFixed(2)} h one-way`;
}

export function getSpacecraftLiveTelemetry(id: ProbeId, days: number): SpacecraftTelemetry {
  const cfg = SPACECRAFT_CFG[id];
  const earth = BODY_BY_ID.get("earth")!;
  if (earth.orbit.kind === "helio") {
    evalFallbackHelioKm(earth.orbit, days, _tEarthKm, _tEarthVelKmS);
  }

  if (cfg.kind === "escape") {
    const pos0 = id === "voyager" ? VOYAGER_POS_AU : NH_POS_AU;
    const velAuDay = id === "voyager" ? VOYAGER_VEL_AU_DAY : NH_VEL_AU_DAY;
    escapePositionAu(pos0, velAuDay, days, _au);
    const helioAu = _au.length();
    const helioKm = helioAu * AU_KM;
    const posKm = _au.clone().multiplyScalar(AU_KM);
    const distEarthKm = posKm.sub(_tEarthKm).length();
    const speedKmS = (velAuDay.length() * AU_KM) / 86400;
    return {
      primaryLabel: "Now from Earth",
      primaryValue: `${(distEarthKm / AU_KM).toFixed(2)} AU · ${(distEarthKm / 1e9).toFixed(2)}B km`,
      speedValue: `${speedKmS.toFixed(2)} km/s outbound`,
      sunDistValue: `${helioAu.toFixed(2)} AU · ${(helioKm / 1e9).toFixed(2)}B km`,
      signalValue: formatLightTime(distEarthKm),
      illuminationValue: id === "voyager" ? "Interstellar space (beyond heliopause)" : "Outer Kuiper Belt (dim sunlight)",
    };
  }

  if (cfg.kind === "planetOrbit") {
    const parent = BODY_BY_ID.get(cfg.nearBody!)!;
    const pKm = new THREE.Vector3();
    const pVel = new THREE.Vector3();
    if (parent.orbit.kind === "helio") evalFallbackHelioKm(parent.orbit, days, pKm, pVel);
    const rParentKm = id === "cassini" ? CASSINI_A_KM : JUNO_A_KM;
    const period = id === "cassini" ? CASSINI_PERIOD_DAYS : JUNO_PERIOD_DAYS;
    const orbSpeedKmS = (TWO_PI * rParentKm) / (period * 86400);
    const distEarthKm = pKm.clone().sub(_tEarthKm).length();
    const helioAu = pKm.length() / AU_KM;
    return {
      primaryLabel: id === "cassini" ? "Saturn orbit" : "Jupiter orbit",
      primaryValue: `${(rParentKm / 1000).toFixed(0)}k km mean radius (${period.toFixed(1)} d period)`,
      speedValue: `${orbSpeedKmS.toFixed(2)} km/s mean orbital`,
      sunDistValue: `${helioAu.toFixed(2)} AU · ${(pKm.length() / 1e6).toFixed(0)}M km`,
      signalValue: formatLightTime(distEarthKm),
      illuminationValue: id === "cassini" ? "Historic Saturn mission (ended 15 Sep 2017)" : "Active polar Jovian science orbit",
    };
  }

  if (cfg.kind === "leo" || cfg.kind === "heo") {
    if (cfg.kind === "leo") leoGeocentricStateKm(cfg.tle!, days, _tGeo, _tVel);
    else evalTable(ephemTable(cfg.ephem!), days, _tGeo, _tVel, cfg.ringPeriodDays);
    const rKm = _tGeo.length();
    const altKm = Math.max(0, rKm - EARTH_RADIUS_KM);
    const speedKmS = _tVel.length();
    const sunFactor = leoSunlightFactor(id, days);
    const helioAu = _tEarthKm.clone().add(_tGeo).length() / AU_KM;
    return {
      primaryLabel: cfg.kind === "heo" ? "Live geocentric dist" : "Live altitude",
      primaryValue:
        cfg.kind === "heo"
          ? `${(rKm / 1000).toFixed(1)}k km from Earth (${(altKm / 1000).toFixed(1)}k km alt)`
          : `${altKm.toFixed(1)} km above Earth (${rKm.toFixed(0)} km geocentric)`,
      speedValue: `${speedKmS.toFixed(2)} km/s (${Math.round(speedKmS * 3600).toLocaleString()} km/h)`,
      sunDistValue: `${helioAu.toFixed(4)} AU`,
      signalValue: formatLightTime(rKm),
      illuminationValue: sunFactor > 0.8 ? "In direct sunlight" : sunFactor < 0.15 ? "Orbital night (Earth umbra)" : "Terminator sunrise / sunset",
    };
  }

  if (cfg.kind === "l1" || cfg.kind === "l2") {
    evalTable(ephemTable(cfg.ephem!), days, _tGeo, _tVel, cfg.ringPeriodDays);
    const distEarthKm = _tGeo.length();
    const helioKm = _tEarthKm.clone().add(_tGeo).length();
    const helioSpeedKmS = _tEarthVelKmS.clone().add(_tVel).length();
    return {
      primaryLabel: "Now from Earth",
      primaryValue: `${(distEarthKm / 1e6).toFixed(3)}M km (${(distEarthKm / 384400).toFixed(1)}× Moon dist)`,
      speedValue: `${helioSpeedKmS.toFixed(2)} km/s helio (${_tVel.length().toFixed(2)} km/s rel. Earth)`,
      sunDistValue: `${(helioKm / AU_KM).toFixed(4)} AU · ${(helioKm / 1e6).toFixed(1)}M km`,
      signalValue: formatLightTime(distEarthKm),
      illuminationValue:
        cfg.kind === "l1"
          ? "Continuous sunlight (Sun–Earth L1 halo)"
          : "Continuous sunlight (shadow-free L2 halo)",
    };
  }

  // Heliocentric observatories (Kepler, Spitzer, WMAP)
  if (cfg.ephem) {
    const tbl = ephemTable(cfg.ephem);
    const n = Math.floor(tbl.length / 7);
    if (days >= tbl[0] && days <= tbl[(n - 1) * 7]) {
      evalTable(tbl, days, _tGeo, _tVel);
    } else if (cfg.fallbackHelio) {
      evalFallbackHelioKm(cfg.fallbackHelio, days, _tGeo, _tVel);
    } else {
      evalTable(tbl, days, _tGeo, _tVel);
    }
  } else if (cfg.fallbackHelio) {
    evalFallbackHelioKm(cfg.fallbackHelio, days, _tGeo, _tVel);
  }
  const helioKm = _tGeo.length();
  const helioAu = helioKm / AU_KM;
  const distEarthKm = _tGeo.clone().sub(_tEarthKm).length();
  return {
    primaryLabel: "Now from Earth",
    primaryValue: `${(distEarthKm / AU_KM).toFixed(3)} AU · ${(distEarthKm / 1e6).toFixed(1)}M km`,
    speedValue: `${_tVel.length().toFixed(2)} km/s heliocentric`,
    sunDistValue: `${helioAu.toFixed(4)} AU · ${(helioKm / 1e6).toFixed(1)}M km`,
    signalValue: formatLightTime(distEarthKm),
    illuminationValue: "Continuous heliocentric sunlight",
  };
}
