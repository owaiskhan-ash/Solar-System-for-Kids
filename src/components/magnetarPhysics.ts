/**
 * Astrophysical magnetar model (CGS & SI exact formulas).
 *
 * Reference benchmarks:
 *  - SGR 1806-20: P ≈ 7.56 s, B_eq ≈ 2.0×10^15 G, R ≈ 11.5 km, M ≈ 1.6 M_sun
 *  - QED Schwinger critical field: B_QED = m_e^2 c^3 / (e ħ) ≈ 4.414×10^13 G
 *  - Globally twisted force-free magnetosphere: Thompson, Lyutikov & Kulkarni (2002)
 *  - Force-free dipole spin-down: Spitkovsky (2006) L_sd = (μ^2 Ω^4 / c^3)(1 + sin^2 α)
 */

export const C_SI = 2.99792458e8; // m/s
export const C_CGS = 2.99792458e10; // cm/s
export const G_SI = 6.6743e-11; // m^3 kg^-1 s^-2
export const M_SUN_KG = 1.98847e30; // kg
export const L_SUN_ERG = 3.828e33; // erg/s
export const B_QED_GAUSS = 4.414e13; // Schwinger critical field in Gauss
export const CRUST_BREAKING_STRESS = 1.0e28; // dyn/cm^2 (~iron lattice shear limit)

export interface MagnetarParams {
  /** Base-10 log of equatorial surface dipole field in Gauss (13.5 to 16.0). */
  logB: number;
  /** Neutron star mass in solar masses (1.2 to 2.2). */
  massSolar: number;
  /** Neutron star radius in km (9.5 to 13.5). */
  radiusKm: number;
  /** Rotation period P in seconds (1.0 to 12.0). */
  periodSec: number;
  /** Magnetic obliquity α in degrees (angle between spin axis and dipole axis). */
  obliquityDeg: number;
  /** Global magnetospheric twist Δφ_twist in radians (TLK 2002). */
  twistRad: number;
}

export const DEFAULT_MAGNETAR: MagnetarParams = {
  logB: 15.3, // ~2.0×10^15 G (SGR 1806-20 class)
  massSolar: 1.6,
  radiusKm: 11.5,
  periodSec: 7.56,
  obliquityDeg: 32,
  twistRad: 1.15,
};

export interface MagnetarMetrics {
  /** Equatorial surface dipole field B_eq (Gauss). */
  bEqGauss: number;
  /** Polar surface dipole field B_p = 2 B_eq (Gauss). */
  bPolarGauss: number;
  /** Polar field in Tesla. */
  bPolarTesla: number;
  /** Ratio B_p / B_QED (Schwinger QED criticality). */
  qedRatio: number;
  /** Schwarzschild radius r_s = 2GM/c^2 (km). */
  schwarzschildKm: number;
  /** Compactness β = r_s / R. */
  compactness: number;
  /** Gravitational redshift z_g = (1 - r_s/R)^(-1/2) - 1. */
  gravitationalRedshift: number;
  /** Relativistic surface gravity g (m/s^2). */
  surfaceGravityMs2: number;
  /** Surface gravity in Earth g's. */
  surfaceGravityEarthG: number;
  /** Surface escape velocity v_esc / c. */
  escapeVelocityC: number;
  /** Mean stellar density (g/cm^3). */
  meanDensityCgs: number;
  /** Angular rotation frequency Ω = 2π/P (rad/s). */
  omegaRadS: number;
  /** Light cylinder radius R_LC = c / Ω (km). */
  lightCylinderKm: number;
  /** Polar cap radius R_pc = R sqrt(R / R_LC) (km). */
  polarCapKm: number;
  /** Magnetic pressure at pole P_B = B_p^2 / (8π) (dyn/cm^2). */
  magneticPressureCgs: number;
  /** Crustal stress ratio P_B / σ_max. */
  crustStressRatio: number;
  /** Magnetic dipole moment μ = B_eq R^3 (G cm^3). */
  dipoleMomentCgs: number;
  /** External dipole magnetic energy E_mag = (1/3) B_eq^2 R^3 (erg). */
  magneticEnergyErg: number;
  /** Free magnetic twist energy ΔE_twist ≈ (1/6) B_eq^2 R^3 (Δφ)^2 (erg). */
  twistEnergyErg: number;
  /** Force-free spin-down luminosity L_sd (erg/s). */
  spindownLuminosityErgS: number;
  /** Spin-down luminosity in solar luminosities. */
  spindownLuminositySolar: number;
  /** Characteristic spin-down rate P_dot (s/s). */
  pDot: number;
  /** Characteristic spin-down age τ_c = P / (2 P_dot) (years). */
  charAgeYears: number;
  /** Effective X-ray surface temperature (keV). */
  surfaceTempKev: number;
  /** Effective surface temperature (Kelvin). */
  surfaceTempK: number;
}

export function computeMagnetarMetrics(p: MagnetarParams): MagnetarMetrics {
  const bEqGauss = Math.pow(10, p.logB);
  const bPolarGauss = 2 * bEqGauss;
  const bPolarTesla = bPolarGauss * 1e-4;
  const qedRatio = bPolarGauss / B_QED_GAUSS;

  const massKg = p.massSolar * M_SUN_KG;
  const radiusM = p.radiusKm * 1e3;
  const radiusCm = p.radiusKm * 1e5;

  const schwarzschildM = (2 * G_SI * massKg) / (C_SI * C_SI);
  const schwarzschildKm = schwarzschildM / 1e3;
  const compactness = Math.min(0.85, schwarzschildM / radiusM);
  const invSqrt = 1 / Math.sqrt(Math.max(0.05, 1 - compactness));
  const gravitationalRedshift = invSqrt - 1;

  const surfaceGravityMs2 = ((G_SI * massKg) / (radiusM * radiusM)) * invSqrt;
  const surfaceGravityEarthG = surfaceGravityMs2 / 9.80665;
  const escapeVelocityC = Math.sqrt(compactness);

  const volumeCm3 = (4 / 3) * Math.PI * Math.pow(radiusCm, 3);
  const meanDensityCgs = (massKg * 1e3) / volumeCm3;

  const omegaRadS = (2 * Math.PI) / p.periodSec;
  const lightCylinderKm = C_SI / omegaRadS / 1e3;
  const polarCapKm = p.radiusKm * Math.sqrt(p.radiusKm / lightCylinderKm);

  const magneticPressureCgs = (bPolarGauss * bPolarGauss) / (8 * Math.PI);
  const crustStressRatio = magneticPressureCgs / CRUST_BREAKING_STRESS;

  const r3 = Math.pow(radiusCm, 3);
  const dipoleMomentCgs = bEqGauss * r3;
  const magneticEnergyErg = (1 / 3) * bEqGauss * bEqGauss * r3;
  const twistEnergyErg = (1 / 6) * bEqGauss * bEqGauss * r3 * p.twistRad * p.twistRad;

  const alphaRad = (p.obliquityDeg * Math.PI) / 180;
  const sinA = Math.sin(alphaRad);
  const spindownLuminosityErgS =
    ((dipoleMomentCgs * dipoleMomentCgs * Math.pow(omegaRadS, 4)) / Math.pow(C_CGS, 3)) *
    (1 + sinA * sinA);
  const spindownLuminositySolar = spindownLuminosityErgS / L_SUN_ERG;

  // Relativistic moment of inertia approximation I ≈ (2/5) M R^2 (1 + 0.21 β) in CGS
  const momentOfInertiaCgs = 0.4 * (massKg * 1e3) * radiusCm * radiusCm * (1 + 0.21 * compactness);
  const pDot =
    (spindownLuminosityErgS * Math.pow(p.periodSec, 3)) /
    (4 * Math.PI * Math.PI * momentOfInertiaCgs);
  const charAgeSec = p.periodSec / Math.max(1e-30, 2 * pDot);
  const charAgeYears = charAgeSec / (365.25 * 86400);

  // Magnetothermal crustal heating scales weakly with B and twist (Viganò et al. 2013)
  const surfaceTempKev = Math.min(1.4, 0.42 + 0.14 * Math.max(0, p.logB - 14.0) + 0.08 * p.twistRad);
  const surfaceTempK = surfaceTempKev * 1.16045e7; // 1 keV ≈ 1.16×10^7 K

  return {
    bEqGauss,
    bPolarGauss,
    bPolarTesla,
    qedRatio,
    schwarzschildKm,
    compactness,
    gravitationalRedshift,
    surfaceGravityMs2,
    surfaceGravityEarthG,
    escapeVelocityC,
    meanDensityCgs,
    omegaRadS,
    lightCylinderKm,
    polarCapKm,
    magneticPressureCgs,
    crustStressRatio,
    dipoleMomentCgs,
    magneticEnergyErg,
    twistEnergyErg,
    spindownLuminosityErgS,
    spindownLuminositySolar,
    pDot,
    charAgeYears,
    surfaceTempKev,
    surfaceTempK,
  };
}

/**
 * Evaluate a 3D point on a globally twisted magnetar dipole field line:
 *   r(θ) = rMax * sin^2(θ)
 *   φ(θ) = φ0 + Δφ_twist * cos(θ) * (1 - 0.15 * sin^2(θ))
 * with optional quadrupole/multipole radial & azimuthal perturbation for active crustal loops.
 */
export function evalTwistedDipolePoint(
  t: number, // [0, 1] from north footpoint to south footpoint
  rMax: number,
  phi0: number,
  twistRad: number,
  starRadius = 1.0,
  skewLat = 0.0, // shifts loop center in colatitude for multipole asymmetry
  quadAmp = 0.0, // subtle quadrupole warp
): [number, number, number] {
  const sinMin = Math.sqrt(Math.min(0.96, (starRadius * 0.96) / Math.max(starRadius * 1.05, rMax)));
  const thetaMin = Math.asin(sinMin);
  const thetaMax = Math.PI - thetaMin;
  const thetaBase = thetaMin + (thetaMax - thetaMin) * t;
  const theta = Math.max(0.04, Math.min(Math.PI - 0.04, thetaBase + skewLat * Math.sin(Math.PI * t)));

  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  // Dipole shell equation r = rMax * sin^2(θ), plus optional quadrupole perturbation
  const rDipole = rMax * sinT * sinT;
  const r = Math.max(starRadius * 0.96, rDipole * (1 + quadAmp * Math.sin(2 * theta) * Math.sin(Math.PI * t)));

  // Thompson, Lyutikov & Kulkarni (2002) azimuthal twist profile along field line
  const twistScale = Math.min(1.4, Math.pow(rMax / 2.2, 0.25));
  const phi = phi0 + twistRad * twistScale * cosT * (1 - 0.15 * sinT * sinT);

  const x = r * sinT * Math.cos(phi);
  const y = r * cosT;
  const z = r * sinT * Math.sin(phi);
  return [x, y, z];
}

/** Format scientific notation cleanly for HUD display (e.g. "2.00 × 10¹⁵"). */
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
