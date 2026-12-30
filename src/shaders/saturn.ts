/**
 * Hyper-realistic Saturn oblate cloud-deck, ring-shadow, polar-hexagon,
 * BackSide atmosphere halo, and high-detail icy ring shaders.
 *
 * Uses unwrapped continuous UVs (hardware RepeatWrapping) so mipmap derivatives
 * remain seamless across the wrap boundary.
 */

export const SATURN_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vLocalDir;

void main() {
  vUv = uv;
  vLocalPos = position;
  vLocalDir = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const SATURN_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uMap;
uniform sampler2D uRingMap;
uniform vec3 uSunPos;
uniform vec3 uSunLocal; // sun position in Saturn's tilted non-oblate equatorial frame (units of R_eq)
uniform float uTime;
uniform float uOblateness;
uniform float uRingInner;
uniform float uRingOuter;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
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

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

/** Saturn zonal jet profile: broad, blazing equatorial jet tapering gently toward poles. */
float zonalWind(float sLat) {
  float eq = exp(-sLat * sLat * 14.0) * 1.0;
  float mid = sin(sLat * 14.0) * 0.12 * (1.0 - abs(sLat));
  float polarDamp = 1.0 - smoothstep(0.68, 0.94, abs(sLat));
  return (eq + mid) * polarDamp;
}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunPos - vWorldPos);

  float sLat = clamp(vLocalDir.y, -1.0, 1.0);
  float absLat = abs(sLat);
  float lon = vUv.x * 6.28318530718;

  // Seamless differential zonal flow (NO fract() on vUv.x)
  float wind = zonalWind(sLat);
  float shear = abs(sin(sLat * 18.0)) * (1.0 - smoothstep(0.65, 0.92, absLat));
  vec2 pNoise = vec2(cos(lon) * 2.8 + uTime * 0.003 * wind, sin(lon) * 2.8) + vec2(0.0, vUv.y * 10.0);
  float eddyU = (fbm(pNoise) - 0.5) * 0.0012 * shear;
  vec2 uvBase = vec2(vUv.x + wind * uTime * 0.00048 + eddyU, clamp(vUv.y, 0.002, 0.998));

  vec3 raw = texture2D(uMap, uvBase).rgb;
  float hC = luma(raw);

  // Subtle 2-scale velvety ammonia haze relief normals (Saturn is smoother than Jupiter)
  float e1u = 1.0 / 1600.0;
  float e1v = 1.0 / 800.0;
  float d1x = luma(texture2D(uMap, vec2(uvBase.x + e1u, uvBase.y)).rgb) - luma(texture2D(uMap, vec2(uvBase.x - e1u, uvBase.y)).rgb);
  float d1y = luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y + e1v, 0.002, 0.998))).rgb) - luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y - e1v, 0.002, 0.998))).rgb);

  float e2u = 1.0 / 500.0;
  float e2v = 1.0 / 250.0;
  float d2x = luma(texture2D(uMap, vec2(uvBase.x + e2u, uvBase.y)).rgb) - luma(texture2D(uMap, vec2(uvBase.x - e2u, uvBase.y)).rgb);
  float d2y = luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y + e2v, 0.002, 0.998))).rgb) - luma(texture2D(uMap, vec2(uvBase.x, clamp(uvBase.y - e2v, 0.002, 0.998))).rgb);

  float gx = d1x * 0.55 + d2x * 0.45;
  float gy = d1y * 0.55 + d2y * 0.45;

  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5, 0.0, 0.0));
  vec3 B = normalize(cross(N, T));
  float reliefAmp = 1.15 * (1.0 - smoothstep(0.75, 0.96, absLat));
  vec3 Np = normalize(N - T * gx * reliefAmp - B * gy * reliefAmp);

  // Subtle Cassini golden-cream palette
  vec3 albedo = pow(max(raw, vec3(0.0)), vec3(1.04));
  float gray = luma(albedo);
  albedo = clamp(mix(vec3(gray), albedo, 1.08), 0.0, 1.0);
  albedo *= mix(0.92, 1.04, smoothstep(0.20, 0.85, hC));

  // North polar hexagon standing jet wave + subtle teal-slate polar vortex
  float nPole = smoothstep(0.78, 0.98, sLat);
  float sPole = smoothstep(0.80, 0.98, -sLat);
  float polarMask = max(nPole, sPole);
  float hexWave = cos(6.0 * (lon - uTime * 0.008));
  float hexBand = exp(-pow((sLat - 0.935) + hexWave * 0.011, 2.0) * 1400.0) * nPole;
  vec3 polarTint = mix(vec3(0.45, 0.56, 0.62), vec3(0.32, 0.46, 0.58), nPole);
  albedo = mix(albedo, polarTint * (0.72 + 0.38 * hC), polarMask * 0.52);
  albedo = mix(albedo, vec3(0.28, 0.39, 0.48), hexBand * 0.38);

  // Ring shadow cast onto Saturn's cloud tops (in Saturn's equatorial frame, y=0 is ring plane)
  vec3 pEq = vec3(vLocalPos.x, vLocalPos.y * uOblateness, vLocalPos.z);
  vec3 lEq = normalize(uSunLocal - pEq);
  float ringShadow = 0.0;
  if (abs(lEq.y) > 0.001) {
    float tHit = -pEq.y / lEq.y;
    if (tHit > 0.0) {
      vec3 hit = pEq + lEq * tHit;
      float rHit = length(hit.xz);
      if (rHit >= uRingInner && rHit <= uRingOuter) {
        float uRing = (rHit - uRingInner) / (uRingOuter - uRingInner);
        float rAlpha = texture2D(uRingMap, vec2(uRing, 0.5)).a;
        // Soften shadow edge slightly for solar angular penumbra
        float edgeFade = smoothstep(0.0, 0.03, uRing) * (1.0 - smoothstep(0.97, 1.0, uRing));
        ringShadow = clamp(rAlpha * edgeFade * 0.88, 0.0, 0.88);
      }
    }
  }

  // Smooth Minnaert gas-giant lighting gated strictly by dayMask
  float ndl = dot(N, L);
  float ndv = max(dot(N, V), 0.0);
  float dayMask = smoothstep(-0.08, 0.22, ndl);
  float ndlMacro = max(ndl, 0.0);
  float ndlRelief = max(dot(Np, L), 0.0);
  float minnaert = pow(max(ndlMacro, 0.0001), 0.78) * pow(max(ndv, 0.0001), 0.20);
  float diffuse = mix(minnaert, ndlRelief, 0.22 * dayMask) * (1.0 - ringShadow * dayMask);

  // Warm golden sunlight shift at the terminator (multiplied into albedo, never flat stripe)
  float terminator = smoothstep(-0.14, 0.08, ndl) * (1.0 - smoothstep(0.08, 0.34, ndl));
  vec3 sunColor = mix(vec3(1.0, 0.97, 0.92), vec3(1.0, 0.78, 0.54), terminator * 0.40);

  // Gentle sunlit Fresnel limb glow
  float fresnel = pow(1.0 - ndv, 4.4);
  float sunLimb = smoothstep(-0.10, 0.45, ndl);
  vec3 limbGlow = mix(vec3(0.92, 0.84, 0.66), vec3(0.56, 0.68, 0.82), polarMask * 0.6) * fresnel * sunLimb * 0.14;

  // Faint ringshine illuminating the ring-facing nightside hemisphere slightly
  float ringShine = smoothstep(0.10, 0.75, absLat) * (1.0 - dayMask) * 0.025;

  vec3 col = albedo * (sunColor * diffuse * 1.16 + 0.012 + ringShine) + limbGlow;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const SATURN_ATMO_VERT = /* glsl */ `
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

/** BackSide horizon-hugging golden atmospheric halo for Saturn. */
export const SATURN_ATMO_FRAG = /* glsl */ `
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
  float glow = pow(edge, 4.4);

  float ndl = dot(N, L);
  float sunMask = smoothstep(-0.20, 0.50, ndl);
  float polarMask = smoothstep(0.72, 0.96, abs(vLocalDir.y));

  vec3 hazeColor = mix(vec3(0.92, 0.84, 0.64), vec3(0.50, 0.66, 0.78), polarMask * 0.55);
  float alpha = glow * sunMask * 0.22;

  gl_FragColor = vec4(hazeColor * alpha, alpha);
}
`;

export const SATURN_RING_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vNormalW;

void main() {
  vUv = uv;
  vLocalPos = position;
  vNormalW = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

/** High-detail icy Saturn ring shader with fine ringlet shimmer, oblate planet shadow & phase scattering. */
export const SATURN_RING_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uRingMap;
uniform vec3 uSunPos;
uniform float uOblateness;
uniform mat4 uRingMatrixInv;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vNormalW;

void main() {
  float u = clamp(vUv.x, 0.0, 1.0);
  vec4 tex = texture2D(uRingMap, vec2(u, 0.5));

  // Subtle multi-frequency Cassini micro-ringlet modulation
  float r1 = sin(u * 290.0) * 0.045;
  float r2 = sin(u * 710.0 + 1.3) * 0.025;
  float r3 = cos(u * 135.0 - 0.7) * 0.035;
  float ringlet = 1.0 + (r1 + r2 + r3) * smoothstep(0.04, 0.14, tex.a);

  vec3 L = normalize(uSunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(vNormalW);

  float NL = dot(N, L);
  float NV = dot(N, V);
  float sameSide = step(0.0, NL * NV);
  float elev = abs(NL);

  // Lit face vs. softly translucent unlit face
  float bright = mix(0.20 + 0.24 * elev, 0.62 + 0.52 * elev, sameSide);

  // Icy particle phase function: gentle forward-scatter glow & opposition surge
  float cosPhase = dot(V, L);
  float forwardScatter = pow(max(-cosPhase, 0.0), 5.0) * 0.36;
  float opposition = pow(max(cosPhase, 0.0), 10.0) * 0.18;

  // Oblate planet shadow (stretch Y by 1/oblateness so sphere test matches flattened Saturn!)
  vec3 p = vLocalPos;
  vec3 pS = vec3(p.x, p.y / uOblateness, p.z);
  vec3 sunL = (uRingMatrixInv * vec4(uSunPos, 1.0)).xyz;
  vec3 lS = normalize(vec3(sunL.x, sunL.y / uOblateness, sunL.z) - pS);

  float b = dot(pS, lS);
  float c = dot(pS, pS) - 1.0;
  float disc = b * b - c;
  float shadow = 0.0;
  if (b < 0.0) {
    shadow = smoothstep(-0.015, 0.055, disc);
  }

  vec3 tint = vec3(1.0, 0.96, 0.88);
  vec3 col = tex.rgb * tint * ringlet * ((bright + forwardScatter + opposition) * (1.0 - shadow * 0.96) + 0.016);
  float alpha = clamp(tex.a * (0.94 + 0.06 * ringlet), 0.0, 1.0);

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
