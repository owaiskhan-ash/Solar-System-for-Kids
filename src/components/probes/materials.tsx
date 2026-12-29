import { useMaps } from "@/components/textureStream";
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

// 4K spacecraft PBR maps served from public/textures/ (not base64-inlined) to keep the app light.
const publicTex = (file: string) => `${import.meta.env.BASE_URL}textures/${file}`;
const solarAlbedo = publicTex("solar4k_albedo.webp");
const solarNormal = publicTex("solar4k_normal.webp");
const solarOrm = publicTex("solar4k_orm.webp");
const kaptonAlbedo = publicTex("kapton4k_albedo.webp");
const kaptonNormal = publicTex("kapton4k_normal.webp");
const kaptonOrm = publicTex("kapton4k_orm.webp");
const foilAlbedo = publicTex("foil4k_albedo.webp");
const foilNormal = publicTex("foil4k_normal.webp");
const foilOrm = publicTex("foil4k_orm.webp");
const mliAlbedo = publicTex("mli4k_albedo.webp");
const mliNormal = publicTex("mli4k_normal.webp");
const mliOrm = publicTex("mli4k_orm.webp");

export type MatSet = "solar" | "kapton" | "foil" | "mli";
export type LegacyMatSet = "gold" | "blanket" | "solar" | "metal";

const LEGACY_TO_SET: Record<LegacyMatSet, MatSet> = {
  gold: "kapton",
  blanket: "mli",
  solar: "solar",
  metal: "foil",
};

const ALL_URLS = [
  solarAlbedo,
  solarNormal,
  solarOrm,
  kaptonAlbedo,
  kaptonNormal,
  kaptonOrm,
  foilAlbedo,
  foilNormal,
  foilOrm,
  mliAlbedo,
  mliNormal,
  mliOrm,
];

export interface PbrMaps {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  orm: THREE.Texture;
}

export interface MatOpts {
  color?: string;
  roughness?: number;
  metalness?: number;
  envMapIntensity?: number;
  normalScale?: number;
  flatShading?: boolean;
  doubleSided?: boolean;
  emissive?: string;
  emissiveIntensity?: number;
}

export interface MatKit {
  /** Single shared GPU texture instances per PBR set (4096² albedo + 1024² normal & ORM). */
  maps: Record<MatSet, PbrMaps>;
  /**
   * Fetch (and cache) a PBR MeshStandardMaterial sharing the single GPU texture
   * upload (zero extra VRAM clones) — used by procedural deep-space probe models.
   */
  get(set: LegacyMatSet, repeatU?: number, repeatV?: number, opts?: MatOpts): THREE.MeshStandardMaterial;
  registerMaterial(mat: THREE.Material): void;
  registerGeometry(geo: THREE.BufferGeometry): void;
  dispose(): void;
}

/**
 * Loads the four spacecraft PBR texture sets once (4096×4096 albedo + 1024×1024 normal/ORM;
 * full 4096×4096 masters ship in assets_4k_master/) and shares a single WebGLTexture upload
 * per map across all 15 telescopes, ISS and deep-space probes.
 */
export function useMatKit(): MatKit {
  const gl = useThree((s) => s.gl);
  const loaded = useMaps("craft", ALL_URLS) as THREE.Texture[];

  const kit = useMemo<MatKit>(() => {
    const maxAniso = Math.min(gl.capabilities.getMaxAnisotropy(), 16);
    const [sAlb, sNrm, sOrm, kAlb, kNrm, kOrm, fAlb, fNrm, fOrm, mAlb, mNrm, mOrm] = loaded;

    const prep = (t: THREE.Texture, isSrgb: boolean) => {
      t.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = maxAniso;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true;
      t.needsUpdate = true;
      return t;
    };

    const maps: Record<MatSet, PbrMaps> = {
      solar: { albedo: prep(sAlb, true), normal: prep(sNrm, false), orm: prep(sOrm, false) },
      kapton: { albedo: prep(kAlb, true), normal: prep(kNrm, false), orm: prep(kOrm, false) },
      foil: { albedo: prep(fAlb, true), normal: prep(fNrm, false), orm: prep(fOrm, false) },
      mli: { albedo: prep(mAlb, true), normal: prep(mNrm, false), orm: prep(mOrm, false) },
    };

    const stdCache = new Map<string, THREE.MeshStandardMaterial>();
    const ownedMaterials: THREE.Material[] = [];
    const ownedGeometries: THREE.BufferGeometry[] = [];

    return {
      maps,
      get(legacySet, _ru = 1, _rv = 1, opts = {}) {
        const mapped = LEGACY_TO_SET[legacySet];
        const key = `${mapped}|${JSON.stringify(opts)}`;
        const cached = stdCache.get(key);
        if (cached) return cached;
        const t = maps[mapped];
        const mat = new THREE.MeshStandardMaterial({
          map: t.albedo,
          normalMap: t.normal,
          roughnessMap: t.orm,
          metalnessMap: t.orm,
          aoMap: t.orm,
          aoMapIntensity: 0.55,
          roughness: opts.roughness ?? 1,
          metalness: opts.metalness ?? 1,
          color: opts.color ?? "#ffffff",
          envMapIntensity: opts.envMapIntensity ?? 1.25,
          flatShading: opts.flatShading ?? false,
          side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
          emissive: new THREE.Color(opts.emissive ?? "#000000"),
          emissiveIntensity: opts.emissiveIntensity ?? 0,
        });
        const ns = opts.normalScale ?? 1;
        mat.normalScale.set(ns, ns);
        stdCache.set(key, mat);
        ownedMaterials.push(mat);
        return mat;
      },
      registerMaterial(mat) {
        ownedMaterials.push(mat);
      },
      registerGeometry(geo) {
        ownedGeometries.push(geo);
      },
      dispose() {
        for (const m of ownedMaterials) m.dispose();
        for (const g of ownedGeometries) g.dispose();
        ownedMaterials.length = 0;
        ownedGeometries.length = 0;
        stdCache.clear();
      },
    };
  }, [loaded, gl]);

  useEffect(() => () => kit.dispose(), [kit]);
  return kit;
}

/** Applies an environment map to all meshes below a procedural probe group. */
export function useProbeEnv(ref: React.RefObject<THREE.Group | null>, envMap: THREE.Texture | null) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !envMap) return;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        const sm = mat as THREE.MeshStandardMaterial;
        if (sm?.isMeshStandardMaterial && sm.envMap !== envMap) {
          sm.envMap = envMap;
          sm.needsUpdate = true;
        }
      }
    });
  }, [ref, envMap]);
}

/**
 * Builds an orbital aerospace reflection environment (PMREM):
 * deep space black + intense solar specular disc + Rayleigh blue Earth-limb bounce
 * + warm spacecraft rim highlights.
 */
export function createStudioEnv(gl: THREE.WebGLRenderer): THREE.Texture {
  const w = 512;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, "#05070d");
  g.addColorStop(0.45, "#0d1220");
  g.addColorStop(0.62, "#14223d");
  g.addColorStop(0.82, "#1d3b6b");
  g.addColorStop(1.0, "#091326");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const glow = (u: number, v: number, rw: number, rh: number, innerCol: string, midCol: string, blur: number) => {
    const x = u * w;
    const y = v * h;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rw, rh));
    grad.addColorStop(0, innerCol);
    grad.addColorStop(0.42, midCol);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  glow(0.2, 0.28, 60, 37, "rgba(255,250,238,1)", "rgba(255,228,185,0.65)", 9);
  glow(0.2, 0.28, 18, 12, "rgba(255,255,255,1)", "rgba(255,248,225,0.92)", 2);
  glow(0.68, 0.32, 55, 34, "rgba(185,215,255,0.88)", "rgba(110,160,240,0.42)", 13);
  glow(0.5, 0.78, 140, 36, "rgba(95,165,255,0.75)", "rgba(45,105,205,0.35)", 16);
  glow(0.88, 0.25, 36, 21, "rgba(255,210,150,0.9)", "rgba(255,180,105,0.4)", 7);

  ctx.save();
  ctx.filter = "blur(2px)";
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillRect(0.08 * w, 0.19 * h, 0.22 * w, 3);
  ctx.fillRect(0.62 * w, 0.22 * h, 0.16 * w, 2);
  ctx.fillStyle = "rgba(135,195,255,0.82)";
  ctx.fillRect(0.22 * w, 0.68 * h, 0.52 * w, 3);
  ctx.restore();

  const equirect = new THREE.CanvasTexture(c);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(gl);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(equirect);
  const tex = envRT.texture;
  equirect.dispose();
  pmrem.dispose();
  return tex;
}
