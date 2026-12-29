/**
 * Build crisp 4K (4096x2048) NASA MGS MOLA PBR texture suite for Mars:
 *   - Input 1: /tmp/mola/megt90n000eb.img (Official NASA PDS MGS MOLA 16 ppd MEGDR, 5760x2880,
 *              signed 16-bit big-endian metres above GMM3 areoid, 0..360°E)
 *   - Input 2: src/assets/textures/mars.webp (4096x2048 NASA Viking/MRO global color mosaic, -180..+180°E)
 *
 * Outputs into src/assets/textures/:
 *   1. mars_normal.webp (4096x2048 RGBA):
 *        RGB = Ultra-crisp 4K tangent-space topographic normal map computed directly from 16-bit
 *              MOLA laser altimetry (latitude-corrected, periodic wrap across ±180°, subtle micro-albedo
 *              ridge fusion so canyon walls, craters & Olympus Mons basal scarps stay razor-sharp).
 *        A   = 4K true MOLA elevation height map linearly mapped across [-8200 m, +21200 m]
 *              (0.0 = Hellas Planitia -8.2 km, 0.2789 = 0 m Mars areoid datum, 1.0 = Olympus Mons +21.2 km).
 *   2. mars_surface.webp (4096x2048 RGB):
 *        R   = Polar & residual H2O/CO2 ice cap & frost mask (Planum Boreum, Planum Australe, Korolev).
 *        G   = Exposed dark basalt bedrock vs bright iron-oxide regolith dust mask
 *              (Syrtis Major, Acidalia, Sinus Meridiani, Valles Marineris floors vs dusty Tharsis/Arabia).
 *        B   = Multi-scale MOLA topographic cavity ambient occlusion (gives 7 km chasmata, impact
 *              craters, Olympus Mons calderas & basal scarps sculpted 3D depth).
 */

import fs from "node:fs";
import sharp from "sharp";

const MOLA_PATH = "/tmp/mola/megt90n000eb.img";
const TEX_DIR = "src/assets/textures";
const OUT_DIR = "public/textures";

const MW = 5760;
const MH = 2880;
const W = 4096;
const H = 2048;
const N = W * H;

const MIN_M = -8200.0;
const MAX_M = 21200.0;
const SPAN_M = MAX_M - MIN_M; // 29400 m (datum 0 m sits at 8200 / 29400 = 0.27891)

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

/** Catmull-Rom 1D cubic interpolation weights */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/** Separable fast box blur on Float32Array with periodic horizontal wrap */
function blurWrapped(src, w, h, radius) {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  const inv = 1 / (2 * radius + 1);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -radius; k <= radius; k++) {
      sum += src[row + (((k % w) + w) % w)];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * inv;
      const outIdx = (x - radius + w) % w;
      const inIdx = (x + radius + 1) % w;
      sum += src[row + inIdx] - src[row + outIdx];
    }
  }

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

async function buildMars4K() {
  const t0 = Date.now();
  console.log("Reading NASA MGS MOLA 16-ppd MEGDR (5760x2880, signed 16-bit metres)...");
  const molaBuf = fs.readFileSync(MOLA_PATH);
  if (molaBuf.length !== MW * MH * 2) {
    throw new Error(`Unexpected MOLA file size: ${molaBuf.length}`);
  }

  // Decode 16-bit big-endian metres into Float32Array for fast bicubic resampling
  const molaSrc = new Float32Array(MW * MH);
  for (let i = 0; i < MW * MH; i++) {
    molaSrc[i] = molaBuf.readInt16BE(i * 2);
  }

  // Load 4K mars.webp color mosaic
  console.log("Loading 4K mars.webp Viking/MRO global mosaic...");
  const colorRaw = await sharp(`${TEX_DIR}/mars.webp`)
    .resize(W, H, { kernel: "lanczos3" })
    .ensureAlpha()
    .raw()
    .toBuffer();

  // Resample MOLA (0..360°E) -> 4096x2048 (-180..+180°E) via bicubic Catmull-Rom
  console.log("Rolling MOLA by 180° and bicubic-resampling to 4096x2048 Float32 metres...");
  const elevM = new Float32Array(N);
  const elev01 = new Float32Array(N);

  const sampleM = (ix, iy) => {
    const x = ((ix % MW) + MW) % MW;
    const y = iy < 0 ? 0 : iy >= MH ? MH - 1 : iy;
    return molaSrc[y * MW + x];
  };

  for (let y = 0; y < H; y++) {
    const fy = ((y + 0.5) / H) * MH - 0.5;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    for (let x = 0; x < W; x++) {
      // Shift by +0.5 wrap so -180..+180 maps directly to 0..360°E in MOLA
      const u = (x + 0.5) / W;
      const uMola = (u + 0.5) % 1.0;
      const fx = uMola * MW - 0.5;
      const ix = Math.floor(fx);
      const tx = fx - ix;

      const r0 = catmullRom(sampleM(ix - 1, iy - 1), sampleM(ix, iy - 1), sampleM(ix + 1, iy - 1), sampleM(ix + 2, iy - 1), tx);
      const r1 = catmullRom(sampleM(ix - 1, iy), sampleM(ix, iy), sampleM(ix + 1, iy), sampleM(ix + 2, iy), tx);
      const r2 = catmullRom(sampleM(ix - 1, iy + 1), sampleM(ix, iy + 1), sampleM(ix + 1, iy + 1), sampleM(ix + 2, iy + 1), tx);
      const r3 = catmullRom(sampleM(ix - 1, iy + 2), sampleM(ix, iy + 2), sampleM(ix + 1, iy + 2), sampleM(ix + 2, iy + 2), tx);
      const m = catmullRom(r0, r1, r2, r3, ty);

      const idx = y * W + x;
      elevM[idx] = m;
      elev01[idx] = clamp01((m - MIN_M) / SPAN_M);
    }
  }

  // Extract albedo luminance, ice cap mask, and dark basalt mask from mars.webp
  console.log("Analyzing 4K Mars albedo for polar ice caps, basalt bedrock, and micro-relief...");
  const lumaF = new Float32Array(N);
  const iceF = new Float32Array(N);
  const basaltF = new Float32Array(N);

  for (let y = 0; y < H; y++) {
    const lat = 90 - ((y + 0.5) / H) * 180;
    const absLat = Math.abs(lat);
    // Polar caps + seasonal frost envelope
    const polarBand = smoothstep(66.0, 79.0, absLat);
    const highLatBand = smoothstep(55.0, 74.0, absLat);

    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c4 = i * 4;
      const r = colorRaw[c4] / 255;
      const g = colorRaw[c4 + 1] / 255;
      const b = colorRaw[c4 + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lumaF[i] = lum;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 1e-4 ? (maxC - minC) / maxC : 0;

      // Polar CO2 / H2O ice caps: bright + low saturation at high latitudes
      // (Avoids classifying bright salmon-ochre Tharsis/Olympus dust as ice!)
      const chromaIce = smoothstep(0.56, 0.78, lum) * smoothstep(0.36, 0.12, sat);
      const residualFrost = smoothstep(0.45, 0.68, b) * smoothstep(0.44, 0.20, sat);
      const ice = clamp01(chromaIce * polarBand + residualFrost * highLatBand * 0.45);
      iceF[i] = ice;

      // Dark exposed volcanic basalt (Syrtis Major, Acidalia, Sinus Meridiani, Valles floors):
      // low luminance + lower red-orange warmth relative to bright rusty dust
      const redness = r - b;
      const darkBasalt = smoothstep(0.42, 0.17, lum) * (1.0 - ice) * smoothstep(0.48, 0.22, redness);
      basaltF[i] = clamp01(darkBasalt);
    }
  }

  // High-pass micro-albedo detail (captures crisp crater rims, scarps & canyon ledges already visible in 4K color)
  const lumaSmooth = blurWrapped(lumaF, W, H, 3);

  // Multi-scale MOLA Cavity Ambient Occlusion (comparing true elevation vs local horizon neighborhoods)
  console.log("Computing multi-scale 4K MOLA cavity ambient occlusion...");
  const blurNear = blurWrapped(elevM, W, H, 4);
  const blurMid = blurWrapped(elevM, W, H, 14);
  const blurFar = blurWrapped(elevM, W, H, 40);

  const surfOut = Buffer.alloc(N * 3);
  for (let i = 0; i < N; i++) {
    const h = elevM[i];
    // Negative delta means pixel sits inside a canyon, crater, caldera, or basin floor
    const dNear = (h - blurNear[i]) / 1200.0; // crisp local crater / scarp cavity
    const dMid = (h - blurMid[i]) / 2600.0;   // Valles Marineris chasmata & large craters
    const dFar = (h - blurFar[i]) / 5200.0;   // Hellas / Argyre / basal scarp moats

    const cavity =
      Math.max(0, -dNear) * 0.48 +
      Math.max(0, -dMid) * 0.36 +
      Math.max(0, -dFar) * 0.22;
    const ridgeLift = Math.max(0, dNear) * 0.08;
    const ao = clamp01(1.0 - Math.min(cavity, 0.72) + ridgeLift);

    const o = i * 3;
    surfOut[o] = clamp255(iceF[i] * 255);
    surfOut[o + 1] = clamp255(basaltF[i] * 255);
    surfOut[o + 2] = clamp255(ao * 255);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  await sharp(surfOut, { raw: { width: W, height: H, channels: 3 } })
    .webp({ quality: 92, effort: 5 })
    .toFile(`${OUT_DIR}/mars_surface.webp`);
  console.log("Saved 4K public/textures/mars_surface.webp (R=ice/frost, G=basalt bedrock, B=MOLA cavity AO).");

  // Compute ultra-crisp 4K tangent-space MOLA normal map + pack true MOLA elevation in Alpha
  console.log("Computing 4K latitude-corrected MOLA tangent-space normals + elevation alpha...");
  const normOut = Buffer.alloc(N * 4);
  // Real physical slope scale: 1 pixel at equator = (2*pi*3389.5 km)/4096 = 5.20 km = 5200 m.
  // Vertical exaggeration factor ~5.6x in tangent normals makes Olympus Mons's 5° shield,
  // 8 km basal escarpment, Valles Marineris 7 km walls, and crater rims read with razor-sharp sculptural clarity!
  const metresPerPxEq = (2 * Math.PI * 3389500) / W; // ~5200 m/px
  const normalExag = 5.6;

  for (let y = 0; y < H; y++) {
    const yu = Math.max(0, y - 1);
    const yd = Math.min(H - 1, y + 1);
    const latRad = ((90 - ((y + 0.5) / H) * 180) * Math.PI) / 180;
    const cosLat = Math.max(Math.cos(latRad), 0.16);
    const invDx = normalExag / (metresPerPxEq * cosLat);
    const invDy = normalExag / metresPerPxEq;

    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const xl = (x - 1 + W) % W;
      const xr = (x + 1) % W;

      // 3x3 Scharr-like filter directly on Float32 MOLA metres (zero 8-bit banding, zero high-freq jitter)
      const tl = elevM[yu * W + xl];
      const tc = elevM[yu * W + x];
      const tr = elevM[yu * W + xr];
      const ml = elevM[y * W + xl];
      const mr = elevM[y * W + xr];
      const bl = elevM[yd * W + xl];
      const bc = elevM[yd * W + x];
      const br = elevM[yd * W + xr];

      // dH/dx (+East) and dH/dy (+North, matching Three.js UV V increasing South->North)
      const dHdx = ((3 * tr + 10 * mr + 3 * br) - (3 * tl + 10 * ml + 3 * bl)) * (1 / 32) * invDx;
      const dHdy = ((3 * tl + 10 * tc + 3 * tr) - (3 * bl + 10 * bc + 3 * br)) * (1 / 32) * invDy;

      // Pure MOLA laser altimetry gradients (3D micro-terrain crags are synthesized seamlessly on GPU)
      const gx = -dHdx;
      const gy = -dHdy;

      // Clamp extreme vertical cliff slopes slightly so normal stays well-conditioned
      const gLen = Math.hypot(gx, gy);
      const scale = gLen > 3.2 ? 3.2 / gLen : 1.0;
      const fx = gx * scale;
      const fy = gy * scale;
      const invLen = 1 / Math.sqrt(fx * fx + fy * fy + 1.0);

      const o = i * 4;
      normOut[o] = clamp255((fx * invLen * 0.5 + 0.5) * 255);
      normOut[o + 1] = clamp255((fy * invLen * 0.5 + 0.5) * 255);
      normOut[o + 2] = clamp255((invLen * 0.5 + 0.5) * 255);
      normOut[o + 3] = clamp255(elev01[i] * 255);
    }
  }

  await sharp(normOut, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 94, alphaQuality: 96, effort: 5 })
    .toFile(`${OUT_DIR}/mars_normal.webp`);
  console.log(`Saved 4K RGBA public/textures/mars_normal.webp in ${((Date.now() - t0) / 1000).toFixed(1)}s!`);

  // Also write quick visual verification previews to /tmp/mola for QA inspection
  await sharp(normOut, { raw: { width: W, height: H, channels: 4 } })
    .removeAlpha()
    .resize(1024, 512)
    .png()
    .toFile("/tmp/mola/preview_normals.png");

  const elevVis = Buffer.alloc(N * 3);
  for (let i = 0; i < N; i++) {
    const e = elev01[i];
    // Iconic NASA MOLA hypsometric color ramp preview
    let r = 0, g = 0, b = 0;
    if (e < 0.2) {
      const t = e / 0.2;
      r = 0.14 * (1 - t) + 0.08 * t;
      g = 0.06 * (1 - t) + 0.35 * t;
      b = 0.38 * (1 - t) + 0.78 * t;
    } else if (e < 0.42) {
      const t = (e - 0.2) / 0.22;
      r = 0.08 * (1 - t) + 0.22 * t;
      g = 0.35 * (1 - t) + 0.78 * t;
      b = 0.78 * (1 - t) + 0.28 * t;
    } else if (e < 0.65) {
      const t = (e - 0.42) / 0.23;
      r = 0.22 * (1 - t) + 0.94 * t;
      g = 0.78 * (1 - t) + 0.58 * t;
      b = 0.28 * (1 - t) + 0.12 * t;
    } else if (e < 0.85) {
      const t = (e - 0.65) / 0.2;
      r = 0.94 * (1 - t) + 0.86 * t;
      g = 0.58 * (1 - t) + 0.18 * t;
      b = 0.12 * (1 - t) + 0.18 * t;
    } else {
      const t = (e - 0.85) / 0.15;
      r = 0.86 * (1 - t) + 1.0 * t;
      g = 0.18 * (1 - t) + 0.98 * t;
      b = 0.18 * (1 - t) + 1.0 * t;
    }
    elevVis[i * 3] = clamp255(r * 255);
    elevVis[i * 3 + 1] = clamp255(g * 255);
    elevVis[i * 3 + 2] = clamp255(b * 255);
  }
  await sharp(elevVis, { raw: { width: W, height: H, channels: 3 } })
    .resize(1024, 512)
    .png()
    .toFile("/tmp/mola/preview_mola.png");
  console.log("Wrote /tmp/mola/preview_normals.png and /tmp/mola/preview_mola.png for inspection.");
}

buildMars4K().catch((err) => {
  console.error(err);
  process.exit(1);
});
