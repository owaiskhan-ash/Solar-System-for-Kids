export interface Lens {
  id: string;
  width: number;
  height: number;
  radius: number;
  bezel: number;
  shift: number;
  zoom: number;
  blur: number;
  split: number;
}

export const LENSES: Lens[] = [
  { id: "liquid-pill", width: 320, height: 48, radius: 24, bezel: 22, shift: 26, zoom: 0.02, blur: 3.5, split: 0.07 },
  { id: "liquid-dock", width: 520, height: 96, radius: 26, bezel: 24, shift: 24, zoom: 0.015, blur: 6.5, split: 0.06 },
  { id: "liquid-card", width: 340, height: 460, radius: 26, bezel: 26, shift: 24, zoom: 0.012, blur: 9.0, split: 0.05 },
];

export function canRefract(): boolean {
  if (typeof navigator === "undefined") return false;
  const data = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } })
    .userAgentData;
  if (data) return data.brands.some(({ brand }) => brand === "Chromium");
  return /Chrome\/\d/.test(navigator.userAgent);
}

const GLASS = 1.5;

function bend(u: number): number {
  const v = 1 - u;
  const slope = v ** 3 / Math.max(1e-4, (1 - v ** 4) ** 0.75);
  const incoming = Math.atan(slope);
  const refracted = Math.asin(Math.sin(incoming) / GLASS);
  return Math.tan(incoming - refracted);
}
const STRONGEST = bend(0);

export const reach = (lens: Lens) => lens.shift + (lens.zoom * Math.min(lens.width, lens.height)) / 2;

/**
 * Procedurally builds a Snell's Law (n = 1.5) 2D refraction displacement map
 * for a rounded-rectangle or capsule glass lens.
 */
export function refractionMap(lens: Lens): string {
  if (typeof document === "undefined") return "";
  const { width, height, radius, bezel, shift, zoom } = lens;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return "";
  const image = context.createImageData(width, height);
  const halfW = width / 2;
  const halfH = height / 2;
  const r = Math.min(radius, halfW, halfH);
  const innerX = halfW - r;
  const innerY = halfH - r;
  const most = reach(lens);
  const channel = (offset: number) => Math.max(0, Math.min(255, Math.round(127.5 + (127.5 * offset) / most)));

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const px = x + 0.5 - halfW;
      const py = y + 0.5 - halfH;
      const cx = Math.min(innerX, Math.max(-innerX, px));
      const cy = Math.min(innerY, Math.max(-innerY, py));
      let dx = px - cx;
      let dy = py - cy;
      let distToEdge: number;
      let nx: number;
      let ny: number;

      if (dx !== 0 || dy !== 0) {
        const d = Math.hypot(dx, dy);
        distToEdge = r - d;
        nx = dx / d;
        ny = dy / d;
      } else {
        // Interior flat region: distance to nearest straight edge
        const ex = halfW - Math.abs(px);
        const ey = halfH - Math.abs(py);
        if (ex < ey) {
          distToEdge = ex;
          nx = px >= 0 ? 1 : -1;
          ny = 0;
        } else {
          distToEdge = ey;
          nx = 0;
          ny = py >= 0 ? 1 : -1;
        }
      }

      const depth = Math.min(1, Math.max(0, distToEdge / bezel));
      const strength = (bend(depth) / STRONGEST) * shift;
      const at = (y * width + x) * 4;
      image.data[at] = channel(-nx * strength - px * zoom);
      image.data[at + 1] = channel(-ny * strength - py * zoom);
      image.data[at + 2] = 128;
      image.data[at + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
