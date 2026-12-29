export const PLANET_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec3 n = normalize(normal);
  // analytic tangent for a UV sphere (direction of increasing longitude)
  vec3 t = vec3(n.z, 0.0, -n.x);
  if (dot(t, t) < 1e-6) t = vec3(1.0, 0.0, 0.0);
  mat3 m3 = mat3(modelMatrix);
  vNormalW = normalize(m3 * n);
  vTangentW = normalize(m3 * normalize(t));
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const PLANET_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D map;
uniform sampler2D nightMap;
uniform sampler2D specMap;
uniform sampler2D normalMap;
uniform sampler2D cloudMap;
uniform sampler2D ringMap;

uniform float hasNight;
uniform float hasSpec;
uniform float hasNormal;
uniform float hasCloudShadow;
uniform float hasRing;
uniform float isCloudLayer;
uniform float cloudAlphaMode;
uniform float cloudOpacity;
uniform float cloudShift;
uniform float normalScale;
uniform float nightIntensity;
uniform float ambient;
uniform float atmRim;
uniform vec3 atmColor;
uniform vec3 tint;
uniform vec3 sunPos;
uniform vec3 sunColor;
uniform vec2 ringRadii;
uniform mat4 ringMatrixInv;
uniform float time;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vWorldPos;

void main() {
  vec3 Ng = normalize(vNormalW);
  vec3 L = normalize(sunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 T = normalize(vTangentW - Ng * dot(vTangentW, Ng));
  vec3 B = cross(Ng, T);

  vec3 N = Ng;
  if (hasNormal > 0.5) {
    vec3 nm = texture2D(normalMap, vUv).xyz * 2.0 - 1.0;
    nm.xy *= normalScale;
    N = normalize(T * nm.x + B * nm.y + Ng * nm.z);
  }

  float NdotLg = dot(Ng, L);
  float NdotL = dot(N, L);
  float dayMask = smoothstep(-0.12, 0.2, NdotLg);
  float light = max(NdotL, 0.0) * smoothstep(-0.03, 0.12, NdotLg);

  vec4 texel = texture2D(map, vUv);

  /* ---------------- Cloud layer ---------------- */
  if (isCloudLayer > 0.5) {
    float lum = dot(texel.rgb, vec3(0.299, 0.587, 0.114));
    float alpha = cloudAlphaMode > 0.5 ? smoothstep(0.08, 0.75, lum) * cloudOpacity : cloudOpacity;
    vec3 base = cloudAlphaMode > 0.5 ? vec3(1.0) : texel.rgb;
    base *= tint;
    float wrap = max((NdotLg + 0.15) / 1.15, 0.0);
    vec3 col = base * (sunColor * wrap + ambient * 2.0);
    // warm scattering through clouds at the terminator
    float tw = exp(-pow(NdotLg / 0.18, 2.0));
    col += base * vec3(1.0, 0.55, 0.3) * tw * 0.22;
    // slight translucency at the limb
    float limb = pow(1.0 - max(dot(Ng, V), 0.0), 2.0);
    alpha *= 1.0 - limb * 0.25;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  /* ---------------- Surface ---------------- */
  vec3 albedo = texel.rgb * tint;
  vec3 color = albedo * (sunColor * light + ambient);

  // Ocean specular (sun glint) + fresnel
  if (hasSpec > 0.5) {
    float water = texture2D(specMap, vUv).r;
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 140.0);
    float fres = pow(1.0 - max(dot(Ng, V), 0.0), 4.0);
    spec *= water * (0.7 + 2.5 * fres) * smoothstep(-0.02, 0.12, NdotLg);
    color += sunColor * spec * 1.6;
    // deep-water tint + sky reflection
    color += water * atmColor * fres * 0.12 * dayMask;
  }

  // Cloud shadows cast on the ground
  if (hasCloudShadow > 0.5) {
    vec2 off = vec2(dot(L, T), dot(L, B)) * 0.0035;
    vec2 cuv = vUv + vec2(cloudShift, 0.0) + off;
    float c = dot(texture2D(cloudMap, cuv).rgb, vec3(0.333));
    color *= 1.0 - smoothstep(0.12, 0.8, c) * 0.55 * dayMask;
  }

  // City lights on the night side
  if (hasNight > 0.5) {
    vec3 night = texture2D(nightMap, vUv).rgb;
    float nightMix = 1.0 - smoothstep(-0.22, 0.06, NdotLg);
    night = pow(night, vec3(1.15)) * nightIntensity;
    // clouds dim the lights
    if (hasCloudShadow > 0.5) {
      float c = dot(texture2D(cloudMap, vUv + vec2(cloudShift, 0.0)).rgb, vec3(0.333));
      night *= 1.0 - smoothstep(0.1, 0.8, c) * 0.7;
    }
    color += night * nightMix;
  }

  // Analytic ring shadow on the planet surface
  if (hasRing > 0.5) {
    vec3 pL = (ringMatrixInv * vec4(vWorldPos, 1.0)).xyz;
    vec3 lL = normalize(mat3(ringMatrixInv) * L);
    if (abs(lL.y) > 1e-4) {
      float t = -pL.y / lL.y;
      if (t > 0.0) {
        vec2 hit = pL.xz + lL.xz * t;
        float r = length(hit);
        if (r > ringRadii.x && r < ringRadii.y) {
          float u = (r - ringRadii.x) / (ringRadii.y - ringRadii.x);
          float dens = texture2D(ringMap, vec2(u, 0.5)).a;
          color *= 1.0 - dens * 0.9 * dayMask;
        }
      }
    }
  }

  // Atmospheric fresnel haze on the surface
  float rim = pow(1.0 - max(dot(Ng, V), 0.0), 3.5);
  float rimLight = 0.1 + 0.9 * smoothstep(-0.3, 0.45, NdotLg);
  color += atmColor * rim * atmRim * rimLight;
  color = mix(color, color * (1.0 - atmRim * 0.15) + atmColor * atmRim * 0.12 * light, rim * 0.5);

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
