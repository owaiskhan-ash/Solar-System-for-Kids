import { Group, Matrix4, Vector3 } from "three";

/* ------------------------------------------------------------------ */
/*  Physical constants (IAU / NASA NSSDCA)                             */
/* ------------------------------------------------------------------ */

/** Exact astronomical unit by IAU 2012 Resolution B2 (km). */
export const AU_KM = 149_597_870.7;
export const AU_MILLION_KM = AU_KM / 1e6; // 149.5978707 million km
/** NASA Sun Fact Sheet volumetric mean radius (km), also IAU nominal solar radius (IAU 2015 B3). */
export const SUN_RADIUS_KM = 695_700;

/* ------------------------------------------------------------------ */
/*  Scene scaling                                                      */
/*                                                                     */
/*  Visual ("compressed") mode: heliocentric distances use a power law  */
/*  so every planet is easy to spot, and body sizes are mild power-law  */
/*  scaled (planetScale slider multiplies those sizes 0.25×–6×).        */
/*                                                                     */
/*  True-to-scale mode: a SINGLE LINEAR FACTOR (1000 scene units per AU)*/
/*  is used for EVERY heliocentric distance, EVERY moon's orbital       */
/*  distance around its parent (via real km), and EVERY body's radius   */
/*  (via real radiusKm). planetScale is bypassed so 1 unit = 1 unit.    */
/* ------------------------------------------------------------------ */

export const AU_UNITS = 65; // visual mode: nominal units per AU before power compression
export const DIST_EXP = 0.584; // visual compression exponent
export const SUN_RADIUS = 12; // visual-mode base Sun radius (scene units)

export const TRUE_AU_UNITS = 1000; // true-scale mode: exactly 1000 scene units per AU
/** km -> scene units in True to scale mode (linear, exact). */
export const kmToTrueUnits = (km: number): number => (km / AU_KM) * TRUE_AU_UNITS;
/** Real Sun radius in True to scale scene units. */
export const TRUE_SUN_RADIUS = kmToTrueUnits(SUN_RADIUS_KM); // ≈ 4.65 units

/** H overviews for the two scales. */
export const OVERVIEW_POS = new Vector3(0, 150, 360);
export const TRUE_OVERVIEW_POS = new Vector3(0, 34_000, 68_000);

/**
 * Heliocentric-to-scene offset shared by the orrery root group.
 * Everything inside the scene group lives at heliocentric coordinates;
 * the group itself is positioned at `-sceneOrigin` so the body you're
 * visiting sits near scene (0,0,0) and float32 precision stays tiny.
 */
export const sceneOrigin = new Vector3(0, 0, 0);

/** The scene group holding Sun, planets, orbits, belts and spacecraft (offset by -sceneOrigin). */
export const helioSceneRoot: { current: Group | null } = { current: null };

/** Convert AU to scene units (inside the heliocentric group) for a scale mode. */
export const auToUnits = (au: number, trueScale = false) =>
  trueScale ? au * TRUE_AU_UNITS : AU_UNITS * Math.pow(au, DIST_EXP);
export const unitsToAu = (u: number, trueScale = false) =>
  trueScale ? u / TRUE_AU_UNITS : Math.pow(u / AU_UNITS, 1 / DIST_EXP);

/** Earth radii -> visual scene units at planetScale = 1 (mild size compression). */
export const bodyRadius = (earthRadii: number) => Math.pow(earthRadii, 0.75);

const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;

/** Heliocentric Keplerian elements (J2000 heliocentric ecliptic). */
export interface HelioOrbit {
  kind: "helio";
  a: number; // semi-major axis (AU)
  e: number; // eccentricity
  i: number; // inclination to ecliptic (deg)
  node: number; // longitude of ascending node Ω (deg)
  peri: number; // longitude of perihelion ϖ (deg)
  L0: number; // mean longitude at J2000 (deg)
  period: number; // sidereal orbital period (days)
}

/** Orbit of a moon (or local satellite) around its parent planet. */
export interface MoonOrbit {
  kind: "moon";
  /** Visual orbit radius in parent visual radii at planetScale = 1 (compressed mode only). */
  distance: number;
  /** Real orbital semi-major axis around the parent's centre (km) — used in True to scale. */
  aKm: number;
  period: number; // days (negative = retrograde)
  inclination: number; // deg relative to the moon orbit plane
  phase: number; // deg at J2000
}

export type Orbit = HelioOrbit | MoonOrbit;

/* ------------------------------------------------------------------ */
/*  Keplerian position solvers                                         */
/* ------------------------------------------------------------------ */

const matrixCache = new WeakMap<HelioOrbit, Matrix4>();
export function orbitMatrix(o: HelioOrbit): Matrix4 {
  let m = matrixCache.get(o);
  if (!m) {
    const omega = o.peri - o.node; // argument of perihelion ω = ϖ − Ω
    m = new Matrix4()
      .makeRotationY(o.node * DEG)
      .multiply(new Matrix4().makeRotationX(o.i * DEG))
      .multiply(new Matrix4().makeRotationY(omega * DEG));
    matrixCache.set(o, m);
  }
  return m;
}

/** Solve Kepler's equation M = E − e sin E (Newton iterations). */
function solveEccentricAnomaly(o: HelioOrbit, days: number): number {
  const n = TWO_PI / o.period; // rad per day (derived from sidereal period)
  let M = (o.L0 * DEG - (o.peri * DEG)) + n * days;
  M = ((M % TWO_PI) + TWO_PI) % TWO_PI;
  const e = o.e;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 10; k++) {
    E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  return E;
}

/** Heliocentric distance in AU at simulation time (exact Keplerian, independent of view scale). */
export function helioDistanceAu(o: HelioOrbit, days: number): number {
  const E = solveEccentricAnomaly(o, days);
  return o.a * (1 - o.e * Math.cos(E));
}

/**
 * Heliocentric position INSIDE the heliocentric group (pure heliocentric scene
 * units, centred on the Sun at (0,0,0)). Direction from the Sun is identical in
 * both scale modes; only radial distance is scaled by auToUnits.
 */
export function helioPosition(o: HelioOrbit, days: number, out: Vector3, trueScale = false): Vector3 {
  const E = solveEccentricAnomaly(o, days);
  const e = o.e;
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  const rAu = o.a * (1 - e * Math.cos(E));
  const r = auToUnits(rAu, trueScale);
  out.set(r * Math.cos(nu), 0, -r * Math.sin(nu));
  return out.applyMatrix4(orbitMatrix(o));
}

/** Points along the full orbit ellipse (inside the heliocentric group). */
export function helioPath(o: HelioOrbit, segments = 360, trueScale = false): Vector3[] {
  const pts: Vector3[] = [];
  const m = orbitMatrix(o);
  const p = o.a * (1 - o.e * o.e);
  for (let s = 0; s <= segments; s++) {
    const nu = (s / segments) * TWO_PI;
    const rAu = p / (1 + o.e * Math.cos(nu));
    const r = auToUnits(rAu, trueScale);
    pts.push(new Vector3(r * Math.cos(nu), 0, -r * Math.sin(nu)).applyMatrix4(m));
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/*  Moon orbits around a parent body                                   */
/* ------------------------------------------------------------------ */

const moonMatrixCache = new WeakMap<MoonOrbit, Matrix4>();
export function moonMatrix(o: MoonOrbit): Matrix4 {
  let m = moonMatrixCache.get(o);
  if (!m) {
    m = new Matrix4().makeRotationX(o.inclination * DEG);
    moonMatrixCache.set(o, m);
  }
  return m;
}

/** Position of a moon relative to its parent, given the orbit radius in scene units. */
export function moonPosition(o: MoonOrbit, orbitRadiusUnits: number, days: number, out: Vector3): Vector3 {
  const theta = (o.phase + (360 * days) / o.period) * DEG;
  const d = orbitRadiusUnits;
  out.set(d * Math.cos(theta), 0, -d * Math.sin(theta));
  return out.applyMatrix4(moonMatrix(o));
}

/** Points along a moon's orbit circle, centred on the parent's origin. */
export function moonPath(o: MoonOrbit, orbitRadiusUnits: number, segments = 160): Vector3[] {
  const pts: Vector3[] = [];
  const m = moonMatrix(o);
  const d = orbitRadiusUnits;
  for (let s = 0; s <= segments; s++) {
    const t = (s / segments) * TWO_PI;
    pts.push(new Vector3(d * Math.cos(t), 0, -d * Math.sin(t)).applyMatrix4(m));
  }
  return pts;
}

/** Orbit plane tilt (rotation about Z) for a parent's moon orbits, matching rings/planet equator. */
export function moonPlaneTiltRad(parentTiltDeg: number, isEarth: boolean): number {
  // The Moon's inclination (5.145°) is quoted to the ecliptic; planets' moons to their equator.
  return isEarth ? 0 : parentTiltDeg * DEG;
}

/* ------------------------------------------------------------------ */
/*  Unified size / orbit-radius helpers used by Body, HUD, CameraRig   */
/* ------------------------------------------------------------------ */

/** Minimal structural shape of a BodyData needed for size/orbit math. */
export interface SizeLike {
  radius: number; // visual base radius (scene units at planetScale = 1)
  info: { radiusKm: number };
}

export function bodyRadiusUnits(d: SizeLike, trueScale: boolean, planetScale: number): number {
  return trueScale ? kmToTrueUnits(d.info.radiusKm) : d.radius * planetScale;
}

export function sunRadiusUnits(trueScale: boolean): number {
  return trueScale ? TRUE_SUN_RADIUS : SUN_RADIUS;
}

export function moonOrbitRadiusUnits(
  o: MoonOrbit,
  parentBaseVisualRadius: number,
  trueScale: boolean,
  planetScale: number,
): number {
  if (trueScale) return kmToTrueUnits(o.aKm);
  // Compressed mode: moon orbits scale with their parent's rendered visual size so
  // moons never detach from small planets and never intersect enlarged planets.
  return o.distance * parentBaseVisualRadius * planetScale;
}

/** Spin angle (radians) for a rotation period in hours (negative = retrograde). */
export function spinAngle(rotationHours: number, days: number, offsetDeg = 0): number {
  return ((days * 24) / rotationHours) * TWO_PI + offsetDeg * DEG;
}

/** Orbital angular speed (rad/day) at a given scene radius, from Kepler's 3rd law. */
export function angularSpeedAtRadius(units: number, trueScale = false): number {
  const au = unitsToAu(units, trueScale);
  const periodDays = 365.25636 * Math.pow(Math.max(au, 1e-6), 1.5);
  return TWO_PI / periodDays;
}

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
