/**
 * Offline GLB builder for ISS, Hubble, JWST, Kepler (1 GLB unit = 1 real metre).
 * Memory-safe area-filter pipeline (no vertex displacement on CAD hulls or solar wings).
 *
 * Usage:
 *   node --expose-gc --max-old-space-size=1200 scripts/build_spacecraft_glbs.mjs <iss|jwst|hubble|kepler>
 * Source NASA 3D Resources GLBs expected in $NASA_MODEL_DIR (default /tmp/nasa-models).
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
const modelDir = process.env.NASA_MODEL_DIR || '/tmp/nasa-models';
const FILES = {
  iss: 'International Space Station (ISS).glb',
  jwst: 'James Webb Space Telescope (A).glb',
  hubble: 'Hubble Space Telescope (A).glb',
  kepler: 'Kepler (A).glb',
};
const SRC = path.join(modelDir, FILES[target]);
fs.mkdirSync(path.resolve('src/assets/models'), { recursive: true });
const outFile = path.resolve(`src/assets/models/${target}.glb`);

const srcDoc = await io.read(SRC);
const srcRoot = srcDoc.getRoot();
const srcMaterials = srcRoot.listMaterials();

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
function planarUVs(A, B, C, uvMeters) {
  const ux = B.p[0] - A.p[0], uy = B.p[1] - A.p[1], uz = B.p[2] - A.p[2];
  const vx = C.p[0] - A.p[0], vy = C.p[1] - A.p[1], vz = C.p[2] - A.p[2];
  const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx);
  const fn = (p) => (nz >= nx && nz >= ny ? [p[0], p[1]] : ny >= nx && ny >= nz ? [p[0], p[2]] : [p[2], p[1]]);
  return [A, B, C].map((v) => { const q = fn(v.p); return [q[0] / uvMeters, q[1] / uvMeters]; });
}

function bboxOf(nodes) {
  const box = new THREE.Box3().makeEmpty();
  const v = new THREE.Vector3(), e = [0, 0, 0];
  for (const n of nodes) {
    const w = new THREE.Matrix4().fromArray(n.getWorldMatrix());
    for (const pr of n.getMesh().listPrimitives()) {
      const pos = pr.getAttribute('POSITION');
      if (!pos) continue;
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, e);
        v.set(e[0], e[1], e[2]).applyMatrix4(w);
        if (Number.isFinite(v.x)) box.expandByPoint(v);
      }
    }
  }
  return box;
}

function bake({ pr, world, center, scaleM, orient, classify, minArea = 0 }) {
  const posA = pr.getAttribute('POSITION');
  if (!posA || posA.getCount() === 0) return;
  const nrmA = pr.getAttribute('NORMAL'), uvA = pr.getAttribute('TEXCOORD_0');
  const idxA = pr.getIndices();
  const nC = idxA ? idxA.getCount() : posA.getCount();
  const nMat = new THREE.Matrix3().getNormalMatrix(world);
  const wDet = world.determinant();
  const pe = [0, 0, 0], ne = [0, 0, 0], ue = [0, 0];
  const vp = new THREE.Vector3(), vn = new THREE.Vector3();
  const readV = (vi) => {
    posA.getElement(vi, pe);
    vp.set(pe[0], pe[1], pe[2]).applyMatrix4(world);
    if (nrmA) { nrmA.getElement(vi, ne); vn.set(ne[0], ne[1], ne[2]).applyMatrix3(nMat).normalize(); } else vn.set(0, 1, 0);
    let uv = [0, 0];
    if (uvA) { uvA.getElement(vi, ue); uv = [ue[0], ue[1]]; }
    const op = orient(vp.clone().sub(center)).multiplyScalar(scaleM).toArray();
    const on = orient(vn).normalize().toArray();
    return { p: op, n: on, uv };
  };
  for (let i = 0; i + 2 < nC; i += 3) {
    const ia = idxA ? idxA.getScalar(i) : i, ib = idxA ? idxA.getScalar(i + 1) : i + 1, ic = idxA ? idxA.getScalar(i + 2) : i + 2;
    const A = readV(ia), B = readV(ib), C = readV(ic);
    const ux = B.p[0] - A.p[0], uy = B.p[1] - A.p[1], uz = B.p[2] - A.p[2];
    const vx = C.p[0] - A.p[0], vy = C.p[1] - A.p[1], vz = C.p[2] - A.p[2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * 0.5;
    if (area < minArea) continue;
    const dest = classify(A, B, C, area);
    if (!dest) continue;
    const b = getB(dest.key, dest.def);
    const uvs = dest.uvPlanar ? planarUVs(A, B, C, dest.uvPlanar) : [A.uv, B.uv, C.uv];
    pushTri(b, { ...A, uv: uvs[0] }, { ...B, uv: uvs[1] }, { ...C, uv: uvs[2] }, wDet < 0);
  }
}

const simpleName = (s) => (s || 'Part').replace(/^James_Webb_Space_Telescope:/, '').replace(/\.(\d+)$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
const allNodes = srcRoot.listNodes().filter((n) => n.getMesh());

async function finish(out, sceneName, rootName, extras, encodeTexFn) {
  // Free ALL source geometry typed arrays so weld/quantize run in tiny heap!
  for (const a of srcRoot.listAccessors()) a.dispose();
  for (const m of srcRoot.listMeshes()) m.dispose();
  srcMaterials.length = 0;
  if (global.gc) global.gc();

  const scene = out.createScene(sceneName);
  const rn = out.createNode(rootName);
  scene.addChild(rn);
  const matMap = new Map(), texMap = new Map();
  const CHUNK_TRIS = 16000; // <= 48000 raw verts per chunk -> guaranteed Uint16-safe after weld
  for (const b of buckets.values()) {
    const totalT = b.pos.length / 9;
    if (totalT === 0) continue;
    let m = matMap.get(b.key);
    if (!m) {
      m = out.createMaterial(b.key)
        .setName(b.key).setAlphaMode('OPAQUE')
        .setRoughnessFactor(b.def.rough ?? 0.5).setMetallicFactor(b.def.metal ?? 0.4)
        .setDoubleSided(!!b.def.doubleSided)
        .setBaseColorFactor(b.def.base || [1, 1, 1, 1]);
      const srcTex = b.def.useNasaTex;
      if (srcTex) {
        let tOut = texMap.get(srcTex);
        if (!tOut) {
          const entry = await encodeTexFn(srcTex);
          tOut = out.createTexture(entry.name || b.key + '_tex').setImage(entry.data).setMimeType('image/webp');
          texMap.set(srcTex, tOut);
        }
        m.setBaseColorTexture(tOut).setBaseColorFactor([1, 1, 1, 1]);
      }
      m.setExtras({ role: b.def.role || b.key });
      matMap.set(b.key, m);
    }
    for (let startT = 0; startT < totalT; startT += CHUNK_TRIS) {
      const endT = Math.min(totalT, startT + CHUNK_TRIS);
      const s = startT * 9, nCount = (endT - startT) * 3;
      const pa = new Float32Array(b.pos.slice(s, s + (endT - startT) * 9));
      const na = new Float32Array(b.norm.slice(s, s + (endT - startT) * 9));
      const ua = new Float32Array(b.uv.slice(startT * 6, endT * 6));
      void nCount;
      const mesh = out.createMesh(`${b.key}_${startT}`);
      const prim = out.createPrimitive().setMaterial(m);
      prim.setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(pa));
      prim.setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(na));
      prim.setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(ua));
      mesh.addPrimitive(prim);
      rn.addChild(out.createNode(mesh.getName()).setMesh(mesh));
    }
    // Release this bucket's large JS arrays as soon as its chunks are made
    b.pos = []; b.norm = []; b.uv = [];
    if (global.gc) global.gc();
  }
  out.getRoot().setExtras(extras || {});
  await out.transform(weld({ overwrite: true }));
  try { out.transform(quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 })); } catch (e) { console.log('quantize note:', e.message); }
  // Force Uint16 indices on every chunk (all have < 48000 verts by construction)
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
  for (const mesh of out.getRoot().listMeshes()) {
    for (const pr of mesh.listPrimitives()) {
      const ix = pr.getIndices(), p = pr.getAttribute('POSITION');
      tris += Math.floor((ix ? ix.getCount() : p.getCount()) / 3);
      verts += p.getCount();
    }
  }
  await writeIO.write(outFile, out);
  console.log(`${sceneName} DONE: tris=${tris} verts=${verts} materials=${out.getRoot().listMaterials().length} drawMeshes=${out.getRoot().listMeshes().length} size=${(fs.statSync(outFile).size / 1024).toFixed(0)}KB extras=${JSON.stringify(extras)}`);
}

// ISS -----------------------------------------------------------------------
if (target === 'iss') {
  const isArrayNode = (nm) => /^[PS][46]_.*Array/i.test(nm) && !/Details|Misc|Handrails|Batteries/i.test(nm);
  const full = bboxOf(allNodes);
  const fsize = full.getSize(new THREE.Vector3());
  const center = full.getCenter(new THREE.Vector3());
  const scaleM = 72.85 / fsize.x; // exact 72.85 m = 239 ft longitudinal solar array span
  const orient = (v) => new THREE.Vector3(v.z, v.y, -v.x);
  for (const n of allNodes) {
    const world = new THREE.Matrix4().fromArray(n.getWorldMatrix());
    const nodeArray = isArrayNode(n.getName());
    for (const pr of n.getMesh().listPrimitives()) {
      const m = pr.getMaterial();
      const mName = (m?.getName() || 'MLI.Generic').replace(/\.\d+$/, '');
      bake({
        pr, world, center, scaleM, orient,
        minArea: nodeArray ? 0.012 : 0.014,
        classify: (A, B, C) => {
          void A; void B; void C;
          if (mName === 'IROSA') return { key: 'ISS_IROSA_NATIVE', def: { useNasaTex: m?.getBaseColorTexture() || null, rough: 0.3, metal: 0.6, doubleSided: true } };
          if (nodeArray && mName === 'Truss') return { key: 'ISS_SAW_NATIVE', def: { useNasaTex: m?.getBaseColorTexture() || null, rough: 0.34, metal: 0.55, doubleSided: true } };
          const clean = mName === 'MLI.Generic' ? 'ISSN_MLI_Generic' : `ISSN_${simpleName(mName)}`;
          return {
            key: clean,
            def: {
              useNasaTex: /^(USLab|Columbus|Zvezda|Node|JEM)/.test(mName) ? (m?.getBaseColorTexture() || null) : null,
              rough: mName === 'MLI.Generic' ? 0.78 : /Truss|ELC|PMA/.test(mName) ? 0.45 : 0.65,
              metal: mName === 'MLI.Generic' ? 0.12 : /Truss|ELC/.test(mName) ? 0.45 : 0.2,
              base: mName === 'MLI.Generic' ? [0.88, 0.88, 0.87, 1] : [1, 1, 1, 1],
              doubleSided: false,
            },
          };
        },
      });
    }
  }
  await finish(new Document(), 'ISS', 'ISS_Root', { solarArraySpanM: 72.85 }, async (srcTex) => ({
    data: await sharp(Buffer.from(srcTex.getImage())).resize(srcTex.getName() === 'Truss' || srcTex.getName() === 'IROSA' ? 1024 : 384, srcTex.getName() === 'Truss' || srcTex.getName() === 'IROSA' ? 1024 : 384, { fit: 'fill' }).webp({ quality: 70, effort: 5 }).toBuffer(),
    name: srcTex.getName() || 'iss_base',
  }));
}

// JWST ----------------------------------------------------------------------
if (target === 'jwst') {
  const keepNode = (n) => {
    const c = n.getName().replace('James_Webb_Space_Telescope:', '');
    return !/^(aft_flap_|flap_hinge|aft_flaphinge|stray_panel|stray_pipes|stray_|harness_pc|harnessctr_pc|harness_mountpc)/.test(c);
  };
  const nodes = allNodes.filter(keepNode);
  const full = bboxOf(nodes);
  const fsize = full.getSize(new THREE.Vector3());
  const center = full.getCenter(new THREE.Vector3());
  const scaleM = 21.197 / fsize.x; // exact 21.197 m sunshield length
  const orient = (v) => new THREE.Vector3(-v.z, v.y, v.x);
  for (const n of nodes) {
    const nm = n.getName().replace('James_Webb_Space_Telescope:', '');
    const world = new THREE.Matrix4().fromArray(n.getWorldMatrix());
    const mirrorFace = /^mirror([1-9]|1[0-8])b$/.test(nm);
    const mirrorBack = /^mirror([1-9]|1[0-8])$/.test(nm);
    const isSlr = /^slrpnl[1-5]$/.test(nm);
    for (const pr of n.getMesh().listPrimitives()) {
      const om = (pr.getMaterial()?.getName() || '').replace('James_Webb_Space_Telescope:', '');
      bake({
        pr, world, center, scaleM, orient,
        minArea: mirrorFace ? 0 : isSlr ? 0.002 : 0.005,
        classify: () => {
          if (mirrorFace) return { key: 'JWST_GoldMirror', def: { role: 'jwstGoldMirror', base: [1, 0.72, 0.25, 1], rough: 0.03, metal: 1.0 } };
          if (mirrorBack || /^(bafl|mirrorcvr)/i.test(nm)) return { key: 'JWST_DarkBaffle', def: { role: 'darkBaffle', base: [0.09, 0.09, 0.11, 1], rough: 0.7, metal: 0.25 } };
          if (om === 'shld_silv1') return { key: 'JWST_Sunshield_Silver', def: { role: 'jwstSunshield', rough: 0.24, metal: 0.96, doubleSided: true }, uvPlanar: 12 };
          if (om === 'shld_pink1') return { key: 'JWST_Sunshield_Silicon', def: { role: 'jwstSunshieldSilicon', rough: 0.28, metal: 0.92, doubleSided: true }, uvPlanar: 12 };
          if (isSlr && om === 'sacells_blinn') return { key: 'JWST_Solar', def: { role: 'solarBlue', rough: 0.2, metal: 0.75, doubleSided: true }, uvPlanar: 2.56 };
          if (isSlr || /sa_edge_gold|sc_ring_gold|gold/i.test(om)) return { key: 'JWST_GoldFrame', def: { role: 'goldMLI', rough: 0.3, metal: 0.95, doubleSided: true }, uvPlanar: 2.5 };
          if (/pinkmli|pmli|pink/i.test(om)) return { key: 'JWST_PinkKapton', def: { role: 'jwstPinkMLI', rough: 0.3, metal: 0.88, doubleSided: true }, uvPlanar: 3.5 };
          if (/silver_mli|smli/i.test(om)) return { key: 'JWST_SilverMLI', def: { role: 'silverMLI', rough: 0.24, metal: 0.96, doubleSided: true }, uvPlanar: 3.5 };
          if (/blk_mli|blkmli|black/i.test(om)) return { key: 'JWST_BlackMLI', def: { role: 'blackMLI', rough: 0.44, metal: 0.55, doubleSided: true }, uvPlanar: 3 };
          if (/carbon/i.test(om)) return { key: 'JWST_Carbon', def: { role: 'carbon', rough: 0.42, metal: 0.4 }, uvPlanar: 2 };
          if (/white/i.test(om)) return { key: 'JWST_White', def: { role: 'whitePaint', rough: 0.55, metal: 0.15 }, uvPlanar: 2.5 };
          return { key: 'JWST_Aluminum', def: { role: 'aluminum', rough: 0.4, metal: 0.65 }, uvPlanar: 2.5 };
        },
      });
    }
  }
  await finish(new Document(), 'JWST', 'JWST_Root', { sunshieldLengthM: 21.197 }, async () => ({ data: new Uint8Array(0), name: '' }));
}
