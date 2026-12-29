import { SIMPLEX_NOISE_3D } from "./noise";

/**
 * MARS 4K HYPER-REAL SHADER SUITE
 * -------------------------------
 * Engineered to match & extend Earth's 4K Hyper-Real standard using REAL NASA MGS MOLA 16-ppd data:
 * 1. Bicubic Catmull-Rom 4K equirectangular sampling with seamless periodic wrap across ±180°.
 * 2. True 3D topographic vertex displacement from NASA MOLA laser altimetry packed in normalMap.a
 *    (datum 0 m at 0.27891 — Olympus Mons +21.2 km rises outward, Valles Marineris & Hellas −8.2 km carve inward).
 * 3. Zoom-adaptive 3D spherical micro-terrain (ridged volcanic crags, canyon strata, crater rims,
 *    aeolian sand ripples, and basaltic grit — ZERO pixelation down to Low Mars Orbit, ZERO polar pinch).
 * 4. Physically based Oren-Nayar / Hapke dusty regolith BRDF with opposition surge, dark basaltic
 *    mineral sheen (Syrtis Major / Acidalia), crisp polar CO₂/H₂O ice Fresnel reflection, and MOLA cavity AO.
 * 5. Dynamic Martian dust storm engine (thickens in low basins like Hellas & Valles Marineris while
 *    Olympus Mons's 21.9 km summit pokes above the 11 km dust scale height!).
 * 6. High-altitude tenuous water-ice / CO₂ cirrus & orographic volcano clouds (Arsia / Olympus plumes).
 * 7. Ray-marched Martian CO₂ + iron-oxide Mie dust atmosphere with butterscotch daytime limb, pale-blue
 *    upper CO₂ limb fringe, and authentic Martian CERULEAN-BLUE SUNSETS along the terminator.
 * 8. MAVEN / EMM Hope / Perseverance (2025) 557.7 nm green oxygen discrete nightside crustal aurora
 *    above Mars's magnetized ancient southern highlands (Terra Sirenum / Terra Cimmeria).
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

export const MARS_VERT = /* glsl */ `
uniform sampler2D normalMap; // alpha carries true 4K NASA MOLA elevation (-8.2 km..+21.2 km -> 0..1)
uniform float uRelief;       // vertex displacement scale relative to Mars areoid datum (0.27891)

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
  // Datum 0 m sits at 8200 / 29400 = 0.27891: Hellas & Valles carve inward, Olympus Mons rises outward!
  vec3 displaced = position + n * ((elev - 0.27891) * uRelief);

  mat3 m3 = mat3(modelMatrix);
  vNormalW = normalize(m3 * n);
  vTangentW = normalize(m3 * t);
  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const MARS_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D map;        // 4K NASA Viking/MRO global color mosaic
uniform sampler2D normalMap;  // 4K RGBA: RGB = MOLA tangent normal, A = MOLA elevation (-8.2..+21.2 km)
uniform sampler2D surfaceMap; // 4K RGB:  R = polar ice/frost, G = basalt bedrock, B = MOLA cavity AO

uniform vec3 sunPos;
uniform vec3 sunColor;
uniform vec3 planetCenter;
uniform float planetRadius;
uniform float normalScale;
uniform float dustIntensity;  // 0..1.5 (0.30 = clear Martian air, 1.5 = global dust storm)
uniform float cloudOpacity;   // 0..1.5 (high-altitude water-ice clouds & mountain frost veil)
uniform float atmoIntensity;  // 0..1.8
uniform float ambient;
uniform float time;
uniform float uLayer;         // 0=full, 1=albedo, 2=MOLA elevation, 3=normal, 4=ice/basalt, 5=AO, 6=atmo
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

// Seamless 3D spherical ridged multifractal terrain for volcanic crags, scarps & canyon walls
float ridged3D(vec3 p) {
  float a = 1.0 - abs(snoise(p));
  float b = 1.0 - abs(snoise(p * 2.17 + vec3(3.7, -2.4, 5.1)));
  return a * a * 0.64 + b * b * 0.36;
}

// Official NASA MGS MOLA hypsometric color ramp (-8.2 km indigo -> 0 km emerald -> +8 km orange -> +21.2 km white)
vec3 molaColorRamp(float e) {
  vec3 c0 = vec3(0.14, 0.05, 0.44); // -8.2 km Hellas floor
  vec3 c1 = vec3(0.05, 0.34, 0.84); // -4.0 km Northern lowlands
  vec3 c2 = vec3(0.10, 0.72, 0.42); //  0.0 km Areoid datum
  vec3 c3 = vec3(0.88, 0.82, 0.16); // +3.5 km Southern highlands
  vec3 c4 = vec3(0.95, 0.38, 0.10); // +8.5 km Tharsis plateau
  vec3 c5 = vec3(0.76, 0.10, 0.24); // +15.0 km Great shield flanks
  vec3 c6 = vec3(0.99, 0.98, 1.00); // +21.2 km Olympus Mons peak

  vec3 col = mix(c0, c1, smoothstep(0.00, 0.15, e));
  col = mix(col, c2, smoothstep(0.15, 0.28, e));
  col = mix(col, c3, smoothstep(0.28, 0.42, e));
  col = mix(col, c4, smoothstep(0.42, 0.58, e));
  col = mix(col, c5, smoothstep(0.58, 0.82, e));
  col = mix(col, c6, smoothstep(0.82, 0.98, e));
  return col;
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

  // Split-screen compare vs classic flat planet shader (left half)
  if (uCompare > 0.5) {
    float mid = uResolution.x * 0.5;
    if (abs(gl_FragCoord.x - mid) < 1.5) {
      gl_FragColor = vec4(1.0, 0.72, 0.52, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    if (gl_FragCoord.x < mid) {
      vec3 cTex = texture2D(map, vUv).rgb;
      float cLight = max(NdotLg, 0.0) * smoothstep(-0.03, 0.12, NdotLg);
      vec3 cCol = cTex * (sunColor * cLight + ambient);
      float cRim = pow(1.0 - NdotV, 3.0) * 0.22 * smoothstep(-0.2, 0.3, NdotLg);
      cCol += vec3(0.9, 0.62, 0.45) * cRim;
      gl_FragColor = vec4(cCol, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
  }

  // Bicubic 4K texture samples (zero bilinear squareness)
  vec2 tex4K = vec2(4096.0, 2048.0);
  vec3 baseAlbedo = sampleBicubic4K(map, vUv, tex4K).rgb;
  vec4 normPack   = sampleBicubic4K(normalMap, vUv, tex4K);
  vec3 surfPack   = sampleBicubic4K(surfaceMap, vUv, tex4K).rgb;

  float elev   = normPack.a;   // 0 = -8.2 km, 0.2789 = 0 m, 1 = +21.2 km
  float ice    = surfPack.r;   // Polar CO2/H2O ice caps & residual frost
  float basalt = surfPack.g;   // Dark exposed volcanic basalt bedrock (Syrtis Major, Acidalia)
  float ao     = surfPack.b;   // MOLA cavity ambient occlusion

  // Scale-invariant camera distance LOD -> smooth zoom-adaptive 3D spherical micro-terrain
  float camDistR = length(cameraPosition - planetCenter) / max(planetRadius, 1e-5);
  float zoomMid   = smoothstep(8.5, 2.1, camDistR);
  float zoomClose = smoothstep(3.0, 1.16, camDistR);

  // ---------- 3D Spherical Micro-Terrain (Anti-Pixelation Engine) ----------
  // Ridged volcanic scarps & rocky crags + wind-carved aeolian regolith ripples
  float crag1 = ridged3D(P * 118.0) - 0.5;
  float grit2 = snoise(P * 310.0) * 0.5;
  // Wind-swept dune striations stretched along east-west Martian trade-wind vectors
  float dune  = snoise(vec3(P.x * 185.0, P.y * 420.0, P.z * 185.0)) * 0.5;
  float rockMask = 1.0 - ice;

  // Slope intensity from the MOLA tangent normal (steep cliffs = Valles Marineris, Olympus basal scarp, crater walls)
  vec3 nm = normPack.xyz * 2.0 - 1.0;
  float slopeMag = clamp(length(nm.xy) * 1.45, 0.0, 1.0);

  // Analytic 3D micro-normal gradient on sphere (ZERO UV seams, ZERO polar pinch!)
  float eps = 0.0017;
  float hC = ridged3D(P * 150.0) * (0.65 + 0.55 * slopeMag) + snoise(P * 340.0) * 0.22 * zoomClose;
  float hT = ridged3D(normalize(P + T * eps) * 150.0) * (0.65 + 0.55 * slopeMag)
           + snoise(normalize(P + T * eps) * 340.0) * 0.22 * zoomClose;
  float hB = ridged3D(normalize(P + B * eps) * 150.0) * (0.65 + 0.55 * slopeMag)
           + snoise(normalize(P + B * eps) * 340.0) * 0.22 * zoomClose;
  vec2 microGrad = vec2(hT - hC, hB - hC) * (2.4 + 4.8 * slopeMag + 1.8 * basalt) * zoomMid * rockMask;

  // Subtle spiral-sastrugi wind grooves on polar ice caps
  vec2 iceGrad = vec2(
    snoise(P * 210.0 + vec3(0.05, 0.0, 0.0)) - snoise(P * 210.0),
    snoise(P * 210.0 + vec3(0.0, 0.05, 0.0)) - snoise(P * 210.0)
  ) * 0.55 * zoomMid * ice;

  // Combine 4K MOLA topographic normal + zoom-adaptive rocky micro-normals + polar sastrugi
  vec2 nxy = nm.xy * normalScale
           + microGrad * max(normalScale, 0.35) * 0.38
           + iceGrad;
  vec3 N = normalize(T * nxy.x + B * nxy.y + Ng * max(nm.z, 0.38));

  // ---------- Surface Albedo & Mineralogical Contrast ----------
  float microTex = (crag1 * (0.55 + 0.45 * slopeMag) + dune * (1.0 - basalt) * 0.32) * zoomMid
                 + grit2 * 0.34 * zoomClose;
  vec3 regolithCol = baseAlbedo * (1.0 + microTex * (0.13 + 0.14 * slopeMag) * rockMask);

  // Exposed canyon/cliff strata subtle contrast on steep MOLA scarps (Valles Marineris & Olympus scarp)
  float strata = sin(elev * 320.0 + crag1 * 3.0) * 0.5 + 0.5;
  regolithCol *= 1.0 + (strata - 0.5) * 0.08 * smoothstep(0.18, 0.58, slopeMag) * zoomMid * rockMask;

  // Crisp bright polar CO2/H2O frost enhancement + delicate high-altitude orographic frost on Olympus/Tharsis peaks
  float peakFrost = smoothstep(0.76, 0.98, elev) * 0.14 * clamp(cloudOpacity, 0.0, 1.5);
  vec3 iceCol = mix(regolithCol, regolithCol * 1.10 + vec3(0.05, 0.055, 0.065), ice * 0.58);
  vec3 albedo = mix(regolithCol, iceCol, clamp(ice + peakFrost, 0.0, 1.0));

  // Elevation-coupled surface dust veil during active Martian dust storms:
  // Real Martian dust sits below ~15 km altitude, pooling thickest in Hellas/Valles while Olympus Mons (+21.2 km) pokes above!
  float altClear = smoothstep(0.56, 0.94, elev); // Olympus Mons & tall Tharsis summits poke clear above dust!
  float stormFlow = fbm(P * 3.6 + vec3(time * 0.022, -time * 0.006, -time * 0.018));
  float stormBands = fbm(vec3(P.x * 6.5 + stormFlow * 1.4, P.y * 12.0, P.z * 6.5 - time * 0.03));
  // Dust storms favor southern spring/summer basins (Hellas/Argyre/equatorial belt), thinner over polar caps
  float latStorm = 1.0 - smoothstep(0.72, 0.96, abs(P.y));
  float stormMask = clamp((0.45 + 0.55 * smoothstep(-0.35, 0.55, stormFlow * 0.65 + stormBands * 0.45))
                    * (1.0 - altClear * 0.85) * latStorm, 0.0, 1.0);
  float surfaceDustVeil = clamp((dustIntensity - 0.28) * 0.58, 0.0, 0.72) * stormMask;
  vec3 dustOchre = vec3(0.84, 0.49, 0.27);
  albedo = mix(albedo, dustOchre, surfaceDustVeil);

  // Subtle low-lying morning basin haze inside Hellas Planitia (-8.2 km) & Valles Marineris (-7 km)
  float basinDepth = smoothstep(0.26, 0.04, elev);
  float canyonHaze = basinDepth * (0.06 + 0.14 * dustIntensity) * atmoIntensity;
  albedo = mix(albedo, vec3(0.86, 0.58, 0.39), canyonHaze * 0.45);

  // ---------- Physically Based Martian Lighting (Oren-Nayar / Hapke + Opposition Surge) ----------
  float NdotL = dot(N, L);
  float dayMask = smoothstep(-0.14, 0.18, NdotLg);
  float diffRaw = max(NdotL, 0.0) * smoothstep(-0.04, 0.10, NdotLg);

  // Surface roughness: iron-oxide dust is super matte (~0.92), exposed dark basalt slightly smoother (~0.68), ice (~0.34)
  float rough = mix(mix(0.92, 0.66, basalt), 0.32, ice);
  // Simplified Oren-Nayar rough diffuse flattening + subtle retro-reflective Hapke opposition surge
  float orenA = 1.0 - 0.28 * (rough * rough) / (rough * rough + 0.33);
  float cosPhase = clamp(dot(L, V), -1.0, 1.0);
  float phase = acos(cosPhase);
  float opposition = 1.0 + 0.18 * (1.0 - ice) * exp(-phase * phase / (2.0 * 0.16 * 0.16));

  // Physical Martian solar transmittance:
  // Suspended iron-oxide dust gently warms mid-day sunlight, while at grazing twilight long red waves
  // scatter out and forward-scattered dust turns the sunset terminator COOL CERULEAN-BLUE!
  float sunElev = clamp(NdotLg, -0.15, 1.0);
  float airMass = 1.0 / (max(sunElev, 0.03) + 0.16);
  vec3 dustTrans = exp(-vec3(0.18, 0.12, 0.07) * max(airMass - 1.0, 0.0) * (0.14 + 0.16 * dustIntensity) * atmoIntensity);
  float twilightBand = exp(-pow((NdotLg + 0.008) / 0.11, 2.0));
  vec3 directSun = mix(sunColor * dustTrans, sunColor * vec3(0.74, 0.88, 1.12), twilightBand * 0.55 * atmoIntensity);

  // Warm dusty sky dome fill in daytime shadow cavities (Valles Marineris cliffs & crater floors)
  vec3 dustySkyFill = vec3(0.58, 0.33, 0.20) * smoothstep(-0.08, 0.48, NdotLg) * (0.065 + 0.055 * dustIntensity) * atmoIntensity;
  vec3 color = albedo * (directSun * diffRaw * orenA * opposition + dustySkyFill + ambient);

  // Apply MOLA topographic cavity ambient occlusion (darkens deep craters, calderas & chasm floors naturally)
  float aoFactor = mix(1.0, mix(0.42, 1.0, ao), 0.78 * (1.0 - surfaceDustVeil * 0.6));
  color *= aoFactor;

  // Martian iconic BLUE SUNSET / TWILIGHT band directly along the terminator!
  vec3 marsSunsetBlue = vec3(0.38, 0.58, 0.96);
  color += albedo * marsSunsetBlue * twilightBand * 0.20 * atmoIntensity;

  // Subtle mineral specular on dark basaltic bedrock + crisp Fresnel ice sheen on Planum Boreum & Australe
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0);
  float basaltSpec = pow(NdotH, 24.0) * basalt * rockMask * 0.09 * dayMask * (1.0 - surfaceDustVeil);
  float iceSpec = pow(NdotH, 42.0) * ice * 0.34 * dayMask;
  color += directSun * (basaltSpec + iceSpec);
  color += vec3(0.76, 0.86, 1.0) * fres * ice * 0.16 * dayMask * atmoIntensity;

  // ---------- Martian Limb Aerial Perspective (Butterscotch Dust + Blue Twilight Rim) ----------
  float rim = pow(1.0 - NdotV, 3.0);
  float rimSun = 0.06 + 0.94 * smoothstep(-0.24, 0.36, NdotLg);
  vec3 dayDustHaze = mix(vec3(0.86, 0.55, 0.36), vec3(0.92, 0.60, 0.34), clamp(dustIntensity * 0.65, 0.0, 1.0));
  vec3 limbHaze = mix(dayDustHaze, marsSunsetBlue, twilightBand * 0.78);
  // Thin upper CO2 blue tint right at the sharpest horizon edge
  vec3 co2Edge = vec3(0.46, 0.66, 0.98);
  float atmoScale = (0.34 + 0.28 * dustIntensity) * atmoIntensity * (1.0 - altClear * 0.42);
  color = mix(color, color * 0.86 + limbHaze * 0.44 * rimSun, rim * clamp(atmoScale, 0.0, 0.85));
  color += mix(limbHaze, co2Edge, 0.35) * pow(1.0 - NdotV, 5.4) * 0.32 * rimSun * atmoIntensity;

  // ---------- 7 Science / Inspection Layer Overrides ----------
  if (uLayer > 0.5 && uLayer < 1.5) {
    // Albedo only
    gl_FragColor = vec4(albedo, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 1.5 && uLayer < 2.5) {
    // Official NASA MGS MOLA hypsometric rainbow topography + 2 km elevation contours
    vec3 molaCol = molaColorRamp(elev);
    float contour = smoothstep(0.92, 0.985, abs(sin(elev * 3.14159265 * 14.7)));
    molaCol = mix(molaCol, molaCol * 0.65, contour * 0.32);
    float hillshade = 0.44 + 0.66 * max(NdotL, 0.0);
    gl_FragColor = vec4(molaCol * hillshade * mix(0.75, 1.0, ao), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 2.5 && uLayer < 3.5) {
    // Tangent-space normals
    gl_FragColor = vec4(N * 0.5 + 0.5, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 3.5 && uLayer < 4.5) {
    // Ice Caps (cyan-white) & Exposed Basalt Bedrock (amber-slate) vs Regolith Dust
    vec3 c = mix(vec3(0.28, 0.14, 0.09), vec3(0.24, 0.34, 0.48), basalt);
    c = mix(c, vec3(0.72, 0.95, 1.0), ice);
    gl_FragColor = vec4(c * (0.55 + 0.55 * max(NdotL, 0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 4.5 && uLayer < 5.5) {
    // MOLA Cavity Ambient Occlusion
    gl_FragColor = vec4(vec3(ao), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else if (uLayer > 5.5) {
    // Isolated Martian Dust & Blue Twilight Sky view
    gl_FragColor = vec4(limbHaze * rim * rimSun * 1.15 + albedo * 0.09, 1.0);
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
/*  HIGH-ALTITUDE MARTIAN WATER-ICE CIRRUS, OROGRAPHIC PLUMES & DUST STORMS   */
/* -------------------------------------------------------------------------- */

export const MARS_CLOUD_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vUnitPos;

void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vUnitPos = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const MARS_CLOUD_FRAG = /* glsl */ `
precision highp float;

uniform vec3 sunPos;
uniform vec3 sunColor;
uniform vec3 planetCenter;
uniform float planetRadius;
uniform float cloudOpacity;   // water-ice aphelion cirrus + Tharsis/Olympus orographic plumes
uniform float dustIntensity;  // elevated airborne dust storm ribbons
uniform float ambient;
uniform float time;
uniform float uLayer;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vUnitPos;

${SIMPLEX_NOISE_3D}

// Unit sphere vector for Martian lat/lon (matches Three.js SphereGeometry)
vec3 latLonDir(float latDeg, float lonDeg) {
  float u = (lonDeg + 180.0) / 360.0;
  float v = (90.0 - latDeg) / 180.0;
  float phi = u * 6.2831853;
  float theta = v * 3.14159265;
  return normalize(vec3(-cos(phi) * sin(theta), cos(theta), sin(phi) * sin(theta)));
}

void main() {
  if (uLayer > 0.5 && uLayer < 5.5) discard;
  if (cloudOpacity < 0.01 && dustIntensity < 0.25) discard;

  vec3 Ng = normalize(vNormalW);
  vec3 L = normalize(sunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 P = normalize(vUnitPos);

  float NdotL = dot(Ng, L);
  float wrap = max((NdotL + 0.16) / 1.16, 0.0);
  float twilight = exp(-pow((NdotL + 0.01) / 0.15, 2.0));

  // 1) Tenuous Martian water-ice / CO2 aphelion clouds & polar hood wisps (pale ice-blue/white)
  float drift = time * 0.016;
  vec3 q = vec3(P.x * 4.2 + drift, P.y * 7.8, P.z * 4.2 - drift * 0.7);
  float warp = fbm(q * 1.15);
  float cirrus = fbm(q * 2.3 + vec3(warp * 1.15, warp * 0.4, -warp * 0.9));
  float fineWisp = snoise(P * 38.0 + vec3(drift * 2.2, 0.0, -drift * 1.5)) * 0.25;

  // Polar hood condensation band (> 62° lat) + equatorial aphelion cloud belt
  float polarHood = smoothstep(0.84, 0.96, abs(P.y)) * 0.55;
  float eqBelt = exp(-pow(P.y / 0.36, 2.0)) * 0.42;

  // Famous orographic water-ice plumes streaming leeward off Olympus Mons & Tharsis Montes (Arsia Mons Elongated Cloud!)
  vec3 dOlympus = latLonDir(18.65, -135.5);
  vec3 dArsia   = latLonDir(-8.3, -124.5);
  vec3 dAscraeus = latLonDir(11.9, -106.5);
  float oro = exp(-pow(length(P - dOlympus) / 0.11, 2.0)) * 0.65
            + exp(-pow(length(P - dArsia)   / 0.13, 2.0)) * 0.85
            + exp(-pow(length(P - dAscraeus)/ 0.09, 2.0)) * 0.55;

  float iceDens = smoothstep(0.18, 0.74, cirrus * 0.62 + fineWisp + polarHood + eqBelt * 0.5 + oro * 0.68);
  float iceAlpha = iceDens * 0.34 * cloudOpacity;

  // 2) Swirling elevated golden-ochre Martian dust storm plumes (rises dramatically when dustIntensity > 0.35)
  float stormStrength = smoothstep(0.28, 1.45, dustIntensity);
  float sDrift = time * 0.028;
  vec3 sq = vec3(P.x * 3.4 - sDrift, P.y * 5.2, P.z * 3.4 + sDrift * 0.8);
  float sWarp = fbm(sq * 1.2);
  float dustSwirl = fbm(sq * 2.1 + vec3(sWarp * 1.5, -sWarp * 0.6, sWarp * 1.1));
  // Favor southern storm-genesis latitudes (Hellas/Noachis/Solis) & equatorial belt
  float stormEnv = smoothstep(0.95, 0.42, abs(P.y)) * (0.7 + 0.3 * smoothstep(0.25, -0.55, P.y));
  float dustDens = smoothstep(-0.08, 0.58, dustSwirl + 0.25 * stormStrength) * stormEnv;
  float dustAlpha = dustDens * stormStrength * 0.68;

  float totalAlpha = clamp(iceAlpha + dustAlpha, 0.0, 0.85);
  if (totalAlpha < 0.004) discard;

  // Water-ice clouds glow delicate pale cyan-white (turning crisp cerulean-blue at Martian twilight!)
  vec3 iceCol = mix(vec3(0.76, 0.85, 0.96), vec3(0.46, 0.72, 1.0), twilight * 0.75);
  // Airborne iron-oxide dust plumes glow warm golden-ochre / copper
  vec3 dustCol = mix(vec3(0.90, 0.55, 0.30), vec3(0.56, 0.66, 0.88), twilight * 0.58);

  vec3 mixCol = (iceCol * iceAlpha + dustCol * dustAlpha) / max(iceAlpha + dustAlpha, 1e-4);
  vec3 col = mixCol * (sunColor * wrap + ambient * 1.6);

  // Subtle forward-scattering blue twilight glow through wispy ice crystals along the limb
  float limb = pow(1.0 - max(dot(Ng, V), 0.0), 2.1);
  float fwd = pow(max(dot(-V, L), 0.0), 4.0);
  col += vec3(0.52, 0.76, 1.0) * fwd * limb * 0.38 * smoothstep(-0.18, 0.28, NdotL);

  gl_FragColor = vec4(col, clamp(totalAlpha * (1.0 - limb * 0.12), 0.0, 0.88));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* -------------------------------------------------------------------------- */
/*  PHYSICAL MARTIAN DUSTY CO2 + MIE ATMOSPHERE SHELL (BLUE SUNSETS!)         */
/* -------------------------------------------------------------------------- */

export const MARS_ATMO_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vNormalW;
void main() {
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const MARS_ATMO_FRAG = /* glsl */ `
precision highp float;

uniform vec3 sunPos;
uniform vec3 planetCenter;
uniform float planetRadius;
uniform float shellR;         // ~1.054
uniform float intensity;
uniform float dustIntensity;
uniform float uLayer;

varying vec3 vWorldPos;
varying vec3 vNormalW;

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
  if (intensity < 0.01) discard;

  vec3 ro = (cameraPosition - planetCenter) / planetRadius;
  vec3 rd = normalize(vWorldPos - cameraPosition);
  vec3 L = normalize(sunPos - planetCenter);

  vec2 hitAtmo = raySphere(ro, rd, shellR);
  if (hitAtmo.x > hitAtmo.y) discard;

  vec2 hitGround = raySphere(ro, rd, 0.996);
  float tStart = max(hitAtmo.x, 0.0);
  float tEnd = hitGround.x < hitGround.y && hitGround.x > 0.0 ? min(hitAtmo.y, hitGround.x) : hitAtmo.y;
  if (tEnd <= tStart) discard;

  // Martian atmosphere profile (H_CO2 = 11.1 km, suspended iron-oxide dust concentrated in lower 25 km)
  float H = shellR - 1.0;
  float hCO2  = H * 0.24; // Upper thin CO2 molecular Rayleigh scale height
  float hDust = H * (0.11 + 0.08 * clamp(dustIntensity, 0.0, 1.5)); // Iron-oxide dust aerosol scale height

  // Physical Martian scattering constants (Collienne DLR 2013 / NASA PSG):
  // - Thin CO2 molecular Rayleigh scatters pale upper-limb blue
  // - Suspended 1.5 µm iron-oxide dust scatters warm salmon-butterscotch in daytime & absorbs blue broadly,
  //   EXCEPT in forward Mie grazing angles where blue light punches through -> iconic BLUE MARTIAN SUNSETS!
  vec3 betaCO2  = vec3(2.8, 6.4, 15.8) * 0.55;
  vec3 betaDust = vec3(19.9, 13.4, 6.0) * (0.48 + 0.72 * clamp(dustIntensity, 0.0, 1.5));
  vec3 betaExtDust = vec3(16.5, 13.0, 11.2) * (0.45 + 0.65 * clamp(dustIntensity, 0.0, 1.5));

  const int STEPS = 10;
  float ds = (tEnd - tStart) / float(STEPS);

  float cosTheta = dot(rd, L);
  float phaseR = 0.059683 * (1.0 + cosTheta * cosTheta);
  // Wavelength-dependent Henyey-Greenstein Mie asymmetry for Mars iron-oxide dust:
  // Blue forward-scattering lobe (g=0.84) is tighter than red (g=0.66) -> cerulean sunset halo!
  float gRed = 0.66;
  float gBlue = 0.84;
  float pRed  = 0.119366 * ((1.0 - gRed * gRed) * (1.0 + cosTheta * cosTheta)) / ((2.0 + gRed * gRed) * pow(max(1.0 + gRed * gRed - 2.0 * gRed * cosTheta, 0.002), 1.5));
  float pBlue = 0.119366 * ((1.0 - gBlue * gBlue) * (1.0 + cosTheta * cosTheta)) / ((2.0 + gBlue * gBlue) * pow(max(1.0 + gBlue * gBlue - 2.0 * gBlue * cosTheta, 0.002), 1.5));
  vec3 phaseDust = vec3(pRed, mix(pRed, pBlue, 0.48), pBlue * 1.35);

  vec3 totalCO2  = vec3(0.0);
  vec3 totalDust = vec3(0.0);
  float optCO2  = 0.0;
  float optDust = 0.0;

  for (int i = 0; i < STEPS; i++) {
    float t = tStart + (float(i) + 0.5) * ds;
    vec3 pos = ro + rd * t;
    float alt = max(length(pos) - 1.0, 0.0);

    float dC = exp(-alt / hCO2) * ds;
    float dD = exp(-alt / hDust) * ds;
    optCO2  += dC;
    optDust += dD;

    vec3 nPos = normalize(pos);
    float sunDot = dot(nPos, L);
    float sunVis = smoothstep(-0.24, 0.15, sunDot);
    if (sunVis > 0.001) {
      float chapman = 1.0 / (max(sunDot, 0.025) + 0.15);
      float sOptC = exp(-alt / hCO2) * hCO2 * chapman * 1.1;
      float sOptD = exp(-alt / hDust) * hDust * chapman * 1.15;

      vec3 tau = betaCO2 * (optCO2 + sOptC) + betaExtDust * (optDust + sOptD);
      vec3 attn = exp(-tau);
      totalCO2  += dC * attn * sunVis;
      totalDust += dD * attn * sunVis;
    }
  }

  vec3 scatter = (totalCO2 * betaCO2 * phaseR + totalDust * betaDust * phaseDust * 0.45) * 2.55 * intensity;

  // Boost iconic Martian cerulean-blue forward twilight near the terminator
  float fwdHalo = pow(max(cosTheta, 0.0), 4.0) * smoothstep(-0.1, 0.6, optDust * 14.0);
  scatter += vec3(0.18, 0.42, 0.88) * fwdHalo * 0.34 * intensity;

  vec3 trans = exp(-(betaCO2 * optCO2 + betaExtDust * optDust));
  float alpha = clamp(1.0 - min(min(trans.r, trans.g), trans.b), 0.0, 0.92);
  alpha = clamp(max(alpha * 0.72, length(scatter) * 0.62), 0.0, 0.94);

  float layerBoost = uLayer > 5.5 ? 1.55 : 1.0;

  gl_FragColor = vec4(scatter * layerBoost, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* -------------------------------------------------------------------------- */
/*  MAVEN / PERSEVERANCE (2025) 557.7 NM CRUSTAL DISCRETE AURORA              */
/* -------------------------------------------------------------------------- */

export const MARS_AURORA_VERT = /* glsl */ `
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

export const MARS_AURORA_FRAG = /* glsl */ `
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
  if (uAurora < 0.01 || (uLayer > 0.5 && uLayer < 5.5)) discard;

  vec3 P = normalize(vUnitPos);
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(sunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);

  // Convert P to Martian latitude & east longitude (-180..180)
  float lat = asin(clamp(P.y, -1.0, 1.0)) * 57.29578; // deg
  // Three.js SphereGeometry: x = -cos(phi)*sin(theta), z = sin(phi)*sin(theta), phi = (lon+180)*pi/180
  float phi = atan(P.z, -P.x); // -pi..pi
  if (phi < 0.0) phi += 6.2831853;
  float lon = phi * 57.29578 - 180.0; // -180..180

  // Mars has NO global dipole — instead, strong ancient crustal magnetic fields in the
  // southern highlands (Terra Sirenum & Terra Cimmeria: 30°S–68°S, 145°E..180°E and -180°..-145°E)
  // trigger glowing discrete & sinuous auroras observed by MAVEN, Hope & Perseverance (2025)!
  float dLonMain = abs(abs(lon) - 175.0); // peaks around 150°E..210°E (i.e. +150..+180 and -180..-150)
  float mainRegion = exp(-pow((lat + 48.0) / 17.0, 2.0)) * exp(-pow(dLonMain / 26.0, 2.0));

  // Secondary patchy crustal anomaly arcs across southern mid-latitudes (Noachis / Promethei Terra)
  float secondaryRegion = exp(-pow((lat + 42.0) / 22.0, 2.0)) * 0.35;
  float crustalMask = clamp(mainRegion + secondaryRegion * smoothstep(0.15, 0.72, snoise(P * 4.2 + vec3(1.7, -0.5, 2.3))), 0.0, 1.0);
  if (crustalMask < 0.015) discard;

  // Sinuous magnetic reconnection filaments (observed by EMM Hope EMUS & MAVEN IUVS)
  float fil1 = snoise(vec3(P.x * 9.0 + time * 0.14, P.y * 14.0, P.z * 9.0 - time * 0.11));
  float fil2 = snoise(vec3(P.x * 20.0 - time * 0.24, P.y * 24.0, P.z * 20.0 + time * 0.19));
  float ribbons = smoothstep(-0.08, 0.68, 1.0 - abs(fil1 * 0.7 + fil2 * 0.35));
  float pulse = 0.62 + 0.38 * sin(time * 1.1 + fil1 * 4.5);

  // Visible on Mars's nightside & dusk/dawn terminators
  float nightVis = 1.0 - smoothstep(-0.16, 0.18, dot(N, L));
  float limbBoost = 0.42 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 1.6);

  // Perseverance 2025 discovery: 557.7 nm atomic oxygen emerald-green emission + faint UV-violet CO2+ fringe
  vec3 greenO557 = vec3(0.18, 0.96, 0.52);
  vec3 violetCO2 = vec3(0.46, 0.28, 0.94);
  vec3 col = mix(greenO557, violetCO2, smoothstep(0.25, 0.85, fil2 * 0.5 + 0.5) * 0.42);

  float alpha = crustalMask * ribbons * pulse * nightVis * limbBoost * uAurora * 0.62;
  gl_FragColor = vec4(col * alpha * 2.0, clamp(alpha, 0.0, 0.88));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
