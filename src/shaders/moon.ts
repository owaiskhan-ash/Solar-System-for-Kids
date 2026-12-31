/**
 * MOON-ONLY hyper-real shader (agentic swarm: Shader Engineer)
 * -------------------------------------------------------------
 * Techniques (researched from NASA CGI Moon Kit community builds):
 * - Vertex displacement from base-albedo luminance (maria low/highlands high)
 *   + procedural LOLA-style detail height (true silhouette relief).
 * - Tangent-space detail normals + 4K base-map gradient normals (aligned to REAL
 *   visible maria/craters) + tiled micro normals for close-up grain.
 * - Hapke-inspired BRDF: opposition surge at zero phase + rough diffuse.
 * - Per-pixel roughness + cavity AO, soft terminator, faint blue earthshine.
 * - Debug layer modes + split-screen compare against the classic shader look.
 */

export const MOON_VERT = /* glsl */ `
uniform sampler2D map;
uniform sampler2D heightMap;
uniform float uRelief;
uniform float uDetail;
uniform float uBaseRelief;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vWorldPos;
varying float vHeight;
varying float vBaseLum;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vUv = uv;
  vec3 n = normalize(normal);
  vec3 t = vec3(n.z, 0.0, -n.x);
  if (dot(t, t) < 1e-6) t = vec3(1.0, 0.0, 0.0);
  t = normalize(t);

  float hDetail = texture2D(heightMap, uv).r;
  float baseLum = luma(texture2D(map, uv).rgb);
  float hBase = (baseLum - 0.45) * uBaseRelief;
  float hDet = (hDetail - 0.5) * uDetail;
  float h = hBase + hDet;
  vHeight = h;
  vBaseLum = baseLum;

  vec3 displaced = position + n * (h * uRelief);
  mat3 m3 = mat3(modelMatrix);
  vNormalW = normalize(m3 * n);
  vTangentW = normalize(m3 * t);
  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const MOON_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D map;
uniform sampler2D heightMap;
uniform sampler2D normalMap;
uniform sampler2D roughnessMap;
uniform sampler2D aoMap;

uniform vec3 sunPos;
uniform vec3 sunColor;
uniform vec3 tint;
uniform float ambient;
uniform float earthshine;
uniform float terminatorSoft;

uniform float uRelief;
uniform float uDetail;
uniform float uRoughness;
uniform float uNormalScale;
uniform float uOpposition;
uniform float uLayer; // 0 full, 1 albedo, 2 height, 3 normal, 4 roughness, 5 ao
uniform float uCompare; // 0 off, 1 split-screen vs classic look
uniform vec2 uResolution;
uniform float uMicroScale;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vWorldPos;
varying float vHeight;
varying float vBaseLum;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// Combined 0..1 height field (used by height layer view).
float height01(vec2 uv) {
  vec2 suv = vec2(fract(uv.x), clamp(uv.y, 0.0, 1.0));
  float hd = texture2D(heightMap, suv).r;
  float bl = luma(texture2D(map, suv).rgb);
  return clamp(hd * 0.72 + bl * 0.28, 0.0, 1.0);
}

void main() {
  vec3 Ng = normalize(vNormalW);
  vec3 L = normalize(sunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 T = normalize(vTangentW - Ng * dot(vTangentW, Ng));
  vec3 B = cross(Ng, T);

  // --- UVs ---
  vec2 uv = vec2(fract(vUv.x), clamp(vUv.y, 0.0, 1.0));
  vec2 microUv = vec2(fract(vUv.x * uMicroScale), fract(vUv.y * uMicroScale * 0.5 + 0.37));

  vec3 texel = texture2D(map, uv).rgb;
  float hDetail = texture2D(heightMap, uv).r;
  float hMicro = texture2D(heightMap, microUv).r;

  // --- 4K 1-texel neighborhood (4096x2048 equirectangular) for crisp crater edges & subtle relief ---
  float ex = 1.0 / 4096.0;
  float ey = 1.0 / 2048.0;
  vec3 tx1 = texture2D(map, vec2(fract(uv.x + ex), uv.y)).rgb;
  vec3 tx0 = texture2D(map, vec2(fract(uv.x - ex), uv.y)).rgb;
  vec3 ty1 = texture2D(map, vec2(uv.x, clamp(uv.y + ey, 0.0, 1.0))).rgb;
  vec3 ty0 = texture2D(map, vec2(uv.x, clamp(uv.y - ey, 0.0, 1.0))).rgb;

  // Subtle 4K unsharp contrast on real NASA craters (no artificial procedural noise)
  vec3 blur4 = 0.25 * (tx1 + tx0 + ty1 + ty0);
  vec3 crispTexel = clamp(texel + (texel - blur4) * 0.28, 0.0, 1.0);

  // --- albedo with optional micro grain ---
  vec3 albedo = crispTexel * tint;
  albedo *= 1.0 + (hDetail - 0.5) * 0.10 * uDetail + (hMicro - 0.5) * 0.09 * uDetail;

  // --- normals: authentic 4K crater-rim relief always active + optional procedural detail ---
  vec3 dn = texture2D(normalMap, uv).xyz * 2.0 - 1.0;
  vec3 mn = texture2D(normalMap, microUv).xyz * 2.0 - 1.0;
  vec2 baseGrad = vec2(luma(tx1) - luma(tx0), luma(ty1) - luma(ty0)) * 22.0;
  vec2 nxy = dn.xy * (uNormalScale * uDetail)
    + mn.xy * (0.28 * uDetail)
    + baseGrad * (0.24 + 0.45 * uDetail);
  vec3 N = normalize(T * nxy.x + B * nxy.y + Ng * max(dn.z, 0.35));

  float rough = clamp(texture2D(roughnessMap, uv).r * uRoughness + (hMicro - 0.5) * 0.08, 0.05, 1.0);
  float ao = mix(1.0, texture2D(aoMap, uv).r, 0.9);

  // --- Hapke-inspired lighting ---
  float NdotL = dot(N, L);
  float NdotLg = dot(Ng, L);
  float term = max(terminatorSoft, 0.015);
  float dayMask = smoothstep(-term, term, NdotLg);
  float diff = max(NdotL, 0.0);
  float oren = 1.0 - 0.32 * rough * rough;
  float cosPhase = clamp(dot(L, V), -1.0, 1.0);
  float phase = acos(cosPhase);
  float surge = 1.0 + uOpposition * exp(-phase * phase / (2.0 * 0.12 * 0.12));
  vec3 col = albedo * (sunColor * diff * oren * surge * dayMask + ambient);

  vec3 Hv = normalize(L + V);
  float specPow = mix(14.0, 64.0, 1.0 - rough);
  float spec = pow(max(dot(N, Hv), 0.0), specPow) * (1.0 - rough) * 0.22 * dayMask;
  col += sunColor * spec;

  float night = 1.0 - smoothstep(-0.25, 0.05, NdotLg);
  col += albedo * vec3(0.36, 0.5, 0.8) * earthshine * night;
  col *= mix(1.0, ao, 0.92);

  // --- debug layer views ---
  if (uLayer > 0.5 && uLayer < 1.5) {
    gl_FragColor = vec4(crispTexel * tint, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 1.5 && uLayer < 2.5) {
    float h = height01(uv);
    gl_FragColor = vec4(vec3(h), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 2.5 && uLayer < 3.5) {
    gl_FragColor = vec4(N * 0.5 + 0.5, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 3.5 && uLayer < 4.5) {
    gl_FragColor = vec4(vec3(rough), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 4.5) {
    gl_FragColor = vec4(vec3(texture2D(aoMap, uv).r), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // --- split-screen compare vs classic flat look ---
  if (uCompare > 0.5) {
    float mid = uResolution.x * 0.5;
    if (abs(gl_FragCoord.x - mid) < 1.5) {
      gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    if (gl_FragCoord.x < mid) {
      float flatLight = max(NdotLg, 0.0) * smoothstep(-0.03, 0.12, NdotLg);
      vec3 flatCol = texel * tint * (sunColor * flatLight + ambient);
      gl_FragColor = vec4(flatCol, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
  }

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
