// node --experimental-strip-types scripts/test-sandbox.mjs (Node 22.6+)
import assert from "node:assert/strict";
import { advance, initial, planet, predict, STEP } from "../src/lib/sandbox.ts";

const pair = initial().slice(0,2);
for (let i=0; i<3652/STEP; i++) {
  assert.equal(advance(pair),"");
  const r=Math.hypot(pair[1].x-pair[0].x,pair[1].z-pair[0].z);
  assert.ok(Math.abs(r-1)<0.0001);
}
const lab=initial();
const original=structuredClone(lab);
assert.equal(predict(lab,1).points.length,181);
assert.deepEqual(lab,original);
lab[1].vx=lab[1].vz=0;
const impact=predict(lab,1).impact;
assert.match(impact,/Sun and Earth merged/);
const totals = list => list.reduce(([m,x,z],b)=>[m+b.mass,x+b.mass*b.vx,z+b.mass*b.vz],[0,0,0]);
const before=totals(lab);
let actual="";
for(let i=0;i<180/STEP && !actual;i++) actual=advance(lab);
assert.equal(actual,impact);
assert.equal(lab.length,3);
totals(lab).forEach((v,i)=>assert.ok(Math.abs(v-before[i])<1e-8));
const crowded=initial();
for(let i=4;i<20;i++) crowded.push(planet(i,"Jupiter",i*0.15,i,crowded[0]));
for(let i=0;i<10000;i++) advance(crowded);
for(const b of crowded) assert.ok([b.x,b.z,b.vx,b.vz].every(Number.isFinite));
console.log("Orbit stability, prediction isolation, impact, conservation and stress tests passed.");
