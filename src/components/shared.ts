import * as THREE from "three";

/** One high-density unit sphere shared by every body (scaled per-instance). */
export const SPHERE = new THREE.SphereGeometry(1, 160, 112);
export const SPHERE_LOW = new THREE.SphereGeometry(1, 64, 40);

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
