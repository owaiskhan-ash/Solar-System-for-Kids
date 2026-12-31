/**
 * Physically accurate optical/synchrotron GLSL shaders for the Rotation-Powered Pulsar:
 *  - True Rayleigh-Jeans blackbody color (T ~ 10^6 K -> CIE 1931 #9BB8FF blue-white to white)
 *  - True optical synchrotron PWN glow (Hubble Crab Nebula pale ice-blue / cerulean-white)
 *  - Zero false-color X-ray purple/magenta tinting!
 *  - All shaders avoid pow(negative, n) for clean WebGL compilation.
 */

const SIMPLEX_3D = /* glsl */ `
vec4 _mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 _mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 _permute(vec4 x) { return _mod289(((x * 34.0) + 1.0) * x); }
vec4 _taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = _mod289(i);
  vec4 p = _permute(_permute(_permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = _taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float f = 0.0;
  float a = 0.52;
  for (int i = 0; i < 4; i++) {
    f += a * snoise(p);
    p = p * 2.12 + vec3(9.3, -5.7, 4.1);
    a *= 0.48;
  }
  return f;
}
`;

/* ==========================================================================
   1. PULSAR NEUTRON STAR SURFACE (RAYLEIGH-JEANS BLUE-WHITE, T ~ 10^6 K)
   ========================================================================== */
export const pulsarSurfaceVert = /* glsl */ `
varying vec3 vLocalPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vLocalPos = normalize(position);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const pulsarSurfaceFrag = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uGlitch;       // 0..1 superfluid spin-up glitch impulse
uniform float uPolarCapCos;  // cos(theta_pc) for magnetic polar cap size
uniform float uEnergyNorm;   // 0..1 spin-down luminosity scale
uniform float uExposure;

varying vec3 vLocalPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

${SIMPLEX_3D}

void main() {
  vec3 p = normalize(vLocalPos);
  float ndotv = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.0, 1.0);

  // Fine superheated iron-crust granulation & magnetized atmosphere texture
  float n1 = fbm(p * 5.2 + vec3(0.0, uTime * 0.08, -uTime * 0.06));
  float n2 = snoise(p * 18.0 + vec3(n1 * 1.1, -uTime * 0.22, n1 * 0.8));
  float gran = clamp(0.56 + 0.24 * n1 + 0.14 * n2, 0.18, 1.22);

  // Incandescent magnetic polar caps (heated by return e± pair currents)
  float absY = abs(p.y);
  float capEdge = clamp(uPolarCapCos, 0.82, 0.975);
  float polarCap = smoothstep(capEdge - 0.05, capEdge + 0.02, absY);
  // Bright auroral separatrix ring around the open-field-line boundary
  float dRing = (absY - capEdge) * 26.0;
  float auroralRing = exp(-(dRing * dRing)) * (0.7 + 0.5 * snoise(p * 14.0 + uTime * 0.6));

  // Superfluid glitch crustal shear wave propagating from equator to poles
  float wavePos = 1.0 - uGlitch;
  float dWave = (absY - wavePos) * 14.0;
  float glitchWave = uGlitch * exp(-(dWave * dWave)) * 1.85;

  // True CIE 1931 Rayleigh-Jeans infinite-T blackbody palette (T ~ 10^6 K):
  // deep starlight steel-blue -> Planck #9BB8FF blue-white -> blinding incandescent white-blue
  vec3 deepStellarBlue = vec3(0.30, 0.48, 0.94);
  vec3 planckBlueWhite = vec3(0.62, 0.78, 1.0);
  vec3 incanWhiteBlue  = vec3(0.93, 0.97, 1.0);
  vec3 pureWhite       = vec3(1.22, 1.25, 1.32);

  vec3 col = mix(deepStellarBlue, planckBlueWhite, smoothstep(0.18, 0.60, gran));
  col = mix(col, incanWhiteBlue, smoothstep(0.52, 0.96, gran));

  // Add blazing polar cap cascades & auroral separatrix ring
  col += pureWhite * polarCap * (1.25 + 0.5 * uEnergyNorm);
  col += vec3(0.68, 0.88, 1.22) * auroralRing * (0.8 + 0.55 * uEnergyNorm);

  // Add glitch crustal shear flash
  col += vec3(0.82, 0.94, 1.28) * glitchWave;

  // Relativistic gravitational light-bending limb glow (cooler Rayleigh-Jeans blue edge)
  float fres = 1.0 - ndotv;
  float fres2 = fres * fres;
  col = mix(col, vec3(0.46, 0.68, 1.05) * 1.22, fres2 * 0.52);
  col += vec3(0.64, 0.82, 1.18) * (fres2 * fres) * (0.7 + 0.4 * uEnergyNorm);

  col *= (1.0 + uGlitch * 0.5) * uExposure;
  col = col / (1.0 + col * 0.26);
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ==========================================================================
   2. RELATIVISTIC LIGHTHOUSE BEAMS (PURE WHITE-BLUE CORE + ICE-BLUE SYNCHROTRON CONE)
   ========================================================================== */
export const pulsarBeamVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const pulsarBeamFrag = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uBeamPower;
uniform float uGlitch;
uniform float uExposure;
uniform float uIsCore; // 1.0 = needle-bright curvature core, 0.0 = hollow synchrotron cone

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  float ndv = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
  float radial = uIsCore > 0.5 ? (ndv * ndv * ndv) : (ndv * ndv);

  float along = smoothstep(0.0, 0.04, vUv.y) * pow(max(0.0, 1.0 - vUv.y), uIsCore > 0.5 ? 1.35 : 1.75);

  // Relativistic radio/optical/gamma shockwave packets racing outward near c
  float wave1 = 0.74 + 0.26 * sin(vUv.y * 28.0 - uTime * 11.0);
  float wave2 = 0.82 + 0.18 * sin(vUv.y * 52.0 - uTime * 17.5 + vUv.x * 12.566);
  float filaments = 0.80 + 0.20 * sin(vUv.x * 37.699 + uTime * 2.1);

  float dPulse = (vUv.y - (1.0 - uGlitch)) * 7.0;
  float glitchSurge = uGlitch * (0.7 + 1.8 * exp(-(dPulse * dPulse)));

  float intensity = radial * along * wave1 * wave2 * filaments * (0.75 + 0.9 * uBeamPower + glitchSurge);

  // True optical synchrotron / curvature beam: blinding pure white-blue core,
  // pale cerulean / ice-cobalt outer cone (no purple/magenta)
  vec3 coreCol = mix(vec3(0.72, 0.88, 1.15), vec3(1.18, 1.22, 1.30), radial * (1.0 - vUv.y * 0.45));
  vec3 coneCol = mix(vec3(0.32, 0.58, 1.02), vec3(0.74, 0.90, 1.16), radial * 0.78);
  vec3 col = mix(coneCol, coreCol, uIsCore);

  float alpha = clamp(intensity * (uIsCore > 0.5 ? 1.15 : 0.62), 0.0, 1.0);
  gl_FragColor = vec4(col * intensity * uExposure * (uIsCore > 0.5 ? 1.65 : 0.92), alpha);
}
`;

/* ==========================================================================
   3. EQUATORIAL PULSAR WIND NEBULA (HUBBLE-ACCURATE BLUE-WHITE SYNCHROTRON TORUS)
   ========================================================================== */
export const pwnTorusVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vLocalPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const pwnTorusFrag = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uSpinPhase;
uniform float uObliquityRad;
uniform float uPwnIntensity;
uniform float uGlitch;
uniform float uExposure;

varying vec2 vUv;
varying vec3 vLocalPos;

${SIMPLEX_3D}

void main() {
  float r = length(vLocalPos.xz);
  float angle = atan(vLocalPos.z, vLocalPos.x);

  // Inner termination shock ring (Crab Nebula synchrotron inner ring)
  float dShock = (r - 4.4) * 1.15;
  float shockRing = exp(-(dShock * dShock)) * 0.85;

  // Expanding concentric relativistic synchrotron wisps
  float wispPhase = r * 2.1 - uTime * 1.45;
  float wisps = 0.5 + 0.5 * sin(wispPhase + snoise(vec3(vLocalPos.xz * 0.35, uTime * 0.15)) * 1.6);
  wisps = wisps * wisps;

  // Striped pulsar wind current sheet (Archimedean spiral)
  float spiralPhase = angle + r * 0.85 - uSpinPhase;
  float stripes = 0.5 + 0.5 * cos(spiralPhase * 2.0);
  stripes = mix(0.65, 0.35 + 0.85 * stripes * stripes, sin(uObliquityRad));

  float innerCut = smoothstep(1.8, 3.6, r);
  float outerFade = smoothstep(11.5, 4.8, r);
  float envelope = innerCut * outerFade;

  float nebNoise = 0.65 + 0.35 * fbm(vec3(vLocalPos.xz * 0.28, uTime * 0.08));
  float lum = envelope * (shockRing + wisps * 0.45 * stripes) * nebNoise * uPwnIntensity * (1.0 + uGlitch * 0.7);

  // True optical synchrotron palette (Crab Nebula core):
  // deep slate-cobalt outer wisps -> pale cerulean-ice -> bright silver-blue shock ring
  vec3 outerCobalt = vec3(0.14, 0.28, 0.66);
  vec3 midCerulean = vec3(0.42, 0.66, 0.98);
  vec3 innerWhiteBlue = vec3(0.84, 0.93, 1.12);

  vec3 col = mix(outerCobalt, midCerulean, smoothstep(10.0, 4.2, r));
  col = mix(col, innerWhiteBlue, clamp(shockRing * 0.9, 0.0, 1.0));

  float alpha = clamp(lum * 0.50, 0.0, 0.85);
  gl_FragColor = vec4(col * lum * uExposure * 0.9, alpha);
}
`;

/* ==========================================================================
   4. FORCE-FREE MAGNETOSPHERE FIELD LINES (CLOSED DIPOLE + OPEN PARKER SPIRAL)
   ========================================================================== */
export const pulsarFieldVert = /* glsl */ `
attribute float aPhase;
attribute float aSpeed;
attribute float aKind; // 0 = closed dipole loop, 1 = open polar wind spiral

varying vec2 vUv;
varying float vPhase;
varying float vSpeed;
varying float vKind;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vPhase = aPhase;
  vSpeed = aSpeed;
  vKind = aKind;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const pulsarFieldFrag = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uFieldAlpha;
uniform float uGlitch;
uniform float uExposure;

varying vec2 vUv;
varying float vPhase;
varying float vSpeed;
varying float vKind;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  float core = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
  float core2 = core * core;

  float f1 = fract(vUv.x * 2.0 - uTime * (0.28 + 0.22 * vSpeed) + vPhase);
  float d1 = (f1 - 0.5) * 14.0;
  float knot = exp(-(d1 * d1));

  float along = vKind > 0.5
    ? smoothstep(1.0, 0.15, vUv.x) * (0.55 + 0.45 * exp(-vUv.x * 4.5))
    : (0.45 + 0.75 * (exp(-vUv.x * 7.0) + exp(-(1.0 - vUv.x) * 7.0)));

  float intensity = core2 * (along * 0.52 + knot * 1.12) * uFieldAlpha * (1.0 + uGlitch * 0.9);

  // Closed corotating dipole = pale sapphire-blue; open Parker wind = cool silver-white-blue
  vec3 closedCol = mix(vec3(0.28, 0.52, 0.96), vec3(0.84, 0.93, 1.12), core2 * 0.65 + knot * 0.45);
  vec3 openCol = mix(vec3(0.45, 0.72, 1.02), vec3(0.94, 0.98, 1.16), core2 * 0.62 + knot * 0.5);
  vec3 col = mix(closedCol, openCol, vKind);

  gl_FragColor = vec4(col * intensity * uExposure, clamp(intensity * 0.85, 0.0, 1.0));
}
`;

/* ==========================================================================
   5. DEEP SPECTRAL STARFIELD
   ========================================================================== */
export const pulsarStarsVert = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
attribute float aTwinkle;

uniform float uTime;
uniform float uPixelRatio;

varying vec3 vColor;
varying float vBright;

void main() {
  vColor = aColor;
  float tw = 0.88 + 0.12 * sin(uTime * (0.9 + aTwinkle * 1.6) + aTwinkle * 37.0);
  vBright = tw * clamp(aSize / 4.0, 0.35, 1.75);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPixelRatio * (180.0 / max(20.0, -mvPos.z));
  gl_Position = projectionMatrix * mvPos;
}
`;

export const pulsarStarsFrag = /* glsl */ `
precision highp float;

varying vec3 vColor;
varying float vBright;

void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r = length(uv);
  if (r > 1.0) discard;
  float core = exp(-r * r * 18.0);
  float halo = exp(-r * 4.4) * 0.35;
  float spikeH = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 3.8);
  float spikeV = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 3.8);
  float spikes = (spikeH + spikeV) * smoothstep(0.8, 1.45, vBright) * 0.45;
  float lum = (core + halo + spikes) * vBright;
  vec3 col = mix(vColor, vec3(1.0), core * 0.7);
  gl_FragColor = vec4(col * lum, clamp(lum, 0.0, 1.0));
}
`;
