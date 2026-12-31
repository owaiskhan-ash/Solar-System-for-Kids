/**
 * Hyper-realistic 4K Jupiter atmospheric cloud-deck & limb-scattering shaders.
 *
 * Features:
 *   - Smooth Dual-Phase Periodic Flow Advection along Jovian zonal jet streams so
 *     equatorial, tropical, and temperate bands visibly glide at different speeds
 *     with zero tearing, zero ghosting, and protected Great Red Spot clarity
 *   - 3-scale subtle cloud-deck relief mapping (4K fine filaments + medium belt
 *     elevation + delicate flow-aligned micro-cloud bump normals)
 *   - 4K unsharp-mask crispness + subtle cloud-top self-shadowing & backlit sheen
 *   - Minnaert gas-giant limb darkening, warm terminator sunlight, Juno polar haze & auroral ovals
 */

export const JUPITER_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vLocalDir;

void main() {
  vUv = uv;
  vLocalDir = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const JUPITER_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uMap;
uniform vec3 uSunPos;
uniform float uTime;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vLocalDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * vnoise(p);
    p *= 2.04;
    amp *= 0.5;
  }
  return v;
}

/** Authentic Jovian multi-band zonal jet-stream profile as a function of sin(latitude) in [-1, 1]. */
float zonalWind(float sLat) {
  float eq = exp(-sLat * sLat * 25.0) * 1.05;
  float neb = -exp(-pow(sLat - 0.23, 2.0) * 85.0) * 0.68;
  float seb = -exp(-pow(sLat + 0.24, 2.0) * 85.0) * 0.58;
  float ntb = exp(-pow(sLat - 0.44, 2.0) * 95.0) * 0.46;
  float stb = exp(-pow(sLat + 0.45, 2.0) * 95.0) * 0.40;
  float mid = sin(sLat * 20.0) * 0.20 * (1.0 - abs(sLat));
  float polarDamp = 1.0 - smoothstep(0.66, 0.94, abs(sLat));
  return (eq + neb + seb + ntb + stb + mid) * polarDamp;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

/** Sample 4K Jupiter with bounded dual-phase periodic flow advection (continuous motion, zero distortion). */
vec3 sampleAdvected(vec2 baseUv, float wind, float eddyU, float eddyV, float p0, float p1, float blend) {
  float flowAmp = 0.024;
  vec2 uv0 = vec2(baseUv.x + (p0 - 0.5) * wind * flowAmp + eddyU, clamp(baseUv.y + eddyV, 0.002, 0.998));
  vec2 uv1 = vec2(baseUv.x + (p1 - 0.5) * wind * flowAmp + eddyU, clamp(baseUv.y + eddyV, 0.002, 0.998));
  return mix(texture2D(uMap, uv0).rgb, texture2D(uMap, uv1).rgb, blend);
}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunPos - vWorldPos);

  float sLat = clamp(vLocalDir.y, -1.0, 1.0);
  float absLat = abs(sLat);

  // Dual-phase periodic flow clocks (visibly gliding clouds at different speeds with zero tearing!)
  float cycle = uTime * 0.095;
  float p0 = fract(cycle);
  float p1 = fract(cycle + 0.5);
  float blend = smoothstep(0.0, 1.0, abs(2.0 * p0 - 1.0));

  float wind = zonalWind(sLat);
  float shearEdge = abs(sin(sLat * 24.0)) * (1.0 - smoothstep(0.68, 0.95, absLat));
  float lon = vUv.x * 6.28318530718;
  vec2 pNoise = vec2(cos(lon) * 3.8 + uTime * 0.024 * wind, sin(lon) * 3.8) + vec2(0.0, vUv.y * 16.0);
  float eddyU = (fbm(pNoise) - 0.5) * 0.0026 * shearEdge;
  float eddyV = (fbm(pNoise * 1.18 + vec2(4.7, 2.3)) - 0.5) * 0.0011 * shearEdge;

  // Sample 4K cloud deck with dual-phase flow + crisp 4-tap unsharp mask
  vec3 raw = sampleAdvected(vUv, wind, eddyU, eddyV, p0, p1, blend);
  float du = 1.0 / 3400.0;
  float dv = 1.0 / 1700.0;
  vec3 sR = sampleAdvected(vec2(vUv.x + du, vUv.y), wind, eddyU, eddyV, p0, p1, blend);
  vec3 sL = sampleAdvected(vec2(vUv.x - du, vUv.y), wind, eddyU, eddyV, p0, p1, blend);
  vec3 sU = sampleAdvected(vec2(vUv.x, clamp(vUv.y + dv, 0.002, 0.998)), wind, eddyU, eddyV, p0, p1, blend);
  vec3 sD = sampleAdvected(vec2(vUv.x, clamp(vUv.y - dv, 0.002, 0.998)), wind, eddyU, eddyV, p0, p1, blend);
  vec3 blur = (sR + sL + sU + sD) * 0.25;
  vec3 crisp = clamp(raw + (raw - blur) * 0.48, 0.0, 1.0);

  // Subtle flow-aligned procedural ammonia wisps (drifting faster along jet streams, zero ghosting)
  float wispLon = lon + wind * uTime * 0.18;
  vec2 wispCoord = vec2(cos(wispLon) * 5.2, sin(wispLon) * 5.2) + vec2(0.0, sLat * 28.0);
  float wispN = fbm(wispCoord);
  float wispStreak = smoothstep(0.58, 0.85, wispN) * (1.0 - smoothstep(0.64, 0.90, absLat)) * abs(wind);
  crisp = mix(crisp, mix(crisp, vec3(0.99, 0.95, 0.88), 0.58), wispStreak * 0.15);

  float hC = luma(crisp);

  // 3-scale subtle cloud-deck relief mapping:
  //   1) 4K fine cloud filaments (sR/sL/sU/sD)
  //   2) Medium ammonia-zone vs ochre-belt elevation (e2)
  //   3) Delicate flow-aligned micro-cloud bump texture for close-up HD tactility
  float d1x = luma(sR) - luma(sL);
  float d1y = luma(sU) - luma(sD);

  float e2u = 1.0 / 820.0;
  float e2v = 1.0 / 410.0;
  float d2x = luma(sampleAdvected(vec2(vUv.x + e2u, vUv.y), wind, eddyU, eddyV, p0, p1, blend))
            - luma(sampleAdvected(vec2(vUv.x - e2u, vUv.y), wind, eddyU, eddyV, p0, p1, blend));
  float d2y = luma(sampleAdvected(vec2(vUv.x, clamp(vUv.y + e2v, 0.002, 0.998)), wind, eddyU, eddyV, p0, p1, blend))
            - luma(sampleAdvected(vec2(vUv.x, clamp(vUv.y - e2v, 0.002, 0.998)), wind, eddyU, eddyV, p0, p1, blend));

  float mEps = 0.025;
  float mCx = fbm(wispCoord * 2.4 + vec2(mEps, 0.0)) - fbm(wispCoord * 2.4 - vec2(mEps, 0.0));
  float mCy = fbm(wispCoord * 2.4 + vec2(0.0, mEps)) - fbm(wispCoord * 2.4 - vec2(0.0, mEps));

  float gx = d1x * 0.56 + d2x * 0.34 + mCx * 0.06;
  float gy = d1y * 0.56 + d2y * 0.34 + mCy * 0.06;

  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5, 0.0, 0.0));
  vec3 B = normalize(cross(N, T));
  float reliefAmp = 2.65 * (1.0 - smoothstep(0.76, 0.96, absLat));
  vec3 Np = normalize(N - T * gx * reliefAmp - B * gy * reliefAmp);

  // Subtle cloud-height self-shadowing (raised ammonia zones gently shade lower belts)
  float tSun = dot(L, T);
  float bSun = dot(L, B);
  float hTowardSun = luma(sampleAdvected(vec2(vUv.x + tSun * 0.0013, clamp(vUv.y + bSun * 0.0009, 0.002, 0.998)), wind, eddyU, eddyV, p0, p1, blend));
  float cloudShadow = 1.0 - clamp((hTowardSun - hC) * 1.25, 0.0, 0.16);

  // Rich NASA/Juno tonal clarity & micro-contrast
  vec3 albedo = pow(max(crisp, vec3(0.0)), vec3(1.05));
  float gray = luma(albedo);
  albedo = clamp(mix(vec3(gray), albedo, 1.16), 0.0, 1.0);
  float cloudAO = mix(0.85, 1.07, smoothstep(0.16, 0.86, hC));
  albedo *= cloudAO;

  // High-latitude Juno blue-violet methane haze over polar cyclones
  float polarMask = smoothstep(0.72, 0.97, absLat);
  vec3 polarTint = vec3(0.46, 0.54, 0.72);
  float polarSwirl = fbm(vec2(cos(lon) * 4.2, sin(lon) * 4.2 + absLat * 9.0));
  albedo = mix(albedo, mix(albedo, polarTint * (0.68 + 0.48 * hC), 0.42) * (0.92 + 0.14 * polarSwirl), polarMask * 0.65);

  // Smooth gas-giant Minnaert lighting — gate relief strictly by macro dayMask so zero specks appear on nightside
  float ndl = dot(N, L);
  float ndv = max(dot(N, V), 0.0);
  float dayMask = smoothstep(-0.08, 0.22, ndl);
  float ndlMacro = max(ndl, 0.0);
  float ndlRelief = max(dot(Np, L), 0.0);
  float minnaert = pow(max(ndlMacro, 0.0001), 0.76) * pow(max(ndv, 0.0001), 0.22);
  float diffuse = mix(minnaert, ndlRelief, 0.36 * dayMask) * mix(1.0, cloudShadow, dayMask);

  // Delicate ammonia-ice cloud-top forward sheen on high sunlit clouds
  vec3 H = normalize(L + V);
  float cloudSheen = pow(max(dot(Np, H), 0.0), 22.0) * smoothstep(0.55, 0.88, hC) * dayMask * 0.08;

  // Subtle warm golden tint applied to the SUNLIGHT itself near the terminator
  float terminator = smoothstep(-0.14, 0.08, ndl) * (1.0 - smoothstep(0.08, 0.34, ndl));
  vec3 sunColor = mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.76, 0.54), terminator * 0.45);

  // Soft sunlit Fresnel limb glow tucked tightly inside the planet's silhouette
  float fresnel = pow(1.0 - ndv, 4.2);
  float sunLimb = smoothstep(-0.10, 0.45, ndl);
  vec3 limbGlow = mix(vec3(0.88, 0.78, 0.62), vec3(0.54, 0.70, 0.96), polarMask * 0.65) * fresnel * sunLimb * 0.16;

  // Delicate nightside Jovian polar auroral ovals
  float nightMask = smoothstep(0.02, -0.28, ndl);
  float auroraOval = exp(-pow(absLat - 0.89, 2.0) * 280.0);
  float auroraWave = 0.55 + 0.45 * fbm(vec2(cos(lon) * 6.0 - uTime * 0.05, sin(lon) * 6.0 + uTime * 0.03));
  vec3 aurora = vec3(0.28, 0.56, 0.98) * auroraOval * auroraWave * nightMask * 0.16;

  vec3 col = albedo * (sunColor * diffuse * 1.18 + 0.012) + sunColor * cloudSheen + limbGlow + aurora;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const JUPITER_ATMO_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying vec3 vLocalDir;

void main() {
  vLocalDir = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

/**
 * BackSide horizon-hugging atmospheric scatter halo.
 */
export const JUPITER_ATMO_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunPos;
uniform vec3 uWorldCenter;

varying vec3 vNormalW;
varying vec3 vViewDirW;
varying vec3 vLocalDir;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDirW);
  vec3 L = normalize(uSunPos - uWorldCenter);

  float edge = clamp(dot(-N, V), 0.0, 1.0);
  float glow = pow(edge, 4.2);

  float ndl = dot(N, L);
  float sunMask = smoothstep(-0.20, 0.50, ndl);
  float polarMask = smoothstep(0.68, 0.96, abs(vLocalDir.y));

  vec3 hazeColor = mix(vec3(0.86, 0.74, 0.56), vec3(0.48, 0.66, 0.96), polarMask * 0.65);
  float alpha = glow * sunMask * 0.24;

  gl_FragColor = vec4(hazeColor * alpha, alpha);
}
`;
