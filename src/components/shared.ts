import * as THREE from "three";

/** One high-density unit sphere shared by every body (scaled per-instance). */
export const SPHERE = new THREE.SphereGeometry(1, 160, 112);
export const SPHERE_LOW = new THREE.SphereGeometry(1, 64, 40);

/**
 * Irregular asteroid-moon geometry (for Phobos & Deimos):
 * deforms a unit sphere with smooth low-order harmonics + optional Stickney crater basin.
 */
export function createAsteroidGeometry(seed: number, stickney = false): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 96, 64);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const DEG = Math.PI / 180;

  // Stickney crater center on Phobos: ~5°S, 49°W (-49°E)
  const sLat = -5 * DEG;
  const sLon = -49 * DEG;
  const sx = Math.cos(sLat) * Math.cos(sLon);
  const sy = Math.sin(sLat);
  const sz = Math.cos(sLat) * Math.sin(sLon);
  const stickR = 26 * DEG; // ~9 km diameter on 11.1 km mean radius

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Smooth periodic asteroid lumpiness (evaluated on unit normal so seam vertices match identically)
    const p1 = Math.sin(x * 2.7 + seed * 1.1) * Math.cos(y * 2.3 - seed * 0.7);
    const p2 = Math.sin(z * 3.5 - x * 2.1 + seed * 2.3) * Math.cos(y * 3.1 + seed * 1.9);
    const p3 = Math.cos(x * 5.1 + y * 4.7 - z * 4.3 + seed * 0.5);
    let r = 1 + 0.055 * p1 + 0.032 * p2 + 0.015 * p3;

    if (stickney) {
      const lon = (uv.getX(i) * 360 - 180) * DEG;
      const lat = (uv.getY(i) - 0.5) * 180 * DEG;
      const cx = Math.cos(lat) * Math.cos(lon);
      const cy = Math.sin(lat);
      const cz = Math.cos(lat) * Math.sin(lon);
      const dot = THREE.MathUtils.clamp(cx * sx + cy * sy + cz * sz, -1, 1);
      const ang = Math.acos(dot);
      const d = ang / stickR;
      if (d < 1.35) {
        if (d < 1.0) {
          const bowl = 0.5 + 0.5 * Math.cos(d * Math.PI);
          r -= 0.145 * bowl;
        }
        const rim = Math.exp(-Math.pow((d - 1.0) / 0.18, 2));
        r += 0.028 * rim;
      }
    }

    pos.setXYZ(i, x * r, y * r, z * r);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Ring geometry whose U coordinate runs radially (0 = inner edge, 1 = outer edge). */
export function createRingGeometry(inner: number, outer: number, segments = 384, radial = 6) {
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= radial; j++) {
    const v = j / radial;
    const r = inner + (outer - inner) * v;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      uvs.push(v, i / segments);
    }
  }
  const row = segments + 1;
  for (let j = 0; j < radial; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function prepTexture(tex: THREE.Texture, srgb: boolean, anisotropy: number) {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural radial glow sprite texture */
export function makeGlowTexture(size = 256, inner = "rgba(255,240,210,1)", outer = "rgba(255,120,30,0)") {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, "rgba(255,200,120,0.55)");
  g.addColorStop(0.55, "rgba(255,140,50,0.15)");
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const SUN_COLOR = new THREE.Color(1.0, 0.965, 0.92);
