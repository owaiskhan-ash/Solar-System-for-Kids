/**
 * Hyper-detailed procedural GLSL shaders for the Magnetar visualization:
 *  1. Neutron star crust (superheated incandescent iron lattice, starquake fractures,
 *     oblique magnetic polar cap hotspots & coronal spikes, relativistic limb brightening).
 *  2. Volumetric magnetospheric corona / gravitational-lensing halo.
 *  3. Twisted 3D magnetic flux-tube plasma loops with streaming relativistic e± pair-plasma
 *     packets, flare knots, and starquake reconnection surges.
 *  4. Relativistic polar pair-plasma beams.
 *  5. Crisp spectral deep starfield with 4-point diffraction spikes.
 *
 * All shaders avoid pow(negative, n) and keep fragment loops lightweight for smooth 60fps WebGL.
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
  for (int i = 0; i < 5; i++) {
    f += a * snoise(p);
    p = p * 2.08 + vec3(13.7, -7.3, 5.1);
    a *= 0.49;
  }
  return f;
}

float ridged(vec3 p) {
  float f = 0.0;
  float a = 0.55;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(snoise(p));
    f += a * n * n;
    p = p * 2.15 + vec3(-4.2, 9.1, 6.3);
    a *= 0.48;
  }
  return f;
}
`;

/* ==========================================================================
   1. MAGNETAR CRUST & POLAR HOTSPOTS
   ========================================================================== */
export const magnetarSurfaceVert = /* glsl */ `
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

export const magnetarSurfaceFrag = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uFieldNorm;   // 0..1 from logB 13.5..16.0
uniform float uTwist;       // 0..2.5 rad
uniform float uFlare;       // 0..1 transient starquake flare burst
uniform float uFlareLevel;  // continuous flare activity slider 0..2.5
uniform float uExposure;

varying vec3 vLocalPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

${SIMPLEX_3D}

void main() {
  vec3 p = normalize(vLocalPos);
  float ndotv = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.0, 1.0);

  // Subtle magnetic twist shear on crustal plasma flow
  float lat = p.y;
  float twistAngle = uTwist * 0.42 * lat + uTime * 0.08;
  float cs = cos(twistAngle);
  float sn = sin(twistAngle);
  vec3 q = vec3(p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs);

  // Multi-scale superheated iron-crust convection & magnetic granulation
  float nCoarse = fbm(q * 3.4 + vec3(0.0, uTime * 0.06, -uTime * 0.05));
  float nMed = fbm(q * 8.2 - vec3(uTime * 0.11, 0.0, uTime * 0.09) + nCoarse * 0.55);
  float nFine = snoise(p * 24.0 + vec3(nMed * 1.4, -uTime * 0.18, nCoarse));

  // Tectonic starquake fracture web (sharp ridged filaments that brighten with stress & flares)
  float crackField = ridged(p * 5.6 + vec3(nCoarse * 0.45, uTwist * 0.3, -uTime * 0.02));
  float cracks = smoothstep(0.74, 0.96, crackField);
  float microCracks = smoothstep(0.78, 0.97, ridged(p * 13.5 + vec3(nMed * 0.35)));
  float quakeGlow = (cracks * 0.85 + microCracks * 0.45) * (0.35 + 0.65 * uFieldNorm + 1.8 * uFlare);

  // Magnetic polar cap hotspots (aligned with local +Y / -Y dipole axis)
  float absY = abs(p.y);
  float polarMask = smoothstep(0.76, 0.992, absY);
  float polarNoise = fbm(vec3(p.x * 9.0, p.y * 4.0, p.z * 9.0) + vec3(uTime * 0.25, 0.0, -uTime * 0.2));
  float polarHotspot = polarMask * (0.75 + 0.55 * polarNoise) * (1.0 + 0.6 * uFieldNorm + 1.4 * uFlare);

  // Surface brightness map (high-energy incandescent cyan-white core)
  float plasma = 0.52 + 0.28 * nCoarse + 0.16 * nMed + 0.08 * nFine;
  plasma = clamp(plasma, 0.15, 1.35);

  // Electric cyan-blue to blinding ice-white palette (ESO SGR 1806-20 aesthetic)
  vec3 deepCobalt = vec3(0.04, 0.26, 0.95);
  vec3 electricCyan = vec3(0.28, 0.84, 1.0);
  vec3 iceWhite = vec3(0.88, 0.98, 1.0);
  vec3 pureWhite = vec3(1.15, 1.22, 1.30);

  vec3 col = mix(deepCobalt, electricCyan, smoothstep(0.20, 0.62, plasma));
  col = mix(col, iceWhite, smoothstep(0.55, 0.96, plasma));

  // Add incandescent starquake fissures (white-violet / cyan-white)
  col += vec3(0.75, 0.95, 1.25) * quakeGlow * (0.45 + 0.35 * uFlareLevel);

  // Add blazing polar cap hotspots
  col += pureWhite * polarHotspot * 1.15;

  // Gravitational light-bending & magnetized atmosphere limb glow:
  // bright white-cyan center, electric cobalt-cyan corona transition at limb
  float fresnel = 1.0 - ndotv;
  float fresnel2 = fresnel * fresnel;
  float limbRim = fresnel2 * fresnel;
  col = mix(col, vec3(0.18, 0.62, 1.0) * 1.35, fresnel2 * 0.58);
  col += vec3(0.45, 0.88, 1.25) * limbRim * (0.75 + 0.55 * uFieldNorm + 0.9 * uFlare);

  // Starquake global flash boost
  col *= (1.0 + uFlare * 0.72) * uExposure;

  // Soft filmic roll-off while keeping blazing cyan-white highlights
  col = col / (1.0 + col * 0.28);
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ==========================================================================
   2. VOLUMETRIC MAGNETOSPHERIC CORONA & POLAR CROWN SPIKES
   ========================================================================== */
export const magnetarCoronaVert = /* glsl */ `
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

export const magnetarCoronaFrag = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uFieldNorm;
uniform float uFlare;
uniform float uExposure;

varying vec3 vLocalPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

${SIMPLEX_3D}

void main() {
  vec3 n = normalize(vWorldNormal);
  vec3 v = normalize(vViewDir);
  // Back-side sphere shell for smooth volumetric falloff from star rim outward
  float ndotv = abs(dot(n, v));
  float rim = clamp(ndotv, 0.0, 1.0);
  float glow = rim * rim * rim;

  // Polar coronal flare bursts (spiky luminous plumes around magnetic poles)
  vec3 p = normalize(vLocalPos);
  float polar = smoothstep(0.55, 0.98, abs(p.y));
  float angle = atan(p.z, p.x);
  float rays = 0.5 + 0.5 * sin(angle * 11.0 + uTime * 0.8 + snoise(p * 4.5 + uTime * 0.35) * 2.5);
  float polarBurst = polar * (0.45 + 0.75 * rays * rays) * rim * rim;

  vec3 haloCol = mix(vec3(0.03, 0.22, 0.88), vec3(0.24, 0.78, 1.0), rim);
  vec3 burstCol = vec3(0.75, 0.96, 1.0) * polarBurst * (0.75 + 0.65 * uFieldNorm + 1.4 * uFlare);

  vec3 col = (haloCol * glow * (0.85 + 0.55 * uFieldNorm + 1.1 * uFlare) + burstCol) * uExposure;
  float alpha = clamp(glow * 0.9 + polarBurst * 0.7, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`;

/* ==========================================================================
   3. TWISTED 3D MAGNETIC FLUX-TUBE PLASMA LOOPS
   ========================================================================== */
export const fluxTubeVert = /* glsl */ `
attribute float aLoopPhase;
attribute float aLoopSpeed;
attribute float aLoopTier;

varying vec2 vUv;
varying float vLoopPhase;
varying float vLoopSpeed;
varying float vLoopTier;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vLoopPhase = aLoopPhase;
  vLoopSpeed = aLoopSpeed;
  vLoopTier = aLoopTier;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const fluxTubeFrag = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uFieldNorm;
uniform float uFlare;
uniform float uFlareLevel;
uniform float uExposure;

varying vec2 vUv;
varying float vLoopPhase;
varying float vLoopSpeed;
varying float vLoopTier;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  // vUv.x = 0..1 along field line from north pole to south pole
  // Radial softness across tube cross-section using view-normal dot
  float core = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
  float coreSharp = core * core;
  float corePin = coreSharp * coreSharp;

  // Footpoint intensity boost near both magnetic poles (bright anchor crowns!)
  float footN = exp(-vUv.x * 9.5);
  float footS = exp(-(1.0 - vUv.x) * 9.5);
  float footpoints = (footN + footS) * 1.65;

  // Relativistic e± pair-plasma streaming packets & sparkling reconnection knots
  float flow1 = fract(vUv.x * 2.0 - uTime * (0.14 + 0.12 * vLoopSpeed) + vLoopPhase);
  float d1 = (flow1 - 0.5) * 12.0;
  float knot1 = exp(-(d1 * d1));

  float flow2 = fract(vUv.x * 3.0 + uTime * (0.09 + 0.10 * vLoopSpeed) + vLoopPhase * 2.37);
  float d2 = (flow2 - 0.5) * 18.0;
  float knot2 = exp(-(d2 * d2));

  // Fine high-frequency plasma shimmer along the magnetic flux tube
  float shimmer = 0.72 + 0.28 * sin(vUv.x * 34.0 - uTime * 2.4 * vLoopSpeed + vLoopPhase * 6.2831);

  // Starquake flare reconnection wave racing out from the poles toward the apex
  float apexDist = abs(vUv.x - 0.5) * 2.0; // 1 at poles, 0 at apex
  float dw = (apexDist - (1.0 - uFlare)) * 5.0;
  float flareWave = uFlare * (0.9 + 1.8 * exp(-(dw * dw)));

  // Outer sweeping loops are slightly more delicate except at their bright plasma knots
  float tierBase = mix(0.62, 0.34, vLoopTier);
  float knots = (knot1 * 1.35 + knot2 * 0.95) * (0.55 + 0.65 * uFlareLevel);

  float intensity = (tierBase * shimmer + footpoints + knots + flareWave) * (0.45 + 0.75 * uFieldNorm);

  // Color ramp: deep electric cobalt outer sheath -> cyan tube -> blazing white-cyan knots & footpoints
  vec3 outerBlue = vec3(0.06, 0.36, 0.98);
  vec3 midCyan = vec3(0.28, 0.82, 1.0);
  vec3 hotWhite = vec3(0.92, 0.99, 1.0);

  vec3 col = mix(outerBlue, midCyan, coreSharp);
  col = mix(col, hotWhite, clamp(corePin * 0.75 + (knots + footpoints + flareWave) * 0.45, 0.0, 1.0));

  // Subtle violet-white hue shift during peak magnetic reconnection flares
  col += vec3(0.32, 0.22, 0.65) * flareWave * 0.45;

  float alpha = clamp(coreSharp * intensity * 0.82, 0.0, 1.0);
  gl_FragColor = vec4(col * intensity * coreSharp * uExposure * 1.25, alpha);
}
`;

/* ==========================================================================
   4. RELATIVISTIC POLAR PAIR-PLASMA BEAMS
   ========================================================================== */
export const polarBeamVert = /* glsl */ `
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

export const polarBeamFrag = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uFieldNorm;
uniform float uFlare;
uniform float uFlareLevel;
uniform float uExposure;

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  // vUv.y = 0 at polar cap, 1 at far tip
  float edge = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
  float radial = edge * edge;
  float along = smoothstep(0.0, 0.08, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.85);

  float pulse = 0.75 + 0.25 * sin(vUv.y * 18.0 - uTime * 4.5);
  float streak = 0.7 + 0.3 * sin(vUv.x * 25.1327 + uTime * 1.4);

  float strength = radial * along * pulse * streak * (0.28 + 0.48 * uFieldNorm + 0.95 * uFlare) * (0.5 + 0.45 * uFlareLevel);
  vec3 col = mix(vec3(0.12, 0.56, 1.0), vec3(0.84, 0.98, 1.0), radial * (1.0 - vUv.y * 0.6));
  gl_FragColor = vec4(col * strength * uExposure, clamp(strength, 0.0, 1.0));
}
`;

/* ==========================================================================
   5. DEEP SPECTRAL STARFIELD WITH DIFFRACTION SPIKES
   ========================================================================== */
export const starfieldVert = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
attribute float aTwinkle;

uniform float uTime;
uniform float uPixelRatio;

varying vec3 vColor;
varying float vBright;

void main() {
  vColor = aColor;
  float tw = 0.86 + 0.14 * sin(uTime * (0.8 + aTwinkle * 1.7) + aTwinkle * 43.0);
  vBright = tw * clamp(aSize / 4.0, 0.35, 1.8);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPixelRatio * (180.0 / max(20.0, -mvPos.z));
  gl_Position = projectionMatrix * mvPos;
}
`;

export const starfieldFrag = /* glsl */ `
precision highp float;

varying vec3 vColor;
varying float vBright;

void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r = length(uv);
  if (r > 1.0) discard;

  // Crisp Airy-like star core + soft halo
  float core = exp(-r * r * 18.0);
  float halo = exp(-r * 4.2) * 0.38;

  // Subtle 4-point Hubble/ESO diffraction spikes on brighter stars
  float spikeH = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 3.5);
  float spikeV = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 3.5);
  float spikes = (spikeH + spikeV) * smoothstep(0.75, 1.45, vBright) * 0.55;

  float lum = (core + halo + spikes) * vBright;
  vec3 col = mix(vColor, vec3(1.0), core * 0.72);
  gl_FragColor = vec4(col * lum, clamp(lum, 0.0, 1.0));
}
`;
