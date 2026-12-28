/**
 * High-precision orbital mechanics, attitude kinematics, eclipse shadow math
 * and live telemetry for all 11 spacecraft & space telescopes:
 *   ISS, Hubble, Chandra, Fermi, Swift (LEO · SGP4 TLEs)
 *   TESS (13.7-day 2:1 lunar-resonant HEO · JPL Horizons -95)
 *   JWST, Roman (Sun–Earth L2 halo · JPL Horizons -170 / -211)
 *   Kepler, Spitzer (Earth-trailing heliocentric · Horizons -227 / -79)
 *   WMAP (heliocentric graveyard orbit · analytic Keplerian, Horizons -165 ends 2009)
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
  helioPosition,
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

/* ------------------------------------------------------------------ */
/*  Per-spacecraft orbit configuration                                 */
/* ------------------------------------------------------------------ */

export type OrbitKind = "leo" | "heo" | "l2" | "helio";

export interface SpacecraftConfig {
  id: ProbeId;
  kind: OrbitKind;
  /** 'earth' for anything orbiting Earth (LEO + TESS HEO + L2 telescopes). */
  nearBody: "earth" | null;
  tle?: "iss" | "hubble" | "fermi";
  ephem?: "jwst" | "kepler" | "spitzer" | "roman" | "tess" | "chandra" | "soho";
  /** Analytic heliocentric fallback / graveyard orbit (used outside the Horizons table). */
  fallbackHelio?: HelioOrbit;
  /** Base radius in compressed mode at planetScale=1 (sightseeing units). */
  baseR: number;
  /** Miniature marker radius in True-to-scale mode (1000 units = 1 AU). */
  trueR: number;
  /** Approx LEO orbit multiplier of Earth's rendered radius (compressed mode). */
  leoMult?: number;
}

export const SPACECRAFT_CFG: Record<ProbeId, SpacecraftConfig> = {
  iss: { id: "iss", kind: "leo", nearBody: "earth", tle: "iss", baseR: 0.088, trueR: 0.00056, leoMult: 1.19 },
  hubble: { id: "hubble", kind: "leo", nearBody: "earth", tle: "hubble", baseR: 0.052, trueR: 0.00032, leoMult: 1.36 },
  chandra: { id: "chandra", kind: "heo", nearBody: "earth", ephem: "chandra", baseR: 0.062, trueR: 0.00012 }, // 10,000 x 140,161 km HEO, 63.5 h
  fermi: { id: "fermi", kind: "leo", nearBody: "earth", tle: "fermi", baseR: 0.055, trueR: 0.00009, leoMult: 1.42 },
  soho: { id: "soho", kind: "l2", nearBody: "earth", ephem: "soho", baseR: 0.045, trueR: 0.00007 }, // Sun–Earth L1 halo
  tess: { id: "tess", kind: "heo", nearBody: "earth", ephem: "tess", baseR: 0.028, trueR: 0.000024, leoMult: 3.4 }, // 108k x 376k km HEO
  jwst: { id: "jwst", kind: "l2", nearBody: "earth", ephem: "jwst", baseR: 0.25, trueR: 0.0046 },
  roman: { id: "roman", kind: "l2", nearBody: "earth", ephem: "roman", baseR: 0.05, trueR: 0.00008 },
  kepler: { id: "kepler", kind: "helio", nearBody: null, ephem: "kepler", baseR: 0.42, trueR: 0.0075, fallbackHelio: { kind: "helio", a: 1.0133, e: 0.036116, i: 0.4474, node: 100.1, peri: 34.14, L0: 147.85, period: 372.57 } },
  spitzer: { id: "spitzer", kind: "helio", nearBody: null, ephem: "spitzer", baseR: 0.03, trueR: 0.00003, fallbackHelio: { kind: "helio", a: 1.036, e: 0.132, i: 1.13, node: 80.2, peri: 235.0, L0: 210.0, period: 380.5 } },
  wmap: { id: "wmap", kind: "helio", nearBody: null, baseR: 0.035, trueR: 0.00003, fallbackHelio: { kind: "helio", a: 1.07, e: 0.06, i: 0.5, node: 100, peri: 200, L0: 250, period: 383 } },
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
  epochDays: number; aKm: number; e: number; incRad: number;
  raan0Rad: number; argp0Rad: number; m0Rad: number; meanMotionRadDay: number;
  raanDotRadDay: number; argpDotRadDay: number;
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
    epochDays, aKm, e, incRad, raan0Rad, argp0Rad, m0Rad,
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

/** Geocentric state (km, km/s) in scene basis for a LEO spacecraft. */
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
  const cosE = Math.cos(E), sinE = Math.sin(E), sq = Math.sqrt(1 - fb.e * fb.e);
  const rKm = fb.aKm * (1 - fb.e * cosE);
  const xO = fb.aKm * (cosE - fb.e), yO = fb.aKm * sq * sinE;
  const cO = Math.cos(raan), sO = Math.sin(raan), cW = Math.cos(argp), sW = Math.sin(argp);
  const cI = Math.cos(fb.incRad), sI = Math.sin(fb.incRad);
  const px = cO * cW - sO * sW * cI, py = sO * cW + cO * sW * cI, pz = sW * sI;
  const qx = -cO * sW - sO * cW * cI, qy = -sO * sW + cO * cW * cI, qz = cW * sI;
  eciToScene({ x: px * xO + qx * yO, y: py * xO + qy * yO, z: pz * xO + qz * yO }, outPosKm);
  if (outVelKmS) {
    const vf = Math.sqrt(EARTH_MU_KM3_S2 * fb.aKm) / rKm;
    const vx = -vf * sinE, vy = vf * sq * cosE;
    eciToScene({ x: px * vx + qx * vy, y: py * vx + qy * vy, z: pz * vx + qz * vy }, outVelKmS);
  }
  return outPosKm;
}

/* ------------------------------------------------------------------ */
/*  Horizons table evaluation (Hermite + linear extrapolation)          */
/* ------------------------------------------------------------------ */

function evalTable(tbl: Float32Array, days: number, outPosKm: THREE.Vector3, outVelKmS?: THREE.Vector3): void {
  const n = Math.floor(tbl.length / 7);
  const t0 = tbl[0], t1 = tbl[(n - 1) * 7];
  const o0 = 0, o1 = (n - 1) * 7;
  if (days < t0 || days > t1) {
    // Linear extrapolation from the nearest end sample — keeps drift smooth centuries out.
    const o = days < t0 ? o0 : o1;
    const dt = days - tbl[o];
    outPosKm.set(tbl[o + 1] + tbl[o + 4] * dt, tbl[o + 2] + tbl[o + 5] * dt, tbl[o + 3] + tbl[o + 6] * dt);
    if (outVelKmS) outVelKmS.set(tbl[o + 4] / 86400, tbl[o + 5] / 86400, tbl[o + 6] / 86400);
    return;
  }
  let lo = 0, hi = n - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (days < tbl[mid * 7]) hi = mid - 1;
    else if (days > tbl[(mid + 1) * 7]) lo = mid + 1;
    else { lo = mid; break; }
  }
  const idx = Math.min(Math.max(lo, 0), n - 2);
  const a = idx * 7, b = (idx + 1) * 7;
  const dt = Math.max(tbl[b] - tbl[a], 1e-6);
  const u = THREE.MathUtils.clamp((days - tbl[a]) / dt, 0, 1);
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  outPosKm.set(
    h00 * tbl[a + 1] + h10 * dt * tbl[a + 4] + h01 * tbl[b + 1] + h11 * dt * tbl[b + 4],
    h00 * tbl[a + 2] + h10 * dt * tbl[a + 5] + h01 * tbl[b + 2] + h11 * dt * tbl[b + 5],
    h00 * tbl[a + 3] + h10 * dt * tbl[a + 6] + h01 * tbl[b + 3] + h11 * dt * tbl[b + 6],
  );
  if (outVelKmS) {
    const inv = 1 / 86400;
    outVelKmS.set(
      ((6 * u2 - 6 * u) / dt * tbl[a + 1] + (3 * u2 - 4 * u + 1) * tbl[a + 4] + (-6 * u2 + 6 * u) / dt * tbl[b + 1] + (3 * u2 - 2 * u) * tbl[b + 4]) * inv,
      ((6 * u2 - 6 * u) / dt * tbl[a + 2] + (3 * u2 - 4 * u + 1) * tbl[a + 5] + (-6 * u2 + 6 * u) / dt * tbl[b + 2] + (3 * u2 - 2 * u) * tbl[b + 5]) * inv,
      ((6 * u2 - 6 * u) / dt * tbl[a + 3] + (3 * u2 - 4 * u + 1) * tbl[a + 6] + (-6 * u2 + 6 * u) / dt * tbl[b + 3] + (3 * u2 - 2 * u) * tbl[b + 6]) * inv,
    );
  }
}

/* ------------------------------------------------------------------ */
/*  Positions                                                          */
/* ------------------------------------------------------------------ */

export function probeRadiusUnits(id: ProbeId, trueScale: boolean, planetScale: number): number {
  const c = SPACECRAFT_CFG[id];
  return trueScale ? c.trueR : c.baseR * planetScale;
}

const _earthHelio = new THREE.Vector3();
const _geoKm = new THREE.Vector3();
const _helioKm = new THREE.Vector3();
const _earthTrue = new THREE.Vector3();

/** Position inside the heliocentric group (Sun at origin, scene units). */
export function probeHelioPosition(id: ProbeId, days: number, trueScale: boolean, ps: number, out: THREE.Vector3): THREE.Vector3 {
  const cfg = SPACECRAFT_CFG[id];
  const earth = BODY_BY_ID.get("earth")!;
  if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, _earthHelio, trueScale);

  if (cfg.kind === "leo" || cfg.kind === "heo") {
    if (cfg.kind === "leo") leoGeocentricStateKm(cfg.tle!, days, _geoKm);
    else evalTable(ephemTable(cfg.ephem!), days, _geoKm);
    if (trueScale) return out.copy(_earthHelio).addScaledVector(_geoKm, 1000 / AU_KM);
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    _geoKm.normalize().multiplyScalar(earthVisualR * (cfg.leoMult ?? 1.3));
    return out.copy(_earthHelio).add(_geoKm);
  }

  if (cfg.kind === "l2") {
    evalTable(ephemTable(cfg.ephem!), days, _geoKm);
    if (trueScale) return out.copy(_earthHelio).addScaledVector(_geoKm, 1000 / AU_KM);
    const rKm = _geoKm.length();
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const base = (earthVisualR * 6.4 + 2.8) * (rKm / 1_550_000);
    _geoKm.normalize().multiplyScalar(base);
    return out.copy(_earthHelio).add(_geoKm);
  }

  // helio
  if (cfg.ephem) evalTable(ephemTable(cfg.ephem), days, _helioKm);
  else if (cfg.fallbackHelio) {
    helioPosition(cfg.fallbackHelio, days, _helioKm, true);
    _helioKm.multiplyScalar(AU_KM / 1000);
  }
  const rAu = _helioKm.length() / AU_KM;
  return out.copy(_helioKm).normalize().multiplyScalar(auToUnits(rAu, trueScale));
}

/* ------------------------------------------------------------------ */
/*  Attitude                                                           */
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

/**
 * Physically realistic attitude:
 * - LEO/HEO spacecraft: LVLH (nadir -Y toward Earth, +Z along velocity) — ISS Cupola down, telescopes sun-side up.
 * - L2 telescopes (JWST/Roman): sunshield hot side (-Y) locked to the Sun, boresight (+Z) sweeping anti-Sunward.
 * - Heliocentric (Kepler/Spitzer/WMAP): instrument +Z pointed away from the Sun at a fixed sky field.
 */
export function computeSpacecraftQuaternion(id: ProbeId, days: number, helioPosUnits: THREE.Vector3, outQuat: THREE.Quaternion): THREE.Quaternion {
  const cfg = SPACECRAFT_CFG[id];
  _sunDir.copy(helioPosUnits).negate();
  if (_sunDir.lengthSq() < 1e-12) _sunDir.set(-1, 0, 0);
  else _sunDir.normalize();

  if (cfg.kind === "leo" || cfg.kind === "heo") {
    if (cfg.kind === "leo") leoGeocentricStateKm(cfg.tle!, days, _posKm, _velKm);
    else evalTable(ephemTable(cfg.ephem!), days, _posKm, _velKm);
    _yAxis.copy(_posKm).normalize();
    _zAxis.copy(_velKm).addScaledVector(_yAxis, -_velKm.dot(_yAxis)).normalize();
    if (_zAxis.lengthSq() < 1e-8) _zAxis.set(0, 0, 1);
    _xAxis.crossVectors(_yAxis, _zAxis).normalize();
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
    return outQuat.setFromRotationMatrix(_mat4);
  }

  if (cfg.kind === "l2") {
    _yAxis.copy(_sunDir).negate();
    const sweep = (days * 0.0172) % TWO_PI;
    const ref = Math.abs(_yAxis.y) < 0.9 ? _upY : _xAxis.set(1, 0, 0);
    _xAxis.crossVectors(ref, _yAxis).normalize();
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    const c = Math.cos(sweep), s = Math.sin(sweep);
    const rx = _xAxis.x * c + _zAxis.x * s, ry = _xAxis.y * c + _zAxis.y * s, rz = _xAxis.z * c + _zAxis.z * s;
    _xAxis.set(rx, ry, rz).normalize();
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
    return outQuat.setFromRotationMatrix(_mat4);
  }

  // heliocentric: +Z fixed sky target, -Y roughly sunward (solar panels face Sun)
  if (id === "kepler") _zAxis.copy(CYGNUS_DIR);
  else if (id === "spitzer") {
    _zAxis.copy(_sunDir).negate().addScaledVector(_upY, 0.25).normalize(); // telescope points away from Sun, panels sunward
  } else {
    _zAxis.copy(_sunDir).negate().addScaledVector(_upY, 0.6).normalize(); // WMAP: dishes away from Sun/Earth
  }
  _yAxis.copy(_sunDir).addScaledVector(_zAxis, -_sunDir.dot(_zAxis));
  if (_yAxis.lengthSq() < 1e-6) _yAxis.set(1, 0, 0);
  else _yAxis.normalize();
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();
  _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
  return outQuat.setFromRotationMatrix(_mat4);
}

/** Solar illumination factor for Earth-orbiting spacecraft (Earth umbra shadow). */
export function leoSunlightFactor(id: ProbeId, days: number): number {
  const cfg = SPACECRAFT_CFG[id];
  if (cfg.kind !== "leo" && cfg.kind !== "heo") return 1.0;
  const earth = BODY_BY_ID.get("earth")!;
  if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, _earthTrue, true);
  const toSun = _sunDir.copy(_earthTrue).negate().normalize();
  if (cfg.kind === "leo") leoGeocentricStateKm(cfg.tle!, days, _posKm);
  else evalTable(ephemTable(cfg.ephem!), days, _posKm);
  const along = _posKm.dot(toSun);
  if (along >= 0) return 1.0;
  const perpKm = Math.sqrt(Math.max(0, _posKm.lengthSq() - along * along));
  return THREE.MathUtils.smoothstep(perpKm, EARTH_RADIUS_KM - 60, EARTH_RADIUS_KM + 110);
}

/* ------------------------------------------------------------------ */
/*  Orbit path lines                                                   */
/* ------------------------------------------------------------------ */

export function getSpacecraftOrbitPoints(id: ProbeId, days: number, trueScale: boolean, ps: number): THREE.Vector3[] {
  const cfg = SPACECRAFT_CFG[id];
  const pts: THREE.Vector3[] = [];
  const earth = BODY_BY_ID.get("earth")!;
  const eh = new THREE.Vector3();
  if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, eh, trueScale);

  if (cfg.kind === "leo") {
    const periodDays = (2 * Math.PI) / (FALLBACKS[cfg.tle!].meanMotionRadDay);
    const steps = 128;
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const tmp = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const t = days + (i / steps - 0.5) * periodDays;
      leoGeocentricStateKm(cfg.tle!, t, tmp);
      pts.push(trueScale ? eh.clone().addScaledVector(tmp, 1000 / AU_KM) : eh.clone().add(tmp.normalize().multiplyScalar(earthVisualR * (cfg.leoMult ?? 1.3))));
    }
    return pts;
  }

  if (cfg.kind === "heo") {
    // TESS 13.7-day HEO: sample one full period in the Earth-rotating frame so the big ellipse reads clearly
    const steps = 96;
    const tmp = new THREE.Vector3(), eThen = new THREE.Vector3();
    const qRot = new THREE.Quaternion();
    const curAnti = eh.clone().normalize();
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    for (let i = 0; i <= steps; i++) {
      const t = days + (i / steps - 0.5) * 13.7;
      if (earth.orbit.kind === "helio") helioPosition(earth.orbit, t, eThen, trueScale);
      const thenAnti = eThen.normalize();
      qRot.setFromUnitVectors(thenAnti, curAnti);
      evalTable(ephemTable("tess"), t, tmp);
      tmp.applyQuaternion(qRot);
      if (trueScale) pts.push(eh.clone().addScaledVector(tmp, 1000 / AU_KM));
      else {
        const rKm = tmp.length();
        const units = Math.max(earthVisualR * 3.4, (rKm / 400_000) * earthVisualR * 5.2);
        pts.push(eh.clone().add(tmp.normalize().multiplyScalar(units)));
      }
    }
    return pts;
  }

  if (cfg.kind === "l2") {
    const steps = 120;
    const tmp = new THREE.Vector3(), eThen = new THREE.Vector3();
    const qRot = new THREE.Quaternion();
    const curAnti = eh.clone().normalize();
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    for (let i = 0; i <= steps; i++) {
      const t = days + (i / steps - 0.5) * 168;
      if (earth.orbit.kind === "helio") helioPosition(earth.orbit, t, eThen, trueScale);
      qRot.setFromUnitVectors(eThen.normalize(), curAnti);
      evalTable(ephemTable(cfg.ephem!), t, tmp);
      tmp.applyQuaternion(qRot);
      if (trueScale) pts.push(eh.clone().addScaledVector(tmp, 1000 / AU_KM));
      else {
        const rKm = tmp.length();
        const units = (earthVisualR * 6.4 + 2.8) * (rKm / 1_550_000);
        pts.push(eh.clone().add(tmp.normalize().multiplyScalar(units)));
      }
    }
    return pts;
  }

  // helio: full orbit loop around the Sun
  const steps = 240;
  const tmp = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = days + (i / steps) * (cfg.fallbackHelio?.period ?? 372.57);
    if (cfg.ephem) evalTable(ephemTable(cfg.ephem), t, tmp);
    else if (cfg.fallbackHelio) {
      helioPosition(cfg.fallbackHelio, t, tmp, true);
      tmp.multiplyScalar(AU_KM / 1000);
    }
    const rAu = tmp.length() / AU_KM;
    pts.push(tmp.clone().normalize().multiplyScalar(auToUnits(rAu, trueScale)));
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/*  Live telemetry                                                     */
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

export function getSpacecraftLiveTelemetry(id: ProbeId, days: number): SpacecraftTelemetry {
  const cfg = SPACECRAFT_CFG[id];
  const earth = BODY_BY_ID.get("earth")!;
  if (earth.orbit.kind === "helio") {
    helioPosition(earth.orbit, days, _tEarthKm, true);
    _tEarthKm.multiplyScalar(AU_KM / 1000);
  }

  if (cfg.kind === "leo" || cfg.kind === "heo") {
    if (cfg.kind === "leo") leoGeocentricStateKm(cfg.tle!, days, _tGeo, _tVel);
    else evalTable(ephemTable(cfg.ephem!), days, _tGeo, _tVel);
    const rKm = _tGeo.length();
    const altKm = Math.max(0, rKm - EARTH_RADIUS_KM);
    const speedKmS = _tVel.length();
    const sunFactor = leoSunlightFactor(id, days);
    const helioAu = _tEarthKm.clone().add(_tGeo).length() / AU_KM;
    const lightMs = (rKm / LIGHT_SPEED_KM_S) * 1000;
    return {
      primaryLabel: cfg.kind === "heo" ? "Live geocentric dist" : "Live altitude",
      primaryValue: cfg.kind === "heo" ? `${(rKm / 1000).toFixed(0)}k km from Earth (${(rKm / AU_KM).toFixed(3)} AU)` : `${altKm.toFixed(1)} km above Earth (${rKm.toFixed(0)} km geocentric)`,
      speedValue: `${speedKmS.toFixed(2)} km/s (${Math.round(speedKmS * 3600).toLocaleString()} km/h)`,
      sunDistValue: `${helioAu.toFixed(4)} AU`,
      signalValue: `${lightMs.toFixed(1)} ms one-way`,
      illuminationValue: sunFactor > 0.8 ? "In direct sunlight" : sunFactor < 0.15 ? "Orbital night (Earth umbra)" : "Terminator sunrise / sunset",
    };
  }

  if (cfg.kind === "l2") {
    evalTable(ephemTable(cfg.ephem!), days, _tGeo, _tVel);
    const distEarthKm = _tGeo.length();
    const helioKm = _tEarthKm.clone().add(_tGeo).length();
    const lightSec = distEarthKm / LIGHT_SPEED_KM_S;
    return {
      primaryLabel: "Now from Earth",
      primaryValue: `${(distEarthKm / 1e6).toFixed(3)}M km (${(distEarthKm / 384400).toFixed(1)}× Moon dist)`,
      speedValue: `~${(helioKm / AU_KM / 365.25 * 30.6).toFixed(1)} km/s helio (${_tVel.length().toFixed(2)} km/s rel. Earth)`,
      sunDistValue: `${(helioKm / AU_KM).toFixed(4)} AU · ${(helioKm / 1e6).toFixed(1)}M km`,
      signalValue: `${lightSec.toFixed(2)} s one-way (${(lightSec * 2).toFixed(1)} s RTT)`,
      illuminationValue: "Continuous sunlight (shadow-free L2 halo)",
    };
  }

  // helio
  if (cfg.ephem) evalTable(ephemTable(cfg.ephem), days, _tGeo, _tVel);
  else if (cfg.fallbackHelio) {
    helioPosition(cfg.fallbackHelio, days, _tGeo, true);
    _tGeo.multiplyScalar(AU_KM / 1000);
    _tVel.set(0, 0, 0);
  }
  const helioKm = _tGeo.length();
  const helioAu = helioKm / AU_KM;
  const distEarthKm = _tGeo.clone().sub(_tEarthKm).length();
  const lightMin = distEarthKm / LIGHT_SPEED_KM_S / 60;
  return {
    primaryLabel: "Now from Earth",
    primaryValue: `${(distEarthKm / AU_KM).toFixed(3)} AU · ${(distEarthKm / 1e6).toFixed(1)}M km`,
    speedValue: `${_tVel.length().toFixed(2)} km/s heliocentric`,
    sunDistValue: `${helioAu.toFixed(4)} AU · ${(helioKm / 1e6).toFixed(1)}M km`,
    signalValue: `${lightMin.toFixed(1)} min one-way`,
    illuminationValue: "Continuous heliocentric sunlight",
  };
}
