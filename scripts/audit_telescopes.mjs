import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import * as THREE from 'three';
const dec = await draco3d.createDecoderModule();
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder': dec});
const files = ['chandra','fermi','compton','roman','romanA','spitzer','swift','tess','tessB','wmap'];
function lm(n){const t=n.getTranslation(),r=n.getRotation(),s=n.getScale();const[x,y,z,w]=r;const x2=x+x,y2=y+y,z2=z+z;const xx=x*x2,xy=x*y2,xz=x*z2,yy=y*y2,yz=y*z2,zz=z*z2,wx=w*x2,wy=w*y2,wz=w*z2;return[(1-(yy+zz))*s[0],(xy+wz)*s[0],(xz-wy)*s[0],0,(xy-wz)*s[1],(1-(xx+zz))*s[1],(yz+wx)*s[1],0,(xz+wy)*s[2],(yz-wx)*s[2],(1-(xx+yy))*s[2],0,t[0],t[1],t[2],1];}
function mm(a,b){const o=new Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
for (const f of files) {
  try {
    const doc = await io.read(`/tmp/nasa-models2/${f}.glb`);
    const root = doc.getRoot();
    const scene = root.getDefaultScene() || root.listScenes()[0];
    let tris=0, uv=0; const min=[1e9,1e9,1e9], max=[-1e9,-1e9,-1e9];
    const matNames=new Set(); const nodes=[];
    function walk(n, pm){
      const w = mm(pm, lm(n));
      if (n.getMesh()) {
        for (const pr of n.getMesh().listPrimitives()) {
          const pos=pr.getAttribute('POSITION'); if(!pos) continue;
          if(pr.getAttribute('TEXCOORD_0')) uv++;
          const idx=pr.getIndices(); tris+=Math.floor((idx?idx.getCount():pos.getCount())/3);
          if(pr.getMaterial()) matNames.add(pr.getMaterial().getName());
          const e=[0,0,0], step=Math.max(1,Math.floor(pos.getCount()/400));
          for(let i=0;i<pos.getCount();i+=step){pos.getElement(i,e);const x=w[0]*e[0]+w[4]*e[1]+w[8]*e[2]+w[12],y=w[1]*e[0]+w[5]*e[1]+w[9]*e[2]+w[13],z=w[2]*e[0]+w[6]*e[1]+w[10]*e[2]+w[14];for(let k=0;k<3;k++){const v=[x,y,z][k];if(v<min[k])min[k]=v;if(v>max[k])max[k]=v;}}
        }
        nodes.push(n.getName());
      }
      for (const c of n.listChildren()) walk(c, w);
    }
    for (const c of scene.listChildren()) walk(c, [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
    const sz=min.map((v,i)=>+(max[i]-v).toFixed(2));
    console.log(`\n### ${f}: tris=${tris} uvPrims=${uv} mats=${root.listMaterials().length} texs=${root.listTextures().length} nodes=${root.listNodes().length}`);
    console.log(`  bbox size=${sz} min=${min.map(v=>+v.toFixed(1))} max=${max.map(v=>+v.toFixed(1))}`);
    console.log(`  materials: ${[...matNames].slice(0,25).join(' | ')}`);
    console.log(`  nodes sample: ${nodes.slice(0,20).join(' | ')}`);
  } catch(e){ console.log(f, 'ERR', e.message); }
}
