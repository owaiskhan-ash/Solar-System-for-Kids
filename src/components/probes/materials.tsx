import { useEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

import goldAlbedo from "@/assets/probes/gold_albedo.webp";
import goldNormal from "@/assets/probes/gold_normal.webp";
import goldOrm from "@/assets/probes/gold_orm.webp";
import blanketAlbedo from "@/assets/probes/blanket_albedo.webp";
import blanketNormal from "@/assets/probes/blanket_normal.webp";
import blanketOrm from "@/assets/probes/blanket_orm.webp";
import solarAlbedo from "@/assets/probes/solar_albedo.webp";
import solarNormal from "@/assets/probes/solar_normal.webp";
import solarOrm from "@/assets/probes/solar_orm.webp";
import metalAlbedo from "@/assets/probes/metal_albedo.webp";
import metalNormal from "@/assets/probes/metal_normal.webp";
import metalOrm from "@/assets/probes/metal_orm.webp";

export type MatSet = "gold" | "blanket" | "solar" | "metal";

/** 4096² albedo + 2048² tangent normal + 1024² packed ORM (R=AO, G=roughness, B=metal). */
export const MAT_URLS: Record<MatSet, [string, string, string]> = {
  gold: [goldAlbedo, goldNormal, goldOrm],
  blanket: [blanketAlbedo, blanketNormal, blanketOrm],
  solar: [solarAlbedo, solarNormal, solarOrm],
  metal: [metalAlbedo, metalNormal, metalOrm],
};

const SET_ORDER: MatSet[] = ["gold", "blanket", "solar", "metal"];
const ALL_URLS = SET_ORDER.flatMap((s) => MAT_URLS[s]);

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
  /** Fetch (and cache) a PBR material for a texture set with a given tiling. */
  get(set: MatSet, repeatU?: number, repeatV?: number, opts?: MatOpts): THREE.MeshStandardMaterial;
  /** Dispose every material and cloned texture created by this kit. */
  dispose(): void;
}

/**
 * Loads the four spacecraft material sets once and hands out tiled, cached
 * MeshStandardMaterials. Each material uses roughnessMap = G and metalnessMap = B
 * of the packed ORM texture, so the hardware reads correctly under the studio rig.
 */
export function useMatKit(): MatKit {
  const gl = useThree((s) => s.gl);
  const loaded = useTexture(ALL_URLS) as THREE.Texture[];

  const kit = useMemo<MatKit>(() => {
    const maxAniso = Math.min(gl.capabilities.getMaxAnisotropy(), 16);
    const base = {} as Record<MatSet, { a: THREE.Texture; n: THREE.Texture; o: THREE.Texture }>;
    SET_ORDER.forEach((set, i) => {
      const [a, n, o] = loaded.slice(i * 3, i * 3 + 3);
      a.colorSpace = THREE.SRGBColorSpace;
      n.colorSpace = THREE.NoColorSpace;
      o.colorSpace = THREE.NoColorSpace;
      for (const t of [a, n, o]) {
        t.anisotropy = maxAniso;
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = true;
        t.needsUpdate = true;
      }
      base[set] = { a, n, o };
    });

    const cache = new Map<string, THREE.MeshStandardMaterial>();
    const disposableTextures: THREE.Texture[] = [];
    const disposableMaterials: THREE.MeshStandardMaterial[] = [];
    const clonedFor = new Map<string, { a: THREE.Texture; n: THREE.Texture; o: THREE.Texture }>();

    const cloneSet = (set: MatSet, ru: number, rv: number) => {
      const key = `${set}|${ru}|${rv}`;
      let c = clonedFor.get(key);
      if (!c) {
        const t = base[set];
        const make = (src: THREE.Texture) => {
          const tex = src.clone();
          tex.repeat.set(ru, rv);
          tex.needsUpdate = true;
          disposableTextures.push(tex);
          return tex;
        };
        c = { a: make(t.a), n: make(t.n), o: make(t.o) };
        clonedFor.set(key, c);
      }
      return c;
    };

    return {
      dispose() {
        for (const m of disposableMaterials) m.dispose();
        for (const t of disposableTextures) t.dispose();
        disposableMaterials.length = 0;
        disposableTextures.length = 0;
        clonedFor.clear();
        cache.clear();
      },
      get(set, ru = 1, rv = 1, opts = {}) {
        const key = `${set}|${ru}|${rv}|${JSON.stringify(opts)}`;
        const cached = cache.get(key);
        if (cached) return cached;
        const t = cloneSet(set, ru, rv);
        const mat = new THREE.MeshStandardMaterial({
          map: t.a,
          normalMap: t.n,
          roughnessMap: t.o,
          metalnessMap: t.o,
          roughness: opts.roughness ?? 1,
          metalness: opts.metalness ?? 1,
          color: opts.color ?? "#ffffff",
          envMapIntensity: opts.envMapIntensity ?? 1,
          flatShading: opts.flatShading ?? false,
          side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
          emissive: new THREE.Color(opts.emissive ?? "#000000"),
          emissiveIntensity: opts.emissiveIntensity ?? 0,
        });
        const ns = opts.normalScale ?? 1;
        mat.normalScale.set(ns, ns);
        cache.set(key, mat);
        disposableMaterials.push(mat);
        return mat;
      },
    };
  }, [loaded, gl]);

  useEffect(
    () => () => {
      // Materials and cloned textures are owned by this kit; base textures stay in drei's cache.
      kit.dispose();
    },
    [kit],
  );

  return kit;
}

/**
 * Builds a procedural studio environment map (PMREM from an equirectangular
 * canvas): a dark stage, two softboxes, a warm rim strip and a cool floor bounce.
 * This is what gives the foils, solar glass and alloy their highlights.
 */
export function createStudioEnv(gl: THREE.WebGLRenderer): THREE.Texture {
  const w = 1024;
  const h = 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  // base gradient: deep space with a darker nadir
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#0b1018");
  g.addColorStop(0.42, "#1a1d26");
  g.addColorStop(0.55, "#0d0f15");
  g.addColorStop(0.78, "#24201c");
  g.addColorStop(1, "#06070a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const softbox = (u: number, v: number, rw: number, rh: number, color: string, blur: number) => {
    const x = u * w;
    const y = v * h;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rw, rh));
    grad.addColorStop(0, color);
    grad.addColorStop(0.45, color.replace(/[\d.]+\)$/, "0.55)"));
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // key softbox (warm, upper left of the view), fill (cool), rim strip (behind), bounce
  softbox(0.16, 0.3, 130, 78, "rgba(255,244,226,1)", 22);
  softbox(0.62, 0.34, 96, 64, "rgba(190,215,255,0.9)", 30);
  softbox(0.88, 0.26, 68, 40, "rgba(255,206,150,0.95)", 16);
  softbox(0.42, 0.72, 190, 40, "rgba(255,186,120,0.55)", 34);
  softbox(0.5, 0.5, 420, 240, "rgba(38,42,54,0.55)", 60);

  // thin specular strips for crisp streaks on curved metal
  ctx.save();
  ctx.filter = "blur(6px)";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(0.05 * w, 0.18 * h, 0.2 * w, 6);
  ctx.fillRect(0.72 * w, 0.2 * h, 0.12 * w, 4);
  ctx.fillStyle = "rgba(255,214,160,0.75)";
  ctx.fillRect(0.3 * w, 0.6 * h, 0.34 * w, 3);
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

/** Applies the studio environment to the whole scene. */
export function StudioEnvironment({ intensity = 1 }: { intensity?: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  useEffect(() => {
    const tex = createStudioEnv(gl);
    const prevEnv = scene.environment;
    const prevIntensity = scene.environmentIntensity;
    scene.environment = tex;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environment = prevEnv;
      scene.environmentIntensity = prevIntensity;
      tex.dispose();
    };
  }, [gl, scene, intensity]);

  return null;
}

/** Enable shadow casting/receiving on every mesh below a group. */
export function useCastShadows(ref: React.RefObject<THREE.Group | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
  });
}
