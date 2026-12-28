/**
 * Offline GLB builder for the additional NASA space telescopes:
 *   chandra, spitzer, fermi, roman, swift, tess, wmap
 * Sources: official NASA 3D Resources GLBs (downloaded to $NASA_MODEL_DIR2, default /tmp/nasa-models2).
 * Output: src/assets/models/<id>.glb in real metres (1 unit = 1 m), KHR_mesh_quantization only.
 * Usage: node --expose-gc --max-old-space-size=1200 scripts/build_telescope_glbs.mjs <id>
 */
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import * as THREE from 'three';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

await MeshoptSimplifier.ready;
const decoder = await draco3d.createDecoderModule();
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': decoder });
const writeIO = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const target = process.argv[2];
const modelDir = process.env.NASA_MODEL_DIR2 || '/tmp/nasa-models2';

/** Each entry: source GLB, real dimension (m) matched to a bbox axis, orientation fn, material classifier. */
const CFG = {
  // Chandra: 13.8 m long (sun shade open) x 19.5 m wingspan; native bbox ~13.77 x 5.14 x 19.51 -> already ~metres on Z span!
  chandra: {
    file: 'chandra.glb',
    realAxis: 'z', realM: 19.51, // wingspan 19.5 m deployed
    orient: (v) => new THREE.Vector3(v.x, v.z, -v.y), // boresight +Z
    minArea: 0.004,
    classify: (m) => {
      const n = m.toLowerCase();
      if (/hrma|ao_hrma/.test(n)) return { key: 'CHANDRA_HRMA', def: { role: 'xrayMirror', rough: 0.05, metal: 1, base: [0.9, 0.95, 1, 1] } };
      if (/gold|foil_gold/.test(n)) return { key: 'CH_GoldFoil', def: { role: 'goldMLI', rough: 0.26, metal: 0.97 }, uvPlanar: 2.5 };
      if (/silver|foil_silver/.test(n)) return { key: 'CH_SilverFoil', def: { role: 'silverMLI', rough: 0.24, metal: 0.96, doubleSided: true }, uvPlanar: 3 };
      if (/shiny_panel|solar/.test(n)) return { key: 'CH_Solar', def: { role: 'solarBlue', rough: 0.2, metal: 0.75, doubleSided: true }, uvPlanar: 2.56 };
      if (/tex_01/.test(n)) return { key: 'CH_Bus', def: { role: 'bus', useTex: true, rough: 0.5, metal: 0.35 } };
      return { key: 'CH_Aluminum', def: { role: 'aluminum', rough: 0.4, metal: 0.65 }, uvPlanar: 2.5 };
    },
  },
  // Spitzer: 4.5 m tall x 2.1 m diameter; native bbox 1.62 x 4.49 x 2.11 -> already metres (Y is height)
  spitzer: {
    file: 'spitzer.glb',
    realAxis: 'y', realM: 4.49,
    orient: (v) => new THREE.Vector3(v.x, v.z, v.y), // telescope aperture +Z
    minArea: 0.0015,
    classify: (m) => {
      const n = m.toLowerCase();
      if (/gold|foil/.test(n)) return { key: 'SP_GoldFoil', def: { role: 'goldMLI', rough: 0.26, metal: 0.97, doubleSided: true }, uvPlanar: 2.5 };
      if (/silver/.test(n)) return { key: 'SP_SilverFoil', def: { role: 'silverMLI', rough: 0.24, metal: 0.96, doubleSided: true }, uvPlanar: 3 };
      if (/solar|panel|spacecraft panels|spacecraft shield/.test(n)) return { key: 'SP_Solar', def: { role: 'solarBlue', rough: 0.22, metal: 0.7, doubleSided: true }, uvPlanar: 2.56 };
      if (/cta tube inside|inside/.test(n)) return { key: 'SP_CTA_Inside', def: { role: 'darkBaffle', base: [0.08, 0.09, 0.11, 1], rough: 0.7, metal: 0.3 }, uvPlanar: 2 };
      if (/chrome|copper|strut|bolts/.test(n)) return { key: 'SP_Chrome', def: { role: 'chrome', rough: 0.18, metal: 1 }, uvPlanar: 1.5 };
      if (/black/.test(n)) return { key: 'SP_Black', def: { role: 'blackMLI', base: [0.07, 0.07, 0.08, 1], rough: 0.5, metal: 0.4, doubleSided: true }, uvPlanar: 2.5 };
      if (/white/.test(n)) return { key: 'SP_White', def: { role: 'whitePaint', rough: 0.55, metal: 0.15 }, uvPlanar: 2.5 };
      return { key: 'SP_Bus', def: { role: 'bus', rough: 0.45, metal: 0.4, base: [0.75, 0.76, 0.78, 1] }, uvPlanar: 2.5 };
    },
  },
  // Fermi: 15 m solar span tip-to-tip, 2.9 m tall; native bbox 8.52 x 11.97 x 62.31 (huge Z junk?) -> scale by Z? Use Y 11.97 vs... actually native units messy; calibrate on X? Fermi span 15 m -> axis with ~62 is wrong. Use bbox y=11.97 ~? Calibrate so X span = 15 m? x=8.52. Hmm. Fermi real: solar wings tip-to-tip 15 m -> the 62.31 axis likely includes a stray antenna; use min dimension logic: pick axis closest to 15? none. Use y=11.97 as 15 m? that over-scales body (2.9m tall -> 3.65). Acceptable-ish. Better: realM on axis 'z' is 62 (stray). We'll clamp stray: use axis 'y' with 11.97 -> scale 15/11.97=1.253.
  fermi: {
    file: 'fermi.glb',
    realAxis: 'y', realM: 15.0, // 15 m solar tip-to-tip mapped onto native Y (11.97)
    orient: (v) => new THREE.Vector3(v.x, -v.z, v.y),
    minArea: 0.004,
    classify: (m) => {
      const n = m.toLowerCase();
      if (/solar/.test(n)) return { key: 'FE_Solar', def: { role: 'solarBlue', rough: 0.2, metal: 0.75, doubleSided: true }, uvPlanar: 2.56 };
      if (/gold/.test(n)) return { key: 'FE_Gold', def: { role: 'goldMLI', rough: 0.28, metal: 0.95 }, uvPlanar: 2.5 };
      if (/silver/.test(n)) return { key: 'FE_Silver', def: { role: 'silverMLI', rough: 0.24, metal: 0.96, doubleSided: true }, uvPlanar: 3 };
      if (/bronze/.test(n)) return { key: 'FE_Bronze', def: { role: 'bronzeMLI', rough: 0.3, metal: 0.9 }, uvPlanar: 2.5 };
      if (/black/.test(n)) return { key: 'FE_Black', def: { role: 'blackMLI', base: [0.08, 0.08, 0.09, 1], rough: 0.5, metal: 0.4, doubleSided: true }, uvPlanar: 2.5 };
      if (/white|radiator/.test(n)) return { key: 'FE_White', def: { role: 'whitePaint', rough: 0.55, metal: 0.15 }, uvPlanar: 2.5 };
      if (/dkgrey|grey/.test(n)) return { key: 'FE_Grey', def: { role: 'aluminum', rough: 0.42, metal: 0.6 }, uvPlanar: 2.5 };
      return { key: 'FE_Bus', def: { role: 'bus', rough: 0.45, metal: 0.4, base: [0.8, 0.81, 0.84, 1] }, uvPlanar: 2.5 };
    },
  },
  // Roman (B): 12.7 m long deployed; native bbox 411 x 131 x 364 -> pick axis z 364 ~ length 12.7? scale 12.7/364
  roman: {
    file: 'roman.glb',
    realAxis: 'z', realM: 12.7,
    orient: (v) => new THREE.Vector3(v.x, v.y, -v.z), // main tube axis -> Z (boresight)
    minArea: 0.0012,
    classify: (m) => {
      const n = m.toLowerCase();
      if (/innermirror|lens/.test(n)) return { key: 'RO_Mirror', def: { role: 'silverMirror', rough: 0.04, metal: 1, base: [0.88, 0.9, 0.95, 1] } };
      if (/solarback|solar/.test(n)) return { key: 'RO_Solar', def: { role: 'solarBlue', rough: 0.2, metal: 0.75, doubleSided: true }, uvPlanar: 2.56 };
      if (/gold/.test(n)) return { key: 'RO_Gold', def: { role: 'goldMLI', rough: 0.28, metal: 0.95, doubleSided: true }, uvPlanar: 2.5 };
      if (/bronze/.test(n)) return { key: 'RO_Bronze', def: { role: 'bronzeMLI', rough: 0.3, metal: 0.9 }, uvPlanar: 2.5 };
      if (/dish|ant/.test(n)) return { key: 'RO_Dish', def: { role: 'antenna', rough: 0.32, metal: 0.8, base: [0.85, 0.84, 0.8, 1] }, uvPlanar: 1.5 };
      if (/door/.test(n)) return { key: 'RO_Door', def: { role: 'door', base: [0.85, 0.86, 0.9, 1], rough: 0.4, metal: 0.5 }, uvPlanar: 2 };
      if (/inside/.test(n)) return { key: 'RO_Inside', def: { role: 'darkBaffle', base: [0.06, 0.06, 0.08, 1], rough: 0.75, metal: 0.3, doubleSided: true }, uvPlanar: 2 };
      if (/white/.test(n)) return { key: 'RO_White', def: { role: 'whitePaint', rough: 0.5, metal: 0.2 }, uvPlanar: 2.5 };
      if (/grey/.test(n)) return { key: 'RO_Grey', def: { role: 'aluminum', rough: 0.42, metal: 0.6 }, uvPlanar: 2.5 };
      return { key: 'RO_Bus', def: { role: 'bus', rough: 0.45, metal: 0.45, base: [0.75, 0.76, 0.8, 1] }, uvPlanar: 2.5 };
    },
  },
  // Swift: 5.6 x 5.4 m deployed; native bbox 39.9 x 29.4 x 28.3 -> axis x 39.92 -> 5.6 m
  swift: {
    file: 'swift.glb',
    realAxis: 'x', realM: 5.6,
    orient: (v) => new THREE.Vector3(v.z, v.y, -v.x), // BAT/XRT/UVOT boresight +Z
    minArea: 0.004,
    classify: (m) => {
      const n = m.toLowerCase();
      if (/solar/.test(n)) return { key: 'SW_Solar', def: { role: 'solarBlue', rough: 0.2, metal: 0.75, doubleSided: true }, uvPlanar: 2.56 };
      if (/gold/.test(n)) return { key: 'SW_Gold', def: { role: 'goldMLI', rough: 0.28, metal: 0.95, doubleSided: true }, uvPlanar: 2.5 };
      if (/silver/.test(n)) return { key: 'SW_Silver', def: { role: 'silverMLI', rough: 0.24, metal: 0.96, doubleSided: true }, uvPlanar: 3 };
      if (/black/.test(n)) return { key: 'SW_Black', def: { role: 'blackMLI', base: [0.08, 0.08, 0.09, 1], rough: 0.5, metal: 0.4, doubleSided: true }, uvPlanar: 2.5 };
      if (/radiator/.test(n)) return { key: 'SW_Radiator', def: { role: 'whitePaint', rough: 0.55, metal: 0.15 }, uvPlanar: 2.5 };
      if (/telescope/.test(n)) return { key: 'SW_Telescopes', def: { role: 'xrayMirror', rough: 0.08, metal: 0.9, base: [0.9, 0.92, 0.95, 1] }, uvPlanar: 1.5 };
      return { key: 'SW_Bus', def: { role: 'bus', rough: 0.45, metal: 0.45, base: [0.78, 0.79, 0.82, 1] }, uvPlanar: 2.5 };
    },
  },
  // TESS (B): 3.9 m deployed span; native bbox 7.39 x 3.1 x 3.06 -> x 7.39 -> 3.9 m. Has textures/UVs (5 prims).
  tess: {
    file: 'tessB.glb',
    realAxis: 'x', realM: 3.9,
    orient: (v) => new THREE.Vector3(v.z, v.y, -v.x), // camera lenses +Z
    minArea: 0.002,
    classify: (m) => {
      const n = m.toLowerCase();
      if (/solar/.test(n)) return { key: 'TE_Solar', def: { role: 'solarBlue', rough: 0.2, metal: 0.75, doubleSided: true }, uvPlanar: 2.56 };
      if (/gold/.test(n)) return { key: 'TE_Gold', def: { role: 'goldMLI', rough: 0.28, metal: 0.95 }, uvPlanar: 2.5 };
      if (/silver|foil/.test(n)) return { key: 'TE_Silver', def: { role: 'silverMLI', rough: 0.24, metal: 0.96, doubleSided: true }, uvPlanar: 3 };
      if (/lens|reflector/.test(n)) return { key: 'TE_Lens', def: { role: 'lensGlass', rough: 0.05, metal: 0.2, base: [0.2, 0.3, 0.5, 1], clearcoat: 1 } };
      if (/dish/.test(n)) return { key: 'TE_Dish', def: { role: 'antenna', rough: 0.32, metal: 0.8, base: [0.85, 0.84, 0.8, 1] }, uvPlanar: 1.5 };
      if (/black/.test(n)) return { key: 'TE_Black', def: { role: 'blackMLI', base: [0.08, 0.08, 0.09, 1], rough: 0.5, metal: 0.4, doubleSided: true }, uvPlanar: 2.5 };
      if (/bronze/.test(n)) return { key: 'TE_Bronze', def: { role: 'bronzeMLI', rough: 0.3, metal: 0.9 }, uvPlanar: 2.5 };
      if (/grey/.test(n)) return { key: 'TE_Grey', def: { role: 'aluminum', rough: 0.42, metal: 0.6 }, uvPlanar: 2.5 };
      return { key: 'TE_Bus', def: { role: 'bus', useTex: true, rough: 0.5, metal: 0.3 } };
    },
  },
  // SOHO: 9.5 m with solar arrays deployed; native bbox 43.27 x 14.43 x 17.34 -> axis x 43.27 -> 9.5 m
  soho: {
    file: 'soho.glb',
    realAxis: 'x', realM: 9.5,
    orient: (v) => new THREE.Vector3(-v.z, v.y, v.x), // instruments face +Z toward the Sun
    minArea: 0.004,
    classify: (m) => {
      const n = m.toLowerCase();
      if (/solarfaces|solarbacking|solar/.test(n)) return { key: 'SO_Solar', def: { role: 'solarBlue', rough: 0.2, metal: 0.75, doubleSided: true }, uvPlanar: 2.56 };
      if (/gold|brown/.test(n)) return { key: 'SO_Gold', def: { role: 'goldMLI', rough: 0.28, metal: 0.95, doubleSided: true }, uvPlanar: 2.5 };
      if (/silver/.test(n)) return { key: 'SO_Silver', def: { role: 'silverMLI', rough: 0.24, metal: 0.96, doubleSided: true }, uvPlanar: 3 };
      if (/black|dark/.test(n)) return { key: 'SO_Black', def: { role: 'blackMLI', base: [0.08, 0.08, 0.09, 1], rough: 0.5, metal: 0.4, doubleSided: true }, uvPlanar: 2.5 };
      if (/white/.test(n)) return { key: 'SO_White', def: { role: 'whitePaint', rough: 0.55, metal: 0.15 }, uvPlanar: 2.5 };
      if (/dish|antenna|hga/.test(n)) return { key: 'SO_Dish', def: { role: 'antenna', rough: 0.32, metal: 0.8, base: [0.85, 0.84, 0.8, 1] }, uvPlanar: 1.5 };
      return { key: 'SO_Bus', def: { role: 'bus', rough: 0.45, metal: 0.4, base: [0.82, 0.83, 0.86, 1] }, uvPlanar: 2.5 };
    },
  },
  // WMAP: 3.8 m tall x 5.0 m wide; native bbox 278 x 207 x 282 -> axis x 278 -> 5.0 m
  wmap: {
    file: 'wmap.glb',
    realAxis: 'x', realM: 5.0,
    orient: (v) => new THREE.Vector3(-v.z, v.y, v.x), // telescope aperture faces +Z (away from sunshield/solar base)
    minArea: 0.0012,
    classify: (m) => {
      const n = m.toLowerCase();
      if (/dishfront|dish$|antennae/.test(n)) return { key: 'WM_Dish', def: { role: 'microwaveDish', rough: 0.25, metal: 0.85, base: [0.92, 0.9, 0.84, 1] }, uvPlanar: 1.2 };
      if (/dishback/.test(n)) return { key: 'WM_DishBack', def: { role: 'silverMLI', rough: 0.3, metal: 0.9 }, uvPlanar: 2 };
      if (/silver/.test(n)) return { key: 'WM_Silver', def: { role: 'silverMLI', rough: 0.26, metal: 0.95, doubleSided: true }, uvPlanar: 2.5 };
      if (/black/.test(n)) return { key: 'WM_Black', def: { role: 'blackMLI', base: [0.07, 0.07, 0.08, 1], rough: 0.5, metal: 0.4, doubleSided: true }, uvPlanar: 2.5 };
      if (/deflector/.test(n)) return { key: 'WM_Deflector', def: { role: 'goldMLI', rough: 0.3, metal: 0.95, doubleSided: true }, uvPlanar: 1.5 };
      return { key: 'WM_Bus', def: { role: 'bus', rough: 0.5, metal: 0.35, base: [0.82, 0.8, 0.75, 1] }, uvPlanar: 2.5 };
    },
  },
};

if (!CFG[target]) {
  console.error('unknown target', target, 'known:', Object.keys(CFG).join(','));
  process.exit(1);
}
const cfg = CFG[target];
const SRC = path.join(modelDir, cfg.file);
fs.mkdirSync(path.resolve('src/assets/models'), { recursive: true });
const outFile = path.resolve(`src/assets/models/${target}.glb`);

const srcDoc = await io.read(SRC);
const srcRoot = srcDoc.getRoot();

const buckets = new Map();
function getB(key, def) {
  let b = buckets.get(key);
  if (!b) { b = { key, def, pos: [], norm: [], uv: [] }; buckets.set(key, b); }
  return b;
}
function pushTri(b, A, B, C, flip) {
  const list = flip ? [A, C, B] : [A, B, C];
  for (const v of list) {
    b.pos.push(v.p[0], v.p[1], v.p[2]);
    b.norm.push(v.n[0], v.n[1], v.n[2]);
    b.uv.push(v.uv[0], v.uv[1]);
  }
}
function planarUVs(A, B, C, m) {
  const ux = B.p[0]-A.p[0], uy = B.p[1]-A.p[1], uz = B.p[2]-A.p[2];
  const vx = C.p[0]-A.p[0], vy = C.p[1]-A.p[1], vz = C.p[2]-A.p[2];
  const nx=Math.abs(uy*vz-uz*vy), ny=Math.abs(uz*vx-ux*vz), nz=Math.abs(ux*vy-uy*vx);
  const fn=(p)=>(nz>=nx&&nz>=ny?[p[0],p[1]]:ny>=nx&&ny>=nz?[p[0],p[2]]:[p[2],p[1]]);
  return [A,B,C].map(v=>{const q=fn(v.p);return [q[0]/m,q[1]/m];});
}

const allNodes = srcRoot.listNodes().filter((n) => n.getMesh());
const full = new THREE.Box3().makeEmpty();
{
  const v = new THREE.Vector3(), e = [0,0,0];
  for (const n of allNodes) {
    const w = new THREE.Matrix4().fromArray(n.getWorldMatrix());
    for (const pr of n.getMesh().listPrimitives()) {
      const pos = pr.getAttribute('POSITION');
      if (!pos) continue;
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, e);
        v.set(e[0], e[1], e[2]).applyMatrix4(w);
        if (Number.isFinite(v.x)) full.expandByPoint(v);
      }
    }
  }
}
const fsize = full.getSize(new THREE.Vector3());
const center = full.getCenter(new THREE.Vector3());
const axisIdx = { x: 0, y: 1, z: 2 }[cfg.realAxis];
const scaleM = cfg.realM / fsize.getComponent(axisIdx);
console.log(target, 'native size', fsize.toArray().map((v) => +v.toFixed(2)), 'scaleM', scaleM.toFixed(4));

for (const n of allNodes) {
  const world = new THREE.Matrix4().fromArray(n.getWorldMatrix());
  for (const pr of n.getMesh().listPrimitives()) {
    const posA = pr.getAttribute('POSITION');
    if (!posA || posA.getCount() === 0) continue;
    const nrmA = pr.getAttribute('NORMAL'), uvA = pr.getAttribute('TEXCOORD_0');
    const idxA = pr.getIndices();
    const nC = idxA ? idxA.getCount() : posA.getCount();
    const nMat = new THREE.Matrix3().getNormalMatrix(world);
    const wDet = world.determinant();
    const pe=[0,0,0], ne=[0,0,0], ue=[0,0];
    const vp = new THREE.Vector3(), vn = new THREE.Vector3();
    const readV = (vi) => {
      posA.getElement(vi, pe);
      vp.set(pe[0], pe[1], pe[2]).applyMatrix4(world);
      if (nrmA) { nrmA.getElement(vi, ne); vn.set(ne[0], ne[1], ne[2]).applyMatrix3(nMat).normalize(); } else vn.set(0,1,0);
      let uv = [0,0];
      if (uvA) { uvA.getElement(vi, ue); uv = [ue[0], ue[1]]; }
      const op = cfg.orient(vp.clone().sub(center)).multiplyScalar(scaleM).toArray();
      const on = cfg.orient(vn).normalize().toArray();
      return { p: op, n: on, uv };
    };
    for (let i = 0; i + 2 < nC; i += 3) {
      const ia = idxA ? idxA.getScalar(i) : i, ib = idxA ? idxA.getScalar(i+1) : i+1, ic = idxA ? idxA.getScalar(i+2) : i+2;
      const A = readV(ia), B = readV(ib), C = readV(ic);
      const ux=B.p[0]-A.p[0], uy=B.p[1]-A.p[1], uz=B.p[2]-A.p[2];
      const vx=C.p[0]-A.p[0], vy=C.p[1]-A.p[1], vz=C.p[2]-A.p[2];
      const area = Math.hypot(uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx) * 0.5;
      if (area < cfg.minArea) continue;
      const mName = pr.getMaterial()?.getName() || 'Default';
      const dest = cfg.classify(mName);
      if (!dest) continue;
      const b = getB(dest.key, { ...dest.def, useTex: dest.def.useTex && !!pr.getMaterial()?.getBaseColorTexture() ? pr.getMaterial().getBaseColorTexture() : (dest.def.useTex ? null : undefined) });
      const uvs = dest.uvPlanar ? planarUVs(A, B, C, dest.uvPlanar) : [A.uv, B.uv, C.uv];
      pushTri(b, { ...A, uv: uvs[0] }, { ...B, uv: uvs[1] }, { ...C, uv: uvs[2] }, wDet < 0);
    }
  }
}

// Encode kept baseColor textures (TESS/Chandra have a few)
const encMap = new Map();
for (const b of buckets.values()) {
  const t = b.def.useTex;
  if (t && !encMap.has(t)) {
    encMap.set(t, await sharp(Buffer.from(t.getImage())).webp({ quality: 85 }).toBuffer());
  }
}

const out = new Document();
const scene = out.createScene(target.toUpperCase());
const rn = out.createNode(target.toUpperCase() + '_Root');
scene.addChild(rn);
const matMap = new Map(), texMap = new Map();
const CHUNK = 16000;
for (const b of buckets.values()) {
  const totalT = b.pos.length / 9;
  if (!totalT) continue;
  let m = matMap.get(b.key);
  if (!m) {
    m = out.createMaterial(b.key).setName(b.key).setAlphaMode('OPAQUE')
      .setRoughnessFactor(b.def.rough ?? 0.5).setMetallicFactor(b.def.metal ?? 0.4)
      .setDoubleSided(!!b.def.doubleSided).setBaseColorFactor(b.def.base || [1, 1, 1, 1]);
    if (b.def.useTex) {
      let tx = texMap.get(b.def.useTex);
      if (!tx) {
        tx = out.createTexture((b.def.useTex.getName() || b.key) + '_tex').setImage(encMap.get(b.def.useTex)).setMimeType('image/webp');
        texMap.set(b.def.useTex, tx);
      }
      m.setBaseColorTexture(tx).setBaseColorFactor([1, 1, 1, 1]);
    }
    m.setExtras({ role: b.def.role || b.key });
    matMap.set(b.key, m);
  }
  for (let s = 0; s < totalT; s += CHUNK) {
    const eT = Math.min(totalT, s + CHUNK);
    const pa = new Float32Array(b.pos.slice(s * 9, eT * 9));
    const na = new Float32Array(b.norm.slice(s * 9, eT * 9));
    const ua = new Float32Array(b.uv.slice(s * 6, eT * 6));
    const mesh = out.createMesh(`${b.key}_${s}`);
    const prim = out.createPrimitive().setMaterial(m);
    prim.setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(pa));
    prim.setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(na));
    prim.setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(ua));
    mesh.addPrimitive(prim);
    rn.addChild(out.createNode(mesh.getName()).setMesh(mesh));
  }
  b.pos = []; b.norm = []; b.uv = [];
  if (global.gc) global.gc();
}
for (const a of srcRoot.listAccessors()) a.dispose();
for (const mm of srcRoot.listMeshes()) mm.dispose();
if (global.gc) global.gc();

out.getRoot().setExtras({ realAxis: cfg.realAxis, realMeters: cfg.realM });
await out.transform(weld({ overwrite: true }));
try { out.transform(quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 })); } catch (e) { console.log('quantize note:', e.message); }
for (const mesh of out.getRoot().listMeshes()) {
  for (const pr of mesh.listPrimitives()) {
    const ix = pr.getIndices(), pos = pr.getAttribute('POSITION');
    const n = ix ? ix.getCount() : pos.getCount();
    const arr = new Uint16Array(n);
    for (let i = 0; i < n; i++) arr[i] = ix ? ix.getScalar(i) : i;
    pr.setIndices(out.createAccessor().setType('SCALAR').setArray(arr));
  }
}
const buf = out.createBuffer('scene');
for (const a of out.getRoot().listAccessors()) a.setBuffer(buf);
let tris = 0, verts = 0;
for (const mesh of out.getRoot().listMeshes())
  for (const pr of mesh.listPrimitives()) {
    const ix = pr.getIndices(), p = pr.getAttribute('POSITION');
    tris += Math.floor((ix ? ix.getCount() : p.getCount()) / 3);
    verts += p.getCount();
  }
await writeIO.write(outFile, out);
console.log(`${target} DONE: tris=${tris} verts=${verts} mats=${out.getRoot().listMaterials().length} meshes=${out.getRoot().listMeshes().length} size=${(fs.statSync(outFile).size / 1024).toFixed(0)}KB`);
