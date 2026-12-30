// G=M=c=1. Prograde equatorial orbits, distant observer.
// Bardeen, Press & Teukolsky (1972), eq. 2.21; arXiv:1104.5499 §2.
export const spin = 0.999;
export const horizon = a => 1 + Math.sqrt(1 - a * a);
export function isco(a) {
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
  const z2 = Math.sqrt(3 * a * a + z1 * z1);
  return 3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
}
export const period = (r, a) => 2 * Math.PI * (r ** 1.5 + a);
export const massSeconds = 492.549095; // 10^8 solar masses
export const massSolar = 1e8;
/** GM/c² expressed in AU for this mass (c · GM/c³). */
export const rgAu = 0.98699;

// Midpoint of the horizontal intercepts of the Kerr critical curve.
// Spherical photon orbits satisfy R=R'=0 (Gralla & Lupsasca, 1910.12881).
// Solve beta²=0 on either side of the polar spherical orbit.
export function shadowCenter(elevation, a = spin) {
  if (Math.abs(a) < 1e-4) return 0;
  const c = Math.cos(elevation), m = Math.sin(elevation);
  const lambda = r => (r * r * (3 - r) - a * a * (r + 1)) / (a * (r - 1));
  function beta2(r) {
    const q = r ** 3 * (4 * a * a - r * (r - 3) ** 2) / (a * a * (r - 1) ** 2);
    return q + m * m * (a * a - (lambda(r) / c) ** 2);
  }
  function bisect(lo, hi, positive) {
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (positive(mid)) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  const polar = bisect(horizon(a), 4, r => lambda(r) > 0);
  const left = bisect(horizon(a), polar, r => beta2(r) < 0);
  const right = bisect(polar, 4, r => beta2(r) > 0);
  return -(lambda(left) + lambda(right)) / (2 * c);
}

/* -------------------------------------------------------------------------- */
/*  Photon-ring geometry — Bardeen, Press & Teukolsky (1972), eq. 2.21        */
/* -------------------------------------------------------------------------- */

/** Equatorial circular photon orbit radius for a given sense of motion. */
export const photonOrbit = (a, prograde) => {
  const s = prograde ? -a : a;
  return 2 * (1 + Math.cos((2 / 3) * Math.acos(Math.max(-1, Math.min(1, s)))));
};

/** Critical impact parameter b = L/E for an equatorial photon orbit. */
export const criticalImpact = (a, prograde) =>
  a + (prograde ? 1 : -1) * photonOrbit(a, prograde) ** 1.5;

/**
 * Semi-axes of the Kerr shadow.
 *  - Horizontal (equatorial) extent comes from the prograde/retrograde circular
 *    photon orbits: b = a ± r_ph^(3/2)  (Bardeen, Press & Teukolsky 1972).
 *  - Vertical extent comes from the axisymmetric (L_z = 0) photon orbits, whose
 *    radius solves r³ − 3r² + a²r + a² = 0 with critical impact parameter
 *    b = √(2r(r²+a²)/(r−1)). For a = 0 this recovers the exact Schwarzschild
 *    value b = √27 M = 5.196 M.
 */
export function shadowAxes(a = spin) {
  const bPro = criticalImpact(a, true);
  const bRetro = criticalImpact(a, false);
  const horizontal = (bPro - bRetro) / 2;
  const center = (bPro + bRetro) / 2;
  // Axisymmetric photon orbit radius: bracket the root in (2, 3].
  const f = r => r * r * r - 3 * r * r + a * a * r + a * a;
  let lo = 2, hi = 3;
  if (f(lo) * f(hi) <= 0) {
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (f(lo) * f(mid) <= 0) hi = mid;
      else lo = mid;
    }
  }
  const polar = (lo + hi) / 2;
  const u = (2 * polar * (polar * polar + a * a)) / Math.max(polar - 1, 1e-6);
  const vertical = Math.sqrt(Math.max(u, 0));
  return { horizontal, vertical, center, prograde: bPro, retrograde: bRetro, polarOrbit: polar };
}

/* -------------------------------------------------------------------------- */
/*  Shakura–Sunyaev / Novikov–Thorne accretion-disk temperature profile      */
/* -------------------------------------------------------------------------- */

/**
 * Normalised radiative flux F(r) ∝ r⁻³ (1 − √(r_in/r)) (Shakura & Sunyaev 1973,
 * with the Novikov–Thorne zero-torque inner boundary). The profile peaks at
 * r = (49/36)·r_in.
 */
export function diskFlux(r, rIn) {
  if (r <= rIn) return 0;
  return (1 - Math.sqrt(rIn / r)) / (r * r * r);
}

/** Radius of maximum disk temperature (49/36 · r_in). */
export const diskPeakRadius = rIn => (49 / 36) * rIn;

/** Peak radiative flux value, used to normalise the temperature profile. */
export function diskFluxMax(rIn) {
  return diskFlux(diskPeakRadius(rIn), rIn);
}

/**
 * Local (emitted) blackbody temperature of the disk in kelvin.
 * T(r) = T_peak · [ F(r) / F_max ]^(1/4)
 */
export function diskTemperature(r, rIn, tPeak) {
  const f = diskFlux(r, rIn);
  const fm = diskFluxMax(rIn);
  if (f <= 0 || fm <= 0) return 0;
  return tPeak * Math.pow(f / fm, 0.25);
}

/* -------------------------------------------------------------------------- */
/*  Blackbody colour — Planck's law × CIE 1931 colour matching functions       */
/* -------------------------------------------------------------------------- */

// 2hc²  and  hc/k  in SI units (λ in metres, T in kelvin).
const PLANCK_C1 = 3.7417718e-16;
const PLANCK_C2 = 1.4387769e-2;

/**
 * Multi-lobe Gaussian fit to the CIE 1931 2° colour matching functions
 * (Wyman, Sloan & Shirley, JCGT 2013 — "Simple Analytic Approximations to
 * the CIE XYZ Color Matching Functions"). Accurate to ~1% of the tabulated
 * data, and smooth enough to sample analytically.
 */
function lobe(x, mu, s1, s2) {
  const s = x < mu ? s1 : s2;
  const t = (x - mu) / s;
  return Math.exp(-0.5 * t * t);
}
const xBar = l => 1.056 * lobe(l, 599.8, 37.9, 31.0) + 0.362 * lobe(l, 442.0, 16.0, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2);
const yBar = l => 0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1);
const zBar = l => 1.217 * lobe(l, 437.0, 11.8, 36.0) + 0.681 * lobe(l, 459.0, 26.0, 13.8);

/**
 * Linear-sRGB chromaticity of a blackbody at temperature T (kelvin),
 * luminance-normalised so Y = 1 (i.e. colour only; brightness is applied
 * separately as the bolometric T⁴ factor).
 */
export function blackbodyRGB(T) {
  const t = Math.min(Math.max(T, 800), 40000);
  let X = 0, Y = 0, Z = 0;
  for (let l = 380; l <= 780; l += 5) {
    const lm = l * 1e-9;
    const B = PLANCK_C1 / (lm ** 5 * (Math.exp(PLANCK_C2 / (lm * t)) - 1));
    X += B * xBar(l);
    Y += B * yBar(l);
    Z += B * zBar(l);
  }
  const sum = X + Y + Z || 1;
  X /= sum; Y /= sum; Z /= sum;
  // CIE XYZ → linear sRGB (IEC 61966-2-1 primaries, D65 white point).
  let r = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z;
  let g = -0.969266 * X + 1.8760108 * Y + 0.041556 * Z;
  let b = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;
  r = Math.max(r, 0); g = Math.max(g, 0); b = Math.max(b, 0);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b || 1;
  return [r / lum, g / lum, b / lum];
}

/** CIE 1931 chromaticity (x, y) of a blackbody at temperature T. */
export function blackbodyXY(T) {
  const t = Math.min(Math.max(T, 800), 40000);
  let X = 0, Y = 0, Z = 0;
  for (let l = 380; l <= 780; l += 5) {
    const lm = l * 1e-9;
    const B = PLANCK_C1 / (lm ** 5 * (Math.exp(PLANCK_C2 / (lm * t)) - 1));
    X += B * xBar(l); Y += B * yBar(l); Z += B * zBar(l);
  }
  const sum = X + Y + Z || 1;
  return [X / sum, Y / sum];
}

/**
 * Blackbody lookup table for the GPU: n entries sampled logarithmically in
 * temperature between tMin and tMax, stored as luminance-normalised linear RGB.
 */
export function blackbodyLUT(n = 256, tMin = 1000, tMax = 25000) {
  const data = new Float32Array(n * 4);
  const logMin = Math.log2(tMin);
  const logSpan = Math.log2(tMax) - logMin;
  for (let i = 0; i < n; i++) {
    const T = Math.pow(2, logMin + (i / (n - 1)) * logSpan);
    const [r, g, b] = blackbodyRGB(T);
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 1;
  }
  return data;
}

/** GLSL helper: map a temperature in kelvin onto the LUT's log-spaced axis. */
export const BLACKBODY_LUT_MIN = 1000;
export const BLACKBODY_LUT_MAX = 25000;

/* -------------------------------------------------------------------------- */
/*  Blandford–Znajek jet power (Blandford & Znajek 1977; Narayan et al. 2022) */
/* -------------------------------------------------------------------------- */

/**
 * Dimensionless horizon angular velocity Ω_H r_g / c.
 * Ω_H = a c / (2 M r_H) with r_H = r_g (1 + √(1 − a²)).
 */
export const horizonOmega = (a = spin) => a / (2 * horizon(a));

/**
 * Blandford–Znajek power in erg/s for a magnetically arrested disk
 * (Φ_BH ≈ 50), referenced to a 10⁹ M☉ hole with B_p = 10⁴ G:
 *   P_BZ ≈ 1.1×10⁴⁶ erg/s · (Φ_BH/50)² · (M/10⁹ M☉)² · a² · f(Ω_H)
 * The high-spin correction f(Ω_H) = 1 + 1.38 (Ω_H r_g/c)² − 9.2 (Ω_H r_g/c)⁴.
 */
export function jetPower(a = spin, mSolar = massSolar, phiBH = 50) {
  const w = horizonOmega(a);
  const f = Math.max(0.1, 1 + 1.38 * w * w - 9.2 * w ** 4);
  const kappa = 0.044;
  const norm = 1.1e46 * (phiBH / 50) ** 2 * (mSolar / 1e9) ** 2 * a * a * f;
  return kappa * norm * 4 * Math.PI; // ≈ 1.1×10⁴⁶ erg/s reference
}

/** Jet power expressed in solar luminosities (L☉ = 3.828×10³³ erg/s). */
export const jetLuminosity = (a = spin, mSolar = massSolar) => jetPower(a, mSolar) / 3.828e33;
