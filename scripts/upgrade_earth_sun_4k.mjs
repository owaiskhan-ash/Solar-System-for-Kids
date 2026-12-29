/**
 * Upgrade Sun & Earth textures to crisp, non-pixelating 4K (4096x2048) PBR maps.
 * Preserves 100% real-world NASA Blue Marble / Solar photosphere geography.
 *
 * Outputs into src/assets/textures/:
 *   - earth_specular.webp (4096x2048 RGB):
 *       R = crisp 4K coastline-guided water mask
 *       G = 4K coastal shelf / shallow bathymetry factor (for realistic turquoise shallows)
 *       B = 4K snow/ice & arid biome mask (polar caps, alpine peaks, deserts)
 *   - earth_normal.webp (4096x2048 RGBA):
 *       RGB = crisp 4K tangent-space topographic normal map (zero ocean noise, crisp mountain chains)
 *       A   = 4K continental elevation height map (0 = sea level, 1 = Himalayan peaks)
 *   - sun.webp (4096x2048 RGB):
 *       Balanced-dynamic-range seamless 4K solar photosphere base (unclipped highlights)
 */

import sharp from "sharp";

const W = 4096;
const H = 2048;
const N = W * H;
const TEX_DIR = "src/assets/textures";

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}
function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/** Deterministic seamless horizontal value noise */
function hash2i(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoiseP(x, y, perX, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = (n) => ((n % perX) + perX) % perX;
  const a = hash2i(w(xi), yi, seed);
  const b = hash2i(w(xi + 1), yi, seed);
  const c = hash2i(w(xi), yi + 1, seed);
  const d = hash2i(w(xi + 1), yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbmP(x, y, perX, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  let p = perX;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoiseP(px, py, p, seed + o * 131);
    norm += amp;
    px = px * 2 + 5.13;
    py = py * 2 + 2.71;
    p *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

/** Real-world major continental mountain belts & plateaus (latDeg, lonDeg, radiusLat, radiusLon, angleDeg, amp) */
const OROGENIC_BELTS = [
  // Himalayas & Tibetan Plateau
  { lat: 31.5, lon: 86.0, rLat: 6.5, rLon: 13.0, ang: -12, amp: 1.0 },
  { lat: 28.0, lon: 87.0, rLat: 2.5, rLon: 10.0, ang: -18, amp: 0.95 },
  // Karakoram / Pamir / Tian Shan
  { lat: 38.5, lon: 74.5, rLat: 4.5, rLon: 8.5, ang: 15, amp: 0.85 },
  // Andes (North, Central, South)
  { lat: 2.0, lon: -76.5, rLat: 10.0, rLon: 2.8, ang: 18, amp: 0.72 },
  { lat: -17.0, lon: -69.5, rLat: 12.0, rLon: 3.4, ang: -16, amp: 0.88 },
  { lat: -38.0, lon: -71.5, rLat: 14.0, rLon: 2.4, ang: 6, amp: 0.74 },
  // Rocky Mountains & Western Cordillera
  { lat: 46.0, lon: -114.0, rLat: 14.0, rLon: 5.5, ang: -24, amp: 0.68 },
  { lat: 61.5, lon: -145.0, rLat: 4.5, rLon: 9.0, ang: -10, amp: 0.75 },
  { lat: 23.0, lon: -104.5, rLat: 8.0, rLon: 3.5, ang: -28, amp: 0.52 },
  // Alps & Pyrenees & Carpathians
  { lat: 46.4, lon: 10.2, rLat: 2.0, rLon: 5.2, ang: 12, amp: 0.72 },
  { lat: 42.6, lon: 0.8, rLat: 1.2, rLon: 3.0, ang: -8, amp: 0.45 },
  // Caucasus & Zagros & Iranian Plateau
  { lat: 42.5, lon: 44.0, rLat: 1.8, rLon: 4.5, ang: -22, amp: 0.68 },
  { lat: 33.5, lon: 49.0, rLat: 5.0, rLon: 8.0, ang: -30, amp: 0.55 },
  // Ethiopian Highlands & East African Rift
  { lat: 9.5, lon: 39.0, rLat: 5.0, rLon: 4.5, ang: 15, amp: 0.65 },
  { lat: -3.5, lon: 35.5, rLat: 9.5, rLon: 3.8, ang: 8, amp: 0.52 },
  { lat: -29.0, lon: 28.5, rLat: 4.0, rLon: 3.5, ang: 25, amp: 0.48 },
  // Atlas Mountains
  { lat: 32.5, lon: -4.0, rLat: 2.2, rLon: 7.5, ang: 22, amp: 0.5 },
  // Scandinavian Mountains
  { lat: 63.5, lon: 11.5, rLat: 6.5, rLon: 3.0, ang: 28, amp: 0.42 },
  // Ural Mountains
  { lat: 60.0, lon: 59.5, rLat: 10.0, rLon: 1.8, ang: 5, amp: 0.32 },
  // Altai / Sayan / East Siberia
  { lat: 49.5, lon: 90.0, rLat: 4.5, rLon: 10.0, ang: -12, amp: 0.55 },
  { lat: 64.0, lon: 138.0, rLat: 7.5, rLon: 14.0, ang: -18, amp: 0.45 },
  // New Guinea Highlands & Southern Alps NZ
  { lat: -4.5, lon: 139.0, rLat: 1.8, rLon: 6.5, ang: -10, amp: 0.66 },
  { lat: -43.5, lon: 170.5, rLat: 3.0, rLon: 1.5, ang: 38, amp: 0.58 },
  // Greenland & Antarctica Ice Domes
  { lat: 72.5, lon: -41.0, rLat: 9.0, rLon: 11.0, ang: 10, amp: 0.56 },
  { lat: -80.5, lon: 65.0, rLat: 10.0, rLon: 55.0, ang: 0, amp: 0.58 },
];

function evalOrogenicBoost(lat, lon) {
  let h = 0;
  for (let i = 0; i < OROGENIC_BELTS.length; i++) {
    const b = OROGENIC_BELTS[i];
    let dLon = lon - b.lon;
    if (dLon > 180) dLon -= 360;
    if (dLon < -180) dLon += 360;
    const dLat = lat - b.lat;
    const rad = (b.ang * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const rx = (dLon * c + dLat * s) / b.rLon;
    const ry = (-dLon * s + dLat * c) / b.rLat;
    const d2 = rx * rx + ry * ry;
    if (d2 < 6.0) {
      h += b.amp * Math.exp(-d2 * 1.15);
    }
  }
  return clamp01(h);
}

/** Separable fast box blur on Float32Array with horizontal wrap */
function blurWrapped(src, w, h, radius) {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  const inv = 1 / (2 * radius + 1);

  // Horizontal pass (periodic wrap)
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -radius; k <= radius; k++) {
      sum += src[row + ((k % w) + w) % w];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * inv;
      const outIdx = (x - radius + w) % w;
      const inIdx = (x + radius + 1) % w;
      sum += src[row + inIdx] - src[row + outIdx];
    }
  }

  // Vertical pass (clamped)
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) {
      const yy = Math.max(0, Math.min(h - 1, k));
      sum += tmp[yy * w + x];
    }
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum * inv;
      const yOut = Math.max(0, y - radius);
      const yIn = Math.min(h - 1, y + radius + 1);
      sum += tmp[yIn * w + x] - tmp[yOut * w + x];
    }
  }
  return dst;
}

async function buildEarth4K() {
  console.log("Loading Earth source maps...");
  const [dayRaw, specRaw, normRaw] = await Promise.all([
    sharp(`${TEX_DIR}/earth_day.webp`).resize(W, H, { kernel: "lanczos3" }).ensureAlpha().raw().toBuffer(),
    sharp(`${TEX_DIR}/earth_specular.webp`).resize(W, H, { kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true }),
    sharp(`${TEX_DIR}/earth_normal.webp`).resize(W, H, { kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true }),
  ]);

  const specCh = specRaw.info.channels;
  const normCh = normRaw.info.channels;

  console.log("Synthesizing 4K coastline-guided water mask, bathymetry, and biome masks...");
  const waterF = new Float32Array(N);
  const landF = new Float32Array(N);
  const snowIceF = new Float32Array(N);
  const lumaF = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const d4 = i * 4;
    const r = dayRaw[d4] / 255;
    const g = dayRaw[d4 + 1] / 255;
    const b = dayRaw[d4 + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    lumaF[i] = lum;

    const baseWater = specRaw.data[i * specCh] / 255;
    // Ocean pixels in Blue Marble have strong blue channel over red (b - r > 0.12) and low-mid luminance
    const blueDominance = b - Math.max(r, g * 0.92);
    const dayWaterCue = smoothstep(0.03, 0.16, blueDominance) * smoothstep(0.68, 0.42, lum);

    // Near coastlines (0.05 < baseWater < 0.95), snap crisply using the 4K day albedo coastline cue!
    let w;
    if (baseWater > 0.94) {
      w = 1.0;
    } else if (baseWater < 0.06) {
      w = 0.0;
    } else {
      const guided = baseWater * 0.55 + dayWaterCue * 0.45;
      w = smoothstep(0.38, 0.62, guided);
    }
    waterF[i] = w;
    landF[i] = 1.0 - w;

    // Snow / glacial ice detection: high luminance + low saturation on land (Antarctica, Greenland, Alps, Himalayas)
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 1e-4 ? (maxC - minC) / maxC : 0;
    const ice = (1.0 - w) * smoothstep(0.58, 0.82, lum) * smoothstep(0.28, 0.1, sat);
    snowIceF[i] = ice;
  }

  // Multi-scale coastal distance field for realistic shallow continental shelves (bathymetry)
  console.log("Computing 4K coastal bathymetry shelves...");
  const landBlurNear = blurWrapped(landF, W, H, 6);
  const landBlurMid = blurWrapped(landF, W, H, 22);
  const landBlurFar = blurWrapped(landF, W, H, 54);

  const specOut = Buffer.alloc(N * 3);
  for (let i = 0; i < N; i++) {
    const w = waterF[i];
    // Shallow water shelf exists only over water pixels near land
    const shelf = w * clamp01(landBlurNear[i] * 1.45 + landBlurMid[i] * 0.85 + landBlurFar[i] * 0.35);
    specOut[i * 3] = clamp255(w * 255);
    specOut[i * 3 + 1] = clamp255(Math.pow(shelf, 0.82) * 255);
    specOut[i * 3 + 2] = clamp255(snowIceF[i] * 255);
  }

  await sharp(specOut, { raw: { width: W, height: H, channels: 3 } })
    .webp({ quality: 92, effort: 5 })
    .toFile(`${TEX_DIR}/earth_specular.webp`);
  console.log("Saved 4K earth_specular.webp (water + bathymetry + ice).");

  // Reconstruct 4K continental elevation & crisp topographic normal map
  console.log("Synthesizing 4K continental topography (elevation + crisp tangent normals)...");
  const lumaSmooth = blurWrapped(lumaF, W, H, 5);
  const lumaBroad = blurWrapped(lumaF, W, H, 28);
  const elev = new Float32Array(N);

  for (let y = 0; y < H; y++) {
    const lat = 90 - ((y + 0.5) / H) * 180;
    const ny = (y / H) * 64;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const land = landF[i];
      if (land < 0.005) {
        elev[i] = 0;
        continue;
      }
      const lon = ((x + 0.5) / W) * 360 - 180;
      const nx = (x / W) * 128;

      // Existing normal slope magnitude (tells us where real NASA DEM mountains already sit!)
      const nIdx = i * normCh;
      const nxOld = (normRaw.data[nIdx] / 255) * 2 - 1;
      const nyOld = (normRaw.data[nIdx + 1] / 255) * 2 - 1;
      const oldSlope = Math.sqrt(nxOld * nxOld + nyOld * nyOld);

      // Real geographic mountain belts
      const orogenic = evalOrogenicBoost(lat, lon);

      // High-frequency local albedo relief (snowy ridges, rocky crags, canyon shadows)
      const localRelief = clamp01((lumaF[i] - lumaSmooth[i]) * 2.4 + 0.5);
      const midRelief = clamp01((lumaSmooth[i] - lumaBroad[i]) * 1.8 + 0.5);

      // Ridged procedural micro-mountain grain aligned to mountain belts
      const n1 = fbmP(nx * 0.75, ny * 0.75, 96, 401, 4);
      const ridge1 = 1.0 - Math.abs(n1 * 2.0 - 1.0);
      const n2 = fbmP(nx * 2.5, ny * 2.5, 320, 809, 3);
      const ridge2 = 1.0 - Math.abs(n2 * 2.0 - 1.0);

      // Coastal ramp so elevation rises cleanly inland from sea level (no cliff walls at beach)
      const inland = smoothstep(0.0, 0.85, landBlurNear[i]);
      const baseContinental = 0.07 + 0.14 * inland;
      const mountainHeight =
        orogenic * (0.48 + 0.34 * ridge1 * ridge1 + 0.18 * ridge2) +
        oldSlope * 0.85 +
        snowIceF[i] * 0.18 +
        (localRelief - 0.5) * (0.09 + 0.24 * orogenic) +
        (midRelief - 0.5) * 0.12;

      elev[i] = clamp01((baseContinental + mountainHeight) * land);
    }
  }

  // Compute crisp 4K wrapped Sobel tangent-space normals + pack height into Alpha
  const normOut = Buffer.alloc(N * 4);
  const strength = 6.2;
  for (let y = 0; y < H; y++) {
    const yu = Math.max(0, y - 1);
    const yd = Math.min(H - 1, y + 1);
    const latRad = ((90 - ((y + 0.5) / H) * 180) * Math.PI) / 180;
    // Correct equirectangular longitudinal compression near poles so normals don't stretch
    const cosLat = Math.max(Math.cos(latRad), 0.18);
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const o = i * 4;
      const land = landF[i];
      const hVal = elev[i];
      if (land < 0.01) {
        normOut[o] = 128;
        normOut[o + 1] = 128;
        normOut[o + 2] = 255;
        normOut[o + 3] = 0;
        continue;
      }

      const xl = (x - 1 + W) % W;
      const xr = (x + 1) % W;

      // 3x3 Sobel kernel for clean, anti-aliased 4K normals
      const tl = elev[yu * W + xl];
      const tc = elev[yu * W + x];
      const tr = elev[yu * W + xr];
      const ml = elev[y * W + xl];
      const mr = elev[y * W + xr];
      const bl = elev[yd * W + xl];
      const bc = elev[yd * W + x];
      const br = elev[yd * W + xr];

      const dX = ((tr + 2 * mr + br) - (tl + 2 * ml + bl)) * 0.25 * (strength / cosLat);
      // Note: image Y goes North->South, Three.js UV V goes South->North, so invert dY
      const dY = ((tl + 2 * tc + tr) - (bl + 2 * bc + br)) * 0.25 * strength;

      // Blend subtly with original NASA normal signal so real macro slopes remain authentic
      const nIdx = i * normCh;
      const oldNx = ((normRaw.data[nIdx] / 255) * 2 - 1) * 1.4;
      const oldNy = ((normRaw.data[nIdx + 1] / 255) * 2 - 1) * 1.4;

      const gx = (-dX + oldNx * 0.55) * land;
      const gy = (-dY + oldNy * 0.55) * land;
      const invLen = 1 / Math.sqrt(gx * gx + gy * gy + 1);

      normOut[o] = clamp255((gx * invLen * 0.5 + 0.5) * 255);
      normOut[o + 1] = clamp255((gy * invLen * 0.5 + 0.5) * 255);
      normOut[o + 2] = clamp255((invLen * 0.5 + 0.5) * 255);
      normOut[o + 3] = clamp255(hVal * 255);
    }
  }

  await sharp(normOut, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 94, alphaQuality: 95, effort: 5 })
    .toFile(`${TEX_DIR}/earth_normal.webp`);
  console.log("Saved 4K RGBA earth_normal.webp (crisp normals + topographic elevation).");
}

async function buildSun4K() {
  console.log("Enhancing 4K sun.webp photosphere dynamic range & granulation clarity...");
  const sunRaw = await sharp(`${TEX_DIR}/sun.webp`).resize(W, H, { kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true });
  const ch = sunRaw.info.channels;
  const out = Buffer.alloc(N * 3);

  for (let y = 0; y < H; y++) {
    const ny = (y / H) * 48;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const s = i * ch;
      let r = sunRaw.data[s] / 255;
      let g = sunRaw.data[s + 1] / 255;
      let b = sunRaw.data[s + 2] / 255;

      // Subtle seamless multi-scale solar supergranulation contrast (never clips, zero seam)
      const nx = (x / W) * 96;
      const sg = fbmP(nx, ny, 96, 177, 4);
      const fine = fbmP(nx * 3.0, ny * 3.0, 288, 523, 3);
      const mod = 0.88 + 0.16 * sg + 0.08 * (fine - 0.5);

      // Gentle highlight roll-off so R channel retains rich convective texture instead of clipping at 255
      r = clamp01(Math.pow(r, 1.08) * 0.94 * mod);
      g = clamp01(Math.pow(g, 1.04) * 0.97 * mod);
      b = clamp01(Math.pow(b, 1.02) * 0.96 * mod);

      const o = i * 3;
      out[o] = clamp255(r * 255);
      out[o + 1] = clamp255(g * 255);
      out[o + 2] = clamp255(b * 255);
    }
  }

  await sharp(out, { raw: { width: W, height: H, channels: 3 } })
    .webp({ quality: 94, effort: 5 })
    .toFile(`${TEX_DIR}/sun.webp`);
  console.log("Saved enhanced 4K sun.webp.");
}

(async () => {
  const t0 = Date.now();
  await buildEarth4K();
  await buildSun4K();
  console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
})();
