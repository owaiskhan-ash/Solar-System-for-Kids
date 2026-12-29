/**
 * Build a physically appropriate 4K white-light solar photosphere.
 *
 * Source: NASA/GSFC Scientific Visualization Studio ID 3505 — SOHO/MDI
 * continuum synoptic sequence (NASA & ESA), cylindrical-equidistant.
 * https://svs.gsfc.nasa.gov/3505/
 *
 * The old sun.webp was an EUV false-color map with baked polar/limb bands.
 * This pipeline uses a local-background ratio to remove those broad bands while
 * retaining the real sunspot umbrae, penumbrae and facular plage.
 */
import fs from "node:fs";
import sharp from "sharp";

const W = 4096, H = 2048, N = W * H;
const SRC = "assets_4k_master/solar/nasa_svs_soho_mdi_continuum_3600x1800.jpg";
const OUT = "src/assets/textures/sun.webp";
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function hash2i(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function noiseP(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const wrap = (n) => ((n % period) + period) % period;
  const a = hash2i(wrap(xi), yi, seed), b = hash2i(wrap(xi + 1), yi, seed);
  const c = hash2i(wrap(xi), yi + 1, seed), d = hash2i(wrap(xi + 1), yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbmP(x, y, period, seed) {
  let sum = 0, amp = 0.5, norm = 0, p = period;
  for (let o = 0; o < 4; o++) {
    sum += amp * noiseP(x, y, p, seed + o * 131);
    norm += amp;
    x = x * 2 + 5.13; y = y * 2 + 2.71; p *= 2; amp *= 0.5;
  }
  return sum / norm;
}
function blurWrapped(src, w, h, radius) {
  const tmp = new Float32Array(w * h), dst = new Float32Array(w * h);
  const inv = 1 / (radius * 2 + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += src[row + ((k % w) + w) % w];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * inv;
      sum += src[row + ((x + radius + 1) % w)] - src[row + ((x - radius + w) % w)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += tmp[Math.max(0, Math.min(h - 1, k)) * w + x];
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum * inv;
      sum += tmp[Math.min(h - 1, y + radius + 1) * w + x] - tmp[Math.max(0, y - radius) * w + x];
    }
  }
  return dst;
}

if (!fs.existsSync(SRC)) throw new Error(`Missing NASA source: ${SRC}`);
const src = await sharp(SRC).resize(W, H, { kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true });
const ch = src.info.channels;
const luma = new Float32Array(N);
for (let i = 0; i < N; i++) {
  luma[i] = (0.299 * src.data[i * ch] + 0.587 * src.data[i * ch + 1] + 0.114 * src.data[i * ch + 2]) / 255;
}
const bg = blurWrapped(luma, W, H, 96);
const out = Buffer.alloc(N * 3);
for (let y = 0; y < H; y++) {
  const ny = (y / H) * 40;
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const rel = luma[i] / Math.max(bg[i], 0.05);
    const spot = smoothstep(0.88, 0.40, rel);
    const facula = smoothstep(1.025, 1.17, rel) * (1 - spot);
    const conv = fbmP((x / W) * 80, ny, 80, 917);
    const micro = fbmP((x / W) * 248, ny * 3.1, 248, 313);
    const mottle = 0.975 + 0.040 * (conv - 0.5) + 0.018 * (micro - 0.5);

    // Warm white-light photosphere. Avoid EUV's saturated red/orange palette.
    let r = (0.93 + 0.05 * facula) * mottle;
    let g = (0.72 + 0.065 * facula) * mottle;
    let b = (0.34 + 0.085 * facula) * mottle;
    const pen = spot * (1 - smoothstep(0.64, 0.92, spot));
    const umb = smoothstep(0.56, 0.93, spot);
    r = r * (1 - 0.48 * pen) * (1 - 0.84 * umb) + 0.026 * umb;
    g = g * (1 - 0.58 * pen) * (1 - 0.88 * umb) + 0.010 * umb;
    b = b * (1 - 0.66 * pen) * (1 - 0.90 * umb) + 0.003 * umb;

    out[i * 3] = clamp255(clamp01(r) * 255);
    out[i * 3 + 1] = clamp255(clamp01(g) * 255);
    out[i * 3 + 2] = clamp255(clamp01(b) * 255);
  }
}
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 94, effort: 5 }).toFile(OUT);

const check = await sharp(OUT).raw().toBuffer({ resolveWithObject: true });
const means = [];
for (let k = 0; k < 12; k++) {
  let sum = 0, n = 0;
  for (let y = Math.floor(k * H / 12); y < Math.floor((k + 1) * H / 12); y += 8) {
    for (let x = 0; x < W; x += 8) { sum += check.data[(y * W + x) * 3]; n++; }
  }
  means.push(sum / n);
}
console.log("Saved", OUT, "4096x2048");
console.log("Latitude mean R:", means.map((v) => v.toFixed(1)).join(" | "));
console.log("Max/min latitude ratio (near 1 = no bands):", (Math.max(...means) / Math.min(...means)).toFixed(3));
await sharp(OUT).resize(1200, 600).png().toFile("/tmp/solar-ref/new_photosphere_preview.png");
