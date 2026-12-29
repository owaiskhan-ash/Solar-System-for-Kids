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
