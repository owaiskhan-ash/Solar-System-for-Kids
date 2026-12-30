/**
 * Hyper-realistic Venus sulfuric-acid cloud deck, volcanic nightside thermal hint,
 * and thick golden CO₂ BackSide atmospheric halo shaders.
 *
 * Uses unwrapped continuous UVs (hardware RepeatWrapping) so mipmap derivatives
 * stay completely seamless across the globe.
 */

export const VENUS_VERT = /* glsl */ `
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

export const VENUS_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uCloudMap;
uniform sampler2D uSurfaceMap;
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
    p *= 2.03;
    amp *= 0.5;
  }
  return v;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

/** Venus super-rotation (~4-day westward flow) with slight equatorial-chevron lag at poles. */
float venusWind(float sLat) {
  float base = 1.0 - 0.35 * pow(abs(sLat), 1.6);
  float chevron = 0.12 * cos(sLat * 3.14159);
  return base + chevron;
}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunPos - vWorldPos);

  float sLat = clamp(vLocalDir.y, -1.0, 1.0);
  float absLat = abs(sLat);
  float lon = vUv.x * 6.28318530718;

  // Seamless super-rotation (retrograde westward drift; NO fract()!)
  float wind = venusWind(sLat);
  vec2 pNoise = vec2(cos(lon) * 2.6 - uTime * 0.014 * wind, sin(lon) * 2.6) + vec2(0.0, vUv.y * 8.0);
  float swirlU = (fbm(pNoise) - 0.5) * 0.0042 * (1.0 - smoothstep(0.68, 0.96, absLat));
  float swirlV = (fbm(pNoise * 1.2 + vec2(3.1, 6.4)) - 0.5) * 0.0020 * (1.0 - smoothstep(0.68, 0.96, absLat));

  vec2 uvCloud = vec2(vUv.x - wind * uTime * 0.0034 + swirlU, clamp(vUv.y + swirlV, 0.002, 0.998));

  // Blend two subtle offset layers to simulate deep stacked sulfuric-acid clouds
  vec3 cUpper = texture2D(uCloudMap, uvCloud).rgb;
  vec2 uvDeep = vec2(vUv.x - wind * uTime * 0.0022 + swirlU * 0.6, clamp(vUv.y - swirlV * 0.4, 0.002, 0.998));
  vec3 cDeep = texture2D(uCloudMap, uvDeep).rgb;
  vec3 raw = mix(cUpper, cDeep, 0.28);
  float hC = luma(raw);

  // Very soft 2-scale cloud relief normals (thick dreamy shroud, zero crustiness)
  float e1u = 1.0 / 1200.0;
  float e1v = 1.0 / 600.0;
  float d1x = luma(texture2D(uCloudMap, vec2(uvCloud.x + e1u, uvCloud.y)).rgb) - luma(texture2D(uCloudMap, vec2(uvCloud.x - e1u, uvCloud.y)).rgb);
  float d1y = luma(texture2D(uCloudMap, vec2(uvCloud.x, clamp(uvCloud.y + e1v, 0.002, 0.998))).rgb) - luma(texture2D(uCloudMap, vec2(uvCloud.x, clamp(uvCloud.y - e1v, 0.002, 0.998))).rgb);

  float e2u = 1.0 / 400.0;
  float e2v = 1.0 / 200.0;
  float d2x = luma(texture2D(uCloudMap, vec2(uvCloud.x + e2u, uvCloud.y)).rgb) - luma(texture2D(uCloudMap, vec2(uvCloud.x - e2u, uvCloud.y)).rgb);
  float d2y = luma(texture2D(uCloudMap, vec2(uvCloud.x, clamp(uvCloud.y + e2v, 0.002, 0.998))).rgb) - luma(texture2D(uCloudMap, vec2(uvCloud.x, clamp(uvCloud.y - e2v, 0.002, 0.998))).rgb);

  float gx = d1x * 0.55 + d2x * 0.45;
  float gy = d1y * 0.55 + d2y * 0.45;

  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5, 0.0, 0.0));
  vec3 B = normalize(cross(N, T));
  float reliefAmp = 1.05 * (1.0 - smoothstep(0.75, 0.96, absLat));
  vec3 Np = normalize(N - T * gx * reliefAmp - B * gy * reliefAmp);

  // Subtle creamy sulfur-gold Mariner/Akatsuki color grading
  vec3 albedo = pow(max(raw, vec3(0.0)), vec3(1.03));
  float gray = luma(albedo);
  albedo = clamp(mix(vec3(gray), albedo, 1.12), 0.0, 1.0);
  albedo *= vec3(1.02, 0.97, 0.87);
  // Subtle polar hood brightening (real Venusian bright cold polar collars)
  float polarHood = smoothstep(0.68, 0.96, absLat);
  albedo = mix(albedo, vec3(0.95, 0.91, 0.80), polarHood * 0.28);

  // High-albedo dense cloud scattering (soft wrapping terminator)
  float ndl = dot(N, L);
  float ndv = max(dot(N, V), 0.0);
  float dayMask = smoothstep(-0.14, 0.26, ndl);
  float ndlWrap = clamp((ndl + 0.12) / 1.12, 0.0, 1.0);
  float ndlRelief = max(dot(Np, L), 0.0);
  float minnaert = pow(max(ndlWrap, 0.0001), 0.62) * pow(max(ndv, 0.0001), 0.18);
  float diffuse = mix(minnaert, ndlRelief, 0.18 * dayMask);

  // Warm golden-amber Mie sunlight shift across the thick terminator (multiplied, never flat stripe)
  float terminator = smoothstep(-0.18, 0.08, ndl) * (1.0 - smoothstep(0.08, 0.36, ndl));
  vec3 sunColor = mix(vec3(1.0, 0.98, 0.93), vec3(1.0, 0.72, 0.42), terminator * 0.48);

  // Soft sunlit atmospheric Fresnel scatter inside silhouette
  float fresnel = pow(1.0 - ndv, 3.6);
  float sunLimb = smoothstep(-0.22, 0.45, ndl);
  vec3 limbGlow = vec3(1.0, 0.88, 0.64) * fresnel * sunLimb * 0.26;

  // Very subtle nightside volcanic infrared thermal shimmer peeking through deep troughs
  float nightMask = smoothstep(0.04, -0.35, ndl);
  float surfH = luma(texture2D(uSurfaceMap, vec2(vUv.x, clamp(vUv.y, 0.002, 0.998))).rgb);
  float thinCloud = 1.0 - smoothstep(0.35, 0.82, hC);
  vec3 thermal = vec3(0.45, 0.14, 0.03) * pow(max(1.0 - surfH, 0.0), 2.2) * thinCloud * nightMask * 0.14;

  vec3 col = albedo * (sunColor * diffuse * 1.22 + 0.012) + limbGlow + thermal;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const VENUS_ATMO_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vViewDirW;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

/** Thick golden BackSide horizon-hugging halo for Venus's 92-bar CO₂ atmosphere. */
export const VENUS_ATMO_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunPos;
uniform vec3 uWorldCenter;

varying vec3 vNormalW;
varying vec3 vViewDirW;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDirW);
  vec3 L = normalize(uSunPos - uWorldCenter);

  float edge = clamp(dot(-N, V), 0.0, 1.0);
  float glow = pow(edge, 3.8);

  float ndl = dot(N, L);
  float sunMask = smoothstep(-0.30, 0.45, ndl);
  float sunset = smoothstep(-0.28, 0.08, ndl) * (1.0 - smoothstep(0.08, 0.35, ndl));

  vec3 hazeColor = mix(vec3(0.98, 0.86, 0.58), vec3(1.0, 0.62, 0.30), sunset * 0.45);
  float alpha = glow * (sunMask * 0.34 + sunset * 0.10);

  gl_FragColor = vec4(hazeColor * alpha, alpha);
}
`;
