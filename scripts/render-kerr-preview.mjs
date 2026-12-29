/**
 * Offline CPU preview of the Kerr ray tracer.
 *
 * Faithful JavaScript port of src/components/kerr.ts (rayShader + finishShader),
 * physical mode only — the same single shading path the GPU runs.
 *
 *   node scripts/render-kerr-preview.mjs [out.png] [jet] [W] [H] [tempK] [beaming] [exposure] [bloom]
 */
import sharp from "sharp";
import {
  spin,
  horizon,
  isco,
  diskFluxMax,
  blackbodyLUT,
  BLACKBODY_LUT_MIN,
  BLACKBODY_LUT_MAX,
  shadowCenter,
} from "../src/components/kerrPhysics.mjs";

const out = process.argv[2] ?? "/tmp/kerr_preview.png";
const U_JET = parseFloat(process.argv[3] ?? "1");
const W = parseInt(process.argv[4] ?? "560", 10);
const H = parseInt(process.argv[5] ?? "280", 10);
const U_TEMP_PEAK = parseFloat(process.argv[6] ?? "9750");
const U_BEAMING = parseFloat(process.argv[7] ?? "1.4");
const U_EXPOSURE = parseFloat(process.argv[8] ?? "0.55");
const U_BLOOM = parseFloat(process.argv[9] ?? "1");

const A = spin;
const HORIZON_R = horizon(spin);
const R_IN = isco(spin);
const FLUX_MAX = diskFluxMax(R_IN);
const LUT_LOG_MIN = Math.log2(BLACKBODY_LUT_MIN);
const LUT_LOG_SPAN = Math.log2(BLACKBODY_LUT_MAX) - Math.log2(BLACKBODY_LUT_MIN);
const TAU = Math.PI * 2;

const LUT = blackbodyLUT(256);
const U_DISK_OUTER = 33;
const ELEVATION = 0.14;
const AZIMUTH = 0.0;
const TIME = 26.0;
const SCALE = 19.5;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const fract = x => x - Math.floor(x);

function hash(px, py) {
  let qx = fract(px), qy = fract(py), qz = fract(px);
  const d = qx * (qy + 33.33) + qy * (qz + 33.33) + qz * (qx + 33.33);
  qx = fract(qx + d); qy = fract(qy + d); qz = fract(qz + d);
  return fract((qx + qy) * qz);
}
function noise(px, py) {
  const ix = Math.floor(px), iy = Math.floor(py);
  const fx = px - ix, fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}
function stars(dx, dy, dz, depth, seed) {
  const px = dx * depth + seed, py = dy * depth + seed, pz = dz * depth + seed;
  const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
  const idx = cy * 47 + cz * 137;
  const mag = hash(idx, cx);
  if (mag < 0.72) return [0, 0, 0];
  const rx = 0.25 + 0.5 * hash(idx + 11, cx + 31);
  const ry = 0.25 + 0.5 * hash(idx + 31, cx + 71);
  const rz = 0.25 + 0.5 * hash(idx + 71, cx + 11);
  const ox = fract(px) - rx, oy = fract(py) - ry, oz = fract(pz) - rz;
  const d2 = ox * ox + oy * oy + oz * oz;
  const power = Math.pow((mag - 0.72) / 0.28, 5);
  const tm = hash(idx + 43, cx + 17);
  const tr = mix(0.47, 1.0, tm), tg = mix(0.66, 0.81, tm), tb = mix(1.0, 0.57, tm);
  const s = (0.12 + power) * (Math.exp(-d2 * 230) + 0.036 * Math.exp(-d2 * 85)) * (1 - smoothstep(0.036, 0.0625, d2));
  return [tr * s, tg * s, tb * s];
}
function galaxy(dx, dy, dz) {
  const bandN = [0.3053, 0.8391, -0.4503];
  const d = dx * bandN[0] + dy * bandN[1] + dz * bandN[2];
  const band = Math.exp(-d * d * 11);
  const ang = Math.atan2(dz, dx);
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const dust = noise(ca * 4.2 + 10, sa * 4.2 + 10) * 0.62 + noise(ca * 11 + 4, sa * 11 + 4) * 0.38;
  const lane = smoothstep(0.44, 0.78, dust);
  const warm = 0.5 + 0.5 * Math.sin(ang * 2.3);
  const cr = mix(0.030, 0.062, warm), cg = mix(0.036, 0.049, warm), cb = mix(0.058, 0.035, warm);
  const s = band * (0.55 + 0.95 * dust) * (1 - 0.6 * lane);
  return [cr * s, cg * s, cb * s];
}
function space(dx, dy, dz) {
  const s1 = stars(dx, dy, dz, 60, 12), s2 = stars(dx, dy, dz, 104, 6);
  const g = galaxy(dx, dy, dz);
  return [
    0.00024 + s1[0] + 0.52 * s2[0] + g[0],
    0.00045 + s1[1] + 0.52 * s2[1] + g[1],
    0.0011 + s1[2] + 0.52 * s2[2] + g[2],
  ];
}
function blackbody(T) {
  const t = clamp((Math.log2(Math.max(T, 1000)) - LUT_LOG_MIN) / LUT_LOG_SPAN, 0, 1);
  const i = Math.min(255, Math.round(t * 255)) * 4;
  return [LUT[i], LUT[i + 1], LUT[i + 2]];
}
function diskTemp(r) {
  if (r <= R_IN) return 0;
  const f = (1 - Math.sqrt(R_IN / r)) / (r * r * r);
  return U_TEMP_PEAK * Math.pow(Math.max(f, 0) / FLUX_MAX, 0.25);
}
function shiftG(r, l) {
  const R = r * Math.sqrt(r);
  return Math.sqrt(Math.max(1 - 3 / r + (2 * A) / R, 0)) / (1 + (A - l) / R);
}
function tracers(r, phi, pixel) {
  let sum = 0;
  const nearest = Math.floor((Math.sqrt(Math.max(0.09, 0.09 + 0.368 * (r - R_IN - 0.24))) - 0.3) / 0.184);
  for (let i = -1; i <= 1; i++) {
    const j = nearest + i;
    if (j < 0 || j >= 14) continue;
    const orbit = R_IN + 0.24 + 0.3 * j + 0.092 * j * j;
    const width = 0.019 + 0.005 * orbit;
    const sigma = Math.sqrt(width * width + 0.18 * pixel * pixel);
    const dr = (r - orbit) / sigma;
    if (Math.abs(dr) > 3) continue;
    const phase = phi - TIME / (orbit * Math.sqrt(orbit) + A);
    const count = 10 + 2 * j;
    const pos = (phase * count) / TAU + j * 2.47;
    const idx = Math.floor(pos);
    const seed = hash(idx, j);
    const arc = (fract(pos) - 0.25 - 0.5 * seed) * orbit * TAU / count;
    const along = arc / (sigma * 2.4);
    sum += Math.exp(-0.5 * (dr * dr + along * along)) * (width / sigma) * (0.4 + 2 * seed);
  }
  return sum;
}
function gas(r, phi, t, footprint) {
  const phase = phi - t / (r * Math.sqrt(r) + A);
  const px = Math.cos(phase) * r, py = Math.sin(phase) * r;
  const eddy = noise(px * 1.4, py * 1.4) + 0.48 * noise(px * 3.1, py * 3.1);
  const x = r + 0.18 * eddy + 0.07 * Math.sin(phase * 6 + r * 1.2);
  const bands = noise(x * 3, eddy) - 0.5;
  const threads = noise(x * 14, eddy * 2) - 0.5;
  return (
    0.52 + 0.46 * eddy +
    0.65 * bands * (1 - smoothstep(0.05, 0.4, footprint)) +
    0.42 * threads * (1 - smoothstep(0.012, 0.09, footprint))
  );
}
function diskEmission(r, phi, l, pixel) {
  const g = shiftG(r, l);
  const Tem = diskTemp(r);
  const Tobs = Math.max(Tem * g, 700);
  let chroma = blackbody(Tobs);
  const t = TIME % 180;
  const f = mix(gas(r, phi, t, pixel), gas(r, phi, t - 180, pixel), smoothstep(0, 180, t));
  const knots = tracers(r, phi, pixel);
  const heat = Math.pow(6 / r, 0.75) * Math.pow(Math.max(0, 1 - Math.sqrt(R_IN / r)), 0.25) * (1 - smoothstep(18, U_DISK_OUTER, r));
  const intensity = Math.pow(g, 4 * U_BEAMING) * heat * heat * (f * f + knots) * 2.45;
  const bleach = smoothstep(0.9, 2.1, intensity) * 0.55;
  chroma = [mix(chroma[0], 1, bleach), mix(chroma[1], 0.97, bleach), mix(chroma[2], 0.93, bleach)];
  const s = intensity / (1 + 0.28 * intensity);
  return [chroma[0] * s, chroma[1] * s, chroma[2] * s];
}
function jetCone(r) {
  const t = clamp((r - 1.3) / 26, 0, 1);
  return mix(0.022, 0.105, Math.pow(t, 0.6));
}
function jetDensity(r, m, phi) {
  const sinT = Math.sqrt(Math.max(0, 1 - m * m));
  const rho = r * sinT;
  const Rj = r * jetCone(r);
  if (rho > Rj) return 0;
  const u = rho / Rj;
  const core = Math.exp(-2.4 * u * u) * 0.92 + 0.16 * Math.exp(-0.55 * u * u);
  const twist = 0.6 + 0.4 * Math.sin(phi * 2 + Math.log(Math.max(r, 1.02)) * 4.2 - TIME * 0.3);
  const knot = 0.66 + 0.34 * Math.sin(Math.log(Math.max(r, 1.02)) * 7.5 - TIME * 0.75);
  const beta = 0.985;
  const gamma = 1 / Math.sqrt(1 - beta * beta);
  const delta = 1 / (gamma * (1 - beta * Math.abs(m)));
  const beam = Math.pow(Math.min(delta * gamma, 3.0), 2.6) * (0.55 + 1.45 * U_BEAMING);
  return core * twist * knot * beam * Math.pow(2.2 / r, 1.65);
}

function trace(xyX, xyY, pixel) {
  const m = Math.sin(ELEVATION), c = Math.cos(ELEVATION), l = -xyX * c;
  const Q = xyY * xyY + (xyX * xyX - A * A) * m * m;
  const K = Q + (l - A) * (l - A), D = Q + l * l;
  const h = 0.085 / Math.max(3, Math.hypot(xyX, xyY));
  let ux = 0, nx = c, ny = 0, mw = m;
  let vx = 1, vnx = -xyY * m, vny = xyX, vmw = xyY * c;
  let phi = AZIMUTH, through = 1;
  let light = [0, 0, 0];
  let jetAcc = 0;

  const force = (u, ax, ay, am, Dv, Kv) => {
    const s = -(Dv + 2 * A * A * am * am);
    return [(A * A - Dv) * u + u * u * (3 * Kv - 2 * A * A * Q * u), s * ax, s * ay, s * am + A * A * am];
  };
  const drag = (u, ll) => (A * u * (2 - A * ll * u)) / Math.max(1 - 2 * u + A * A * u * u, 1e-5);

  for (let i = 0; i < 480; i++) {
    const pu = ux, pnx = nx, pny = ny, pmw = mw;
    const f0 = force(ux, nx, ny, mw, D, K);
    const midU = ux + 0.5 * h * vx + h * h * 0.125 * f0[0];
    const midX = nx + 0.5 * h * vnx + h * h * 0.125 * f0[1];
    const midY = ny + 0.5 * h * vny + h * h * 0.125 * f0[2];
    const midM = mw + 0.5 * h * vmw + h * h * 0.125 * f0[3];
    const fm = force(midU, midX, midY, midM, D, K);
    const endU = ux + h * vx + 0.5 * h * h * fm[0];
    const endX = nx + h * vnx + 0.5 * h * h * fm[1];
    const endY = ny + h * vny + 0.5 * h * h * fm[2];
    const endM = mw + h * vmw + 0.5 * h * h * fm[3];
    const fe = force(endU, endX, endY, endM, D, K);
    ux += h * vx + (h * h / 6) * (f0[0] + 2 * fm[0]);
    nx += h * vnx + (h * h / 6) * (f0[1] + 2 * fm[1]);
    ny += h * vny + (h * h / 6) * (f0[2] + 2 * fm[2]);
    mw += h * vmw + (h * h / 6) * (f0[3] + 2 * fm[3]);
    vx += (h / 6) * (f0[0] + 4 * fm[0] + fe[0]);
    vnx += (h / 6) * (f0[1] + 4 * fm[1] + fe[1]);
    vny += (h / 6) * (f0[2] + 4 * fm[2] + fe[2]);
    vmw += (h / 6) * (f0[3] + 4 * fm[3] + fe[3]);
    const turn = (-h / 6) * (drag(pu, l) + 4 * drag(midU, l) + drag(ux, l));

    if (U_JET > 0.001) {
      const rj = 1 / Math.max(ux, 1e-4);
      if (rj > 1.45 && rj < 520) jetAcc += jetDensity(rj, mw, phi) * U_JET * h * rj * rj * 0.0069;
    }

    if (pmw * mw < 0) {
      let w = pmw / (pmw - mw);
      const bend = 0.5 * h * h * fm[3];
      w = clamp(w - (mix(pmw, mw, w) + bend * w * (w - 1)) / (mw - pmw + bend * (2 * w - 1)), 0, 1);
      const hitU = mix(pu, ux, w) + 0.5 * h * h * w * (w - 1) * fm[0];
      const bx = mix(pnx, nx, w) + 0.5 * h * h * w * (w - 1) * fm[1];
      const by = mix(pny, ny, w) + 0.5 * h * h * w * (w - 1) * fm[2];
      if (hitU > 1 / 32 && hitU < 1 / R_IN) {
        const r = 1 / hitU;
        const angle = phi + w * turn + Math.atan2(by, bx);
        const footprint = (pixel * r) / Math.max(1, Math.hypot(xyX, xyY));
        const d = diskEmission(r, angle, l, footprint);
        light[0] += through * d[0]; light[1] += through * d[1]; light[2] += through * d[2];
        through *= 1 - 0.84 * smoothstep(R_IN, R_IN + 0.35, r) * (1 - smoothstep(18, U_DISK_OUTER, r));
      }
    }
    if (ux >= 1 / HORIZON_R) break;
    if (ux < 0) {
      const w = pu / (pu - ux);
      let fx = mix(pnx, nx, w), fy = mix(pny, ny, w), fz = mix(pmw, mw, w);
      const len = Math.hypot(fx, fy, fz);
      fx /= len; fy /= len; fz /= len;
      const angle = phi + w * turn;
      const ca = Math.cos(angle), sa = Math.sin(angle);
      const sky = space(ca * fx - sa * fy, sa * fx + ca * fy, fz);
      light[0] += through * sky[0]; light[1] += through * sky[1]; light[2] += through * sky[2];
      break;
    }
    phi += turn;
  }
  light[0] += 0.865 * jetAcc; light[1] += 0.65 * jetAcc; light[2] += 0.51 * jetAcc;
  return light;
}

/* ---------------- render + finish ---------------- */
const t0 = Date.now();
const hdr = new Float32Array(W * H * 3);
const shadowX = shadowCenter(ELEVATION);
const pixel = SCALE / Math.min(W, H);

for (let py = 0; py < H; py++) {
  for (let px = 0; px < W; px++) {
    const planeX = (px + 0.5 - W / 2) * pixel;
    const planeY = (py + 0.5 - H / 2) * pixel;
    const col = trace(planeX + shadowX, planeY, pixel);
    const o = (py * W + px) * 3;
    for (let k = 0; k < 3; k++) hdr[o + k] = Math.sqrt(clamp(col[k] / 6, 0, 1));
  }
}
console.log(`traced ${W}x${H} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

// finishShader: chromatic aberration + bloom + exposure + ACES + gamma
const aces = x => clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1);
const lin = (x, y) => {
  const i = (clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)) * 3;
  return [hdr[i] * hdr[i] * 6, hdr[i + 1] * hdr[i + 1] * 6, hdr[i + 2] * hdr[i + 2] * 6];
};
const fin = Buffer.alloc(W * H * 3);
const px = 1 / W, pyS = 1 / H;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, v = (y + 0.5) / H;
    const dirc = [u - 0.5, v - 0.5];
    const r2 = dirc[0] * dirc[0] + dirc[1] * dirc[1];
    const ca = 0.0045 * r2;
    const sx = u * W, sy = v * H;
    const cr = lin(sx + dirc[0] * ca * W, sy + dirc[1] * ca * H);
    const cg = lin(sx, sy);
    const cb = lin(sx - dirc[0] * ca * W, sy - dirc[1] * ca * H);
    let color = [cr[0], cg[1], cb[2]];
    const bloom = [0, 0, 0];
    for (let i = 0; i < 6; i++) {
      const a = i * 1.04719755;
      const dx = Math.cos(a) * px * W, dy = Math.sin(a) * pyS * H;
      for (const [mult, lvl] of [[3, 2], [12, 4], [45, 6]]) {
        const lod = Math.min(6, lvl);
        const sc = mult / Math.pow(2, lod);
        const s = lin(sx + dx * sc, sy + dy * sc);
        const wgt = mult === 3 ? 0.013 : mult === 12 ? 0.014 : 0.006;
        bloom[0] += s[0] * wgt; bloom[1] += s[1] * wgt; bloom[2] += s[2] * wgt;
      }
    }
    for (let k = 0; k < 3; k++) {
      let c = color[k] + bloom[k] * U_BLOOM;
      c *= U_EXPOSURE;
      c *= 1 - 0.58 * r2;
      c = aces(c);
      c = Math.pow(Math.max(c, 0), 0.454545);
      const lum = 0;
      void lum;
      fin[(y * W + x) * 3 + k] = Math.round(clamp(c, 0, 1) * 255);
    }
  }
}
await sharp(fin, { raw: { width: W, height: H, channels: 3 } }).png().toFile(out);
console.log("wrote", out);
