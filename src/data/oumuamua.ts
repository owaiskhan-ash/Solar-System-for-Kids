import { Matrix4, Vector3 } from "three";
import { BODY_BY_ID } from "@/data/bodies";
import { AU_KM, auToUnits, helioPosition, kmToTrueUnits } from "@/lib/orbit";

/**
 * 1I/'Oumuamua (A/2017 U1) — first confirmed interstellar visitor.
 * Osculating heliocentric ecliptic elements from NASA/JPL Horizons (ICRF/J2000),
 * epoch 2017-Sep-09 00:00:00 TDB (JD 2458005.5).
 */
export const OUMUAMUA_ELEMENTS = {
  e: 1.199430685097882, // hyperbolic eccentricity (> 1 = unbound escape!)
  q: 0.2560498105485756, // perihelion distance (AU)
  aAbs: 1.28390378051856, // |a| = q / (e - 1) (AU)
  i: 122.7370629472175, // inclination to ecliptic (deg)
  node: 24.60045172950959, // Ω (deg)
  omega: 241.8453750440883, // ω (deg)
  tpDays: 6460.994981633965, // JD 2458005.994981634 - 2451545.0 (2017-Sep-09 11:52 UTC)
  nDegPerDay: 0.6774938502803574,
} as const;

export const OUMUAMUA_ID = "oumuamua";
export const OUMUAMUA_COLOR = "#e28a5f";

export const OUMUAMUA_PRESETS = [
  { id: "peri2017", label: "2017 Perihelion", shortLabel: "2017 Peri", days: 6460.995, detail: "Sep 9, 2017 · r 0.256 AU · 87.3 km/s" },
  { id: "close2017", label: "Closest to Earth", shortLabel: "2017 Close", days: 6495.5, detail: "Oct 14, 2017 · Δ 0.162 AU" },
  { id: "disc2017", label: "Discovery", shortLabel: "Disc.", days: 6501.0, detail: "Oct 19, 2017 · Pan-STARRS1" },
] as const;

const DEG = Math.PI / 180;
const _orbitMat = new Matrix4()
  .makeRotationY(OUMUAMUA_ELEMENTS.node * DEG)
  .multiply(new Matrix4().makeRotationX(OUMUAMUA_ELEMENTS.i * DEG))
  .multiply(new Matrix4().makeRotationY(OUMUAMUA_ELEMENTS.omega * DEG));

/** Solve hyperbolic Kepler equation M = e sinh H - H via Newton-Raphson. */
function solveHyperbolicAnomaly(days: number): { H: number; rAu: number; nu: number } {
  const { e, aAbs, tpDays, nDegPerDay } = OUMUAMUA_ELEMENTS;
  const M = nDegPerDay * DEG * (days - tpDays);
  let H = Math.abs(M) > 1e-6 ? Math.asinh(M / e) : M / (e - 1);
  for (let k = 0; k < 20; k++) {
    const f = e * Math.sinh(H) - H - M;
    const fp = e * Math.cosh(H) - 1;
    const dH = f / fp;
    H -= dH;
    if (Math.abs(dH) < 1e-13) break;
  }
  const rAu = aAbs * (e * Math.cosh(H) - 1);
  const nu = 2 * Math.atan2(
    Math.sqrt(e + 1) * Math.sinh(H / 2),
    Math.sqrt(e - 1) * Math.cosh(H / 2),
  );
  return { H, rAu, nu };
}

/** Heliocentric position inside `<HelioRoot>` for compressed visual or 1:1 true scale. */
export function oumuamuaHelioPosition(days: number, out: Vector3, trueScale = false): Vector3 {
  const { rAu, nu } = solveHyperbolicAnomaly(days);
  const r = auToUnits(rAu, trueScale);
  out.set(r * Math.cos(nu), 0, -r * Math.sin(nu));
  return out.applyMatrix4(_orbitMat);
}

/** Build hyperbolic trajectory curve points spanning incoming Vega branch to outgoing Pegasus branch. */
export function oumuamuaHyperbolaPath(maxAu = 42, segments = 360, trueScale = false): Vector3[] {
  const { e, q } = OUMUAMUA_ELEMENTS;
  const p = q * (1 + e);
  // True anomaly asymptote bound: cos(nu) > -1/e
  const cosLimit = Math.max(-1 / e + 1e-4, (p / maxAu - 1) / e);
  const nuMax = Math.acos(Math.max(-1, Math.min(1, cosLimit)));
  const pts: Vector3[] = [];
  for (let s = 0; s <= segments; s++) {
    const t = s / segments;
    const nu = -nuMax + t * (2 * nuMax);
    const rAu = p / (1 + e * Math.cos(nu));
    const r = auToUnits(rAu, trueScale);
    pts.push(new Vector3(r * Math.cos(nu), 0, -r * Math.sin(nu)).applyMatrix4(_orbitMat));
  }
  return pts;
}

const _velA = new Vector3();
const _velB = new Vector3();
const _oPos = new Vector3();
const _ePos = new Vector3();

export function oumuamuaVelocityKmS(days: number, out: Vector3): Vector3 {
  const dtDays = 0.01;
  oumuamuaHelioPosition(days - dtDays, _velA, true);
  oumuamuaHelioPosition(days + dtDays, _velB, true);
  const unitsToKm = AU_KM / 1000;
  return out.copy(_velB).sub(_velA).multiplyScalar(unitsToKm / (2 * dtDays * 86400));
}

export interface OumuamuaLiveStats {
  rAu: number;
  earthAu: number;
  speedKmS: number;
  status: "Inbound" | "Outbound";
}

export function getOumuamuaLiveStats(days: number): OumuamuaLiveStats {
  oumuamuaHelioPosition(days, _oPos, true);
  const rAu = _oPos.length() / 1000;
  const earth = BODY_BY_ID.get("earth");
  if (earth && earth.orbit.kind === "helio") {
    helioPosition(earth.orbit, days, _ePos, true);
  } else {
    _ePos.set(1000, 0, 0);
  }
  const earthAu = _ePos.distanceTo(_oPos) / 1000;
  const v = oumuamuaVelocityKmS(days, _velA);
  const speedKmS = v.length();
  const status = days < OUMUAMUA_ELEMENTS.tpDays ? "Inbound" : "Outbound";
  return { rAu, earthAu, speedKmS, status };
}

/** Visual length in scene units (inspectable up close in compressed mode, linear km in true scale). */
export function oumuamuaLengthUnits(trueScale: boolean, planetScale: number): number {
  if (trueScale) return Math.max(kmToTrueUnits(0.4), 0.015);
  return 1.35 * planetScale;
}

export const OUMUAMUA_INFO = {
  title: "1I/'Oumuamua",
  subtitle: "Interstellar object · ESO 3D model",
  tagline: "The first known object from another star system ever observed passing through our Solar System.",
  intro:
    "Uses ESO's official artist-impression shape model based on 2017 lightcurve observations: an unusually elongated, reddish, tumbling body (~5.8:1 ESO mesh; lightcurve estimates ~5:1 to 10:1) moving on an unbound hyperbolic escape trajectory (e = 1.199).",
  specs: [
    { label: "Dimensions (est.)", value: "~400 × 70 × 70 m" },
    { label: "Orbit type", value: "Hyperbolic (e = 1.1994)" },
    { label: "Inclination", value: "122.7° to ecliptic" },
    { label: "Perihelion", value: "0.256 AU (Sep 9, 2017)" },
    { label: "Peak speed", value: "87.3 km/s (vs Sun)" },
    { label: "Excess speed (v∞)", value: "26.3 km/s interstellar" },
    { label: "Tumble period", value: "~7.3–8.7 hours" },
    { label: "3D Model", value: "ESO / M. Kornmesser (OBJ→GLB)" },
  ],
  timeline: [
    { date: "2017 Sep 9", text: "Perihelion inside Mercury's orbit at 0.256 AU, 87.3 km/s." },
    { date: "2017 Oct 14", text: "Closest Earth pass at 0.162 AU (~63 lunar distances)." },
    { date: "2017 Oct 19", text: "Discovered by Pan-STARRS1 telescope in Hawaiʻi." },
    { date: "2018 Jan", text: "Faded beyond Hubble's detection limit as it departed." },
    { date: "Now", text: "Past Neptune's orbit, heading permanently toward Pegasus." },
  ],
} as const;
