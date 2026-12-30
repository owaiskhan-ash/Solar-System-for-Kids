/**
 * Hyper-realistic Jupiter atmospheric cloud-deck & limb-scattering shaders.
 *
 * Uses unwrapped continuous UVs with hardware RepeatWrapping so mipmap derivatives
 * (dFdx/dFdy) stay smooth across the entire sphere — zero mipmap seam.
 *
 * Soft, physically believable gas-giant look:
 *   - Gentle 2-scale cloud-deck relief normals gated by macro solar illumination
 *     (never leaks glowing white speckles onto the nightside)
 *   - Soft Minnaert limb darkening & warm amber sunlight tint near the terminator
 *     (multiplied into albedo, never added as a flat brown stripe)
 *   - Subtle height-based cloud AO & high-latitude Juno blue-violet methane haze
 *   - Delicate BackSide horizon-hugging atmospheric halo (no detached ring line)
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

/** Smooth Jovian zonal jet-stream profile as a function of sin(latitude) in [-1, 1]. */
float zonalWind(float sLat) {
  float eq = exp(-sLat * sLat * 28.0) * 1.0;
  float neb = -exp(-pow(sLat - 0.24, 2.0) * 90.0) * 0.55;
  float seb = -exp(-pow(sLat + 0.25, 2.0) * 90.0) * 0.45;
  float mid = sin(sLat * 18.0) * 0.16 * (1.0 - abs(sLat));
  float polarDamp = 1.0 - smoothstep(0.62, 0.92, abs(sLat));
  return (eq + neb + seb + mid) * polarDamp;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunPos - vWorldPos);

  float sLat = clamp(vLocalDir.y, -1.0, 1.0);
  float absLat = abs(sLat);

  // Seamless differential zonal drift (NO fract() — keeps GPU mip derivatives smooth!)
  float wind = zonalWind(sLat);
  float shearEdge = abs(sin(sLat * 24.0)) * (1.0 - smoothstep(0.68, 0.95, absLat));
  float lon = vUv.x * 6.28318530718;
  vec2 pNoise = vec2(cos(lon) * 3.2 + uTime * 0.004 * wind, sin(lon) * 3.2) + vec2(0.0, vUv.y * 14.0);
  float eddyU = (fbm(pNoise) - 0.5) * 0.0020 * shearEdge;
  float eddyV = (fbm(pNoise * 1.15 + vec2(4.7, 2.3)) - 0.5) * 0.0010 * shearEdge;

  vec2 uvBase = vec2(vUv.x + wind * uTime * 0.00065 + eddyU, clamp(vUv.y + eddyV, 0.002, 0.998));

  // Sample 4K cloud deck
  vec3 raw = texture2D(uMap, uvBase).rgb;
  float hC = luma(raw);

  // Soft 2-scale cloud relief normals (velvety gas-giant tops, NOT rocky crust)
  float e1u = 1.0 / 1600.0;
  float e1v = 1.0 / 800.0;
  float d1x = luma(texture2D(uMap, vec2(uvBase.x + e1u, uvBase.y)).rgb) - luma(texture2D(uMap, vec2(uvBase.x - e1u, uvBase.y)).rgb);
  float d1y = luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y + e1v, 0.002, 0.998))).rgb) - luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y - e1v, 0.002, 0.998))).rgb);

  float e2u = 1.0 / 480.0;
  float e2v = 1.0 / 240.0;
  float d2x = luma(texture2D(uMap, vec2(uvBase.x + e2u, uvBase.y)).rgb) - luma(texture2D(uMap, vec2(uvBase.x - e2u, uvBase.y)).rgb);
  float d2y = luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y + e2v, 0.002, 0.998))).rgb) - luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y - e2v, 0.002, 0.998))).rgb);

  float gx = d1x * 0.55 + d2x * 0.45;
  float gy = d1y * 0.55 + d2y * 0.45;

  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5, 0.0, 0.0));
  vec3 B = normalize(cross(N, T));
  float reliefAmp = 1.9 * (1.0 - smoothstep(0.75, 0.96, absLat));
  vec3 Np = normalize(N - T * gx * reliefAmp - B * gy * reliefAmp);

  // Subtle cloud-height self-shadowing (gentle, keeps belts soft)
  float tSun = dot(L, T);
  float bSun = dot(L, B);
  vec2 uvSun = vec2(uvBase.x + tSun * 0.0014, clamp(uvBase.y + bSun * 0.0009, 0.002, 0.998));
  float hTowardSun = luma(texture2D(uMap, uvSun).rgb);
  float cloudShadow = 1.0 - clamp((hTowardSun - hC) * 0.9, 0.0, 0.10);

  // Natural NASA/Cassini tonal depth without crushing belts to black
  vec3 albedo = pow(max(raw, vec3(0.0)), vec3(1.06));
  float gray = luma(albedo);
  albedo = clamp(mix(vec3(gray), albedo, 1.12), 0.0, 1.0);
  // Subtle height-based AO so raised ammonia zones gently pop over belts
  float cloudAO = mix(0.88, 1.05, smoothstep(0.18, 0.85, hC));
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
  // Blend relief subtly on the lit side only
  float diffuse = mix(minnaert, ndlRelief, 0.28 * dayMask) * mix(1.0, cloudShadow, dayMask);

  // Subtle warm golden tint applied to the SUNLIGHT itself near the terminator (never a flat brown stripe)
  float terminator = smoothstep(-0.14, 0.08, ndl) * (1.0 - smoothstep(0.08, 0.34, ndl));
  vec3 sunColor = mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.76, 0.54), terminator * 0.45);

  // Very soft sunlit Fresnel limb glow tucked tightly inside the planet's silhouette
  float fresnel = pow(1.0 - ndv, 4.2);
  float sunLimb = smoothstep(-0.10, 0.45, ndl);
  vec3 limbGlow = mix(vec3(0.88, 0.78, 0.62), vec3(0.54, 0.70, 0.96), polarMask * 0.65) * fresnel * sunLimb * 0.16;

  // Delicate nightside Jovian polar auroral ovals
  float nightMask = smoothstep(0.02, -0.28, ndl);
  float auroraOval = exp(-pow(absLat - 0.89, 2.0) * 280.0);
  float auroraWave = 0.55 + 0.45 * fbm(vec2(cos(lon) * 6.0 - uTime * 0.05, sin(lon) * 6.0 + uTime * 0.03));
  vec3 aurora = vec3(0.28, 0.56, 0.98) * auroraOval * auroraWave * nightMask * 0.16;

  vec3 col = albedo * (sunColor * diffuse * 1.18 + 0.012) + limbGlow + aurora;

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
 * Peaks softly right against the planet's limb and falls smoothly to zero in space,
 * eliminating the detached hairline ring artifact from FrontSide Fresnel.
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

  // On BackSide, dot(-N, V) is 0 at the outer boundary and grows toward the planet edge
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
