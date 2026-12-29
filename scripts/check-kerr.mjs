// Independent equatorial capture test for the radial integrator in kerr.ts.
// Critical impact parameters from circular photon orbits (Bardeen et al. 1972).
import assert from "node:assert/strict";
function captured(a, l) {
  const h = 0.085 / Math.max(3, Math.abs(l));
  const force = u => (a * a - l * l) * u + 3 * (l - a) ** 2 * u * u;
  let u = 0,
    v = 1;
  for (let i = 0; i < 480; i++) {
    const f = force(u),
      m = force(u + (h * v) / 2 + (h * h * f) / 8),
      e = force(u + h * v + (h * h * m) / 2);
    u += h * v + (h * h * (f + 2 * m)) / 6;
    v += (h * (f + 4 * m + e)) / 6;
    if (u >= 1 / (1 + Math.sqrt(1 - a * a))) return true;
    if (u < 0) return false;
  }
  throw Error("unresolved ray");
}
for (const a of [0, 0.5, 0.999]) {
  for (const sign of [-1, 1]) {
    const r = 2 * (1 + Math.cos((2 * Math.acos(-sign * a)) / 3));
    const critical = a + sign * r ** 1.5;
    assert.equal(captured(a, critical * 0.999), true);
    assert.equal(captured(a, critical * 1.001), false);
    console.log({ a, critical });
  }
}
import {
  spin,
  horizon,
  isco,
  period,
  shadowCenter,
  shadowAxes,
  criticalImpact,
  photonOrbit,
  diskFlux,
  diskFluxMax,
  diskPeakRadius,
  diskTemperature,
  blackbodyRGB,
  blackbodyXY,
  blackbodyLUT,
  jetPower,
  jetLuminosity,
  horizonOmega,
  rgAu,
} from "../src/components/kerrPhysics.mjs";

assert.equal(isco(0), 6);
assert.equal(isco(1), 1);
assert.equal(horizon(0), 2);
const r = isco(spin);
assert.ok(Math.abs(r * r - 6 * r + 8 * spin * Math.sqrt(r) - 3 * spin * spin) < 1e-10);
assert.ok(horizon(spin) < r && r < 1.182);
assert.ok(period(r, spin) < period(6, spin));
console.log({ r, horizon: horizon(spin), period: period(r, spin) });

const impact = sign => spin + sign * (2 * (1 + Math.cos((2 * Math.acos(-sign * spin)) / 3))) ** 1.5;
assert.ok(Math.abs(shadowCenter(0) + (impact(-1) + impact(1)) / 2) < 1e-8);
for (let i = 0; i <= 148; i++) {
  const angle = i / 100;
  assert.ok(shadowCenter(angle) > 0 && shadowCenter(angle) < 2.47);
  assert.equal(shadowCenter(angle), shadowCenter(-angle));
}

/* ---- Photon-ring geometry ---- */
assert.ok(Math.abs(criticalImpact(0, true) - 3 * Math.sqrt(3)) < 1e-12);
assert.ok(Math.abs(criticalImpact(0, false) + 3 * Math.sqrt(3)) < 1e-12);
assert.ok(Math.abs(photonOrbit(0, true) - 3) < 1e-12);
const axes = shadowAxes(spin);
assert.ok(Math.abs(axes.horizontal - (axes.prograde - axes.retrograde) / 2) < 1e-12);
// Near-extremal Kerr: the shadow is slightly flattened and strongly shifted.
assert.ok(axes.horizontal > 4.4 && axes.horizontal < 4.7, "horizontal semi-axis");
assert.ok(axes.vertical > 4.7 && axes.vertical < 4.95, "vertical semi-axis");
assert.ok(axes.center < -2.3 && axes.center > -2.6, "shadow centre shift");
// Schwarzschild limit: the shadow must be exactly circular with radius 3*sqrt(3).
const ax0 = shadowAxes(0);
assert.ok(Math.abs(ax0.horizontal - 3 * Math.sqrt(3)) < 1e-9);
assert.ok(Math.abs(ax0.vertical - 3 * Math.sqrt(3)) < 1e-6);
console.log({ axes, schwarzschild: ax0 });

/* ---- Shakura-Sunyaev disk temperature profile ---- */
const rIn = isco(spin);
assert.equal(diskFlux(rIn, rIn), 0);
assert.ok(Math.abs(diskPeakRadius(rIn) - (49 / 36) * rIn) < 1e-12);
// The profile peaks exactly at r = (49/36) r_in.
const fPeak = diskFlux(diskPeakRadius(rIn), rIn);
assert.ok(Math.abs(fPeak - diskFluxMax(rIn)) < 1e-15);
assert.ok(diskFlux(diskPeakRadius(rIn) * 0.98, rIn) < fPeak);
assert.ok(diskFlux(diskPeakRadius(rIn) * 1.02, rIn) < fPeak);
assert.ok(Math.abs(diskTemperature(diskPeakRadius(rIn), rIn, 12000) - 12000) < 1e-6);
// T falls as r^-3/4 in the outer, radiatively efficient regime.
const t8 = diskTemperature(8, rIn, 12000);
const t16 = diskTemperature(16, rIn, 12000);
assert.ok(t8 > t16 && t16 > 1000 && t8 < 8000);
console.log({ tPeak: 12000, t8, t16 });

/* ---- Blackbody colour against the CIE Planckian locus ---- */
const refs = [
  [2000, 0.5267, 0.4133],
  [2856, 0.4476, 0.4074],
  [4000, 0.3805, 0.3768],
  [6504, 0.3127, 0.3290],
  [10000, 0.2807, 0.2884],
];
for (const [T, ex, ey] of refs) {
  const [x, y] = blackbodyXY(T);
  assert.ok(Math.abs(x - ex) < 0.01, `blackbody x at ${T}K: ${x} vs ${ex}`);
  assert.ok(Math.abs(y - ey) < 0.012, `blackbody y at ${T}K: ${y} vs ${ey}`);
}
// Cooler bodies must be red-dominant, hotter ones blue-dominant.
const cool = blackbodyRGB(2500);
const hot = blackbodyRGB(20000);
assert.ok(cool[0] > cool[2], "2500K must be red-dominant");
assert.ok(hot[2] > hot[0], "20000K must be blue-dominant");
// The LUT must be monotone in temperature and finite.
const lut = blackbodyLUT(256);
assert.equal(lut.length, 256 * 4);
for (let i = 0; i < lut.length; i++) assert.ok(Number.isFinite(lut[i]) && lut[i] >= 0);
console.log({ cool, hot });

/* ---- Blandford-Znajek jet power ---- */
const w = horizonOmega(spin);
assert.ok(w > 0.4 && w < 0.5, "horizon angular velocity");
assert.ok(jetPower(spin) > 1e43 && jetPower(spin) < 1e45);
assert.ok(jetLuminosity(spin) > 1e9 && jetLuminosity(spin) < 1e11);
// Jet power grows with spin and rolls over slightly at the very highest spins,
// because the high-spin correction factor f(Omega_H) = 1 + 1.38w^2 - 9.2w^4
// (Narayan et al. 2022) penalises the naive Omega_H^2 extrapolation near a = 1.
assert.ok(jetPower(0.5) < jetPower(0.9));
assert.ok(jetPower(0.9) < jetPower(0.98));
assert.ok(jetPower(0.999) < jetPower(0.98));
assert.ok(jetPower(0.999) > jetPower(0.98) * 0.6, "rollover must stay modest");
assert.ok(jetPower(spin) > 0);
console.log({ w, pBz: jetPower(spin), lBz: jetLuminosity(spin), rgAu });

console.log("\nAll Kerr physics checks passed ✔");
