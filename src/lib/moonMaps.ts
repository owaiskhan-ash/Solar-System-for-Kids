import * as THREE from "three";

/**
 * MOON-ONLY procedural detail maps (agentic swarm: Texture Engineer)
 * ------------------------------------------------------------------
 * Generates seamless (U-wrapped) 2K detail maps on a canvas at runtime:
 * - height: multi-octave periodic value-noise fBm + ~650 power-law craters
 *   (bowl + rim + ejecta blanket), tileable across the ±180° seam.
 * - normal: tangent-space normals from height via wrapped Sobel filtering
 *   (same technique as MoonClaw / galaxy-explorer LOLA pipelines).
 * - roughness: regolith variation — bright ejecta slightly smoother, rims rougher.
 * - ao: cavity occlusion darkening crater bowls.
 *
 * These DETAIL maps are combined in the Moon shader with the base albedo
 * (moon.webp, LROC-derived) whose luminance provides large-scale height
 * (dark maria sit lower than bright highlands — true on the Moon).
 */

export interface MoonDetailMaps {
  heightTex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
  roughTex: THREE.CanvasTexture;
  aoTex: THREE.CanvasTexture;
  width: number;
  height: number;
}

let cached: MoonDetailMaps | null = null;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2i(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Periodic value noise, tileable in X with the given lattice period. */
function vnoisePeriodic(x: number, y: number, periodX: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = smooth(xf);
  const v = smooth(yf);
  const w = (n: number) => ((n % periodX) + periodX) % periodX;
  const a = hash2i(w(xi), yi, seed);
  const b = hash2i(w(xi + 1), yi, seed);
  const c = hash2i(w(xi), yi + 1, seed);
  const d = hash2i(w(xi + 1), yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbmPeriodic(x: number, y: number, basePeriodX: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  let per = basePeriodX;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoisePeriodic(px, py, per, seed + o * 131);
    norm += amp;
    // rotate/scale lattice for the next octave (keep X periodicity by doubling)
    const nx = px * 2.03 + 11.7;
    const ny = py * 2.03 + 5.3;
    px = nx;
    py = ny;
    per *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

interface Crater {
  cx: number; // px
  cy: number; // px
  rx: number; // x-radius px (expanded near poles for equirectangular correctness)
  ry: number; // y-radius px
  depth: number; // 0..1 height units carved
  rim: number;
  ejecta: number;
  seed: number;
}

export function getMoonDetailMaps(): MoonDetailMaps {
  if (cached) return cached;

  const W = 2048;
  const H = 1024;
  const N = W * H;
  const height = new Float32Array(N).fill(0.5);
  const cavity = new Float32Array(N); // for AO
  const rough = new Float32Array(N);
  const rand = mulberry32(0xC0FFEE);

  // --- base fBm relief (broad undulation) ---
  for (let y = 0; y < H; y++) {
    const ny = (y / H) * 16;
    for (let x = 0; x < W; x++) {
      const nx = (x / W) * 32;
      const n = fbmPeriodic(nx, ny, 32, 777, 3);
      const i = y * W + x;
      height[i] += (n - 0.5) * 0.22;
      rough[i] = 0.9 + (n - 0.5) * 0.1;
    }
  }

  // --- power-law crater population (many small, few large) ---
  const craters: Crater[] = [];
  const COUNT = 700;
  for (let k = 0; k < COUNT; k++) {
    const cx = rand() * W;
    // uniform on sphere: v = acos distribution -> y uniform is fine-ish for equirect; avoid exact poles
    const cy = (0.03 + rand() * 0.94) * H;
    const lat = (0.5 - cy / H) * Math.PI;
    const cosLat = Math.max(Math.cos(lat), 0.28);
    const r = 2 + 62 * Math.pow(rand(), 3.4);
    const depth = 0.1 + 0.16 * rand() * Math.min(1, r / 18 + 0.35);
    craters.push({
      cx,
      cy,
      rx: Math.min(r / cosLat, 220),
      ry: r,
      depth,
      rim: depth * (0.4 + rand() * 0.25),
      ejecta: depth * (0.1 + rand() * 0.12),
      seed: rand(),
    });
  }
  // A few hero basins (Tycho/Copernicus-scale reads)
  for (let k = 0; k < 14; k++) {
    const cx = rand() * W;
    const cy = (0.15 + rand() * 0.7) * H;
    const lat = (0.5 - cy / H) * Math.PI;
    const cosLat = Math.max(Math.cos(lat), 0.35);
    const r = 46 + rand() * 60;
    const depth = 0.16 + rand() * 0.1;
    craters.push({ cx, cy, rx: Math.min(r / cosLat, 260), ry: r, depth, rim: depth * 0.5, ejecta: depth * 0.18, seed: rand() });
  }

  for (const c of craters) {
    const x0 = Math.floor(c.cx - c.rx * 2.2);
    const x1 = Math.ceil(c.cx + c.rx * 2.2);
    const y0 = Math.max(0, Math.floor(c.cy - c.ry * 2.2));
    const y1 = Math.min(H - 1, Math.ceil(c.cy + c.ry * 2.2));
    for (let y = y0; y <= y1; y++) {
      const dy = (y - c.cy) / c.ry;
      for (let x = x0; x <= x1; x++) {
        let dx = (x - c.cx) / c.rx;
        // wrap-aware dx (crater may cross the seam)
        if (dx > W / (2 * c.rx)) dx -= W / c.rx;
        if (dx < -W / (2 * c.rx)) dx += W / c.rx;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 2.2) continue;
        const xi = ((x % W) + W) % W;
        const i = y * W + xi;
        if (d < 1) {
          // bowl: smooth cosine dish + flat floor
          const bowl = 0.5 + 0.5 * Math.cos(d * Math.PI);
          const floor_ = Math.max(0, 1 - d * 1.9);
          const carve = c.depth * (bowl * 0.75 + floor_ * 0.25);
          height[i] -= carve;
          cavity[i] += carve * 1.4;
          rough[i] -= carve * 0.12; // melt sheets slightly smoother
        }
        // rim ring
        const rimG = Math.exp(-Math.pow((d - 1) / 0.14, 2));
        height[i] += c.rim * rimG;
        rough[i] += c.rim * rimG * 0.35;
        // ejecta blanket with radial streaks
        if (d >= 1 && d < 2.2) {
          const ang = Math.atan2(dy, dx);
          const streak = 0.75 + 0.25 * Math.sin(ang * 9 + c.seed * 40) * Math.sin(ang * 23 - c.seed * 17);
          const fall = Math.exp(-(d - 1) / 0.55);
          height[i] += c.ejecta * fall * streak;
          rough[i] += c.ejecta * fall * 0.3;
        }
      }
    }
  }

  // --- normalize + emit canvases ---
  const hCanvas = document.createElement("canvas");
  hCanvas.width = W;
  hCanvas.height = H;
  const hCtx = hCanvas.getContext("2d")!;
  const hImg = hCtx.createImageData(W, H);
  const rCanvas = document.createElement("canvas");
  rCanvas.width = W;
  rCanvas.height = H;
  const rCtx = rCanvas.getContext("2d")!;
  const rImg = rCtx.createImageData(W, H);
  const aCanvas = document.createElement("canvas");
  aCanvas.width = W;
  aCanvas.height = H;
  const aCtx = aCanvas.getContext("2d")!;
  const aImg = aCtx.createImageData(W, H);

  for (let i = 0; i < N; i++) {
    const h = Math.min(1, Math.max(0, height[i]));
    height[i] = h; // store back clamped for normal derivation
    const hv = Math.round(h * 255);
    hImg.data[i * 4] = hv;
    hImg.data[i * 4 + 1] = hv;
    hImg.data[i * 4 + 2] = hv;
    hImg.data[i * 4 + 3] = 255;
    const rv = Math.round(Math.min(1, Math.max(0.55, rough[i])) * 255);
    rImg.data[i * 4] = rv;
    rImg.data[i * 4 + 1] = rv;
    rImg.data[i * 4 + 2] = rv;
    rImg.data[i * 4 + 3] = 255;
    const ao = Math.min(1, Math.max(0.32, 1 - cavity[i]));
    const av = Math.round(ao * 255);
    aImg.data[i * 4] = av;
    aImg.data[i * 4 + 1] = av;
    aImg.data[i * 4 + 2] = av;
    aImg.data[i * 4 + 3] = 255;
  }
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);

  // --- tangent-space normal map from height (wrapped Sobel in U, clamped in V) ---
  const nCanvas = document.createElement("canvas");
  nCanvas.width = W;
  nCanvas.height = H;
  const nCtx = nCanvas.getContext("2d")!;
  const nImg = nCtx.createImageData(W, H);
  const strength = 3.2;
  for (let y = 0; y < H; y++) {
    const yu = Math.max(0, y - 1);
    const yd = Math.min(H - 1, y + 1);
    for (let x = 0; x < W; x++) {
      const xl = (x - 1 + W) % W;
      const xr = (x + 1) % W;
      const dx = (height[y * W + xr] - height[y * W + xl]) * strength;
      const dy = (height[yd * W + x] - height[yu * W + x]) * strength * 0.5;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * W + x) * 4;
      nImg.data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nImg.data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nImg.data[i + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const toTex = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.MirroredRepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };

  cached = {
    heightTex: toTex(hCanvas, false),
    normalTex: toTex(nCanvas, false),
    roughTex: toTex(rCanvas, false),
    aoTex: toTex(aCanvas, false),
    width: W,
    height: H,
  };
  return cached;
}
