// Independent equatorial capture test for the radial integrator in kerr.ts.
// Critical impact parameters from circular photon orbits (Bardeen et al. 1972).
import assert from 'node:assert/strict';
function captured(a,l){
 const h=.085/Math.max(3,Math.abs(l));
 const force=u=>(a*a-l*l)*u+3*(l-a)**2*u*u;
 let u=0,v=1;
 for(let i=0;i<480;i++){
   const f=force(u),m=force(u+h*v/2+h*h*f/8),e=force(u+h*v+h*h*m/2);
   u+=h*v+h*h*(f+2*m)/6;
   v+=h*(f+4*m+e)/6;
   if(u>=1/(1+Math.sqrt(1-a*a)))return true;
   if(u<0)return false;
 }
 throw Error("unresolved ray");
}
for(const a of [0,.5,.999]){
 for(const sign of [-1,1]){
   const r=2*(1+Math.cos(2*Math.acos(-sign*a)/3));
   const critical=a+sign*r**1.5;
   assert.equal(captured(a,critical*.999),true);
   assert.equal(captured(a,critical*1.001),false);
   console.log({a,critical});
 }
}
import {spin,horizon,isco,period} from '../src/components/kerrPhysics.mjs';
assert.equal(isco(0),6);
assert.equal(isco(1),1);
assert.equal(horizon(0),2);
const r=isco(spin);
assert.ok(Math.abs(r*r-6*r+8*spin*Math.sqrt(r)-3*spin*spin)<1e-10);
assert.ok(horizon(spin)<r && r<1.182);
assert.ok(period(r,spin)<period(6,spin));
console.log({r,horizon:horizon(spin),period:period(r,spin)});
import {shadowCenter} from '../src/components/kerrPhysics.mjs';
const impact=sign=>spin+sign*(2*(1+Math.cos(2*Math.acos(-sign*spin)/3)))**1.5;
assert.ok(Math.abs(shadowCenter(0)+(impact(-1)+impact(1))/2)<1e-8);
for(let i=0;i<=148;i++){
 const angle=i/100;
 assert.ok(shadowCenter(angle)>0 && shadowCenter(angle)<2.47);
 assert.equal(shadowCenter(angle),shadowCenter(-angle));
}
