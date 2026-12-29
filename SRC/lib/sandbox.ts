// Planar N-body simulation in AU, days and Earth masses. Display radii
// double as contact radii, deliberately enlarged for short experiments.
export const SUN = 332946;
const G = 0.0002959122083 / SUN;
export const STEP = 0.125;
export type Skin = "Sun" | "Earth" | "Mars" | "Jupiter";
export type Body = {
  id: number; name: string; skin: Skin; mass: number;
  x: number; z: number; vx: number; vz: number;
};
export function radius(b: Body) {
  return b.skin === "Sun" ? 0.11 : 0.026 + 0.014 * Math.pow(b.mass, 0.24);
}
export function planet(id: number, skin: Exclude<Skin, "Sun">, r: number, angle: number, star: Body): Body {
  const mass = { Earth: 1, Mars: 0.107, Jupiter: 318 }[skin];
  const v = Math.sqrt(G * (star.mass + mass) / r);
  const c = Math.cos(angle), s = Math.sin(angle);
  return { id, skin, name: id < 4 ? skin : skin + " " + id, mass,
    x: star.x + r*c, z: star.z + r*s, vx: star.vx - v*s, vz: star.vz + v*c };
}
export function initial() {
  const sun: Body = { id: 0, name: "Sun", skin: "Sun", mass: SUN, x: 0, z: 0, vx: 0, vz: 0 };
  return [sun, planet(1,"Earth",1,0.54,sun), planet(2,"Mars",1.52,3.55,sun),
    planet(3,"Jupiter",2.1,2.47,sun)];
}

function kick(bodies: Body[]) {
  for (let i=0; i<bodies.length; i++) {
    const a = bodies[i];
    for (let j=i+1; j<bodies.length; j++) {
      const b = bodies[j], dx = b.x-a.x, dz = b.z-a.z;
      const k = G * STEP * 0.5 / Math.pow(dx*dx + dz*dz + 1e-8, 1.5);
      a.vx += k*b.mass*dx;
      a.vz += k*b.mass*dz;
      b.vx -= k*a.mass*dx;
      b.vz -= k*a.mass*dz;
    }
  }
}

// Perfectly inelastic contact. Keep the heavier object's identity.
function contacts(bodies: Body[]) {
  let event = "";
  for (let i=bodies.length-1; i>0; i--) {
    for (let j=0; j<i; j++) {
      const a=bodies[j], b=bodies[i];
      if (Math.hypot(a.x-b.x,a.z-b.z) > radius(a)+radius(b)) continue;
      const total=a.mass+b.mass;
      event = a.name + " and " + b.name + " merged";
      const survivor = a.mass >= b.mass ? a : b;
      for (const key of ["x","z","vx","vz"] as const) {
        survivor[key]=(a[key]*a.mass+b[key]*b.mass)/total;
      }
      survivor.mass=total;
      bodies[j]=survivor;
      bodies.splice(i,1);
      break;
    }
  }
  return event;
}

export function advance(bodies: Body[]) {
  const before = contacts(bodies);
  kick(bodies);
  for (const b of bodies) {
    b.x += b.vx * STEP;
    b.z += b.vz * STEP;
  }
  const after = contacts(bodies);
  kick(bodies);
  return after || before;
}

export function predict(source: Body[], id: number) {
  const copy = source.map(b => ({...b}));
  const points: [number,number,number][] = [];
  let impact = "";
  for (let i=0; i<=1440; i++) {
    const b=copy.find(item => item.id===id);
    if (!b) break;
    if (i%8===0 || impact) points.push([b.x-copy[0].x,0,b.z-copy[0].z]);
    if (impact || i===1440) break;
    impact=advance(copy);
  }
  return {points, impact};
}
