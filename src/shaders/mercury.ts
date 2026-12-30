/**
 * Hyper-realistic Mercury airless silicate crust shader.
 *
 * Uses unwrapped continuous UVs (hardware RepeatWrapping) so mipmap derivatives
 * remain seamless. Relief normals use screen-space fwidth() damping and clamped
 * gradients so 4K crater micro-detail stays rock-steady (zero temporal flickering
 * or shimmering) and bright ejecta rays never turn into fake spiky ridges.
 */

export const MERCURY_VERT = /* glsl */ `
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

export const MERCURY_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uMap;
uniform vec3 uSunPos;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vLocalDir;

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunPos - vWorldPos);

  float absLat = abs(clamp(vLocalDir.y, -1.0, 1.0));
  vec2 uvBase = vec2(vUv.x, clamp(vUv.y, 0.002, 0.998));

  vec3 raw = texture2D(uMap, uvBase).rgb;
  float hC = luma(raw);

  // Screen-space UV footprint used to fade high-frequency bump before it can shimmer/flicker
  float uvRate = max(fwidth(vUv.x), fwidth(vUv.y));
  float fineFade = 1.0 - smoothstep(0.0005, 0.0032, uvRate);
  float mesoFade = 1.0 - smoothstep(0.0018, 0.0090, uvRate);

  // 3-scale central-difference relief normals (wider spacing avoids 1-px noise & flickering)
  float e1u = 1.0 / 1024.0;
  float e1v = 1.0 / 512.0;
  float d1x = luma(texture2D(uMap, vec2(uvBase.x + e1u, uvBase.y)).rgb) - luma(texture2D(uMap, vec2(uvBase.x - e1u, uvBase.y)).rgb);
  float d1y = luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y + e1v, 0.002, 0.998))).rgb) - luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y - e1v, 0.002, 0.998))).rgb);

  float e2u = 1.0 / 400.0;
  float e2v = 1.0 / 200.0;
  float d2x = luma(texture2D(uMap, vec2(uvBase.x + e2u, uvBase.y)).rgb) - luma(texture2D(uMap, vec2(uvBase.x - e2u, uvBase.y)).rgb);
  float d2y = luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y + e2v, 0.002, 0.998))).rgb) - luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y - e2v, 0.002, 0.998))).rgb);

  float e3u = 1.0 / 160.0;
  float e3v = 1.0 / 80.0;
  float d3x = luma(texture2D(uMap, vec2(uvBase.x + e3u, uvBase.y)).rgb) - luma(texture2D(uMap, vec2(uvBase.x - e3u, uvBase.y)).rgb);
  float d3y = luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y + e3v, 0.002, 0.998))).rgb) - luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y - e3v, 0.002, 0.998))).rgb);

  float gx = d1x * 0.24 * fineFade + d2x * 0.42 * mesoFade + d3x * 0.34;
  float gy = d1y * 0.24 * fineFade + d2y * 0.42 * mesoFade + d3y * 0.34;

  // Clamp bright ejecta ray gradients so flat bright streaks don't cast jagged fake shadows
  gx = clamp(gx, -0.32, 0.32);
  gy = clamp(gy, -0.32, 0.32);

  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5, 0.0, 0.0));
  vec3 B = normalize(cross(N, T));
  float reliefAmp = 1.75 * (1.0 - smoothstep(0.76, 0.97, absLat));
  vec3 Np = normalize(N - T * gx * reliefAmp - B * gy * reliefAmp);

  // Subtle sun-direction crater self-shadowing (soft enough to avoid dark wedges on bright rays)
  float tSun = dot(L, T);
  float bSun = dot(L, B);
  vec2 uvSun = vec2(uvBase.x + tSun * 0.0014, clamp(uvBase.y + bSun * 0.0009, 0.002, 0.998));
  float hTowardSun = luma(texture2D(uMap, uvSun).rgb);
  float craterShadow = 1.0 - clamp((hTowardSun - hC) * 0.72, 0.0, 0.10) * mesoFade;

  // MESSENGER-style silicate regolith tone: subtle warm taupe plains vs. cool charcoal lows
  vec3 albedo = pow(max(raw, vec3(0.0)), vec3(1.04));
  float gray = luma(albedo);
  albedo = clamp(mix(vec3(gray), albedo, 1.05), 0.0, 1.0);
  vec3 mineralTint = mix(vec3(0.96, 0.96, 0.99), vec3(1.04, 0.99, 0.92), smoothstep(0.28, 0.72, hC));
  albedo *= mineralTint;
  // Subtle height-based AO for natural crater depth
  float craterAO = mix(0.88, 1.06, smoothstep(0.18, 0.84, hC));
  albedo *= craterAO;

  // Airless Lommel-Seeliger + Lambertian crater normal lighting
  float ndl = dot(N, L);
  float dayMask = smoothstep(-0.02, 0.14, ndl);
  float mu0 = max(dot(Np, L), 0.0);
  float mu = max(dot(Np, V), 0.0001);

  float lommelSeeliger = mu0 / max(mu0 + mu, 0.001) * 1.85;
  float diffuse = mix(mu0, lommelSeeliger, 0.45) * dayMask * mix(1.0, craterShadow, dayMask);

  // Subtle rocky opposition surge (back-scatter brightening when Sun is behind camera)
  float cosPhase = max(dot(V, L), 0.0);
  float opposition = 1.0 + pow(cosPhase, 12.0) * 0.20;

  vec3 col = albedo * (diffuse * opposition * 1.18 + 0.008);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
