import { download, track, useAssets } from "@/lib/assets";
import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { gunzipSync } from "fflate";
import * as THREE from "three";

import type { ProbeId, TelescopeId } from "@/data/probes";
import {
  applyGoldMirrorShader,
  applySolarCellShader,
  applySunshieldShader,
} from "@/shaders/spacecraft";
import { CassiniModel, JunoModel, NewHorizonsModel, VoyagerModel } from "./DeepSpaceProbeModels";
import type { MatKit } from "./materials";

const modelPath = (file: string) => `${import.meta.env.BASE_URL}models/${file}`;

type GlbModelId = TelescopeId | "parker" | "galileo";

const MODEL_URLS: Record<GlbModelId, string> = {
  iss: modelPath("iss.glb"),
  hubble: modelPath("hubble.glb"),
  jwst: modelPath("jwst.glb"),
  kepler: modelPath("kepler.glb"),
  chandra: modelPath("chandra.glb"),
  spitzer: modelPath("spitzer.glb"),
  fermi: modelPath("fermi.glb"),
  roman: modelPath("roman.glb"),
  soho: modelPath("soho.glb"),
  tess: modelPath("tess.glb"),
  wmap: modelPath("wmap.glb"),
  parker: modelPath("parker.glb"),
  galileo: modelPath("galileo.glb"),
};

function isTelescopeId(id: string): id is GlbModelId {
  return id in MODEL_URLS;
}

const NORMALIZED_TARGET_RADIUS: Partial<Record<GlbModelId, number>> = {
  parker: 1.65,
  galileo: 2.3,
};

const parsedGltfCache = new Map<GlbModelId, Promise<GLTF>>();
const resolvedGltfMap = new Map<GlbModelId, GLTF>();
/** Isolated LoadingManager so spacecraft GLB texture decode doesn't hold up the splash screen. */
const spacecraftLoadingManager = new THREE.LoadingManager();

function loadCompressedGltf(id: GlbModelId): Promise<GLTF> {
  const hit = parsedGltfCache.get(id);
  if (hit) return hit;
  const p = (async () => {
    track(id, "start");
    const gz = new Uint8Array(await (await download(MODEL_URLS[id])).arrayBuffer());
    const ab = (gz.length > 2 && gz[0] === 0x1f && gz[1] === 0x8b ? gunzipSync(gz) : gz).buffer;
    const loader = new GLTFLoader(spacecraftLoadingManager);
    const parsed = await new Promise<GLTF>((resolve, reject) => {
      loader.parse(ab as ArrayBuffer, "", resolve, reject);
    });
    track(id, "done");
    resolvedGltfMap.set(id, parsed);
    return parsed;
  })();
  p.catch(() => {
    parsedGltfCache.delete(id);
    track(id, "failed");
  });
  parsedGltfCache.set(id, p);
  return p;
}

/** Preload a spacecraft GLB on pointer hover or focus (finishes during camera fly-in). */
export function preloadSpacecraftGltf(id: string): void {
  if (isTelescopeId(id)) void loadCompressedGltf(id);
}

interface UpgradedEntry {
  mat: THREE.MeshPhysicalMaterial;
  /** UV repeat applied directly to geometry UVs when no embedded srcMap is used (zero extra WebGLTexture VRAM). */
  uvRepeat: number;
}

function buildUpgradedMaterial(
  probeId: ProbeId,
  srcMat: THREE.MeshStandardMaterial | null,
  kit: MatKit,
  maxAniso: number,
  envMap: THREE.Texture | null,
): UpgradedEntry {
  const name = srcMat?.name || "";
  const srcMap = srcMat?.map || null;
  if (srcMap) {
    srcMap.colorSpace = THREE.SRGBColorSpace;
    srcMap.anisotropy = maxAniso;
    srcMap.needsUpdate = true;
  }

  let mat: THREE.MeshPhysicalMaterial;
  let uvRepeat = 1;

  // New telescope GLBs carry a semantic `role` in material extras — map roles to our 4K PBR sets.
  const role = ((srcMat as unknown as { userData?: Record<string, unknown> })?.userData?.role as string | undefined) ?? "";
  if (role && !name.startsWith("ISSN_") && !name.startsWith("HST_") && !name.startsWith("JWST_") && !name.startsWith("KEP_")) {
    const k = kit.maps.kapton, f = kit.maps.foil, s = kit.maps.solar, m = kit.maps.mli;
    switch (role) {
      case "goldMLI":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#ffd470"), map: k.albedo, normalMap: k.normal, roughnessMap: k.orm, metalnessMap: k.orm, aoMap: k.orm, aoMapIntensity: 0.65, metalness: 0.97, roughness: 0.25, clearcoat: 0.35, clearcoatRoughness: 0.2, normalScale: new THREE.Vector2(1.15, 1.15), envMapIntensity: 1.8, side: THREE.DoubleSide });
        uvRepeat = 2; break;
      case "silverMLI":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#e3e8f0"), map: f.albedo, normalMap: f.normal, roughnessMap: f.orm, metalnessMap: f.orm, aoMap: f.orm, aoMapIntensity: 0.5, metalness: 0.96, roughness: 0.24, iridescence: 0.3, iridescenceIOR: 1.38, iridescenceThicknessMinimum: 160, iridescenceThicknessMaximum: 360, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 1.75, side: THREE.DoubleSide });
        uvRepeat = 3; break;
      case "bronzeMLI":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#d9b06a"), map: f.albedo, normalMap: f.normal, metalness: 0.9, roughness: 0.3, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 1.6, side: THREE.DoubleSide });
        uvRepeat = 3; break;
      case "solarBlue":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#ffffff"), map: s.albedo, normalMap: s.normal, roughnessMap: s.orm, metalnessMap: s.orm, aoMap: s.orm, aoMapIntensity: 0.7, metalness: 0.72, roughness: 0.2, clearcoat: 0.95, clearcoatRoughness: 0.06, iridescence: 0.58, iridescenceIOR: 1.85, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 380, normalScale: new THREE.Vector2(0.95, 0.95), envMapIntensity: 1.85, side: THREE.DoubleSide });
        applySolarCellShader(mat, false); break;
      case "xrayMirror":
      case "silverMirror":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color(role === "xrayMirror" ? "#cfe4ff" : "#e8ecf4"), metalness: 1.0, roughness: 0.045, clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 2.6, side: THREE.DoubleSide });
        break;
      case "chrome":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#dfe6ee"), metalness: 1.0, roughness: 0.15, envMapIntensity: 1.9 });
        break;
      case "lensGlass":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#16263f"), metalness: 0.15, roughness: 0.04, clearcoat: 1.0, clearcoatRoughness: 0.02, iridescence: 0.8, iridescenceIOR: 1.38, iridescenceThicknessMinimum: 240, iridescenceThicknessMaximum: 460, envMapIntensity: 2.2 });
        break;
      case "microwaveDish":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#e9e4d6"), metalness: 0.85, roughness: 0.24, clearcoat: 0.4, clearcoatRoughness: 0.12, envMapIntensity: 1.8, side: THREE.DoubleSide });
        uvRepeat = 1.2; break;
      case "darkBaffle":
      case "blackMLI":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#101218"), normalMap: f.normal, metalness: 0.35, roughness: 0.55, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 0.9, side: THREE.DoubleSide });
        uvRepeat = 4; break;
      case "whitePaint":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#f0f1f4"), metalness: 0.15, roughness: 0.55, envMapIntensity: 1.2 });
        uvRepeat = 2.5; break;
      case "aluminum":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#ccd3dd"), metalness: 0.7, roughness: 0.38, envMapIntensity: 1.5 });
        uvRepeat = 2.5; break;
      case "antenna":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#e8e2d4"), metalness: 0.32, roughness: 0.36, clearcoat: 0.35, envMapIntensity: 1.35 });
        uvRepeat = 1.5; break;
      case "door":
        mat = new THREE.MeshPhysicalMaterial({ name, color: new THREE.Color("#d8dbe2"), metalness: 0.5, roughness: 0.4, envMapIntensity: 1.4 });
        uvRepeat = 2; break;
      case "bus":
      default: {
        const hasTex = !!srcMap;
        mat = new THREE.MeshPhysicalMaterial({
          name, color: new THREE.Color(hasTex ? "#ffffff" : "#e6e8ec"),
          map: srcMap, normalMap: hasTex ? null : m.normal, metalness: 0.32, roughness: 0.48,
          clearcoat: 0.22, clearcoatRoughness: 0.3, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.35,
        });
        if (!hasTex) uvRepeat = 4;
        break;
      }
    }
    if (envMap) mat.envMap = envMap;
    kit.registerMaterial(mat);
    return { mat, uvRepeat };
  }

  if (name === "JWST_GoldMirror") {
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#ffb41e"),
      metalness: 0.82,
      roughness: 0.18,
      clearcoat: 0.95,
      clearcoatRoughness: 0.045,
      reflectivity: 1.0,
      emissive: new THREE.Color("#b56900"),
      emissiveIntensity: 0.16,
      envMapIntensity: 2.8,
      side: THREE.DoubleSide,
    });
    applyGoldMirrorShader(mat);
  } else if (name === "JWST_Sunshield_Silicon" || name === "JWST_PinkKapton") {
    const f = kit.maps.foil;
    uvRepeat = 3;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#e4bed8"),
      map: f.albedo,
      normalMap: f.normal,
      roughnessMap: f.orm,
      metalnessMap: f.orm,
      aoMap: f.orm,
      aoMapIntensity: 0.55,
      metalness: 0.92,
      roughness: 0.27,
      iridescence: 0.88,
      iridescenceIOR: 1.44,
      iridescenceThicknessMinimum: 220,
      iridescenceThicknessMaximum: 540,
      normalScale: new THREE.Vector2(0.85, 0.85),
      envMapIntensity: 1.65,
      side: THREE.DoubleSide,
    });
    applySunshieldShader(mat, true);
  } else if (name === "JWST_Sunshield_Silver" || name === "JWST_SilverMLI" || name === "KEP_SilverMLI") {
    const f = kit.maps.foil;
    uvRepeat = 3;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#e3e8f0"),
      map: f.albedo,
      normalMap: f.normal,
      roughnessMap: f.orm,
      metalnessMap: f.orm,
      aoMap: f.orm,
      aoMapIntensity: 0.5,
      metalness: 0.96,
      roughness: 0.23,
      iridescence: 0.3,
      iridescenceIOR: 1.38,
      iridescenceThicknessMinimum: 160,
      iridescenceThicknessMaximum: 360,
      normalScale: new THREE.Vector2(0.9, 0.9),
      envMapIntensity: 1.75,
      side: THREE.DoubleSide,
    });
    applySunshieldShader(mat, false);
  } else if (name === "JWST_Solar" || name === "HST_SA3_PV" || name === "KEP_Solar") {
    const s = kit.maps.solar;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#ffffff"),
      map: s.albedo,
      normalMap: s.normal,
      roughnessMap: s.orm,
      metalnessMap: s.orm,
      aoMap: s.orm,
      aoMapIntensity: 0.7,
      metalness: 0.72,
      roughness: 0.2,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
      iridescence: 0.58,
      iridescenceIOR: 1.85,
      iridescenceThicknessMinimum: 180,
      iridescenceThicknessMaximum: 380,
      normalScale: new THREE.Vector2(0.95, 0.95),
      envMapIntensity: 1.85,
      side: THREE.DoubleSide,
    });
    applySolarCellShader(mat, false);
  } else if (name === "JWST_GoldFrame" || name === "KEP_GoldKapton") {
    const k = kit.maps.kapton;
    uvRepeat = 2;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#ffd470"),
      map: k.albedo,
      normalMap: k.normal,
      roughnessMap: k.orm,
      metalnessMap: k.orm,
      aoMap: k.orm,
      aoMapIntensity: 0.65,
      metalness: 0.97,
      roughness: 0.25,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
      normalScale: new THREE.Vector2(1.15, 1.15),
      envMapIntensity: 1.8,
      side: probeId === "jwst" ? THREE.DoubleSide : THREE.FrontSide,
    });
  } else if (name === "JWST_DarkBaffle" || name === "JWST_BlackMLI" || name === "HST_InnerBaffle") {
    const f = kit.maps.foil;
    const isVane = name === "HST_InnerBaffle";
    uvRepeat = isVane ? 1 : 4;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color(isVane ? "#0b0d12" : "#1c2028"),
      normalMap: isVane ? null : f.normal,
      metalness: isVane ? 0.12 : 0.38,
      roughness: isVane ? 0.9 : 0.52,
      normalScale: new THREE.Vector2(0.55, 0.55),
      envMapIntensity: 0.9,
      side: THREE.DoubleSide,
    });
  } else if (name === "JWST_Carbon") {
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#232832"),
      metalness: 0.42,
      roughness: 0.36,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.3,
    });
  } else if (name === "HST_PrimaryMirror") {
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#eef5ff"),
      metalness: 1.0,
      roughness: 0.03,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.6,
      side: THREE.DoubleSide,
    });
  } else if (name.startsWith("HST_")) {
    const f = kit.maps.foil;
    const isFrame = name === "HST_SA_Frame";
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color(isFrame ? "#d4dce8" : "#f2f5fa"),
      map: srcMap,
      normalMap: isFrame ? null : f.normal,
      metalness: isFrame ? 0.88 : 0.68,
      roughness: isFrame ? 0.28 : 0.35,
      clearcoat: 0.32,
      clearcoatRoughness: 0.24,
      normalScale: new THREE.Vector2(0.38, 0.38),
      envMapIntensity: 1.55,
      side: THREE.DoubleSide,
    });
  } else if (name === "KEP_CorrectorPlate") {
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#1c2b48"),
      metalness: 0.18,
      roughness: 0.045,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      iridescence: 0.82,
      iridescenceIOR: 1.38,
      iridescenceThicknessMinimum: 240,
      iridescenceThicknessMaximum: 460,
      envMapIntensity: 2.25,
    });
  } else if (name === "KEP_BusTex") {
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#ffffff"),
      map: srcMap,
      metalness: 0.38,
      roughness: 0.44,
      clearcoat: 0.2,
      envMapIntensity: 1.35,
    });
  } else if (name === "KEP_BaffleRing") {
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#363c46"),
      metalness: 0.82,
      roughness: 0.34,
      envMapIntensity: 1.5,
    });
  } else if (name === "KEP_Antenna") {
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#b8b3a8"),
      metalness: 0.34,
      roughness: 0.42,
      clearcoat: 0.28,
      envMapIntensity: 1.2,
    });
  } else if (name === "ISS_SAW_NATIVE") {
    const s = kit.maps.solar;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#ffffff"),
      map: srcMap || s.albedo,
      normalMap: s.normal,
      metalness: 0.56,
      roughness: 0.26,
      clearcoat: 0.88,
      clearcoatRoughness: 0.09,
      iridescence: 0.32,
      iridescenceIOR: 1.65,
      normalScale: new THREE.Vector2(0.55, 0.55),
      envMapIntensity: 1.65,
      side: THREE.DoubleSide,
    });
    applySolarCellShader(mat, true);
  } else if (name === "ISS_IROSA_NATIVE") {
    const s = kit.maps.solar;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#ffffff"),
      map: srcMap || s.albedo,
      normalMap: s.normal,
      metalness: 0.62,
      roughness: 0.23,
      clearcoat: 0.92,
      clearcoatRoughness: 0.07,
      iridescence: 0.52,
      iridescenceIOR: 1.8,
      normalScale: new THREE.Vector2(0.6, 0.6),
      envMapIntensity: 1.75,
      side: THREE.DoubleSide,
    });
    applySolarCellShader(mat, false);
  } else if (name === "ISSN_MLI_Generic") {
    const m = kit.maps.mli;
    uvRepeat = 6;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color("#f3f0ea"),
      map: m.albedo,
      normalMap: m.normal,
      roughnessMap: m.orm,
      metalnessMap: m.orm,
      aoMap: m.orm,
      aoMapIntensity: 0.6,
      metalness: 0.08,
      roughness: 0.68,
      normalScale: new THREE.Vector2(0.85, 0.85),
      envMapIntensity: 1.1,
    });
  } else if (/ISSN_(Zarya|Zvezda|MLM|Node_MLM|Node_MRM|Russian)/.test(name)) {
    const m = kit.maps.mli;
    uvRepeat = srcMap ? 1 : 5;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color(srcMap ? "#ffffff" : "#ded4c1"),
      map: srcMap || m.albedo,
      normalMap: m.normal,
      metalness: 0.24,
      roughness: 0.56,
      normalScale: new THREE.Vector2(0.45, 0.45),
      envMapIntensity: 1.25,
    });
  } else if (/ISSN_(Truss|ELC|PMA|Node_Cupola)/.test(name)) {
    const isCupola = name === "ISSN_Node_Cupola";
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color(srcMap ? "#ffffff" : isCupola ? "#d6dde8" : "#dce0e6"),
      map: srcMap,
      metalness: isCupola ? 0.78 : 0.6,
      roughness: isCupola ? 0.26 : 0.38,
      clearcoat: isCupola ? 0.45 : 0.2,
      envMapIntensity: 1.45,
    });
  } else {
    const m = kit.maps.mli;
    const isAlloy = name === "JWST_Aluminum";
    uvRepeat = srcMap || isAlloy ? 1 : 4;
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color(srcMap ? "#ffffff" : isAlloy ? "#cdd5e0" : "#eceff4"),
      map: srcMap,
      normalMap: srcMap || isAlloy ? null : m.normal,
      metalness: isAlloy ? 0.84 : 0.28,
      roughness: isAlloy ? 0.3 : 0.48,
      clearcoat: 0.24,
      clearcoatRoughness: 0.3,
      normalScale: new THREE.Vector2(0.32, 0.32),
      envMapIntensity: 1.35,
    });
  }

  if (envMap) {
    mat.envMap = envMap;
  }
  kit.registerMaterial(mat);
  return { mat, uvRepeat };
}

function scaleGeometryUVs(geo: THREE.BufferGeometry, factor: number): THREE.BufferGeometry {
  if (factor === 1) return geo;
  const cloned = geo.clone();
  const uv = cloned.getAttribute("uv");
  if (uv) {
    const out = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) {
      out[i * 2] = uv.getX(i) * factor;
      out[i * 2 + 1] = uv.getY(i) * factor;
    }
    cloned.setAttribute("uv", new THREE.BufferAttribute(out, 2));
  }
  return cloned;
}

function buildNasaProbeMaterial(
  probeId: "parker" | "galileo",
  srcMat: THREE.MeshStandardMaterial | null,
  kit: MatKit,
  maxAniso: number,
  envMap: THREE.Texture | null,
): UpgradedEntry {
  const name = (srcMat?.name || "").trim();
  const srcMap = srcMat?.map || null;
  if (srcMap) {
    srcMap.colorSpace = THREE.SRGBColorSpace;
    srcMap.anisotropy = maxAniso;
    srcMap.needsUpdate = true;
  }

  const k = kit.maps.kapton;
  const f = kit.maps.foil;
  const m = kit.maps.mli;
  let mat: THREE.MeshPhysicalMaterial;
  let uvRepeat = 1;

  if (probeId === "parker") {
    switch (name) {
      case "foil_silver":
        uvRepeat = 3;
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color("#e4eaf2"),
          map: f.albedo,
          normalMap: f.normal,
          roughnessMap: f.orm,
          metalnessMap: f.orm,
          aoMap: f.orm,
          aoMapIntensity: 0.55,
          metalness: 0.96,
          roughness: 0.22,
          iridescence: 0.28,
          iridescenceIOR: 1.38,
          iridescenceThicknessMinimum: 160,
          iridescenceThicknessMaximum: 360,
          normalScale: new THREE.Vector2(0.95, 0.95),
          envMapIntensity: 1.9,
          side: THREE.DoubleSide,
        });
        break;
      case "foil_antenna":
        uvRepeat = 1.8;
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color("#ece8df"),
          normalMap: m.normal,
          metalness: 0.72,
          roughness: 0.28,
          clearcoat: 0.4,
          clearcoatRoughness: 0.16,
          normalScale: new THREE.Vector2(0.35, 0.35),
          envMapIntensity: 1.75,
          side: THREE.DoubleSide,
        });
        break;
      case "base metal":
        uvRepeat = 2.5;
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color("#cfd7e2"),
          normalMap: f.normal,
          metalness: 0.92,
          roughness: 0.28,
          clearcoat: 0.2,
          normalScale: new THREE.Vector2(0.32, 0.32),
          envMapIntensity: 1.9,
          side: THREE.DoubleSide,
        });
        break;
      case "black_krinkle":
        uvRepeat = 4;
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color("#161920"),
          normalMap: f.normal,
          metalness: 0.55,
          roughness: 0.42,
          normalScale: new THREE.Vector2(1.1, 1.1),
          envMapIntensity: 1.15,
          side: THREE.DoubleSide,
        });
        break;
      case "black matte":
        uvRepeat = 3;
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color("#1e2128"),
          normalMap: m.normal,
          metalness: 0.22,
          roughness: 0.72,
          normalScale: new THREE.Vector2(0.45, 0.45),
          envMapIntensity: 0.85,
          side: THREE.DoubleSide,
        });
        break;
      case "PSP":
      default:
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color(srcMap ? "#ffffff" : "#d8dce2"),
          map: srcMap,
          normalMap: srcMap ? null : m.normal,
          metalness: 0.52,
          roughness: 0.34,
          clearcoat: 0.35,
          clearcoatRoughness: 0.22,
          normalScale: new THREE.Vector2(0.4, 0.4),
          envMapIntensity: 1.6,
          side: THREE.DoubleSide,
        });
        break;
    }
  } else {
    // Galileo: replace legacy bright-blue bus, alpha ribs, and zero-metalness brown foil with 4K PBR.
    switch (name) {
      case "rtga_top:gold_fo":
        uvRepeat = 2.5;
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color("#ffd268"),
          map: k.albedo,
          normalMap: k.normal,
          roughnessMap: k.orm,
          metalnessMap: k.orm,
          aoMap: k.orm,
          aoMapIntensity: 0.65,
          metalness: 0.97,
          roughness: 0.23,
          clearcoat: 0.35,
          clearcoatRoughness: 0.18,
          normalScale: new THREE.Vector2(1.15, 1.15),
          envMapIntensity: 1.95,
          side: THREE.DoubleSide,
        });
        break;
      case "ribs:gold_mesh":
        uvRepeat = 3;
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color("#e8be62"),
          normalMap: k.normal,
          metalness: 0.94,
          roughness: 0.24,
          clearcoat: 0.28,
          transparent: false,
          opacity: 1.0,
          normalScale: new THREE.Vector2(0.6, 0.6),
          envMapIntensity: 1.95,
          side: THREE.DoubleSide,
        });
        break;
      case "nozzles:silver":
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color("#dde4ee"),
          metalness: 0.98,
          roughness: 0.18,
          clearcoat: 0.3,
          clearcoatRoughness: 0.1,
          envMapIntensity: 2.1,
          side: THREE.DoubleSide,
        });
        break;
      case "bus:black":
      default:
        uvRepeat = 3.5;
        mat = new THREE.MeshPhysicalMaterial({
          name,
          color: new THREE.Color("#1c2028"),
          normalMap: f.normal,
          metalness: 0.62,
          roughness: 0.38,
          clearcoat: 0.25,
          clearcoatRoughness: 0.24,
          normalScale: new THREE.Vector2(0.7, 0.7),
          envMapIntensity: 1.25,
          side: THREE.DoubleSide,
        });
        break;
    }
  }

  if (envMap) mat.envMap = envMap;
  kit.registerMaterial(mat);
  return { mat, uvRepeat };
}

function GlbTelescopeModel({
  id,
  kit,
  envMap,
}: {
  id: GlbModelId;
  kit: MatKit;
  envMap: THREE.Texture | null;
}) {
  const gl = useThree((s) => s.gl);
  const retry = useAssets(s => s.retry);
  const [gltf, setGltf] = useState<GLTF | null>(() => resolvedGltfMap.get(id) ?? null);

  useEffect(() => {
    const sync = resolvedGltfMap.get(id);
    if (sync) {
      setGltf(sync);
      return;
    }
    let cancelled = false;
    loadCompressedGltf(id).then((loaded) => {
      if (!cancelled) setGltf(loaded);
    }, () => { /* The shared request reports the failure. */ });
    return () => {
      cancelled = true;
    };
  }, [id, retry]);

  const clonedScene = useMemo(() => {
    if (!gltf) return null;
    const root = gltf.scene.clone(true);
    const maxAniso = Math.min(gl.capabilities.getMaxAnisotropy(), 16);
    const matCache = new Map<string, UpgradedEntry>();

    const targetRadius = NORMALIZED_TARGET_RADIUS[id];
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const orig = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial | null;
      const key = orig?.uuid || orig?.name || "default";
      let entry = matCache.get(key);
      if (!entry) {
        entry =
          id === "parker" || id === "galileo"
            ? buildNasaProbeMaterial(id, orig, kit, maxAniso, envMap)
            : buildUpgradedMaterial(id, orig, kit, maxAniso, envMap);
        matCache.set(key, entry);
      }
      if (entry.uvRepeat !== 1) {
        const scaledGeo = scaleGeometryUVs(mesh.geometry, entry.uvRepeat);
        kit.registerGeometry(scaledGeo);
        mesh.geometry = scaledGeo;
      }
      mesh.material = entry.mat;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    });
    if (targetRadius) {
      const wrapper = new THREE.Group();
      const box = new THREE.Box3().setFromObject(root);
      const center = new THREE.Vector3();
      const sphere = new THREE.Sphere();
      box.getCenter(center);
      box.getBoundingSphere(sphere);
      const scale = sphere.radius > 1e-6 ? targetRadius / sphere.radius : 1;
      root.position.sub(center).multiplyScalar(scale);
      root.scale.setScalar(scale);
      wrapper.add(root);
      return wrapper;
    }
    return root;
  }, [gltf, gl, id, kit, envMap]);

  if (!clonedScene) return <mesh><sphereGeometry args={[0.2, 12, 8]} /><meshBasicMaterial color="#d3e7ff" /></mesh>;
  return <primitive object={clonedScene} />;
}

export function SpacecraftModel({
  id,
  kit,
  envMap,
}: {
  id: ProbeId;
  kit: MatKit;
  envMap: THREE.Texture | null;
}) {
  if (id === "voyager") return <VoyagerModel kit={kit} envMap={envMap} />;
  if (id === "cassini") return <CassiniModel kit={kit} envMap={envMap} />;
  if (id === "juno") return <JunoModel kit={kit} envMap={envMap} />;
  if (id === "newhorizons") return <NewHorizonsModel kit={kit} envMap={envMap} />;
  return <GlbTelescopeModel id={id} kit={kit} envMap={envMap} />;
}
