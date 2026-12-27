import { Matrix4, Vector3 } from "three";

/* ------------------------------------------------------------------ */
/*  Scene scaling                                                      */
/*  Real solar-system distances are compressed with a power law so    */
/*  every world stays visible while preserving ordering & proportion. */
/* ------------------------------------------------------------------ */
export const AU_UNITS = 65; // scene units for 1 AU (before compression)
export const DIST_EXP = 0.584; // compression exponent
export const SUN_RADIUS = 12;

export const auToUnits = (au: number) => AU_UNITS * Math.pow(au, DIST_EXP);
export const unitsToAu = (u: number) => Math.pow(u / AU_UNITS, 1 / DIST_EXP);
/** Earth radii -> scene units (mild compression so giants don't dwarf everything) */
export const bodyRadius = (earthRadii: number) => Math.pow(earthRadii, 0.75);

const DEG = Math.PI / 180;

/** Heliocentric Keplerian elements (J2000) */
export interface HelioOrbit {
  kind: "helio";
  a: number; // semi-major axis (AU)
  e: number; // eccentricity
  i: number; // inclination (deg)
  node: number; // longitude of ascending node Ω (deg)
  peri: number; // longitude of perihelion ϖ (deg)
  L0: number; // mean longitude at J2000 (deg)
  period: number; // sidereal period (days)
}

/** Simplified circular orbit around a parent body */
export interface MoonOrbit {
  kind: "moon";
  distance: number; // in parent radii (visual)
  period: number; // days (negative = retrograde)
  inclination: number; // deg
  phase: number; // deg
}

export type Orbit = HelioOrbit | MoonOrbit;

const matrixCache = new WeakMap<HelioOrbit, Matrix4>();
export function orbitMatrix(o: HelioOrbit): Matrix4 {
  let m = matrixCache.get(o);
  if (!m) {
    const omega = o.peri - o.node; // argument of perihelion
    m = new Matrix4()
      .makeRotationY(o.node * DEG)
      .multiply(new Matrix4().makeRotationX(o.i * DEG))
      .multiply(new Matrix4().makeRotationY(omega * DEG));
    matrixCache.set(o, m);
  }
  return m;
}

/** Solve Kepler's equation and return the scene-space heliocentric position. */
export function helioPosition(o: HelioOrbit, days: number, out: Vector3): Vector3 {
  const n = 360 / o.period;
  let M = ((o.L0 - o.peri + n * days) % 360) * DEG;
  if (M < 0) M += Math.PI * 2;
  const e = o.e;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 8; k++) {
    const f = E - e * Math.sin(E) - M;
    E -= f / (1 - e * Math.cos(E));
  }
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  const rAu = o.a * (1 - e * Math.cos(E));
  const r = auToUnits(rAu);
  out.set(r * Math.cos(nu), 0, -r * Math.sin(nu));
  return out.applyMatrix4(orbitMatrix(o));
}

/** Points along the full ellipse (for orbit paths) */
export function helioPath(o: HelioOrbit, segments = 360): Vector3[] {
  const pts: Vector3[] = [];
  const m = orbitMatrix(o);
  const p = o.a * (1 - o.e * o.e);
  for (let s = 0; s <= segments; s++) {
    const nu = (s / segments) * Math.PI * 2;
    const rAu = p / (1 + o.e * Math.cos(nu));
    const r = auToUnits(rAu);
    pts.push(new Vector3(r * Math.cos(nu), 0, -r * Math.sin(nu)).applyMatrix4(m));
  }
  return pts;
}

const moonMatrixCache = new WeakMap<MoonOrbit, Matrix4>();
function moonMatrix(o: MoonOrbit) {
  let m = moonMatrixCache.get(o);
  if (!m) {
    m = new Matrix4().makeRotationX(o.inclination * DEG);
    moonMatrixCache.set(o, m);
  }
  return m;
}

/** Position of a moon relative to its parent (scene units). */
export function moonPosition(o: MoonOrbit, parentRadius: number, days: number, out: Vector3): Vector3 {
  const theta = (o.phase + (360 * days) / o.period) * DEG;
  const d = o.distance * parentRadius;
  out.set(d * Math.cos(theta), 0, -d * Math.sin(theta));
  return out.applyMatrix4(moonMatrix(o));
}

export function moonPath(o: MoonOrbit, parentRadius: number, segments = 128): Vector3[] {
  const pts: Vector3[] = [];
  const m = moonMatrix(o);
  const d = o.distance * parentRadius;
  for (let s = 0; s <= segments; s++) {
    const t = (s / segments) * Math.PI * 2;
    pts.push(new Vector3(d * Math.cos(t), 0, -d * Math.sin(t)).applyMatrix4(m));
  }
  return pts;
}

/** Spin angle (radians) for a rotation period in hours (negative = retrograde). */
export function spinAngle(rotationHours: number, days: number): number {
  return ((days * 24) / rotationHours) * Math.PI * 2;
}

/** Orbital angular speed (rad/day) at a given scene radius, from Kepler's 3rd law. */
export function angularSpeedAtRadius(units: number): number {
  const au = unitsToAu(units);
  const periodDays = 365.25 * Math.pow(au, 1.5);
  return (Math.PI * 2) / periodDays;
}

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
