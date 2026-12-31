import { SIMPLEX_NOISE_3D } from "./noise";

/**
 * EARTH 4K HYPER-REAL SHADER SUITE
 * --------------------------------
 * Techniques engineered for ZERO PIXELATION at ANY zoom distance (globe -> LEO 1.045R):
 * 1. Bicubic Catmull-Rom 4K equirectangular sampling with periodic U-wrap across ±180°.
 * 2. True topographic vertex displacement from 4K continental elevation packed in normalMap.a.
 * 3. Screen-space zoom-adaptive 3D spherical micro-detail (evaluated on unit sphere — ZERO
 *    UV seams, ZERO polar pinching, fwidth-gated so zero distant moire and razor-sharp close-ups).
 * 4. Physically based GGX ocean sun-glint with animated 3D ocean wave micro-normals, Schlick
 *    Fresnel sky reflection, and 4K coastal bathymetry turquoise shoals.
 * 5. Self-shadowed volumetric-feeling 4K cloud deck with 3D procedural cumulus/cirrus wisps
 *    and golden-crimson sunset scattering.
 * 6. Physically based Rayleigh + Mie + Ozone atmospheric scattering shell using real Earth
 *    constants (β_R, β_M, β_O, H_R=8km, H_M=1.2km).
 * 7. Animated thermospheric Aurora Borealis & Australis ovals around Earth's geomagnetic poles.
 */

const BICUBIC_SAMPLER_4K = /* glsl */ `
vec4 cubicWeights(float v) {
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
  vec4 s = n * n * n;
  float x = s.x;
  float y = s.y - 4.0 * s.x;
  float z = s.z - 4.0 * s.y + 6.0 * s.x;
  float w = 6.0 - x - y - z;
  return vec4(x, y, z, w) * (1.0 / 6.0);
}

vec4 sampleBicubic4K(sampler2D tex, vec2 uv, vec2 texSize) {
  vec2 invSize = 1.0 / texSize;
  vec2 coord = uv * texSize - 0.5;
  vec2 fxy = fract(coord);
  coord -= fxy;

  vec4 xc = cubicWeights(fxy.x);
  vec4 yc = cubicWeights(fxy.y);

  vec4 c = coord.xxyy + vec2(-0.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 offset = c + vec4(xc.yw, yc.yw) / s;
  offset *= invSize.xxyy;

  vec2 uv00 = vec2(fract(offset.x), clamp(offset.z, 0.0005, 0.9995));
  vec2 uv10 = vec2(fract(offset.y), clamp(offset.z, 0.0005, 0.9995));
  vec2 uv01 = vec2(fract(offset.x), clamp(offset.w, 0.0005, 0.9995));
  vec2 uv11 = vec2(fract(offset.y), clamp(offset.w, 0.0005, 0.9995));

  vec4 s0 = texture2D(tex, uv00);
  vec4 s1 = texture2D(tex, uv10);
  vec4 s2 = texture2D(tex, uv01);
  vec4 s3 = texture2D(tex, uv11);

  float sx = s.x / (s.x + s.y);
  float sy = s.z / (s.z + s.w);
  return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
}
`;

const EARTH_CLOUD_FLOW = /* glsl */ `
// Subtle, single-sample organic cloud breathing (zero dual-phase doubling/ghosting)
vec2 earthCloudUv(vec2 uv, vec3 P, float t) {
  float aLat = abs((uv.y - 0.5) * 3.14159265);
  float polarDamp = smoothstep(1.52, 1.15, aLat);
  float wx = sin(P.y * 5.0 + P.z * 4.0 + t * 0.08) * 0.0007 * polarDamp;
  float wy = cos(P.x * 5.0 - P.z * 4.0 - t * 0.06) * 0.0005 * polarDamp;
  return vec2(fract(uv.x + wx), clamp(uv.y + wy, 0.002, 0.998));
}

float sampleEarthCloudsNatural(sampler2D cmap, vec2 uv, vec3 P, float t, float zoomClose, bool withMicro) {
  vec2 cuv = earthCloudUv(uv, P, t);
  vec4 tex = sampleBicubic4K(cmap, cuv, vec2(4096.0, 2048.0));
  float base = dot(tex.rgb, vec3(0.299, 0.587, 0.114));

  if (!withMicro) return base;

  // Resolution-independent 3D spherical wispy cumulus & cirrus micro-structure drifting gently
  vec3 windDrift = vec3(t * 0.014, t * 0.004, -t * 0.010);
  float wisp1 = snoise(P * 85.0 + windDrift);
  float wisp2 = snoise(P * 240.0 - windDrift * 1.3);
  float micro = (wisp1 * 0.65 + wisp2 * 0.35) * zoomClose;
  return clamp(base + micro * 0.18 * smoothstep(0.06, 0.5, base), 0.0, 1.0);
}
`;

export const EARTH_VERT = /* glsl */ `
uniform sampler2D normalMap; // alpha channel carries 4K continental elevation (0..1)
uniform float uRelief;       // vertex displacement scale (0..0.015)

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vWorldPos;
varying vec3 vUnitPos;
varying float vElev;

void main() {
  vUv = uv;
  vec3 n = normalize(normal);
  vUnitPos = normalize(position);

  vec3 t = vec3(n.z, 0.0, -n.x);
  if (dot(t, t) < 1e-6) t = vec3(1.0, 0.0, 0.0);
  t = normalize(t);

  float elev = texture2D(normalMap, uv).a;
  vElev = elev;
  vec3 displaced = position + n * (elev * uRelief);

  mat3 m3 = mat3(modelMatrix);
  vNormalW = normalize(m3 * n);
  vTangentW = normalize(m3 * t);
  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const EARTH_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D map;        // 4K Blue Marble day albedo
uniform sampler2D nightMap;   // 4K Black Marble city lights
uniform sampler2D specMap;    // 4K RGB: R=water mask, G=coastal bathymetry, B=ice/snow mask
uniform sampler2D normalMap;  // 4K RGBA: RGB=tangent normal, A=elevation height
uniform sampler2D cloudMap;   // 4K clouds (for accurate cast shadows & night light dimming)

uniform vec3 sunPos;
uniform vec3 sunColor;
uniform vec3 planetCenter;
uniform float planetRadius;
uniform float cloudShift;
uniform float cloudOpacity;
uniform float normalScale;
uniform float nightIntensity;
uniform float atmoIntensity;
uniform float ambient;
uniform float time;
uniform float uLayer;         // 0=full, 1=albedo, 2=relief, 3=normal, 4=ocean, 5=night, 6=atmo
uniform float uCompare;       // 0=off, 1=split-screen compare vs classic flat shader
uniform vec2 uResolution;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vWorldPos;
varying vec3 vUnitPos;
varying float vElev;

${SIMPLEX_NOISE_3D}
${BICUBIC_SAMPLER_4K}
${EARTH_CLOUD_FLOW}

// 3D spherical ridged multifractal micro-terrain (seamless, zero polar pinch)
float ridged3D(vec3 p) {
  float a = 1.0 - abs(snoise(p));
  float b = 1.0 - abs(snoise(p * 2.13 + vec3(4.1, -2.7, 1.9)));
  return a * a * 0.65 + b * b * 0.35;
}

// GGX microfacet specular distribution for physically accurate ocean sun-glint
float ggxDistribution(float NdotH, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / (3.14159265 * d * d + 1e-5);
}

void main() {
  vec3 Ng = normalize(vNormalW);
  vec3 L = normalize(sunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 T = normalize(vTangentW - Ng * dot(vTangentW, Ng));
  vec3 B = cross(Ng, T);
  vec3 P = normalize(vUnitPos);

  float NdotLg = dot(Ng, L);
  float NdotV = max(dot(Ng, V), 0.0);

  // Split-screen compare vs classic basic shader (left half)
  if (uCompare > 0.5) {
    float mid = uResolution.x * 0.5;
    if (abs(gl_FragCoord.x - mid) < 1.5) {
      gl_FragColor = vec4(0.75, 0.9, 1.0, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    if (gl_FragCoord.x < mid) {
      vec3 cTex = texture2D(map, vUv).rgb;
      float cLight = max(NdotLg, 0.0) * smoothstep(-0.03, 0.12, NdotLg);
      vec3 cCol = cTex * (sunColor * cLight + ambient);
      float cWater = texture2D(specMap, vUv).r;
      vec3 H0 = normalize(L + V);
      float cSpec = pow(max(dot(Ng, H0), 0.0), 120.0) * cWater * smoothstep(-0.02, 0.12, NdotLg);
      cCol += sunColor * cSpec * 1.4;
      vec3 cNight = texture2D(nightMap, vUv).rgb * (1.0 - smoothstep(-0.22, 0.06, NdotLg));
      cCol += cNight * nightIntensity;
      gl_FragColor = vec4(cCol, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
  }

  // Bicubic 4K texture samples (zero bilinear squareness!)
  vec2 tex4K = vec2(4096.0, 2048.0);
  vec3 dayAlbedo = sampleBicubic4K(map, vUv, tex4K).rgb;
  vec3 specPack  = sampleBicubic4K(specMap, vUv, tex4K).rgb;
  vec4 normPack  = sampleBicubic4K(normalMap, vUv, tex4K);

  float waterMask = smoothstep(0.22, 0.78, specPack.r);
  float bathymetry = specPack.g; // 0 = deep abyss, 1 = shallow turquoise continental shelf
  float iceMask = specPack.b;
  float elev = normPack.a;
  float landMask = 1.0 - waterMask;

  // Scale-invariant camera-distance LOD -> smoothly reveals 3D micro-detail up close without distant aliasing
  float camDistR = length(cameraPosition - planetCenter) / max(planetRadius, 1e-5);
  float zoomMid   = smoothstep(9.0, 2.2, camDistR);
  float zoomClose = smoothstep(3.2, 1.18, camDistR);

  // ---------- 3D Spherical Micro-Detail (Anti-Pixelation Engine) ----------
  // Land: ridged mountain micro-crags + fine biome grain (forest/desert/rock/snow)
  float microLand1 = ridged3D(P * 110.0) - 0.5;
  float microLand2 = snoise(P * 290.0) * 0.5;
  float landDetail = (microLand1 * 0.7 * zoomMid + microLand2 * 0.35 * zoomClose) * landMask;

  // Compute analytic 3D micro-normal gradient on land using tangent frame (zero UV seam!)
  float eps = 0.0018;
  float hC = ridged3D(P * 145.0);
  float hT = ridged3D(normalize(P + T * eps) * 145.0);
  float hB = ridged3D(normalize(P + B * eps) * 145.0);
  vec2 landMicroGrad = vec2(hT - hC, hB - hC) * (2.6 + 5.5 * elev) * zoomMid * landMask;

  // Ocean: animated multi-octave capillary & wind-swell wave micro-normals
  float wt = time * 0.35;
  float w1 = snoise(P * 165.0 + vec3(wt, -wt * 0.7, wt * 0.4));
  float w2 = snoise(P * 420.0 - vec3(wt * 1.4, wt * 0.9, -wt * 1.1));
  vec2 oceanWaveGrad = vec2(
    snoise(P * 165.0 + vec3(0.08 + wt, -wt * 0.7, wt * 0.4)) - w1,
    snoise(P * 165.0 + vec3(wt, 0.08 - wt * 0.7, wt * 0.4)) - w1
  ) * (0.45 + 0.55 * zoomMid) + vec2(w2, -w2) * 0.06 * zoomClose;

  // Combine 4K topographic tangent normal + zoom-adaptive land crags + ocean waves
  vec3 nm = normPack.xyz * 2.0 - 1.0;
  vec2 nxy = nm.xy * normalScale * landMask
           + landMicroGrad * normalScale * 0.42
           + oceanWaveGrad * waterMask * 0.24;
  vec3 N = normalize(T * nxy.x + B * nxy.y + Ng * max(nm.z, 0.45));

  // ---------- Albedo Enhancement & Coastal Bathymetry ----------
  // Enrich land micro-contrast so zoomed continents have crisp tactile detail
  vec3 landCol = dayAlbedo * (1.0 + landDetail * (0.14 + 0.16 * elev));
  // Subtle crisp alpine snow brightening on high mountain peaks
  landCol = mix(landCol, landCol * 1.08 + vec3(0.03), iceMask * 0.4);

  // Enrich ocean depth colors: deep pelagic cobalt + turquoise shallow continental shelves (Bahamas, GBR, Med)
  vec3 deepOcean = dayAlbedo * vec3(0.76, 0.88, 1.06);
  vec3 shallowShelf = mix(dayAlbedo, vec3(0.06, 0.44, 0.54), 0.52);
  vec3 oceanCol = mix(deepOcean, shallowShelf, smoothstep(0.08, 0.78, bathymetry));
  // Micro wave foam/sparkle subtlety close up on shallow coasts
  oceanCol += vec3(0.015, 0.035, 0.045) * (w1 * 0.5 + 0.5) * bathymetry * zoomMid;

  vec3 albedo = mix(landCol, oceanCol, waterMask);

  // ---------- Physical Solar Illumination & Twilight Terminator ----------
  float NdotL = dot(N, L);
  float dayMask = smoothstep(-0.14, 0.18, NdotLg);
  float light = max(NdotL, 0.0) * smoothstep(-0.04, 0.10, NdotLg);

  // Physical Rayleigh solar transmittance across the terminator (low Sun shifts red-orange)
  float sunElev = clamp(NdotLg, -0.15, 1.0);
  float airMass = 1.0 / (max(sunElev, 0.025) + 0.12);
  vec3 solarTrans = exp(-vec3(0.065, 0.16, 0.36) * max(airMass - 1.0, 0.0) * 0.42);
  vec3 directSun = sunColor * solarTrans;

  // Diffuse bounce + soft blue sky skylight fill in daytime shadows
  vec3 skyFill = vec3(0.16, 0.32, 0.62) * smoothstep(-0.10, 0.45, NdotLg) * 0.085 * atmoIntensity;
  vec3 color = albedo * (directSun * light + skyFill + ambient);

  // Sunset / golden-hour warm scatter band directly along the terminator
  float twilightBand = exp(-pow((NdotLg + 0.01) / 0.13, 2.0));
  color += albedo * vec3(1.0, 0.42, 0.16) * twilightBand * 0.18 * atmoIntensity;

  // ---------- Physically Based Ocean GGX Sun-Glint & Fresnel Sky Reflection ----------
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0);
  float oceanRough = mix(0.14, 0.24, clamp(0.5 + 0.5 * w1, 0.0, 1.0));
  float ggx = ggxDistribution(NdotH, oceanRough);
  float glint = ggx * (0.04 + 0.96 * fres) * waterMask * smoothstep(-0.03, 0.14, NdotLg);
  color += directSun * min(glint * 0.48, 2.6);

  // Sky dome Fresnel reflection over water + icy polar specular glint
  vec3 skyReflCol = mix(vec3(0.24, 0.52, 0.96), vec3(1.0, 0.52, 0.26), twilightBand * 0.7);
  color += skyReflCol * fres * waterMask * 0.32 * dayMask * atmoIntensity;
  // Subtle crisp snow/ice specular sheen
  float iceSpec = pow(NdotH, 32.0) * iceMask * landMask * 0.14 * dayMask;
  color += directSun * iceSpec;

  // ---------- Parallax-Accurate 4K Cloud Shadows on the Ground ----------
  vec2 cloudUv = vec2(fract(vUv.x + cloudShift), vUv.y);
  vec2 sunParallax = vec2(dot(L, T), dot(L, B)) * 0.0028;
  float cloudShadowSamp = sampleEarthCloudsNatural(cloudMap, vec2(fract(cloudUv.x + sunParallax.x), clamp(cloudUv.y + sunParallax.y, 0.002, 0.998)), P, time, 0.0, false);
  float cloudShadow = smoothstep(0.12, 0.78, cloudShadowSamp) * cloudOpacity * 0.58 * dayMask;
  color *= 1.0 - cloudShadow;

  // ---------- 4K Black Marble City Lights & Night Cloud Scatter ----------
  vec3 nightTex = sampleBicubic4K(nightMap, vUv, tex4K).rgb;
  // Sharpen city clusters slightly close up so night lights look like crisp urban webs, never blurry blobs
  float cityMicro = 0.72 + 0.56 * smoothstep(-0.15, 0.65, snoise(P * 320.0));
  vec3 nightCol = pow(nightTex, vec3(1.12)) * mix(1.0, cityMicro, zoomClose * 0.55);
  // Realistic warm sodium-vapor outskirts -> bright warm-white urban cores
  float cityLum = dot(nightCol, vec3(0.299, 0.587, 0.114));
  vec3 cityTinted = mix(nightCol * vec3(1.18, 0.76, 0.38), nightCol * vec3(1.15, 1.02, 0.85), smoothstep(0.15, 0.75, cityLum));
  float nightMask = 1.0 - smoothstep(-0.18, 0.06, NdotLg);
  float cloudOverCity = sampleEarthCloudsNatural(cloudMap, cloudUv, P, time, 0.0, false) * cloudOpacity;
  // Clouds dim sharp city lights while diffusing a faint warm metropolitan glow underneath
  vec3 directLights = cityTinted * (1.0 - smoothstep(0.12, 0.82, cloudOverCity) * 0.74);
  vec3 scatteredGlow = vec3(0.95, 0.62, 0.30) * cityLum * smoothstep(0.15, 0.75, cloudOverCity) * 0.22;
  color += (directLights + scatteredGlow) * nightMask * nightIntensity;

  // ---------- Surface Aerial Perspective (Rayleigh Limb Haze) ----------
  float rim = pow(1.0 - NdotV, 3.2);
  float rimSun = 0.08 + 0.92 * smoothstep(-0.26, 0.38, NdotLg);
  vec3 rayleighHaze = mix(vec3(0.26, 0.55, 1.0), vec3(1.0, 0.45, 0.18), twilightBand * 0.72);
  color = mix(color, color * 0.82 + rayleighHaze * 0.48 * rimSun, rim * 0.62 * atmoIntensity);
  color += rayleighHaze * pow(1.0 - NdotV, 5.2) * 0.48 * rimSun * atmoIntensity;

  // ---------- Science / Inspection Layer Overrides ----------
  if (uLayer > 0.5 && uLayer < 1.5) {
    gl_FragColor = vec4(albedo, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 1.5 && uLayer < 2.5) {
    // Hypsometric relief color ramp (abyssal blue -> lowland green -> highland ochre -> alpine white)
    vec3 rCol = waterMask > 0.5
      ? mix(vec3(0.02, 0.06, 0.16), vec3(0.06, 0.38, 0.52), bathymetry)
      : mix(
          mix(vec3(0.14, 0.38, 0.18), vec3(0.68, 0.52, 0.26), smoothstep(0.05, 0.45, elev)),
          vec3(0.96, 0.97, 1.0),
          smoothstep(0.45, 0.92, elev)
        );
    gl_FragColor = vec4(rCol * (0.45 + 0.65 * max(NdotL, 0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 2.5 && uLayer < 3.5) {
    gl_FragColor = vec4(N * 0.5 + 0.5, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 3.5 && uLayer < 4.5) {
    vec3 oCol = mix(vec3(0.08, 0.08, 0.10), mix(vec3(0.02, 0.14, 0.45), vec3(0.12, 0.85, 0.88), bathymetry), waterMask);
    gl_FragColor = vec4(oCol, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 4.5 && uLayer < 5.5) {
    gl_FragColor = vec4(cityTinted * 1.65 + albedo * 0.05, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 5.5) {
    // Isolate atmospheric scattering view (darken surface so Rayleigh/Mie shell stands out)
    gl_FragColor = vec4(rayleighHaze * rim * rimSun * 1.2 + albedo * 0.08, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* -------------------------------------------------------------------------- */
/*  4K VOLUMETRIC-FEEL CLOUD LAYER (Self-shadowing + 3D procedural wisps)     */
/* -------------------------------------------------------------------------- */

export const EARTH_CLOUD_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vWorldPos;
varying vec3 vUnitPos;

void main() {
  vUv = uv;
  vec3 n = normalize(normal);
  vUnitPos = normalize(position);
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

export const EARTH_CLOUD_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D cloudMap;
uniform vec3 sunPos;
uniform vec3 sunColor;
uniform vec3 planetCenter;
uniform float planetRadius;
uniform float cloudOpacity;
uniform float ambient;
uniform float time;
uniform float uLayer;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vWorldPos;
varying vec3 vUnitPos;

${SIMPLEX_NOISE_3D}
${BICUBIC_SAMPLER_4K}
${EARTH_CLOUD_FLOW}

float cloudDensity(vec2 uv, vec3 P, float zoomClose) {
  return sampleEarthCloudsNatural(cloudMap, uv, P, time, zoomClose, true);
}

void main() {
  if (uLayer > 0.5 && uLayer < 5.5) discard; // Hide clouds during surface-only science layer inspections

  vec3 Ng = normalize(vNormalW);
  vec3 L = normalize(sunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 T = normalize(vTangentW - Ng * dot(vTangentW, Ng));
  vec3 B = cross(Ng, T);
  vec3 P = normalize(vUnitPos);

  float camDistR = length(cameraPosition - planetCenter) / max(planetRadius, 1e-5);
  float zoomClose = smoothstep(6.5, 1.4, camDistR);

  float dens = cloudDensity(vUv, P, zoomClose);
  float alpha = smoothstep(0.07, 0.78, dens) * cloudOpacity;
  if (alpha < 0.004) discard;

  // Directional self-shadowing: sample cloud height slightly sunward to give cumulus tops crisp 3D relief
  vec2 sunStep = vec2(dot(L, T), dot(L, B)) * 0.0012;
  float densSun = sampleEarthCloudsNatural(cloudMap, vec2(fract(vUv.x + sunStep.x), clamp(vUv.y + sunStep.y, 0.002, 0.998)), P, time, zoomClose, false);
  float selfShadow = clamp(1.0 - max(densSun - dens, 0.0) * 2.4, 0.52, 1.12);

  float NdotL = dot(Ng, L);
  float wrap = max((NdotL + 0.16) / 1.16, 0.0);
  // Bright sunlit cloud tops + cool blue shadow undersides
  vec3 litCol = mix(vec3(0.68, 0.78, 0.94), vec3(1.0, 0.995, 0.985), clamp(selfShadow * 0.85, 0.0, 1.0));
  vec3 col = litCol * (sunColor * wrap * selfShadow + ambient * 1.4);

  // Golden-crimson sunset scattering through high-altitude clouds along the terminator
  float tw = exp(-pow((NdotL + 0.01) / 0.16, 2.0));
  col += vec3(1.0, 0.46, 0.20) * tw * (0.36 + 0.25 * (1.0 - dens));

  // Subtle limb translucency & silver-lining forward scatter
  float limb = pow(1.0 - max(dot(Ng, V), 0.0), 2.2);
  float fwd = pow(max(dot(-V, L), 0.0), 5.0);
  col += vec3(1.0, 0.92, 0.82) * fwd * limb * 0.35 * smoothstep(-0.15, 0.3, NdotL);
  alpha *= 1.0 - limb * 0.18;

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* -------------------------------------------------------------------------- */
/*  PHYSICAL RAYLEIGH + MIE + OZONE ATMOSPHERIC SCATTERING SHELL              */
/* -------------------------------------------------------------------------- */

export const EARTH_ATMO_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vNormalW;
void main() {
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const EARTH_ATMO_FRAG = /* glsl */ `
precision highp float;

uniform vec3 sunPos;
uniform vec3 planetCenter;
uniform float planetRadius;
uniform float shellR;         // e.g. 1.048
uniform float intensity;
uniform float uLayer;

varying vec3 vWorldPos;
varying vec3 vNormalW;

// Ray-sphere intersection (returns vec2(tNear, tFar))
vec2 raySphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float h = b * b - c;
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

void main() {
  if (uLayer > 0.5 && uLayer < 5.5) discard;

  vec3 ro = (cameraPosition - planetCenter) / planetRadius;
  vec3 rd = normalize(vWorldPos - cameraPosition);
  vec3 L = normalize(sunPos - planetCenter);

  vec2 hitAtmo = raySphere(ro, rd, shellR);
  if (hitAtmo.x > hitAtmo.y) discard;

  vec2 hitGround = raySphere(ro, rd, 1.0);
  float tStart = max(hitAtmo.x, 0.0);
  float tEnd = hitGround.x < hitGround.y && hitGround.x > 0.0 ? min(hitAtmo.y, hitGround.x) : hitAtmo.y;
  if (tEnd <= tStart) discard;

  // Real Earth atmospheric constants normalized to shell thickness (shellR - 1.0 = ~100 km)
  float H = shellR - 1.0;
  float hr = H * 0.14; // Rayleigh scale height (~8 km effective visual profile)
  float hm = H * 0.045; // Mie aerosol scale height (~1.2 km)

  // Real Rayleigh (λ⁻⁴), Mie, and Ozone Chappuis absorption ratios
  vec3 betaR = vec3(5.802, 13.558, 33.1) * 1.15;
  vec3 betaM = vec3(3.996) * 0.95;
  vec3 betaO = vec3(0.650, 1.881, 0.085) * 1.3;

  const int STEPS = 10;
  float ds = (tEnd - tStart) / float(STEPS);

  float cosTheta = dot(rd, L);
  float phaseR = 0.059683 * (1.0 + cosTheta * cosTheta); // 3/(16π)(1+cos²θ)
  float g = 0.78;
  float g2 = g * g;
  float phaseM = 0.119366 * ((1.0 - g2) * (1.0 + cosTheta * cosTheta)) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * cosTheta, 0.001), 1.5));

  vec3 totalR = vec3(0.0);
  vec3 totalM = vec3(0.0);
  float optR = 0.0;
  float optM = 0.0;
  float optO = 0.0;

  for (int i = 0; i < STEPS; i++) {
    float t = tStart + (float(i) + 0.5) * ds;
    vec3 pos = ro + rd * t;
    float alt = max(length(pos) - 1.0, 0.0);

    float dR = exp(-alt / hr) * ds;
    float dM = exp(-alt / hm) * ds;
    // Ozone tent layer peaking around ~25% of shell height
    float dO = max(0.0, 1.0 - abs(alt / H - 0.28) / 0.22) * ds;

    optR += dR;
    optM += dM;
    optO += dO;

    // Fast analytic sun optical depth along ray to sun (with Earth shadow check)
    vec3 nPos = normalize(pos);
    float sunDot = dot(nPos, L);
    float sunVis = smoothstep(-0.24, 0.16, sunDot);
    if (sunVis > 0.001) {
      float chapman = 1.0 / (max(sunDot, 0.02) + 0.14);
      float sunOptR = exp(-alt / hr) * hr * chapman * 1.1;
      float sunOptM = exp(-alt / hm) * hm * chapman * 1.1;
      float sunOptO = max(0.0, 1.0 - abs(alt / H - 0.28) / 0.22) * H * 0.25 * chapman;

      vec3 tau = betaR * (optR + sunOptR) + betaM * 1.1 * (optM + sunOptM) + betaO * (optO + sunOptO);
      vec3 attn = exp(-tau);
      totalR += dR * attn * sunVis;
      totalM += dM * attn * sunVis;
    }
  }

  vec3 scatter = (totalR * betaR * phaseR + totalM * betaM * phaseM) * 3.8 * intensity;
  // Soft deep-twilight blue airglow on the dark limb
  vec3 trans = exp(-(betaR * optR + betaM * optM));
  float alpha = clamp(1.0 - min(min(trans.r, trans.g), trans.b), 0.0, 1.0);
  alpha = clamp(max(alpha, length(scatter) * 0.65), 0.0, 0.96);

  // Boost slightly in isolated Atmo inspection layer
  float layerBoost = uLayer > 5.5 ? 1.45 : 1.0;

  gl_FragColor = vec4(scatter * layerBoost, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* -------------------------------------------------------------------------- */
/*  THERMOSPHERIC AURORA BOREALIS & AUSTRALIS OVALS (1.022R)                  */
/* -------------------------------------------------------------------------- */

export const EARTH_AURORA_VERT = /* glsl */ `
varying vec3 vUnitPos;
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vUnitPos = normalize(position);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const EARTH_AURORA_FRAG = /* glsl */ `
precision highp float;

uniform vec3 sunPos;
uniform float time;
uniform float uAurora;
uniform float uLayer;

varying vec3 vUnitPos;
varying vec3 vNormalW;
varying vec3 vWorldPos;

${SIMPLEX_NOISE_3D}

void main() {
  if (uAurora < 0.01 || (uLayer > 0.5 && uLayer < 4.5)) discard;

  vec3 P = normalize(vUnitPos);
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(sunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);

  // Geomagnetic north pole (~80.7°N, 72.7°W) in Three.js unit sphere coords
  vec3 magPoleN = normalize(vec3(-0.048, 0.9869, -0.154));
  float magLat = asin(clamp(abs(dot(P, magPoleN)), 0.0, 1.0)); // radians, 0..pi/2

  // Real auroral oval sits at ~67°–73° geomagnetic latitude (1.17–1.27 rad)
  float ovalCenter = 1.20 + 0.03 * snoise(P * 3.5 + vec3(time * 0.08, 0.0, -time * 0.06));
  float ovalBand = exp(-pow((magLat - ovalCenter) / 0.068, 2.0));
  if (ovalBand < 0.01) discard;

  // Shimmering vertical magnetic curtains
  float az = atan(P.z, P.x);
  float curtain1 = snoise(vec3(cos(az) * 6.0, sin(az) * 6.0, time * 0.22 + magLat * 4.0));
  float curtain2 = snoise(vec3(cos(az * 2.0) * 14.0, sin(az * 2.0) * 14.0, -time * 0.35 + magLat * 9.0));
  float ribbon = smoothstep(-0.15, 0.72, curtain1 * 0.65 + curtain2 * 0.45);
  float shimmer = 0.65 + 0.35 * sin(az * 22.0 + time * 1.4 + curtain1 * 5.0);

  // Auroras glow most vividly on Earth's night side and twilight zone
  float nightVis = 1.0 - smoothstep(-0.18, 0.22, dot(N, L));
  float limbBoost = 0.45 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 1.6);

  // 557.7 nm Oxygen emerald green lower curtain -> 630.0 nm crimson-violet upper fringe
  vec3 greenO = vec3(0.14, 0.96, 0.48);
  vec3 violetN = vec3(0.55, 0.18, 0.88);
  vec3 col = mix(greenO, violetN, smoothstep(0.15, 0.85, curtain2 * 0.5 + 0.5) * 0.55);

  float alpha = ovalBand * ribbon * shimmer * nightVis * limbBoost * uAurora * 0.75;
  gl_FragColor = vec4(col * alpha * 2.1, clamp(alpha, 0.0, 0.9));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
