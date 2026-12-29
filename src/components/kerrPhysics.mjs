// G=M=c=1. Prograde equatorial orbits, distant observer.
// Bardeen, Press & Teukolsky (1972), eq. 2.21; arXiv:1104.5499 §2.
export const spin = 0.999;
export const horizon = a => 1 + Math.sqrt(1-a*a);
export function isco(a) {
  const z1 = 1 + Math.cbrt(1-a*a)*(Math.cbrt(1+a)+Math.cbrt(1-a));
  const z2 = Math.sqrt(3*a*a+z1*z1);
  return 3+z2-Math.sqrt((3-z1)*(3+z1+2*z2));
}
export const period = (r,a) => 2*Math.PI*(r**1.5+a);
export const massSeconds = 492.549095; // 10^8 solar masses

// Midpoint of the horizontal intercepts of the Kerr critical curve.
// Spherical photon orbits satisfy R=R'=0 (Gralla & Lupsasca, 1910.12881).
// Solve beta²=0 on either side of the polar spherical orbit.
export function shadowCenter(elevation) {
  const a=spin, c=Math.cos(elevation), m=Math.sin(elevation);
  const lambda=r=>(r*r*(3-r)-a*a*(r+1))/(a*(r-1));
  function beta2(r) {
    const q=r**3*(4*a*a-r*(r-3)**2)/(a*a*(r-1)**2);
    return q+m*m*(a*a-(lambda(r)/c)**2);
  }
  function bisect(lo,hi,positive) {
    for(let i=0;i<40;i++){
      const mid=(lo+hi)/2;
      if(positive(mid)) lo=mid;
      else hi=mid;
    }
    return (lo+hi)/2;
  }
  const polar=bisect(horizon(a),4,r=>lambda(r)>0);
  const left=bisect(horizon(a),polar,r=>beta2(r)<0);
  const right=bisect(polar,4,r=>beta2(r)>0);
  return -(lambda(left)+lambda(right))/(2*c);
}
