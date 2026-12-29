/**
 * Build scientifically accurate, seamless equirectangular 2K moon textures & normal maps
 * from NASA / USGS / JPL / New Horizons / Cassini / Voyager public-domain mosaics.
 *
 * Outputs into src/assets/textures/:
 *   phobos.webp, phobos_normal.webp
 *   deimos.webp, deimos_normal.webp
 *   io.webp, io_normal.webp, io_night.webp
 *   europa.webp, europa_normal.webp
 *   ganymede.webp, ganymede_normal.webp
 *   callisto.webp, callisto_normal.webp
 *   titan.webp, titan_haze.webp
 *   triton.webp, triton_normal.webp
 *   charon.webp, charon_normal.webp
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const IN_DIR = ".moon_research";
const OUT_DIR = "src/assets/textures";

/* ------------------------------------------------------------------ */
/*  Deterministic periodic noise & helpers                            */
/* ------------------------------------------------------------------ */

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function hash2i(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoiseP(x, y, periodX, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = (n) => ((n % periodX) + periodX) % periodX;
  const a = hash2i(w(xi), yi, seed);
  const b = hash2i(w(xi + 1), yi, seed);
  const c = hash2i(w(xi), yi + 1, seed);
  const d = hash2i(w(xi + 1), yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbmP(x, y, basePeriodX, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  let per = basePeriodX;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoiseP(px, py, per, seed + o * 131);
    norm += amp;
    px = px * 2 + 7.31;
    py = py * 2 + 3.17;
    per *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

/** Periodic Worley cellular distance (for Triton cantaloupe terrain). */
function worleyP(x, y, periodX, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const w = (n) => ((n % periodX) + periodX) % periodX;
  let d1 = 99;
  let d2 = 99;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = w(xi + dx);
      const cy = yi + dy;
      const rx = dx + hash2i(cx, cy, seed) - xf;
      const ry = dy + hash2i(cx, cy, seed + 997) - yf;
      const d = Math.sqrt(rx * rx + ry * ry);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return [d1, d2];
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Load an image resized to (W, H) as RGB Uint8Array (3 channels). */
async function loadRGB(filePath, W, H) {
  const { data } = await sharp(filePath)
    .resize(W, H, { fit: "fill", kernel: "lanczos3" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data;
}

/** Save RGB Uint8Array as WebP. */
async function saveWebp(rgb, W, H, outName, quality = 90) {
  await sharp(rgb, { raw: { width: W, height: H, channels: 3 } })
    .webp({ quality, effort: 5 })
    .toFile(path.join(OUT_DIR, outName));
  const sz = fs.statSync(path.join(OUT_DIR, outName)).size;
  console.log(`  -> ${outName} (${W}x${H}, ${(sz / 1024).toFixed(1)} KB)`);
}

/** Derive a wrapped tangent-space normal map from an RGB buffer's luminance. */
function makeNormalFromRGB(src, srcW, srcH, outW, outH, strength = 2.6, smoothPasses = 0) {
  const lum = new Float32Array(outW * outH);
  for (let y = 0; y < outH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / outH) * srcH));
    for (let x = 0; x < outW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / outW) * srcW));
      const i = (sy * srcW + sx) * 3;
      lum[y * outW + x] = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;
    }
  }
  for (let p = 0; p < smoothPasses; p++) {
    const tmp = new Float32Array(lum.length);
    for (let y = 0; y < outH; y++) {
      const yu = Math.max(0, y - 1);
      const yd = Math.min(outH - 1, y + 1);
      for (let x = 0; x < outW; x++) {
        const xl = (x - 1 + outW) % outW;
        const xr = (x + 1) % outW;
        tmp[y * outW + x] =
          (lum[y * outW + x] * 4 +
            lum[y * outW + xl] +
            lum[y * outW + xr] +
            lum[yu * outW + x] +
            lum[yd * outW + x]) /
          8;
      }
    }
    lum.set(tmp);
  }
  const out = new Uint8Array(outW * outH * 3);
  for (let y = 0; y < outH; y++) {
    const yu = Math.max(0, y - 1);
    const yd = Math.min(outH - 1, y + 1);
    const lat = (0.5 - y / outH) * Math.PI;
    // dampen derivative slightly near extreme poles to avoid pinching
    const poleAtten = smoothstep(0.05, 0.35, Math.cos(lat));
    for (let x = 0; x < outW; x++) {
      const xl = (x - 1 + outW) % outW;
      const xr = (x + 1) % outW;
      const dx = (lum[y * outW + xr] - lum[y * outW + xl]) * strength * poleAtten;
      const dy = (lum[yd * outW + x] - lum[yu * outW + x]) * strength * 0.65 * poleAtten;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * outW + x) * 3;
      out[o] = clamp255((-dx * inv * 0.5 + 0.5) * 255);
      out[o + 1] = clamp255((-dy * inv * 0.5 + 0.5) * 255);
      out[o + 2] = clamp255((inv * 0.5 + 0.5) * 255);
    }
  }
  return out;
}

/**
 * Paint realistic noise-modulated craters into a scalar field (0..1), wrapped in X.
 * Uses directional illumination + angular breakup + icy ray splashes (never flat rings).
 */
function stampCraters(field, W, H, count, maxR, seed, brightRim = 0.08, darkFloor = -0.06, icyDots = false) {
  const rand = mulberry32(seed);
  for (let k = 0; k < count; k++) {
    const cx = rand() * W;
    const cy = (0.04 + rand() * 0.92) * H;
    const lat = (0.5 - cy / H) * Math.PI;
    const cosLat = Math.max(Math.cos(lat), 0.22);
    const r = 1.4 + maxR * Math.pow(rand(), 3.3);
    const rx = Math.min(r / cosLat, W * 0.12);
    const ry = r;
    const strength = 0.35 + rand() * 0.65;
    const cSeed = rand() * 100;
    const isBrightSpot = icyDots && rand() < 0.32;
    const x0 = Math.floor(cx - rx * 1.8);
    const x1 = Math.ceil(cx + rx * 1.8);
    const y0 = Math.max(0, Math.floor(cy - ry * 1.8));
    const y1 = Math.min(H - 1, Math.ceil(cy + ry * 1.8));
    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / ry;
      for (let x = x0; x <= x1; x++) {
        let dx = (x - cx) / rx;
        if (dx > W / (2 * rx)) dx -= W / rx;
        if (dx < -W / (2 * rx)) dx += W / rx;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1.75) continue;
        const xi = ((x % W) + W) % W;
        const idx = y * W + xi;
        const ang = Math.atan2(dy, dx);
        const roughAng = 0.65 + 0.35 * Math.sin(ang * 5 + cSeed) * Math.cos(ang * 11 - cSeed * 1.7);
        // Subtle directional oblique shading (NW light) so craters blend into spacecraft photos
        const shade = (-dx * 0.6 - dy * 0.8) / (d + 0.35);
        if (d < 1.0) {
          const bowl = 0.5 + 0.5 * Math.cos(d * Math.PI);
          if (isBrightSpot) {
            field[idx] += brightRim * 1.35 * strength * bowl * roughAng;
          } else {
            field[idx] += (darkFloor * bowl + shade * 0.045 * (1 - d * 0.5)) * strength;
          }
        }
        const rim = Math.exp(-Math.pow((d - 1.0) / 0.22, 2)) * roughAng;
        field[idx] += brightRim * (0.45 + 0.55 * Math.max(shade, -0.4)) * strength * rim;
        if (d >= 1.0 && d < 1.75) {
          const ej = Math.exp(-(d - 1.0) / 0.4);
          const rays = isBrightSpot ? (0.4 + 0.6 * Math.pow(Math.abs(Math.sin(ang * 7 + cSeed)), 2)) : 0.4;
          field[idx] += brightRim * 0.35 * strength * ej * rays;
        }
      }
    }
  }
}

/** Make sure x=0 and x=W-1 match smoothly across the 180° seam. */
function healHorizontalSeam(rgb, W, H, blendCols = 8) {
  for (let y = 0; y < H; y++) {
    for (let c = 0; c < 3; c++) {
      const avg = 0.5 * (rgb[(y * W + 0) * 3 + c] + rgb[(y * W + (W - 1)) * 3 + c]);
      for (let k = 0; k < blendCols; k++) {
        const t = 1 - k / blendCols;
        const iL = (y * W + k) * 3 + c;
        const iR = (y * W + (W - 1 - k)) * 3 + c;
        rgb[iL] = clamp255(lerp(rgb[iL], avg, t * 0.5));
        rgb[iR] = clamp255(lerp(rgb[iR], avg, t * 0.5));
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/*  1. PHOBOS (Viking DLR mosaic + Mars Express natural color)        */
/* ------------------------------------------------------------------ */
async function buildPhobos() {
  console.log("Building Phobos...");
  const W = 1536, H = 768;
  const src = await loadRGB(`${IN_DIR}/phobos_dlr.jpg`, W, H);
  const out = new Uint8Array(W * H * 3);

  for (let y = 0; y < H; y++) {
    const lat = 90 - (y / H) * 180;
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * 360 - 180;
      const i = (y * W + x) * 3;
      const l = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;

      // Distance from Stickney crater (~5°S, 49°W = -49°E) for subtle bluish fresh ejecta
      const dLon = lon - -49;
      const dLat = lat - -5;
      const dStick = Math.sqrt((dLon * Math.cos((lat * Math.PI) / 180)) ** 2 + dLat ** 2);
      const blueUnit = 1 - smoothstep(14, 48, dStick);

      // Dark carbonaceous grey-brown regolith (#7a6f67) with cooler Stickney ejecta
      const v = Math.pow(clamp01(l * 0.92 + 0.04), 1.05);
      const r = v * lerp(206, 178, blueUnit);
      const g = v * lerp(190, 178, blueUnit);
      const b = v * lerp(176, 184, blueUnit);
      out[i] = clamp255(r);
      out[i + 1] = clamp255(g);
      out[i + 2] = clamp255(b);
    }
  }
  healHorizontalSeam(out, W, H, 6);
  await saveWebp(out, W, H, "phobos.webp", 90);
  const norm = makeNormalFromRGB(src, W, H, 1024, 512, 3.0, 0);
  await saveWebp(norm, 1024, 512, "phobos_normal.webp", 88);
}

/* ------------------------------------------------------------------ */
/*  2. DEIMOS (Viking mosaic + regolith-smoothed dust color)          */
/* ------------------------------------------------------------------ */
async function buildDeimos() {
  console.log("Building Deimos...");
  const W = 1024, H = 512;
  const src = await loadRGB(`${IN_DIR}/deimos_sa.jpg`, W, H);
  const out = new Uint8Array(W * H * 3);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const l = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;
      // Add subtle fine dust micro-grain so smooth fill areas look natural
      const micro = fbmP((x / W) * 48, (y / H) * 24, 48, 303, 3) - 0.5;
      const v = clamp01(l * 0.9 + 0.08 + micro * 0.05);
      // Warm dusty grey-tan regolith
      out[i] = clamp255(v * 218);
      out[i + 1] = clamp255(v * 204);
      out[i + 2] = clamp255(v * 186);
    }
  }
  healHorizontalSeam(out, W, H, 8);
  await saveWebp(out, W, H, "deimos.webp", 90);
  const norm = makeNormalFromRGB(src, W, H, 1024, 512, 1.8, 1);
  await saveWebp(norm, 1024, 512, "deimos_normal.webp", 86);
}

/* ------------------------------------------------------------------ */
/*  3. IO (USGS Galileo+Voyager color + polar cleanup + lava night)   */
/* ------------------------------------------------------------------ */
async function buildIo() {
  console.log("Building Io...");
  const W = 2048, H = 1024;
  const src = await loadRGB(`${IN_DIR}/io_b_sa.jpg`, W, H);
  const out = new Uint8Array(src);

  // Clean up extreme polar rows (top/bottom 4%) which have slight mosaic edge artifacts
  const yTop = Math.floor(H * 0.045);
  const yBot = Math.floor(H * 0.955);
  const avgRow = (yy) => {
    let r = 0, g = 0, b = 0;
    for (let x = 0; x < W; x++) {
      const i = (yy * W + x) * 3;
      r += out[i]; g += out[i + 1]; b += out[i + 2];
    }
    return [r / W, g / W, b / W];
  };
  const topPoleCol = [128, 114, 62];
  const botPoleCol = [126, 112, 60];
  const topRef = avgRow(yTop + 4);
  const botRef = avgRow(yBot - 4);
  void topRef; void botRef;

  const yBlendTop = Math.floor(H * 0.09);
  const yBlendBot = Math.floor(H * 0.91);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const n = (fbmP((x / W) * 18, (y / H) * 9, 18, 401, 4) - 0.5) * 34;
      // Clean any dark/corrupted pixels near the very edge first
      if (y < yTop) {
        const t = 1 - smoothstep(0, yBlendTop, y);
        out[i] = clamp255(topPoleCol[0] + n);
        out[i + 1] = clamp255(topPoleCol[1] + n * 0.85);
        out[i + 2] = clamp255(topPoleCol[2] + n * 0.55);
        void t;
      } else if (y < yBlendTop) {
        const t = 1 - smoothstep(yTop, yBlendTop, y);
        out[i] = clamp255(lerp(out[i], topPoleCol[0] + n, t));
        out[i + 1] = clamp255(lerp(out[i + 1], topPoleCol[1] + n * 0.85, t));
        out[i + 2] = clamp255(lerp(out[i + 2], topPoleCol[2] + n * 0.55, t));
      } else if (y > yBot) {
        out[i] = clamp255(botPoleCol[0] + n);
        out[i + 1] = clamp255(botPoleCol[1] + n * 0.85);
        out[i + 2] = clamp255(botPoleCol[2] + n * 0.55);
      } else if (y > yBlendBot) {
        const t = smoothstep(yBlendBot, yBot, y);
        out[i] = clamp255(lerp(out[i], botPoleCol[0] + n, t));
        out[i + 1] = clamp255(lerp(out[i + 1], botPoleCol[1] + n * 0.85, t));
        out[i + 2] = clamp255(lerp(out[i + 2], botPoleCol[2] + n * 0.55, t));
      }
      // Clean any tiny black pixel dropouts anywhere
      if (out[i] + out[i + 1] + out[i + 2] < 18) {
        out[i] = 140; out[i + 1] = 120; out[i + 2] = 65;
      }
    }
  }
  healHorizontalSeam(out, W, H, 10);
  await saveWebp(out, W, H, "io.webp", 90);

  // Normal map (gentle volcanic scarps & paterae)
  const norm = makeNormalFromRGB(out, W, H, 1024, 512, 1.9, 1);
  await saveWebp(norm, 1024, 512, "io_normal.webp", 86);

  // Night-side incandescent volcanic lava hotspot map (extract darkest active calderas)
  const NW = 1024, NH = 512;
  const night = new Uint8Array(NW * NH * 3);
  for (let y = 0; y < NH; y++) {
    const lat = 90 - (y / NH) * 180;
    const latMask = 1 - smoothstep(55, 76, Math.abs(lat));
    const sy = Math.min(H - 1, Math.floor((y / NH) * H));
    for (let x = 0; x < NW; x++) {
      const sx = Math.min(W - 1, Math.floor((x / NW) * W));
      const si = (sy * W + sx) * 3;
      const lum = (0.299 * out[si] + 0.587 * out[si + 1] + 0.114 * out[si + 2]) / 255;
      // Dark volcanic paterae (< 0.30 lum) glow as magma embers & caldera rims
      const hot = Math.pow(1 - smoothstep(0.05, 0.30, lum), 1.45) * latMask;
      const fissure = smoothstep(0.32, 0.62, fbmP((x / NW) * 64, (y / NH) * 32, 64, 505, 3));
      const glow = clamp01(hot * (0.5 + 0.7 * fissure) * 1.25);
      const ni = (y * NW + x) * 3;
      night[ni] = clamp255(glow * 255);
      night[ni + 1] = clamp255(Math.pow(glow, 1.4) * 145);
      night[ni + 2] = clamp255(Math.pow(glow, 2.2) * 32);
    }
  }
  await saveWebp(night, NW, NH, "io_night.webp", 85);
}

/* ------------------------------------------------------------------ */
/*  4. EUROPA (USGS Galileo+Voyager mosaic + PIA19048 true ice color) */
/* ------------------------------------------------------------------ */
async function buildEuropa() {
  console.log("Building Europa...");
  const W = 2048, H = 1024;
  const src = await loadRGB(`${IN_DIR}/europa_sa.jpg`, W, H);
  const out = new Uint8Array(W * H * 3);

  for (let y = 0; y < H; y++) {
    const lat = 90 - (y / H) * 180;
    // Polar regions have larger ice grains -> noticeably cooler/bluer white (NASA PIA19048)
    const polarBlue = smoothstep(42, 78, Math.abs(lat));
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const l = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;

      // Map luminance to Europa's authentic palette:
      // dark lineae / Conamara chaos -> rusty reddish-ochre (#8e4f33)
      // mid fractures -> warm cream-tan (#ccb59f)
      // bright water ice -> crisp ivory / icy blue-white (#edf2f7)
      let r, g, b;
      if (l < 0.56) {
        const t = smoothstep(0.18, 0.56, l);
        r = lerp(128, 198, t);
        g = lerp(68, 154, t);
        b = lerp(42, 124, t);
      } else if (l < 0.78) {
        const t = (l - 0.56) / 0.22;
        r = lerp(198, 232, t);
        g = lerp(154, 224, t);
        b = lerp(124, 214, t);
      } else {
        const t = smoothstep(0.78, 0.96, l);
        r = lerp(232, 244, t);
        g = lerp(224, 246, t);
        b = lerp(214, 249, t);
      }
      // Blend toward pale glacial ice-blue at polar latitudes
      r = lerp(r, r * 0.90, polarBlue);
      g = lerp(g, g * 0.96, polarBlue);
      b = lerp(b, Math.min(252, b * 1.06), polarBlue);

      out[i] = clamp255(r);
      out[i + 1] = clamp255(g);
      out[i + 2] = clamp255(b);
    }
  }
  healHorizontalSeam(out, W, H, 6);
  await saveWebp(out, W, H, "europa.webp", 91);

  const norm = makeNormalFromRGB(src, W, H, 1024, 512, 2.5, 0);
  await saveWebp(norm, 1024, 512, "europa_normal.webp", 88);
}

/* ------------------------------------------------------------------ */
/*  5. GANYMEDE (Galileo/Voyager + warm dark Galileo Regio + polar)   */
/* ------------------------------------------------------------------ */
async function buildGanymede() {
  console.log("Building Ganymede...");
  const W = 2048, H = 1024;
  const src = await loadRGB(`${IN_DIR}/ganymede_sa.jpg`, W, H);
  const out = new Uint8Array(W * H * 3);

  for (let y = 0; y < H; y++) {
    const lat = 90 - (y / H) * 180;
    const nEdge = (fbmP(0, (y / H) * 12, 12, 601, 2) - 0.5) * 12;
    const polarFrost = smoothstep(40, 68, Math.abs(lat) + nEdge);

    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const l = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;

      // Dark ancient terrain (Galileo Regio): warm dusty brown-taupe
      // Bright grooved terrain (Uruk Sulcus): pale warm cream-grey
      // Bright ray craters (Osiris, Tros): crisp icy white
      let r, g, b;
      if (l < 0.48) {
        const t = smoothstep(0.1, 0.48, l);
        r = lerp(68, 138, t);
        g = lerp(60, 126, t);
        b = lerp(52, 112, t);
      } else if (l < 0.80) {
        const t = (l - 0.48) / 0.32;
        r = lerp(138, 208, t);
        g = lerp(126, 200, t);
        b = lerp(112, 189, t);
      } else {
        const t = smoothstep(0.80, 0.96, l);
        r = lerp(208, 240, t);
        g = lerp(200, 242, t);
        b = lerp(189, 245, t);
      }

      // Faint bluish-white polar frost cap (Jovian plasma sputtering)
      r = lerp(r, Math.min(235, r * 0.95 + 14), polarFrost * 0.45);
      g = lerp(g, Math.min(240, g * 1.0 + 16), polarFrost * 0.45);
      b = lerp(b, Math.min(248, b * 1.07 + 22), polarFrost * 0.52);

      out[i] = clamp255(r);
      out[i + 1] = clamp255(g);
      out[i + 2] = clamp255(b);
    }
  }
  healHorizontalSeam(out, W, H, 6);
  await saveWebp(out, W, H, "ganymede.webp", 90);

  const norm = makeNormalFromRGB(src, W, H, 1024, 512, 2.7, 0);
  await saveWebp(norm, 1024, 512, "ganymede_normal.webp", 88);
}

/* ------------------------------------------------------------------ */
/*  6. CALLISTO (Voyager/Galileo + seamless gap-fill + bright craters)*/
/* ------------------------------------------------------------------ */
async function buildCallisto() {
  console.log("Building Callisto...");
  const W = 2048, H = 1024;
  const src = await loadRGB(`${IN_DIR}/callisto_jpl.jpg`, W, H);

  // Measure local high-frequency detail to detect Voyager data-gap strips & south pole gap
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    lum[i] = (0.299 * src[i * 3] + 0.587 * src[i * 3 + 1] + 0.114 * src[i * 3 + 2]) / 255;
  }

  // Generate procedural Callisto terrain (dark ancient crust + dense icy speckles) for gap infill
  const proc = new Float32Array(W * H).fill(0.36);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n1 = fbmP((x / W) * 18, (y / H) * 9, 18, 701, 4);
      const n2 = fbmP((x / W) * 72, (y / H) * 36, 72, 733, 3);
      const n3 = fbmP((x / W) * 220, (y / H) * 110, 220, 751, 2);
      proc[y * W + x] = 0.25 + n1 * 0.14 + n2 * 0.11 + n3 * 0.08;
    }
  }
  stampCraters(proc, W, H, 2200, 11, 801, 0.22, -0.07, true);
  stampCraters(proc, W, H, 300, 20, 802, 0.24, -0.09, true);

  // Compute local variance (window r=5) to identify flat/blurred Voyager gap zones
  const detailMask = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - 5), y1 = Math.min(H - 1, y + 5);
    for (let x = 0; x < W; x++) {
      let minV = 1, maxV = 0;
      for (let yy = y0; yy <= y1; yy += 2) {
        for (let dx = -5; dx <= 5; dx += 2) {
          const xx = (x + dx + W) % W;
          const v = lum[yy * W + xx];
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
      }
      const lat = 90 - (y / H) * 180;
      const range = maxV - minV;
      const inGap = 1 - smoothstep(0.06, 0.18, range);
      const southGap = smoothstep(-42, -62, lat);
      detailMask[y * W + x] = clamp01(Math.max(inGap, southGap));
    }
  }

  // Wide feathering across gap borders
  const maskBlur = new Float32Array(detailMask);
  for (let p = 0; p < 14; p++) {
    const tmp = new Float32Array(maskBlur.length);
    for (let y = 0; y < H; y++) {
      const yu = Math.max(0, y - 3), yd = Math.min(H - 1, y + 3);
      for (let x = 0; x < W; x++) {
        const xl = (x - 3 + W) % W, xr = (x + 3) % W;
        tmp[y * W + x] = (maskBlur[y * W + x] * 4 + maskBlur[y * W + xl] + maskBlur[y * W + xr] + maskBlur[yu * W + x] + maskBlur[yd * W + x]) / 8;
      }
    }
    maskBlur.set(tmp);
  }

  const out = new Uint8Array(W * H * 3);
  const normLum = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const m = maskBlur[idx];
      const l = clamp01(lerp(lum[idx], proc[idx], m * 0.92));
      const nl = clamp255(l * 255);
      normLum[idx * 3] = nl;
      normLum[idx * 3 + 1] = nl;
      normLum[idx * 3 + 2] = nl;

      // Callisto true color: deep dark cocoa-umber crust (#4c4239) with bright icy white crater speckles (#dcdad4)
      let r, g, b;
      if (l < 0.45) {
        const t = smoothstep(0.08, 0.45, l);
        r = lerp(48, 108, t);
        g = lerp(42, 95, t);
        b = lerp(37, 83, t);
      } else if (l < 0.72) {
        const t = (l - 0.45) / 0.27;
        r = lerp(108, 174, t);
        g = lerp(95, 165, t);
        b = lerp(83, 152, t);
      } else {
        const t = smoothstep(0.72, 0.94, l);
        r = lerp(174, 232, t);
        g = lerp(165, 232, t);
        b = lerp(152, 234, t);
      }
      out[idx * 3] = clamp255(r);
      out[idx * 3 + 1] = clamp255(g);
      out[idx * 3 + 2] = clamp255(b);
    }
  }
  healHorizontalSeam(out, W, H, 6);
  await saveWebp(out, W, H, "callisto.webp", 90);

  const norm = makeNormalFromRGB(normLum, W, H, 1024, 512, 2.8, 0);
  await saveWebp(norm, 1024, 512, "callisto_normal.webp", 88);
}

/* ------------------------------------------------------------------ */
/*  7. TITAN (Cassini PIA22770 surface + opaque golden haze shell)    */
/* ------------------------------------------------------------------ */
async function buildTitan() {
  console.log("Building Titan...");
  const W = 2048, H = 1024;
  const src = await loadRGB(`${IN_DIR}/titan_surface_nh.jpg`, W, H);
  const surf = new Uint8Array(W * H * 3);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const l = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;
      // Dark hydrocarbon seas (Kraken/Ligeia/Punga Mare) & dunes vs bright Xanadu
      const t = smoothstep(0.08, 0.9, l);
      surf[i] = clamp255(lerp(42, 208, t));
      surf[i + 1] = clamp255(lerp(32, 150, t));
      surf[i + 2] = clamp255(lerp(24, 86, t));
    }
  }
  healHorizontalSeam(surf, W, H, 6);
  await saveWebp(surf, W, H, "titan.webp", 88);

  // Visible-light golden-orange nitrogen-methane photochemical haze shell (Cassini/Voyager look)
  const HW = 1024, HH = 512;
  const haze = new Uint8Array(HW * HH * 3);
  for (let y = 0; y < HH; y++) {
    const lat = 90 - (y / HH) * 180;
    const latAbs = Math.abs(lat);
    // Subtle latitudinal banding (equatorial slightly brighter golden, mid-latitudes rich amber)
    const band = Math.sin((lat * Math.PI) / 45) * 0.03 + Math.cos((lat * Math.PI) / 90) * 0.05;
    // Famous Cassini North Polar Hood & dark vortex collar (> 56°N) + fainter South Polar collar
    const northHood = smoothstep(55, 78, lat);
    const northCollar = Math.exp(-Math.pow((lat - 58) / 7, 2));
    const southHood = smoothstep(-60, -84, lat);
    const eqBright = Math.exp(-Math.pow(lat / 26, 2));

    for (let x = 0; x < HW; x++) {
      const n1 = fbmP((x / HW) * 8, (y / HH) * 8, 8, 901, 3) - 0.5;
      const n2 = fbmP((x / HW) * 24, (y / HH) * 16, 24, 907, 2) - 0.5;
      const swirl = n1 * 0.04 + n2 * 0.015;

      // Base golden-amber photochemical smog (#de923b)
      let r = 222 + eqBright * 16 + band * 80 + swirl * 65;
      let g = 146 + eqBright * 18 + band * 55 + swirl * 45;
      let b = 58 + eqBright * 10 + band * 25 + swirl * 20;

      // North polar hood: darker dusty olive-brown / muted slate-amber
      r = lerp(r, 148, northHood * 0.62 + northCollar * 0.25);
      g = lerp(g, 114, northHood * 0.55 + northCollar * 0.25);
      b = lerp(b, 78, northHood * 0.35 + northCollar * 0.2);

      // Subtle south polar shading
      r = lerp(r, 178, southHood * 0.35);
      g = lerp(g, 128, southHood * 0.35);
      b = lerp(b, 68, southHood * 0.25);

      void latAbs;
      const i = (y * HW + x) * 3;
      haze[i] = clamp255(r);
      haze[i + 1] = clamp255(g);
      haze[i + 2] = clamp255(b);
    }
  }
  await saveWebp(haze, HW, HH, "titan_haze.webp", 92);
}

/* ------------------------------------------------------------------ */
/*  8. TRITON (Voyager 2 color + seamless cantaloupe & cap infill)    */
/* ------------------------------------------------------------------ */
async function buildTriton() {
  console.log("Building Triton...");
  const W = 2048, H = 1024;
  const src = await loadRGB(`${IN_DIR}/triton_sa.jpg`, W, H);

  // Build smooth mask of valid Voyager 2 pixels (non-black)
  const valid = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const sum = src[i] + src[i + 1] + src[i + 2];
      valid[y * W + x] = sum > 24 ? 1 : 0;
    }
  }
  // Erode valid border generously (36px) to drop the dark Voyager terminator shading limb, then feather widely
  const eroded = new Float32Array(valid);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (valid[y * W + x] < 0.5) continue;
      let ok = true;
      for (let dy = -36; dy <= 36 && ok; dy += 6) {
        const yy = Math.min(H - 1, Math.max(0, y + dy));
        for (let dx = -36; dx <= 36; dx += 6) {
          const xx = (x + dx + W) % W;
          if (valid[yy * W + xx] < 0.5) { ok = false; break; }
        }
      }
      if (!ok) eroded[y * W + x] = 0;
    }
  }
  const mask = new Float32Array(eroded);
  for (let p = 0; p < 55; p++) {
    const tmp = new Float32Array(mask.length);
    for (let y = 0; y < H; y++) {
      const yu = Math.max(0, y - 5), yd = Math.min(H - 1, y + 5);
      for (let x = 0; x < W; x++) {
        const xl = (x - 5 + W) % W, xr = (x + 5) % W;
        tmp[y * W + x] = (mask[y * W + x] * 4 + mask[y * W + xl] + mask[y * W + xr] + mask[yu * W + x] + mask[yd * W + x]) / 8;
      }
    }
    mask.set(tmp);
  }

  // Synthesize full-sphere Triton procedural cantaloupe terrain + pinkish nitrogen south polar cap
  const out = new Uint8Array(W * H * 3);
  const height = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const lat = 90 - (y / H) * 180;
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const u = x / W;
      const v = y / H;

      // Multi-scale organic cantaloupe dimples + smooth cryovolcanic plains
      const warpX = fbmP(u * 14, v * 7, 14, 1001, 3) * 1.4;
      const warpY = fbmP(u * 14, v * 7, 14, 1009, 3) * 1.4;
      const [d1, d2] = worleyP(u * 76 + warpX, v * 38 + warpY, 76, 1013);
      const [d1b, d2b] = worleyP(u * 42 - warpY * 0.7, v * 21 + warpX * 0.7, 42, 1077);
      const cell = smoothstep(0.0, 0.28, d2 - d1) * 0.55 + smoothstep(0.0, 0.35, d2b - d1b) * 0.45;
      const dimple = 1 - smoothstep(0.0, 0.5, d1);
      const macro = fbmP(u * 8, v * 4, 8, 1021, 4);
      const mid = fbmP(u * 24, v * 12, 24, 1063, 4);
      const fine = fbmP(u * 96, v * 48, 96, 1031, 3);
      const smoothPlain = smoothstep(0.54, 0.72, macro);

      // Wavy nitrogen south polar cap boundary matched to Voyager's cap margin (~ -4° to -12°)
      const capEdge = -4 + (macro - 0.5) * 20 + (mid - 0.5) * 8;
      const inCap = 1 - smoothstep(capEdge - 10, capEdge + 10, lat);
      const edgeFrost = Math.exp(-Math.pow((lat - capEdge) / 9, 2));

      // Cantaloupe base color matched to Voyager 2 hemisphere (warm taupe-olive-pinkish grey)
      const cantTone = 0.48 + (cell * 0.08 - dimple * 0.05) * (1 - smoothPlain * 0.75) + (macro - 0.5) * 0.16 + (mid - 0.5) * 0.10 + (fine - 0.5) * 0.07;
      let pr = cantTone * 216;
      let pg = cantTone * 202;
      let pb = cantTone * 188;

      // Subtle bluish-mint frost along cap margin (matching PIA18668)
      pr = lerp(pr, 192, edgeFrost * 0.35);
      pg = lerp(pg, 206, edgeFrost * 0.38);
      pb = lerp(pb, 206, edgeFrost * 0.38);

      // South polar cap: pale pinkish-cream nitrogen ice + dark geyser wind streaks
      const streakWave = fbmP(u * 30 + v * 12, v * 20, 30, 1049, 3);
      const streak = smoothstep(0.72, 0.87, streakWave) * (1 - smoothstep(-58, -16, lat)) * 0.38;
      const capTone = (fine - 0.5) * 14 + (mid - 0.5) * 18;
      const capR = lerp(220 + capTone, 132, streak);
      const capG = lerp(206 + capTone * 0.9, 122, streak);
      const capB = lerp(196 + capTone * 0.85, 118, streak);

      pr = lerp(pr, capR, inCap);
      pg = lerp(pg, capG, inCap);
      pb = lerp(pb, capB, inCap);

      // Blend real Voyager 2 data where well-lit and well inside border
      const m = smoothstep(0.05, 0.95, mask[idx]);
      const sr = src[idx * 3] * 1.06 + 16;
      const sg = src[idx * 3 + 1] * 1.01 + 14;
      const sb = src[idx * 3 + 2] * 0.99 + 12;

      const fr = lerp(pr, sr, m);
      const fg = lerp(pg, sg, m);
      const fb = lerp(pb, sb, m);

      out[idx * 3] = clamp255(fr);
      out[idx * 3 + 1] = clamp255(fg);
      out[idx * 3 + 2] = clamp255(fb);
      height[idx] = (0.299 * fr + 0.587 * fg + 0.114 * fb) / 255;
    }
  }
  healHorizontalSeam(out, W, H, 6);
  await saveWebp(out, W, H, "triton.webp", 90);

  const norm = makeNormalFromRGB(out, W, H, 1024, 512, 2.2, 0);
  await saveWebp(norm, 1024, 512, "triton_normal.webp", 88);
}

/* ------------------------------------------------------------------ */
/*  9. CHARON (New Horizons PIA19866 + Mordor Macula red cap + fill)  */
/* ------------------------------------------------------------------ */
async function buildCharon() {
  console.log("Building Charon...");
  const W = 2048, H = 1024;
  const src = await loadRGB(`${IN_DIR}/charon_nh.jpg`, W, H);

  // Detect un-imaged black southern winter region (sum < 18)
  const valid = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    valid[i] = src[i * 3] + src[i * 3 + 1] + src[i * 3 + 2] > 16 ? 1 : 0;
  }
  // Erode 10px and feather widely across the wavy southern terminator
  const eroded = new Float32Array(valid);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (valid[y * W + x] < 0.5) continue;
      let ok = true;
      for (let dy = -10; dy <= 10 && ok; dy += 3) {
        const yy = Math.min(H - 1, Math.max(0, y + dy));
        for (let dx = -10; dx <= 10; dx += 3) {
          const xx = (x + dx + W) % W;
          if (valid[yy * W + xx] < 0.5) { ok = false; break; }
        }
      }
      if (!ok) eroded[y * W + x] = 0;
    }
  }
  const mask = new Float32Array(eroded);
  for (let p = 0; p < 28; p++) {
    const tmp = new Float32Array(mask.length);
    for (let y = 0; y < H; y++) {
      const yu = Math.max(0, y - 4), yd = Math.min(H - 1, y + 4);
      for (let x = 0; x < W; x++) {
        const xl = (x - 4 + W) % W, xr = (x + 4) % W;
        tmp[y * W + x] = (mask[y * W + x] * 4 + mask[y * W + xl] + mask[y * W + xr] + mask[yu * W + x] + mask[yd * W + x]) / 8;
      }
    }
    mask.set(tmp);
  }

  // Procedural southern Vulcan Planitia plains infill (mottled + subtle shaded craters)
  const proc = new Float32Array(W * H).fill(0.54);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n1 = fbmP((x / W) * 10, (y / H) * 5, 10, 1101, 4);
      const n2 = fbmP((x / W) * 40, (y / H) * 20, 40, 1109, 3);
      const n3 = fbmP((x / W) * 140, (y / H) * 70, 140, 1117, 2);
      proc[y * W + x] = 0.53 + (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.10 + (n3 - 0.5) * 0.06;
    }
  }
  stampCraters(proc, W, H, 950, 14, 1201, 0.075, -0.055, false);
  stampCraters(proc, W, H, 110, 26, 1202, 0.095, -0.075, false);

  const out = new Uint8Array(W * H * 3);
  const normLum = new Uint8Array(W * H * 3);

  for (let y = 0; y < H; y++) {
    const lat = 90 - (y / H) * 180;
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const m = smoothstep(0.08, 0.92, mask[idx]);
      const realLum = (0.299 * src[idx * 3] + 0.587 * src[idx * 3 + 1] + 0.114 * src[idx * 3 + 2]) / 255;
      const l = clamp01(lerp(proc[idx], realLum, m));

      const nl = clamp255(l * 255);
      normLum[idx * 3] = nl;
      normLum[idx * 3 + 1] = nl;
      normLum[idx * 3 + 2] = nl;

      // Cool neutral slate-grey water-ice terrain (Charon True Color ref)
      let r = l * 212 + 16;
      let g = l * 213 + 16;
      let b = l * 218 + 18;

      // Mordor Macula: unmistakable dark reddish-brown tholin north polar cap (lat > ~48°N)
      const capNoise = (fbmP((x / W) * 10, (y / H) * 6, 10, 1301, 3) - 0.5) * 14;
      const polarFactor = smoothstep(46, 66, lat + capNoise);
      // Tholin red-brown intensifies in the darker polar region of PIA19866
      const darkPolar = 1 - smoothstep(0.15, 0.58, l);
      const mordor = clamp01(polarFactor * (0.55 + 0.45 * darkPolar));
      const mTone = 0.45 + l * 0.65;
      r = lerp(r, 152 * mTone, mordor * 0.88);
      g = lerp(g, 114 * mTone, mordor * 0.88);
      b = lerp(b, 94 * mTone, mordor * 0.88);

      out[idx * 3] = clamp255(r);
      out[idx * 3 + 1] = clamp255(g);
      out[idx * 3 + 2] = clamp255(b);
    }
  }
  healHorizontalSeam(out, W, H, 6);
  await saveWebp(out, W, H, "charon.webp", 90);

  const norm = makeNormalFromRGB(normLum, W, H, 1024, 512, 2.8, 0);
  await saveWebp(norm, 1024, 512, "charon_normal.webp", 88);
}

async function main() {
  await buildPhobos();
  await buildDeimos();
  await buildIo();
  await buildEuropa();
  await buildGanymede();
  await buildCallisto();
  await buildTitan();
  await buildTriton();
  await buildCharon();
  console.log("All 9 moon texture sets built successfully!");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
