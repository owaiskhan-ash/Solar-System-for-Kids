/**
 * High-precision orbital mechanics, attitude kinematics, eclipse shadow math
 * and live telemetry for ISS, Hubble, James Webb (JWST), and Kepler.
 *
 * Ephemeris sources:
 * - ISS (NORAD 25544) & Hubble (NORAD 20580): CelesTrak TLEs propagated via SGP4
 *   (`satellite.js`) around epoch, seamlessly continuing via J2-perturbed Keplerian
 *   elements far from epoch so multi-century clock scrubbing never decays LEO orbits.
 * - JWST (JPL Horizons -170): Geocentric state-vector table (cubic Hermite) around
 *   Sun–Earth L2 (~1.5–1.7 million km anti-Sunward), with analytical halo continuation.
 * - Kepler (JPL Horizons -227): Heliocentric state-vector table (cubic Hermite) in its
 *   372.57-day Earth-trailing heliocentric orbit, with exact Keplerian continuation.
 */

import * as THREE from "three";
import { propagate, twoline2satrec, type EciVec3 } from "satellite.js";
import { BODY_BY_ID } from "@/data/bodies";
import type { ProbeId } from "@/data/probes";
import { J2000_MS } from "@/lib/clock";
import { jwstEphemTable, keplerEphemTable, TLE_DATA } from "@/lib/ephemerisTables";
import {
  AU_KM,
  auToUnits,
  bodyRadiusUnits,
  helioPosition,
  type HelioOrbit,
} from "@/lib/orbit";

const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;
/** Mean obliquity of the J2000 ecliptic (IAU) for ECI equatorial -> J2000 ecliptic rotation. */
const OBLIQUITY_RAD = 23.4392911 * DEG;
const COS_EPS = Math.cos(OBLIQUITY_RAD);
const SIN_EPS = Math.sin(OBLIQUITY_RAD);

const EARTH_RADIUS_KM = 6371.0;
const EARTH_EQUATOR_KM = 6378.137;
const EARTH_MU_KM3_S2 = 398600.4418;
const EARTH_J2 = 1.08262668e-3;
const LIGHT_SPEED_KM_S = 299792.458;

/* ------------------------------------------------------------------ */
/*  NORAD SGP4 records + secular J2 fallback elements                  */
/* ------------------------------------------------------------------ */

const ISS_SATREC = twoline2satrec(TLE_DATA.iss[0], TLE_DATA.iss[1]);
const HST_SATREC = twoline2satrec(TLE_DATA.hubble[0], TLE_DATA.hubble[1]);

interface LeoFallback {
  epochDays: number; // J2000 days of TLE epoch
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

function buildLeoFallback(line1: string, line2: string): LeoFallback {
  const epochYr = parseInt(line1.slice(18, 20), 10);
  const year = epochYr < 57 ? 2000 + epochYr : 1900 + epochYr;
  const dayOfYear = parseFloat(line1.slice(20, 32));
  const epochMs = Date.UTC(year, 0, 1, 0, 0, 0) + (dayOfYear - 1) * 86400000;
  const epochDays = (epochMs - J2000_MS) / 86400000;

  const incDeg = parseFloat(line2.slice(8, 16));
  const raanDeg = parseFloat(line2.slice(17, 25));
  const e = parseFloat("0." + line2.slice(26, 33).trim());
  const argpDeg = parseFloat(line2.slice(34, 42));
  const mDeg = parseFloat(line2.slice(43, 51));
  const revPerDay = parseFloat(line2.slice(52, 63));

  const nRadSec = (revPerDay * TWO_PI) / 86400;
  const aKm = Math.cbrt(EARTH_MU_KM3_S2 / (nRadSec * nRadSec));
  const incRad = incDeg * DEG;
  const p = aKm * (1 - e * e);
  const j2Factor = 1.5 * EARTH_J2 * Math.pow(EARTH_EQUATOR_KM / p, 2) * (revPerDay * TWO_PI);
  const cosI = Math.cos(incRad);
  const raanDotRadDay = -j2Factor * cosI;
  const argpDotRadDay = 0.5 * j2Factor * (5 * cosI * cosI - 1);

  return {
    epochDays,
    aKm,
    e,
    incRad,
    raan0Rad: raanDeg * DEG,
    argp0Rad: argpDeg * DEG,
    m0Rad: mDeg * DEG,
    meanMotionRadDay: revPerDay * TWO_PI,
    raanDotRadDay,
    argpDotRadDay,
  };
}

const ISS_FALLBACK = buildLeoFallback(TLE_DATA.iss[0], TLE_DATA.iss[1]);
const HST_FALLBACK = buildLeoFallback(TLE_DATA.hubble[0], TLE_DATA.hubble[1]);

/** Kepler's J2000 heliocentric ecliptic orbital elements for out-of-table continuation. */
const KEPLER_HELIO_ORBIT: HelioOrbit = {
  kind: "helio",
  a: 1.0133,
  e: 0.036116,
  i: 0.4474,
  node: 100.1,
  peri: 34.14,
  L0: 147.85,
  period: 372.57,
};

/** Rotate ECI equatorial vector (km or km/s) into the upstream J2000 Ecliptic scene basis. */
function eciToScene(eci: EciVec3<number>, out: THREE.Vector3): THREE.Vector3 {
  const xEq = eci.x;
  const yEq = eci.y;
  const zEq = eci.z;
  // ECI Equatorial -> J2000 Ecliptic: X_ecl = X_eq, Y_ecl = Y_eq cos ε + Z_eq sin ε, Z_ecl = -Y_eq sin ε + Z_eq cos ε
  // Ecliptic -> Scene: x = X_ecl, y = Z_ecl (North), z = -Y_ecl
  return out.set(
    xEq,
    -yEq * SIN_EPS + zEq * COS_EPS,
    -(yEq * COS_EPS + zEq * SIN_EPS),
  );
}

/** Propagate LEO geocentric position (km) & velocity (km/s) in scene basis. */
export function leoGeocentricStateKm(
  id: "iss" | "hubble",
  days: number,
  outPosKm: THREE.Vector3,
  outVelKmS?: THREE.Vector3,
): THREE.Vector3 {
  const satrec = id === "iss" ? ISS_SATREC : HST_SATREC;
  const fb = id === "iss" ? ISS_FALLBACK : HST_FALLBACK;
  const dtDays = days - fb.epochDays;

  if (Math.abs(dtDays) <= 60) {
    const date = new Date(J2000_MS + days * 86400000);
    const pv = propagate(satrec, date);
    if (pv && pv.position && typeof pv.position !== "boolean") {
      eciToScene(pv.position, outPosKm);
      if (outVelKmS && pv.velocity && typeof pv.velocity !== "boolean") {
        eciToScene(pv.velocity, outVelKmS);
      } else if (outVelKmS) {
        outVelKmS.set(0, 0, 7.6);
      }
      return outPosKm;
    }
  }

  // Secular J2-precessing Keplerian continuation (never decays even centuries away)
  const raan = fb.raan0Rad + fb.raanDotRadDay * dtDays;
  const argp = fb.argp0Rad + fb.argpDotRadDay * dtDays;
  let M = (fb.m0Rad + fb.meanMotionRadDay * dtDays) % TWO_PI;
  if (M < 0) M += TWO_PI;
  let E = M + fb.e * Math.sin(M);
  for (let k = 0; k < 5; k++) E -= (E - fb.e * Math.sin(E) - M) / (1 - fb.e * Math.cos(E));
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sqrt1me2 = Math.sqrt(1 - fb.e * fb.e);
  const rKm = fb.aKm * (1 - fb.e * cosE);
  const xOrb = fb.aKm * (cosE - fb.e);
  const yOrb = fb.aKm * sqrt1me2 * sinE;

  const cosO = Math.cos(raan);
  const sinO = Math.sin(raan);
  const cosW = Math.cos(argp);
  const sinW = Math.sin(argp);
  const cosI = Math.cos(fb.incRad);
  const sinI = Math.sin(fb.incRad);

  const px = cosO * cosW - sinO * sinW * cosI;
  const py = sinO * cosW + cosO * sinW * cosI;
  const pz = sinW * sinI;
  const qx = -cosO * sinW - sinO * cosW * cosI;
  const qy = -sinO * sinW + cosO * cosW * cosI;
  const qz = cosW * sinI;

  eciToScene({ x: px * xOrb + qx * yOrb, y: py * xOrb + qy * yOrb, z: pz * xOrb + qz * yOrb }, outPosKm);

  if (outVelKmS) {
    const vFactor = Math.sqrt(EARTH_MU_KM3_S2 * fb.aKm) / rKm;
    const vxOrb = -vFactor * sinE;
    const vyOrb = vFactor * sqrt1me2 * cosE;
    eciToScene({ x: px * vxOrb + qx * vyOrb, y: py * vxOrb + qy * vyOrb, z: pz * vxOrb + qz * vyOrb }, outVelKmS);
  }
  return outPosKm;
}

/* ------------------------------------------------------------------ */
/*  Cubic Hermite state-vector table evaluator (JPL Horizons)          */
/* ------------------------------------------------------------------ */

function evalHermiteTable(
  tbl: Float32Array,
  days: number,
  outPosKm: THREE.Vector3,
  outVelKmS?: THREE.Vector3,
): boolean {
  const n = Math.floor(tbl.length / 7);
  if (n < 2) return false;
  const tFirst = tbl[0];
  const tLast = tbl[(n - 1) * 7];
  if (days < tFirst || days > tLast) return false;

  // Binary search on 7-float stride
  let lo = 0;
  let hi = n - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const tm = tbl[mid * 7];
    const tn = tbl[(mid + 1) * 7];
    if (days < tm) hi = mid - 1;
    else if (days > tn) lo = mid + 1;
    else {
      lo = mid;
      break;
    }
  }
  const idx = Math.min(Math.max(lo, 0), n - 2);
  const o0 = idx * 7;
  const o1 = (idx + 1) * 7;
  const t0 = tbl[o0];
  const dt = Math.max(tbl[o1] - t0, 1e-6);
  const u = THREE.MathUtils.clamp((days - t0) / dt, 0, 1);
  const u2 = u * u;
  const u3 = u2 * u;

  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;

  const px = h00 * tbl[o0 + 1] + h10 * dt * tbl[o0 + 4] + h01 * tbl[o1 + 1] + h11 * dt * tbl[o1 + 4];
  const py = h00 * tbl[o0 + 2] + h10 * dt * tbl[o0 + 5] + h01 * tbl[o1 + 2] + h11 * dt * tbl[o1 + 5];
  const pz = h00 * tbl[o0 + 3] + h10 * dt * tbl[o0 + 6] + h01 * tbl[o1 + 3] + h11 * dt * tbl[o1 + 6];
  outPosKm.set(px, py, pz);

  if (outVelKmS) {
    // Derivative wrt days -> km/day, then / 86400 -> km/s
    const dh00 = (6 * u2 - 6 * u) / dt;
    const dh10 = 3 * u2 - 4 * u + 1;
    const dh01 = (-6 * u2 + 6 * u) / dt;
    const dh11 = 3 * u2 - 2 * u;
    const invDay = 1 / 86400;
    outVelKmS.set(
      (dh00 * tbl[o0 + 1] + dh10 * tbl[o0 + 4] + dh01 * tbl[o1 + 1] + dh11 * tbl[o1 + 4]) * invDay,
      (dh00 * tbl[o0 + 2] + dh10 * tbl[o0 + 5] + dh01 * tbl[o1 + 2] + dh11 * tbl[o1 + 5]) * invDay,
      (dh00 * tbl[o0 + 3] + dh10 * tbl[o0 + 6] + dh01 * tbl[o1 + 3] + dh11 * tbl[o1 + 6]) * invDay,
    );
  }
  return true;
}

const _earthHelioTrue = new THREE.Vector3();
const _antiSunDir = new THREE.Vector3();
const _haloRight = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0);

/** JWST geocentric state vector (km, km/s) relative to Earth center in scene basis. */
export function jwstGeocentricStateKm(
  days: number,
  outPosKm: THREE.Vector3,
  outVelKmS?: THREE.Vector3,
): THREE.Vector3 {
  if (evalHermiteTable(jwstEphemTable(), days, outPosKm, outVelKmS)) {
    return outPosKm;
  }
  // Analytical Sun–Earth L2 halo continuation outside 2024–2028 table
  const earth = BODY_BY_ID.get("earth")!;
  if (earth.orbit.kind === "helio") {
    helioPosition(earth.orbit, days, _earthHelioTrue, true);
  }
  _antiSunDir.copy(_earthHelioTrue).normalize();
  _haloRight.crossVectors(_upY, _antiSunDir).normalize();
  const haloPhase = ((days - 9856.5) / 168.0) * TWO_PI;
  const l2DistKm = 1_501_000;
  const ampInPlaneKm = 680_000;
  const ampOutPlaneKm = 395_000;
  outPosKm
    .copy(_antiSunDir)
    .multiplyScalar(l2DistKm + 140_000 * Math.cos(haloPhase))
    .addScaledVector(_haloRight, ampInPlaneKm * Math.sin(haloPhase))
    .addScaledVector(_upY, ampOutPlaneKm * Math.cos(haloPhase + 0.6));
  if (outVelKmS) {
    outVelKmS.set(0, 0, 0.45);
  }
  return outPosKm;
}

/** Kepler heliocentric state vector (km, km/s) relative to Sun center in scene basis. */
export function keplerHelioStateKm(
  days: number,
  outPosKm: THREE.Vector3,
  outVelKmS?: THREE.Vector3,
): THREE.Vector3 {
  if (evalHermiteTable(keplerEphemTable(), days, outPosKm, outVelKmS)) {
    return outPosKm;
  }
  // Analytical Keplerian continuation outside 2023–2030 table (1000 true units = 1 AU)
  helioPosition(KEPLER_HELIO_ORBIT, days, outPosKm, true);
  outPosKm.multiplyScalar(AU_KM / 1000);
  if (outVelKmS) {
    const dt = 0.05;
    helioPosition(KEPLER_HELIO_ORBIT, days + dt, outVelKmS, true);
    outVelKmS.multiplyScalar(AU_KM / 1000).sub(outPosKm).multiplyScalar(1 / (dt * 86400));
  }
  return outPosKm;
}

/* ------------------------------------------------------------------ */
/*  Scene-space & heliocentric-group positions + scale radii           */
/* ------------------------------------------------------------------ */

/**
 * Base bounding radii in compressed sightseeing mode (planetScale = 1×).
 * Ordered strictly by real physical dimensions within each orbital regime,
 * while guaranteeing zero overlap with Earth's atmosphere (1.05×) or Moon (4.2×).
 */
export const PROBE_BASE_RADIUS: Record<ProbeId, number> = {
  iss: 0.088, // largest human structure in space (109 m), orbiting at 1.18 R_Earth
  hubble: 0.052, // 13.2 m observatory, orbiting at 1.35 R_Earth
  jwst: 0.25, // 21.2 m observatory out at Sun–Earth L2 (~9.6 R_Earth anti-Sunward)
  kepler: 0.42, // 4.7 m observatory in independent 1.013 AU heliocentric orbit
};

/**
 * Miniature proportional markers in True to scale mode (1000 units = 1 AU).
 * Earth's radius is 0.04259 units; ISS orbits at 0.04542 units (0.00283 units above
 * Earth surface), so ISS/Hubble markers are < 0.00058 units and NEVER touch Earth's clouds!
 */
export const PROBE_TRUE_RADIUS: Record<ProbeId, number> = {
  iss: 0.00056,
  hubble: 0.00032,
  jwst: 0.0046,
  kepler: 0.0075,
};

export function probeRadiusUnits(id: ProbeId, trueScale: boolean, planetScale: number): number {
  return trueScale ? PROBE_TRUE_RADIUS[id] : PROBE_BASE_RADIUS[id] * planetScale;
}

const _earthHelio = new THREE.Vector3();
const _geoKm = new THREE.Vector3();
const _helioKm = new THREE.Vector3();

/**
 * Position inside the heliocentric coordinate system (Sun at (0,0,0), scene units).
 * Used by CameraRig floating-origin rebasing AND subtracted in float64 for crisp rendering!
 */
export function probeHelioPosition(
  id: ProbeId,
  days: number,
  trueScale: boolean,
  ps: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const earth = BODY_BY_ID.get("earth")!;
  if (id === "iss" || id === "hubble") {
    if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, _earthHelio, trueScale);
    leoGeocentricStateKm(id, days, _geoKm);
    if (trueScale) {
      // Exact 1:1 km conversion (~6,794 km for ISS, ~6,855 km for Hubble)
      return out.copy(_earthHelio).addScaledVector(_geoKm, 1000 / AU_KM);
    }
    // Compressed mode: preserve exact 3D SGP4 orbital plane & phase just above Earth's 1.05× atmosphere
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const orbitMult = id === "iss" ? 1.19 : 1.36;
    _geoKm.normalize().multiplyScalar(earthVisualR * orbitMult);
    return out.copy(_earthHelio).add(_geoKm);
  }

  if (id === "jwst") {
    if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, _earthHelio, trueScale);
    jwstGeocentricStateKm(days, _geoKm);
    if (trueScale) {
      // Exact 1:1 km conversion (~1.50–1.70 million km anti-Sunward at L2)
      return out.copy(_earthHelio).addScaledVector(_geoKm, 1000 / AU_KM);
    }
    // Compressed mode: preserve exact 3D JPL Horizons L2 halo direction & breathing amplitude
    // Moon sits at 4.2 × earthVisualR; real L2 is ~3.9× Moon distance -> place cleanly beyond Moon!
    const rKm = _geoKm.length();
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const baseL2Units = (earthVisualR * 6.4 + 2.8) * (rKm / 1_550_000);
    _geoKm.normalize().multiplyScalar(baseL2Units);
    return out.copy(_earthHelio).add(_geoKm);
  }

  // Kepler Space Telescope: heliocentric Earth-trailing orbit
  keplerHelioStateKm(days, _helioKm);
  const rAu = _helioKm.length() / AU_KM;
  const units = auToUnits(rAu, trueScale);
  return out.copy(_helioKm).normalize().multiplyScalar(units);
}

/* ------------------------------------------------------------------ */
/*  Realistic 3D Spacecraft Attitude & Earth Umbra Shadow              */
/* ------------------------------------------------------------------ */

const _velKm = new THREE.Vector3();
const _posKm = new THREE.Vector3();
const _sunDir = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

/** Cygnus–Lyra target direction in scene basis (ecliptic lon ≈ 309°, lat ≈ +64.8°). */
const CYGNUS_DIR = new THREE.Vector3(
  Math.cos(64.8 * DEG) * Math.cos(309 * DEG),
  Math.sin(64.8 * DEG),
  -Math.cos(64.8 * DEG) * Math.sin(309 * DEG),
).normalize();

/**
 * Computes physically realistic spacecraft attitude in the scene frame:
 * - ISS: LVLH attitude — Cupola (-Y) nadir toward Earth center, modules (+Z) along velocity, truss (X) port/stbd.
 * - JWST: Sunshield hot side (-Y) locked toward the Sun, 18-segment mirror (+Z) sweeping anti-Sunward.
 * - Hubble: Optical tube (+Z) aimed toward deep-space target away from Sun/Earth, SA-III wings rolled to Sun.
 * - Kepler: Schmidt photometer (+Z) aimed at the Cygnus–Lyra star field, solar shroud facing the Sun.
 */
export function computeSpacecraftQuaternion(
  id: ProbeId,
  days: number,
  helioPosUnits: THREE.Vector3,
  outQuat: THREE.Quaternion,
): THREE.Quaternion {
  // Unit vector from spacecraft toward the Sun (Sun is at heliocentric origin)
  _sunDir.copy(helioPosUnits).negate();
  if (_sunDir.lengthSq() < 1e-12) _sunDir.set(-1, 0, 0);
  else _sunDir.normalize();

  if (id === "iss") {
    leoGeocentricStateKm("iss", days, _posKm, _velKm);
    // +Y = zenith (radially away from Earth), so -Y (Cupola) points straight to Earth nadir!
    _yAxis.copy(_posKm).normalize();
    // +Z = along orbital velocity projected perpendicular to radial
    _zAxis.copy(_velKm).addScaledVector(_yAxis, -_velKm.dot(_yAxis)).normalize();
    if (_zAxis.lengthSq() < 1e-8) _zAxis.set(0, 0, 1);
    _xAxis.crossVectors(_yAxis, _zAxis).normalize();
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
    return outQuat.setFromRotationMatrix(_mat4);
  }

  if (id === "jwst") {
    // -Y = toward Sun => +Y = anti-Sunward (cold mirror side)
    _yAxis.copy(_sunDir).negate();
    // Slowly sweep boresight (+Z) around the anti-Sun axis across the sky as L2 orbits
    const sweepAngle = (days * 0.0172) % TWO_PI;
    const ref = Math.abs(_yAxis.y) < 0.9 ? _upY : _xAxis.set(1, 0, 0);
    _xAxis.crossVectors(ref, _yAxis).normalize();
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    // Rotate (X, Z) around +Y by sweepAngle
    const c = Math.cos(sweepAngle);
    const s = Math.sin(sweepAngle);
    const rx = _xAxis.x * c + _zAxis.x * s;
    const ry = _xAxis.y * c + _zAxis.y * s;
    const rz = _xAxis.z * c + _zAxis.z * s;
    _xAxis.set(rx, ry, rz).normalize();
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
    return outQuat.setFromRotationMatrix(_mat4);
  }

  if (id === "hubble") {
    leoGeocentricStateKm("hubble", days, _posKm, _velKm);
    // Point +Z toward a deep-space target away from both Sun and Earth limb
    _zAxis.copy(_posKm).normalize().addScaledVector(_sunDir, -0.85);
    _zAxis.y += 0.35;
    _zAxis.normalize();
    // Roll around +Z so solar array normals (±Z/wing span X) face the Sun cleanly
    _xAxis.crossVectors(_sunDir, _zAxis);
    if (_xAxis.lengthSq() < 1e-6) _xAxis.set(1, 0, 0);
    else _xAxis.normalize();
    _yAxis.crossVectors(_zAxis, _xAxis).normalize();
    _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
    return outQuat.setFromRotationMatrix(_mat4);
  }

  // Kepler: +Z boresight locked onto Cygnus–Lyra field; roll so solar shroud faces Sun
  _zAxis.copy(CYGNUS_DIR);
  _yAxis.copy(_sunDir).addScaledVector(_zAxis, -_sunDir.dot(_zAxis));
  if (_yAxis.lengthSq() < 1e-6) _yAxis.set(1, 0, 0);
  else _yAxis.normalize();
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();
  _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
  return outQuat.setFromRotationMatrix(_mat4);
}

/**
 * Computes solar illumination factor [0..1] for LEO spacecraft (ISS & Hubble),
 * accounting for Earth's cylindrical/penumbral shadow cone every ~93-minute orbit!
 */
export function leoSunlightFactor(id: ProbeId, days: number): number {
  if (id !== "iss" && id !== "hubble") return 1.0;
  const earth = BODY_BY_ID.get("earth")!;
  if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, _earthHelioTrue, true);
  // Unit vector from Earth toward Sun
  const toSun = _antiSunDir.copy(_earthHelioTrue).negate().normalize();
  leoGeocentricStateKm(id, days, _posKm);
  const projAlongSun = _posKm.dot(toSun);
  if (projAlongSun >= 0) return 1.0; // dayside of Earth
  const perpSq = Math.max(0, _posKm.lengthSq() - projAlongSun * projAlongSun);
  const perpKm = Math.sqrt(perpSq);
  // Smooth 140 km atmospheric penumbra transition around Earth's 6,371 km shadow cylinder
  return THREE.MathUtils.smoothstep(perpKm, EARTH_RADIUS_KM - 60, EARTH_RADIUS_KM + 110);
}

/* ------------------------------------------------------------------ */
/*  Orbital Path Generators (for 3D Orbit Lines)                       */
/* ------------------------------------------------------------------ */

export function getSpacecraftOrbitPoints(
  id: ProbeId,
  days: number,
  trueScale: boolean,
  ps: number,
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const earth = BODY_BY_ID.get("earth")!;
  const earthHelio = new THREE.Vector3();
  if (earth.orbit.kind === "helio") helioPosition(earth.orbit, days, earthHelio, trueScale);

  if (id === "iss" || id === "hubble") {
    // Sample one full ~95-minute LEO revolution around current epoch relative to Earth's current position
    const periodDays = id === "iss" ? 92.88 / 1440 : 95.4 / 1440;
    const steps = 128;
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    const mult = id === "iss" ? 1.19 : 1.36;
    const tmp = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const t = days + (i / steps - 0.5) * periodDays;
      leoGeocentricStateKm(id, t, tmp);
      if (trueScale) {
        pts.push(earthHelio.clone().addScaledVector(tmp, 1000 / AU_KM));
      } else {
        pts.push(earthHelio.clone().add(tmp.normalize().multiplyScalar(earthVisualR * mult)));
      }
    }
    return pts;
  }

  if (id === "jwst") {
    // Sample one full 168-day halo loop in the Sun–Earth rotating L2 frame so the closed 3D halo ring reads clearly!
    const steps = 120;
    const tmp = new THREE.Vector3();
    const eThen = new THREE.Vector3();
    const qRot = new THREE.Quaternion();
    const curAntiSun = earthHelio.clone().normalize();
    const earthVisualR = bodyRadiusUnits(earth, false, ps);
    for (let i = 0; i <= steps; i++) {
      const t = days + (i / steps - 0.5) * 168.0;
      if (earth.orbit.kind === "helio") helioPosition(earth.orbit, t, eThen, true);
      const thenAntiSun = eThen.normalize();
      qRot.setFromUnitVectors(thenAntiSun, curAntiSun);
      jwstGeocentricStateKm(t, tmp);
      tmp.applyQuaternion(qRot);
      if (trueScale) {
        pts.push(earthHelio.clone().addScaledVector(tmp, 1000 / AU_KM));
      } else {
        const rKm = tmp.length();
        const units = (earthVisualR * 6.4 + 2.8) * (rKm / 1_550_000);
        pts.push(earthHelio.clone().add(tmp.normalize().multiplyScalar(units)));
      }
    }
    return pts;
  }

  // Kepler: full 372.57-day heliocentric orbit around the Sun
  const steps = 240;
  const tmp = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = days + (i / steps) * 372.57;
    keplerHelioStateKm(t, tmp);
    const rAu = tmp.length() / AU_KM;
    pts.push(tmp.clone().normalize().multiplyScalar(auToUnits(rAu, trueScale)));
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/*  Live Telemetry Readout for HUD Dossier                             */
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
  const earth = BODY_BY_ID.get("earth")!;
  if (earth.orbit.kind === "helio") {
    helioPosition(earth.orbit, days, _tEarthKm, true);
    _tEarthKm.multiplyScalar(AU_KM / 1000);
  }

  if (id === "iss" || id === "hubble") {
    leoGeocentricStateKm(id, days, _tGeo, _tVel);
    const rKm = _tGeo.length();
    const altKm = Math.max(120, rKm - EARTH_RADIUS_KM);
    const speedKmS = _tVel.length();
    const sunFactor = leoSunlightFactor(id, days);
    const helioAu = _tEarthKm.clone().add(_tGeo).length() / AU_KM;
    const lightMs = (altKm / LIGHT_SPEED_KM_S) * 1000;
    return {
      primaryLabel: "Live altitude",
      primaryValue: `${altKm.toFixed(1)} km above Earth (${rKm.toFixed(0)} km geocentric)`,
      speedValue: `${speedKmS.toFixed(2)} km/s (${Math.round(speedKmS * 3600).toLocaleString()} km/h)`,
      sunDistValue: `${helioAu.toFixed(4)} AU`,
      signalValue: `${lightMs.toFixed(1)} ms one-way`,
      illuminationValue: sunFactor > 0.8 ? "In direct sunlight" : sunFactor < 0.15 ? "Orbital night (Earth umbra)" : "Terminator sunrise / sunset",
    };
  }

  if (id === "jwst") {
    jwstGeocentricStateKm(days, _tGeo, _tVel);
    const distEarthKm = _tGeo.length();
    const helioVecKm = _tEarthKm.clone().add(_tGeo);
    const helioAu = helioVecKm.length() / AU_KM;
    const lightSec = distEarthKm / LIGHT_SPEED_KM_S;
    return {
      primaryLabel: "Now from Earth",
      primaryValue: `${(distEarthKm / 1e6).toFixed(3)}M km (${(distEarthKm / 384400).toFixed(1)}× Moon dist)`,
      speedValue: `~30.1 km/s helio (${_tVel.length().toFixed(2)} km/s rel. Earth)`,
      sunDistValue: `${helioAu.toFixed(4)} AU · ${(helioVecKm.length() / 1e6).toFixed(1)}M km`,
      signalValue: `${lightSec.toFixed(2)} s one-way (${(lightSec * 2).toFixed(1)} s RTT)`,
      illuminationValue: "Continuous sunlight (shadow-free L2 halo)",
    };
  }

  // Kepler
  keplerHelioStateKm(days, _tGeo, _tVel);
  const helioKm = _tGeo.length();
  const helioAu = helioKm / AU_KM;
  const distEarthKm = _tGeo.clone().sub(_tEarthKm).length();
  const distEarthAu = distEarthKm / AU_KM;
  const lightMin = distEarthKm / LIGHT_SPEED_KM_S / 60;
  return {
    primaryLabel: "Now from Earth",
    primaryValue: `${distEarthAu.toFixed(3)} AU · ${(distEarthKm / 1e6).toFixed(1)}M km`,
    speedValue: `${_tVel.length().toFixed(2)} km/s heliocentric`,
    sunDistValue: `${helioAu.toFixed(4)} AU · ${(helioKm / 1e6).toFixed(1)}M km`,
    signalValue: `${lightMin.toFixed(1)} min one-way`,
    illuminationValue: "Continuous heliocentric sunlight",
  };
}
