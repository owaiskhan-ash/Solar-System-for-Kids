/**
 * Astrophysical rotation-powered pulsar model (exact CGS & SI formulas).
 *
 * Theoretical foundations:
 *  - Goldreich & Julian (1969): Unipolar inductor, n_GJ = Ω B / (2π c e), light cylinder R_LC = c / Ω
 *  - Spitkovsky (2006): Oblique force-free magnetosphere spin-down L_sd = (μ^2 Ω^4 / c^3)(1 + sin^2 α)
 *  - Rankin (1983) / Gil et al.: Dipole radio beam opening angle ρ ≈ (3/2) sqrt(r_em / R_LC)
 *  - Chen & Ruderman (1993): Pair-production pulsar death line B_12 / P^2 ≈ 0.17
 *
 * Verified real pulsar presets:
 *  - Crab Pulsar (PSR B0531+21): P = 33.4 ms, B ≈ 3.8×10^12 G, n = 2.50, L_sd ≈ 4.5×10^38 erg/s
 *  - Vela Pulsar (PSR B0833-45): P = 89.3 ms, B ≈ 3.4×10^12 G, n = 1.40, famous glitcher
 *  - PSR J1748-2446ad (Fastest known MSP): P = 1.395 ms (716 Hz), B ≈ 2.0×10^8 G, v_eq ≈ 0.17–0.24 c
 */

export const C_SI = 2.99792458e8; // m/s
export const C_CGS = 2.99792458e10; // cm/s
export const G_SI = 6.6743e-11; // m^3 kg^-1 s^-2
export const M_SUN_KG = 1.98847e30; // kg
export const L_SUN_ERG = 3.828e33; // erg/s
export const E_CHARGE_ESU = 4.80320425e-10; // statcoulomb (esu)
export const M_E_CGS = 9.1093837015e-28; // g
export const STATVOLT_TO_VOLT = 299.792458; // 1 statV = 299.792458 V

export type PulsarPresetId = "crab" | "vela" | "msp";

export interface PulsarParams {
  /** Base-10 log of spin period in seconds (-2.86 for 1.395 ms up to 0.3 for 2 s). */
  logPeriodSec: number;
  /** Base-10 log of equatorial surface dipole field in Gauss (8.0 to 13.5). */
  logB: number;
  /** Neutron star mass in solar masses (1.2 to 2.2). */
  massSolar: number;
  /** Neutron star radius in km (10.0 to 13.5). */
  radiusKm: number;
  /** Magnetic obliquity α in degrees (angle between spin axis and magnetic dipole axis). */
  obliquityDeg: number;
  /** Radio emission altitude in units of stellar radii (r_em / R, typically 10–60). */
  emissionAltR: number;
  /** Observed/effective braking index n (3.0 = pure dipole, 2.50 = Crab, 1.40 = Vela). */
  brakingIndex: number;
}

export interface PulsarPreset {
  id: PulsarPresetId;
  name: string;
  designation: string;
  subtitle: string;
  params: PulsarParams;
}

export const PULSAR_PRESETS: Record<PulsarPresetId, PulsarPreset> = {
  crab: {
    id: "crab",
    name: "Crab Pulsar",
    designation: "PSR B0531+21",
    subtitle: "33.4 ms · 29.9 Hz · SN 1054 remnant · 6,500 ly",
    params: {
      logPeriodSec: Math.log10(0.0334),
      logB: Math.log10(3.8e12),
      massSolar: 1.4,
      radiusKm: 11.2,
      obliquityDeg: 45,
      emissionAltR: 28,
      brakingIndex: 2.5,
    },
  },
  vela: {
    id: "vela",
    name: "Vela Pulsar",
    designation: "PSR B0833-45",
    subtitle: "89.3 ms · 11.2 Hz · 20 TeV γ-ray · 960 ly",
    params: {
      logPeriodSec: Math.log10(0.08933),
      logB: Math.log10(3.4e12),
      massSolar: 1.45,
      radiusKm: 11.5,
      obliquityDeg: 53,
      emissionAltR: 35,
      brakingIndex: 1.4,
    },
  },
  msp: {
    id: "msp",
    name: "Terzan 5 ad",
    designation: "PSR J1748-2446ad",
    subtitle: "1.395 ms · 716 Hz · Fastest known pulsar · 18,000 ly",
    params: {
      logPeriodSec: Math.log10(0.001395),
      logB: Math.log10(2.0e8),
      massSolar: 1.7,
      radiusKm: 11.8,
      obliquityDeg: 60,
      emissionAltR: 4.2,
      brakingIndex: 3.0,
    },
  },
};

export interface PulsarMetrics {
  periodSec: number;
  periodMs: number;
  freqHz: number;
  omegaRadS: number;
  bEqGauss: number;
  bPolarGauss: number;
  schwarzschildKm: number;
  compactness: number;
  gravitationalRedshift: number;
  equatorialVelC: number;
  lightCylinderKm: number;
  lightCylinderR: number;
  polarCapAngleDeg: number;
  polarCapRadiusM: number;
  beamHalfAngleDeg: number;
  goldreichJulianDensity: number; // cm^-3
  polarCapVoltageV: number; // Volts
  maxLorentzGamma: number;
  spindownErgS: number;
  spindownSolar: number;
  pDot: number;
  charAgeYears: number;
  aboveDeathLine: boolean;
  deathRatio: number;
}

export function computePulsarMetrics(p: PulsarParams): PulsarMetrics {
  const periodSec = Math.pow(10, p.logPeriodSec);
  const periodMs = periodSec * 1000;
  const freqHz = 1 / periodSec;
  const omegaRadS = (2 * Math.PI) / periodSec;

  const bEqGauss = Math.pow(10, p.logB);
  const bPolarGauss = 2 * bEqGauss;

  const massKg = p.massSolar * M_SUN_KG;
  const radiusM = p.radiusKm * 1e3;
  const radiusCm = p.radiusKm * 1e5;

  const schwarzschildM = (2 * G_SI * massKg) / (C_SI * C_SI);
  const schwarzschildKm = schwarzschildM / 1e3;
  const compactness = Math.min(0.85, schwarzschildM / radiusM);
  const gravitationalRedshift = 1 / Math.sqrt(Math.max(0.05, 1 - compactness)) - 1;

  // Equatorial linear speed v_eq / c
  const equatorialVelC = (omegaRadS * radiusM) / C_SI;

  // Light cylinder radius R_LC = c / Ω
  const lightCylinderKm = C_SI / omegaRadS / 1e3;
  const lightCylinderR = lightCylinderKm / p.radiusKm;

  // Polar cap angular radius θ_pc = arcsin(sqrt(R / R_LC))
  const sinThetaPc = Math.sqrt(Math.min(0.95, p.radiusKm / lightCylinderKm));
  const polarCapAngleRad = Math.asin(sinThetaPc);
  const polarCapAngleDeg = (polarCapAngleRad * 180) / Math.PI;
  const polarCapRadiusM = p.radiusKm * 1000 * sinThetaPc;

  // Dipole tangent radio beam half-opening angle ρ ≈ (3/2) sqrt(r_em / R_LC)
  const effectiveAltR = Math.min(p.emissionAltR, lightCylinderR * 0.72);
  const beamHalfAngleRad = Math.min(0.85, 1.5 * Math.sqrt(effectiveAltR / Math.max(1.2, lightCylinderR)));
  const beamHalfAngleDeg = (beamHalfAngleRad * 180) / Math.PI;

  // Goldreich-Julian charge density n_GJ = Ω B_p / (2π c e) [cm^-3]
  const goldreichJulianDensity = (omegaRadS * bPolarGauss) / (2 * Math.PI * C_CGS * E_CHARGE_ESU);

  // Unipolar inductor polar cap potential drop ΔΦ = Ω^2 B_p R^3 / (2 c^2) [statV -> V]
  const r3 = Math.pow(radiusCm, 3);
  const deltaPhiStatV = (omegaRadS * omegaRadS * bPolarGauss * r3) / (2 * C_CGS * C_CGS);
  const polarCapVoltageV = deltaPhiStatV * STATVOLT_TO_VOLT;

  // Primary particle maximum Lorentz factor γ_max = e ΔΦ / (m_e c^2)
  const maxLorentzGamma = (E_CHARGE_ESU * deltaPhiStatV) / (M_E_CGS * C_CGS * C_CGS);

  // Spitkovsky (2006) force-free magnetosphere spin-down luminosity
  const mu = bEqGauss * r3;
  const alphaRad = (p.obliquityDeg * Math.PI) / 180;
  const sinA = Math.sin(alphaRad);
  const spindownErgS = ((mu * mu * Math.pow(omegaRadS, 4)) / Math.pow(C_CGS, 3)) * (1 + sinA * sinA);
  const spindownSolar = spindownErgS / L_SUN_ERG;

  // Relativistic moment of inertia I ≈ (2/5) M R^2 (1 + 0.21 β) in CGS
  const momentI = 0.4 * (massKg * 1e3) * radiusCm * radiusCm * (1 + 0.21 * compactness);
  const pDot = (spindownErgS * Math.pow(periodSec, 3)) / (4 * Math.PI * Math.PI * momentI);
  const charAgeSec = periodSec / Math.max(1e-35, 2 * pDot);
  const charAgeYears = charAgeSec / (365.25 * 86400);

  // Chen & Ruderman (1993) pair-production death line: B_12 / P^2 >= 0.17
  const deathRatio = (bEqGauss / 1e12) / (periodSec * periodSec) / 0.17;
  const aboveDeathLine = deathRatio >= 1.0;

  return {
    periodSec,
    periodMs,
    freqHz,
    omegaRadS,
    bEqGauss,
    bPolarGauss,
    schwarzschildKm,
    compactness,
    gravitationalRedshift,
    equatorialVelC,
    lightCylinderKm,
    lightCylinderR,
    polarCapAngleDeg,
    polarCapRadiusM,
    beamHalfAngleDeg,
    goldreichJulianDensity,
    polarCapVoltageV,
    maxLorentzGamma,
    spindownErgS,
    spindownSolar,
    pDot,
    charAgeYears,
    aboveDeathLine,
    deathRatio,
  };
}

/**
 * Evaluate a 3D point on a closed force-free dipole field line with subtle relativistic
 * sweep-back near the light cylinder (Deutsch / Spitkovsky retardation lag Δφ ∝ -(r/R_LC)^2).
 */
export function evalPulsarClosedLoop(
  t: number,
  rMax: number,
  phi0: number,
  rLightCylVis: number,
  starRadius = 1.0,
): [number, number, number] {
  const sinMin = Math.sqrt(Math.min(0.95, (starRadius * 0.97) / Math.max(starRadius * 1.06, rMax)));
  const thetaMin = Math.asin(sinMin);
  const theta = thetaMin + (Math.PI - 2 * thetaMin) * t;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const r = Math.max(starRadius * 0.97, rMax * sinT * sinT);

  // Relativistic sweep-back drag increases smoothly toward the light cylinder
  const ratio = r / Math.max(2.0, rLightCylVis);
  const sweepLag = -0.52 * ratio * ratio * sinT;
  const phi = phi0 + sweepLag;

  return [r * sinT * Math.cos(phi), r * cosT, r * sinT * Math.sin(phi)];
}

/**
 * Evaluate an open polar magnetic field line that exits the polar cap, crosses the
 * light cylinder, and winds backwards into an Archimedean Parker spiral pulsar wind.
 */
export function evalPulsarOpenSpiral(
  t: number, // 0 at polar cap surface -> 1 in outer wind
  phi0: number,
  hemisphere: 1 | -1,
  polarAngleRad: number,
  rLightCylVis: number,
  maxRadius = 10.5,
): [number, number, number] {
  const r = 1.0 + t * (maxRadius - 1.0);
  // Field line flares smoothly from polar cap colatitude outward toward mid-latitudes
  const flare = polarAngleRad + (0.68 - polarAngleRad) * Math.pow(t, 0.72);
  const theta = hemisphere > 0 ? flare : Math.PI - flare;
  // Parker spiral sweep-back: Δφ = -Ω r / c = -(r - 1) / R_LC
  const phi = phi0 - ((r - 1.0) / Math.max(2.2, rLightCylVis)) * 1.15;

  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  return [r * sinT * Math.cos(phi), r * cosT, r * sinT * Math.sin(phi)];
}

/**
 * Compute instantaneous observed lighthouse beam flux [0..1] given the angle between
 * the magnetic dipole axis mHat and observer line-of-sight oHat, plus beam half-angle ρ.
 * Models a bright inner curvature-radiation core + wider conal shoulder (Rankin 1983).
 */
export function evalLighthouseFlux(cosAngle: number, beamHalfAngleRad: number): {
  total: number;
  isMainPole: boolean;
} {
  const absCos = Math.abs(cosAngle);
  const angle = Math.acos(Math.min(1, absCos));
  const rho = Math.max(0.12, Math.min(0.65, beamHalfAngleRad));
  // Sharp inner core + broader synchrotron cone
  const core = Math.exp(-Math.pow(angle / (rho * 0.42), 2));
  const cone = 0.45 * Math.exp(-Math.pow((angle - rho * 0.55) / (rho * 0.36), 2));
  // Interpulse (opposite pole) is slightly weaker (~72%) just like the Crab Pulsar!
  const poleWeight = cosAngle >= 0 ? 1.0 : 0.72;
  return {
    total: Math.min(1, (core + cone) * poleWeight),
    isMainPole: cosAngle >= 0,
  };
}

export function fmtSci(val: number, digits = 2): string {
  if (!Number.isFinite(val) || val === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(val)));
  const mant = val / Math.pow(10, exp);
  const supMap: Record<string, string> = {
    "-": "⁻",
    "0": "⁰",
    "1": "¹",
    "2": "²",
    "3": "³",
    "4": "⁴",
    "5": "⁵",
    "6": "⁶",
    "7": "⁷",
    "8": "⁸",
    "9": "⁹",
  };
  const sup = String(exp)
    .split("")
    .map((c) => supMap[c] ?? c)
    .join("");
  return `${mant.toFixed(digits)} × 10${sup}`;
}
