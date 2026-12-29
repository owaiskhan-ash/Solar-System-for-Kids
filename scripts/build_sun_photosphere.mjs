/**
 * 4K quiet-Sun photosphere albedo.
 * Gold filaments, equatorial jet, southern swirls — matches the visible-light look
 * the shader renders live, so texture modulation never fights the disc.
 */
import sharp from "sharp";

const W = 4096;
const H = 2048;
const N = W * H;

function hash2i(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2i(xi, yi, seed);
  const b = hash2i(xi + 1, yi, seed);
  const c = hash2i(xi, yi + 1, seed);
  const d = hash2i(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

const out = Buffer.alloc(N * 3);
for (let y = 0; y < H; y++) {
  const v = (y + 0.5) / H;
  const lat = 1 - v * 2; // +1 north, -1 south
  for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W;
    const lon = u * Math.PI * 2;
    const n = vnoise(Math.cos(lon) * 2.2 + 8, lat * 6 + 3, 17);
    const latW = lat + n * 0.06 * (lat < 0.15 ? 1 : 0.25);
    const f1 = 0.5 + 0.5 * Math.sin(latW * 46 + n * 2.2);
    const f2 = 0.5 + 0.5 * Math.sin(latW * 110 + n * 1.4);
    const fine = vnoise(u * 64, v * 128, 91);
    let heat = 0.42 + 0.28 * Math.pow(f1, 1.4) + 0.18 * Math.pow(f2, 1.5) + (fine - 0.5) * 0.08;
    const belt = Math.exp(-Math.pow(lat / 0.13, 2));
    const jet = Math.exp(-Math.pow(lat / 0.04, 2));
    heat += belt * 0.28 + jet * 0.42;
    heat = Math.min(1, Math.max(0, heat));
    const r = 210 + heat * 45;
    const g = 95 + heat * 145;
    const b = 28 + heat * 150;
    const i = (y * W + x) * 3;
    out[i] = clamp255(r);
    out[i + 1] = clamp255(g);
    out[i + 2] = clamp255(b);
  }
}

await sharp(out, { raw: { width: W, height: H, channels: 3 } })
  .webp({ quality: 90, effort: 4 })
  .toFile("src/assets/textures/sun.webp");
console.log("wrote 4K photosphere sun.webp");
