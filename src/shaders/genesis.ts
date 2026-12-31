/**
 * GLSL Shaders for SOL Genesis Mode — Cinema / IMAX / JWST / ALMA Edition:
 * - 3D Procedural Bump/Normal Mapping + Voronoi Impact Craters + Oren-Nayar & Minnaert Lighting
 * - 32-Step IGN-Dithered Raymarched Volumetric Protoplanetary Disk with Mie/Rayleigh Scattering
 * - All 8 Distinct World Shaders (Mercury, Venus, Earth w/ GGX Glint, Mars, Jupiter w/ K-H Festoons,
 *   Saturn w/ Real-Time Ring Shadow Projection, Uranus, Neptune w/ Great Dark Spot) + Molten Protoplanets
 * - Boiling Photosphere with Faculae, Sunspots & Chromospheric Limb + Organic K-Corona Streamers
 * - Sub-Pixel Spectral Starfield & Great Rift Milky Way Backdrop + Cassini Phase-Scattered Rings
 */

const NOISE_AND_CRATERS_GLSL = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x),
          mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
          mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float s = 0.0;
    float a = 0.52;
    for (int i = 0; i < 5; i++) {
      s += a * noise3(p);
      p = p * 2.06 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return s;
  }

  // 3D Voronoi cellular impact craters: returns height profile (depressed bowl + raised rim)
  float craterField(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    float minD = 1.6;
    for (int z = -1; z <= 1; z++) {
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec3 g = vec3(float(x), float(y), float(z));
          vec3 o = hash33(i + g);
          vec3 diff = g + o - f;
          float d = length(diff);
          minD = min(minD, d);
        }
      }
    }
    float bowl = smoothstep(0.05, 0.44, minD);
    float rim = exp(-pow((minD - 0.48) / 0.08, 2.0)) * 0.34;
    return bowl * 0.85 + rim;
  }

  // Oren-Nayar rough-surface diffuse (authentic powdery lunar/asteroid/Martian regolith)
  float orenNayar(vec3 N, vec3 L, vec3 V, float roughness) {
    float ndl = max(dot(N, L), 0.0);
    if (ndl <= 0.0) return 0.0;
    float ndv = max(dot(N, V), 0.001);
    float s2 = roughness * roughness;
    float A = 1.0 - 0.5 * (s2 / (s2 + 0.33));
    float B = 0.45 * (s2 / (s2 + 0.09));
    vec3 lp = L - N * ndl;
    vec3 vp = V - N * ndv;
    float lpLen = length(lp);
    float vpLen = length(vp);
    float cosPhi = (lpLen > 1e-4 && vpLen > 1e-4) ? max(dot(lp, vp) / (lpLen * vpLen), 0.0) : 0.0;
    float sinAlpha = sqrt(max(1.0 - min(ndl, ndv) * min(ndl, ndv), 0.0));
    float tanBeta = sqrt(max(1.0 - max(ndl, ndv) * max(ndl, ndv), 0.0)) / max(max(ndl, ndv), 0.01);
    return ndl * (A + B * cosPhi * sinAlpha * min(tanBeta, 2.0));
  }

  // Scale-invariant, anti-aliased procedural bump normal (never explodes on distant/small spheres)
  vec3 perturbNormal(vec3 N, vec3 worldPos, float height, float strength) {
    vec3 dPosX = dFdx(worldPos);
    vec3 dPosY = dFdy(worldPos);
    float dHx = dFdx(height);
    float dHy = dFdy(height);
    vec3 r1 = cross(dPosY, N);
    vec3 r2 = cross(N, dPosX);
    float det = dot(dPosX, r1);
    float pixSize = max(length(dPosX), length(dPosY));
    if (abs(det) < 1e-8 || pixSize < 1e-6) return N;
    float aaFade = 1.0 - smoothstep(0.05, 0.22, max(abs(dHx), abs(dHy)));
    vec3 surfGrad = sign(det) * (dHx * r1 + dHy * r2) / abs(det);
    vec3 offset = surfGrad * (pixSize * strength * aaFade);
    float len = length(offset);
    if (len > 0.32) offset *= 0.32 / len;
    return normalize(N - offset);
  }
`;

export const GENESIS_CLOUD_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

/** Volumetric 3D Molecular Cloud Nebula Envelope (JWST Pillars-style backlit dust clouds) */
export const GENESIS_CLOUD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTimelineT;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  ${NOISE_AND_CRATERS_GLSL}

  void main() {
    float cloudAmt = 1.0 - smoothstep(0.10, 0.34, uTimelineT);
    if (cloudAmt < 0.004) discard;

    vec3 p = normalize(vLocalPos);
    vec3 warp = vec3(
      fbm3(p * 2.4 + vec3(uTime * 0.012, 0.0, 0.0)),
      fbm3(p * 2.4 + vec3(4.2, -uTime * 0.010, 1.7)),
      fbm3(p * 2.4 + vec3(1.1, 3.3, uTime * 0.014))
    );
    float dens = fbm3(p * 3.8 + warp * 1.55);
    float ridge = smoothstep(0.35, 0.85, dens);
    float rimLight = smoothstep(0.42, 0.72, dens) * (1.0 - smoothstep(0.72, 0.90, dens));

    float cavity = smoothstep(0.66, 0.96, abs(p.y)) * smoothstep(0.04, 0.18, uTimelineT);
    float ignite = smoothstep(0.02, 0.20, uTimelineT);

    float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float shell = smoothstep(0.0, 0.45, ndv) * (1.0 - smoothstep(0.55, 1.0, ndv) * 0.55);

    vec3 coldBok = vec3(0.04, 0.06, 0.14);
    vec3 copperRidge = mix(vec3(0.34, 0.16, 0.12), vec3(1.18, 0.50, 0.18), ignite);
    vec3 backlitGold = vec3(1.55, 0.88, 0.42) * rimLight * ignite * 0.55;
    vec3 ionizedTeal = vec3(0.18, 0.52, 0.88);

    vec3 col = mix(coldBok, copperRidge, ridge) + backlitGold;
    col = mix(col, ionizedTeal, cavity * 0.65);

    float alpha = ridge * shell * cloudAmt * (1.0 - cavity * 0.55) * 0.38;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const GENESIS_DISK_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const GENESIS_DISK_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTimelineT;
  uniform float uLayer;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float s = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 6; i++) {
      s += a * vnoise(p);
      p = rot * p * 2.05 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return s;
  }

  void main() {
    float diskPresence = 1.0 - smoothstep(0.45, 0.66, uTimelineT);
    if (diskPresence < 0.004) discard;

    vec2 xz = vWorldPos.xz;
    float r = length(xz);
    float rMin = 8.5;
    float rMax = 166.0;
    if (r < 6.0 || r > rMax) discard;

    float ang = atan(xz.y, xz.x);
    float omega = 0.50 / pow(max(r * 0.055, 0.35), 1.5);
    float swirlAng = ang - uTime * omega + 3.6 * log(max(r * 0.045, 0.22));

    vec2 p1 = vec2(cos(swirlAng), sin(swirlAng)) * (r * 0.044);
    vec2 p2 = vec2(cos(swirlAng * 2.0 - uTime * 0.025), sin(swirlAng * 2.0 - uTime * 0.025)) * (r * 0.095);
    vec2 p3 = vec2(cos(ang - uTime * omega * 0.55), sin(ang - uTime * omega * 0.55)) * (r * 0.026);

    float n1 = fbm(p1 + vec2(uLayer * 4.7, uTime * 0.006));
    float n2 = fbm(p2 - vec2(uTime * 0.010, uLayer * 2.9));
    float wisps = smoothstep(0.20, 0.86, n1 * 0.60 + n2 * 0.40);

    float spiralWake = 0.5 + 0.5 * sin(2.0 * (ang - uTime * 0.14) + 5.2 * log(max(r * 0.04, 0.2)) + n1 * 1.8);
    float fineRings = 0.5 + 0.5 * sin(r * 0.68 + n1 * 2.8);

    float gapStrength = smoothstep(0.14, 0.42, uTimelineT) * 0.88;
    float g1 = 1.0 - gapStrength * exp(-pow((r - 24.0) / 1.8, 2.0));
    float g2 = 1.0 - gapStrength * exp(-pow((r - 33.0) / 2.4, 2.0));
    float g3 = 1.0 - gapStrength * exp(-pow((r - 60.0) / 4.6, 2.0));
    float g4 = 1.0 - gapStrength * exp(-pow((r - 80.0) / 4.2, 2.0));
    float g5 = 1.0 - gapStrength * exp(-pow((r - 104.0) / 3.8, 2.0));
    float gaps = g1 * g2 * g3 * g4 * g5;

    float innerEdge = smoothstep(rMin, rMin + 6.5, r);
    float outerEdge = 1.0 - smoothstep(rMax - 54.0, rMax, r);
    float radialFalloff = pow(clamp(1.0 - (r - rMin) / (rMax - rMin), 0.0, 1.0), 1.02);

    float frost = smoothstep(43.0, 61.0, r);
    float ignite = smoothstep(0.02, 0.20, uTimelineT);
    float subRim = exp(-pow((r - 13.5) / 4.2, 2.0)) * ignite;

    vec3 coreWhiteGold = mix(vec3(0.55, 0.24, 0.14), vec3(2.20, 1.42, 0.68), ignite);
    vec3 warmAmber = mix(vec3(0.24, 0.14, 0.16), vec3(0.98, 0.50, 0.19), ignite);
    vec3 frostRim = vec3(0.58, 0.74, 0.94);
    vec3 outerIce = mix(vec3(0.08, 0.11, 0.22), vec3(0.20, 0.36, 0.64), ignite);
    vec3 darkDust = vec3(0.025, 0.018, 0.018);

    float coreGlow = exp(-(r - 9.0) * 0.072) * ignite;
    vec3 col = mix(mix(warmAmber, coreWhiteGold, clamp(coreGlow * 1.45, 0.0, 1.0)), outerIce, frost);
    float frostHighlight = exp(-pow((r - 52.0) / 5.5, 2.0)) * ignite * 0.28;
    col = mix(col, frostRim, frostHighlight);
    col += vec3(1.5, 0.95, 0.45) * subRim * 0.55;
    col *= (0.68 + 0.32 * fineRings + 0.22 * spiralWake);

    float darkLane = smoothstep(0.44, 0.76, fbm(p3 + vec2(uLayer * 2.1, 1.3)));
    col = mix(col, darkDust, darkLane * (0.48 + 0.28 * frost));
    col *= mix(0.52, 1.42, wisps);

    // Forward scattering brightens near-side grains at grazing angles.
    vec3 sight = normalize(cameraPosition - vWorldPos);
    float mu = dot(normalize(vWorldPos), sight);
    float phaseHG = 0.84 / pow(1.16 - 0.8 * mu, 1.5);
    col *= mix(1.0, phaseHG, 0.32 * ignite);
    float layerWeight = mix(0.38, 0.16, abs(uLayer));
    float alpha = innerEdge * outerEdge * (0.24 + 0.70 * wisps) * (0.28 + 0.72 * radialFalloff) * gaps * diskPresence * layerWeight;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const GENESIS_STAR_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;
  void main() {
    vPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

/** Boiling Photosphere with Dual-Layer Granulation, Faculae, Magnetic Sunspots & Chromospheric Limb */
export const GENESIS_STAR_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTimelineT;
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;

  ${NOISE_AND_CRATERS_GLSL}

  void main() {
    vec3 n = normalize(vPos);
    float redGiant = smoothstep(0.88, 0.93, uTimelineT) * (1.0 - smoothstep(0.955, 0.975, uTimelineT));
    float whiteDwarf = smoothstep(0.96, 0.985, uTimelineT);
    float tTauri = smoothstep(0.05, 0.18, uTimelineT) * (1.0 - smoothstep(0.32, 0.50, uTimelineT));

    float cellScale = mix(7.2, 2.9, redGiant);
    float warp = fbm3(n * 3.4 + vec3(uTime * 0.06, -uTime * 0.05, 0.0));
    float granules = fbm3(n * cellScale + warp * 1.15 + vec3(0.0, uTime * 0.12, uTime * 0.08));
    float fine = noise3(n * (cellScale * 3.4) - vec3(uTime * 0.20, 0.0, uTime * 0.14));

    // Bright photospheric magnetic faculae ridges + dark sunspot umbra/penumbra
    float spotNoise = fbm3(n * 4.0 + vec3(2.1, uTime * 0.028, 5.4));
    float penumbra = smoothstep(0.65, 0.74, spotNoise) * (0.32 + 0.58 * tTauri);
    float umbra = smoothstep(0.73, 0.81, spotNoise) * (0.45 + 0.55 * tTauri);
    float faculae = smoothstep(0.56, 0.65, spotNoise) * (1.0 - penumbra) * (1.0 - whiteDwarf);

    float ignite = smoothstep(0.02, 0.18, uTimelineT);
    float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    // Eddington solar limb darkening + chromospheric crimson-gold Fresnel edge
    float limb = pow(ndv, 0.56);
    float chromoRim = pow(1.0 - ndv, 3.6);

    vec3 coreCol = mix(vec3(1.10, 0.30, 0.07), vec3(2.75, 2.22, 1.50), ignite);
    vec3 rimCol = mix(vec3(0.52, 0.10, 0.02), vec3(1.68, 0.58, 0.12), ignite);
    vec3 chromoCol = mix(vec3(1.20, 0.22, 0.04), vec3(2.10, 0.52, 0.14), ignite);

    coreCol = mix(coreCol, vec3(2.35, 0.52, 0.10), redGiant);
    rimCol = mix(rimCol, vec3(0.78, 0.06, 0.015), redGiant);
    chromoCol = mix(chromoCol, vec3(1.90, 0.16, 0.03), redGiant);

    coreCol = mix(coreCol, vec3(2.75, 3.20, 4.15), whiteDwarf);
    rimCol = mix(rimCol, vec3(0.72, 1.48, 2.95), whiteDwarf);
    chromoCol = mix(chromoCol, vec3(0.95, 1.85, 3.40), whiteDwarf);

    vec3 col = mix(rimCol, coreCol, limb);
    col *= (0.72 + 0.38 * granules + 0.20 * fine);
    col += coreCol * faculae * 0.26;
    col *= (1.0 - penumbra * 0.35 - umbra * 0.58) * (1.0 - whiteDwarf) + whiteDwarf;
    col += chromoCol * chromoRim * 0.65;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const GENESIS_CORONA_VERT = /* glsl */ `
  uniform float uScale;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mvCenter.xy += position.xy * uScale;
    gl_Position = projectionMatrix * mvCenter;
  }
`;

/** Organic K-Corona Streamer Plumes + Subtle Cinema Anamorphic Flare */
export const GENESIS_CORONA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTimelineT;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ang = atan(p.y, p.x);
    float p1 = 0.78 + 0.22 * sin(ang * 3.0 + uTime * 0.10) * cos(ang * 7.0 - uTime * 0.07);
    float p2 = 0.84 + 0.16 * sin(ang * 13.0 - uTime * 0.16 + r * 2.5);
    float p3 = 0.90 + 0.10 * cos(ang * 23.0 + uTime * 0.21);
    float streamers = p1 * p2 * p3;

    float ignite = smoothstep(0.02, 0.22, uTimelineT);
    float redGiant = smoothstep(0.88, 0.93, uTimelineT) * (1.0 - smoothstep(0.955, 0.975, uTimelineT));
    float whiteDwarf = smoothstep(0.96, 0.985, uTimelineT);

    vec3 innerCol = mix(vec3(0.95, 0.28, 0.07), vec3(1.85, 1.32, 0.72), ignite);
    vec3 outerCol = mix(vec3(0.65, 0.16, 0.04), vec3(1.32, 0.68, 0.26), ignite);
    innerCol = mix(innerCol, vec3(1.58, 0.34, 0.06), redGiant);
    outerCol = mix(outerCol, vec3(1.10, 0.16, 0.03), redGiant);
    innerCol = mix(innerCol, vec3(0.80, 1.25, 2.10), whiteDwarf);
    outerCol = mix(outerCol, vec3(0.38, 0.74, 1.55), whiteDwarf);

    vec3 col = mix(innerCol, outerCol, smoothstep(0.12, 0.68, r));

    float inner = exp(-r * 4.8) * 0.95;
    float outer = exp(-r * 2.2) * 0.28 * streamers;
    float edge = 1.0 - smoothstep(0.60, 1.0, r);
    // Refined horizontal cinema anamorphic lens streak
    float anamorphic = exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 2.5) * (0.20 + 0.08 * sin(uTime * 1.2));
    vec3 streakCol = mix(vec3(1.15, 0.84, 0.50), vec3(0.70, 0.95, 1.40), whiteDwarf);

    float alpha = clamp((inner + outer) * edge * (0.36 + 0.56 * ignite) + anamorphic * 0.34 * ignite, 0.0, 1.0);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col + streakCol * anamorphic * 0.48, alpha);
  }
`;

export const GENESIS_JET_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vY;
  void main() {
    vUv = uv;
    vY = position.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Bipolar T-Tauri Jets with Pulsing Herbig-Haro Magnetic Shock Knots */
export const GENESIS_JET_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTimelineT;
  varying vec2 vUv;
  varying float vY;

  void main() {
    float jetPower = smoothstep(0.05, 0.14, uTimelineT) * (1.0 - smoothstep(0.24, 0.36, uTimelineT));
    if (jetPower < 0.01) discard;

    float dist = abs(vY) / 72.0;
    float spread = mix(0.28, 1.0, pow(dist, 0.75));
    float radial = 1.0 - abs(vUv.x - 0.5) * 2.0 / spread;
    radial = pow(clamp(radial, 0.0, 1.0), 2.4);

    float knots = 0.55 + 0.45 * pow(0.5 + 0.5 * sin(dist * 22.0 - uTime * 2.8), 3.0);
    float coreBeam = pow(clamp(1.0 - abs(vUv.x - 0.5) * 5.5, 0.0, 1.0), 2.0);
    float fade = smoothstep(0.02, 0.11, dist) * (1.0 - smoothstep(0.38, 1.0, dist));

    vec3 col = mix(vec3(0.42, 0.84, 1.85), vec3(1.65, 0.96, 0.44), clamp(1.0 - dist * 1.5, 0.0, 1.0));
    col += vec3(0.82, 0.98, 1.75) * coreBeam * knots * 0.55;

    float alpha = (radial * 0.75 + coreBeam * 0.35) * fade * knots * jetPower * 0.42;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const GENESIS_NEBULA_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const GENESIS_NEBULA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTimelineT;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  ${NOISE_AND_CRATERS_GLSL}

  void main() {
    float neb = smoothstep(0.935, 0.968, uTimelineT);
    if (neb < 0.005) discard;

    vec3 n = normalize(vLocalPos);
    float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 1.7);
    float wisps = smoothstep(0.28, 0.82, fbm3(n * 4.5 + vec3(uTime * 0.04, -uTime * 0.03, 0.0)));

    vec3 innerOIII = vec3(0.12, 0.96, 1.18);
    vec3 outerHAlpha = vec3(1.32, 0.26, 0.58);
    vec3 col = mix(innerOIII, outerHAlpha, clamp(fresnel * 1.25, 0.0, 1.0));

    float alpha = (0.12 + 0.62 * fresnel) * (0.45 + 0.55 * wisps) * neb * 0.58;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const GENESIS_DUST_VERT = /* glsl */ `
  attribute vec4 aOrbit; // [radius, angle0, yOff, size]
  uniform float uTime;
  uniform float uTimelineT;
  uniform float uPixelRatio;

  varying float vFrost;
  varying float vAlpha;

  void main() {
    float diskPresence = 1.0 - smoothstep(0.48, 0.72, uTimelineT);
    float cloudPuff = pow(1.0 - clamp(uTimelineT / 0.15, 0.0, 1.0), 2.0);

    float r = aOrbit.x * (1.0 + cloudPuff * 0.40);
    float omega = 0.60 / pow(max(r * 0.055, 0.35), 1.45);
    float ang = aOrbit.y + uTime * omega;
    float y = aOrbit.z * (1.0 + cloudPuff * 5.6);

    vec3 worldPos = vec3(cos(ang) * r, y, sin(ang) * r);
    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    vFrost = smoothstep(78.0, 118.0, r);
    vAlpha = diskPresence * (0.28 + 0.44 * smoothstep(0.02, 0.22, uTimelineT));

    float ptSize = aOrbit.w * uPixelRatio * (230.0 / max(-mvPos.z, 12.0));
    gl_PointSize = clamp(ptSize, 0.8, 4.2) * step(0.01, vAlpha);
  }
`;

export const GENESIS_DUST_FRAG = /* glsl */ `
  uniform float uExposure;
  varying float vFrost;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.01) discard;
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float d2 = dot(p, p);
    if (d2 > 1.0) discard;

    vec3 warmDust = vec3(1.26, 0.76, 0.38);
    vec3 icyGrain = vec3(0.48, 0.76, 1.15);
    vec3 col = mix(warmDust, icyGrain, vFrost) * clamp(uExposure, 0.45, 1.35);

    float soft = exp(-d2 * 3.8);
    gl_FragColor = vec4(col, soft * vAlpha);
  }
`;

/** High-Res Smooth Worlds — Distinct Shaders for All 8 Planets + Molten Protoplanets */
export const GENESIS_WORLD_VERT = /* glsl */ `
  attribute vec4 aPosRad;   // [px, py, pz, radius]
  attribute vec4 aThermal;  // [temp_k, spin_phase, kind, alive]

  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vViewDirW;
  varying vec3 vCenterW;
  varying float vRadius;
  varying float vTemp;
  varying float vKind;

  void main() {
    float rad = aPosRad.w * aThermal.w;
    if (rad <= 0.0001) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      vNormalW = vec3(0.0, 1.0, 0.0);
      vWorldPos = vec3(0.0);
      vLocalPos = vec3(0.0);
      vViewDirW = vec3(0.0, 0.0, 1.0);
      vCenterW = vec3(0.0);
      vRadius = 0.0;
      vTemp = 0.0;
      vKind = 0.0;
      return;
    }

    float c = cos(aThermal.y);
    float s = sin(aThermal.y);
    mat3 spinY = mat3(
       c, 0.0,  s,
      0.0, 1.0, 0.0,
      -s, 0.0,  c
    );

    vec3 rotated = spinY * (position * rad);
    vec3 worldPos = aPosRad.xyz + rotated;

    vLocalPos = normalize(position);
    vWorldPos = worldPos;
    vCenterW = aPosRad.xyz;
    vRadius = rad;
    vNormalW = normalize(spinY * normal);
    vViewDirW = normalize(cameraPosition - worldPos);
    vTemp = aThermal.x;
    vKind = aThermal.z;

    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

export const GENESIS_WORLD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTimelineT;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vViewDirW;
  varying vec3 vCenterW;
  varying float vRadius;
  varying float vTemp;
  varying float vKind;

  ${NOISE_AND_CRATERS_GLSL}

  // Physically inspired Planck blackbody magma ramp (deep cherry -> molten orange -> white-hot)
  vec3 blackbodyGlow(float tempK) {
    float t = clamp((tempK - 700.0) / 3100.0, 0.0, 1.0);
    vec3 cherry = vec3(0.95, 0.11, 0.015);
    vec3 magma = vec3(2.25, 0.62, 0.08);
    vec3 incand = vec3(3.25, 2.55, 1.65);
    vec3 c = t < 0.45
      ? mix(vec3(0.0), cherry, t / 0.45)
      : mix(magma, incand, (t - 0.45) / 0.55);
    return c * smoothstep(700.0, 1080.0, tempK);
  }

  void main() {
    vec3 N0 = normalize(vNormalW);
    vec3 V = normalize(vViewDirW);
    vec3 L = normalize(-vWorldPos);
    float rawNdl = dot(N0, L);
    float ndv = max(dot(N0, V), 0.001);
    float fresnel = pow(1.0 - ndv, 3.0);

    float redGiant = smoothstep(0.88, 0.93, uTimelineT) * (1.0 - smoothstep(0.955, 0.975, uTimelineT));
    float whiteDwarf = smoothstep(0.96, 0.985, uTimelineT);
    vec3 starLightCol = mix(vec3(1.0, 0.66, 0.36), vec3(1.0, 0.96, 0.89), smoothstep(0.03, 0.22, uTimelineT));
    starLightCol = mix(starLightCol, vec3(1.35, 0.44, 0.16), redGiant);
    starLightCol = mix(starLightCol, vec3(0.74, 0.91, 1.28), whiteDwarf);

    float dist = length(vCenterW);
    float starBright = clamp(76.0 / max(dist, 12.0), 0.62, 1.92);

    vec3 p = vLocalPos;
    vec3 N = N0;
    vec3 albedo = vec3(0.35);
    vec3 emissive = vec3(0.0);
    vec3 atmoCol = vec3(0.0);
    float spec = 0.0;
    float shadingModel = 0.0; // 0 = Lambert, 1 = Oren-Nayar rough, 2 = Minnaert gas/cloud
    float ringShadow = 1.0;

    if (vKind > 5.5) {
      // URANUS (silky glacial aquamarine + polar hood) vs NEPTUNE (royal cobalt + Great Dark Spot + methane cirrus)
      bool isNeptune = dist > 224.0;
      shadingModel = 2.0;
      float warp = fbm3(p * 3.4);
      float lat = p.y * 6.8 + warp * (isNeptune ? 1.05 : 0.32);
      float band = 0.5 + 0.5 * sin(lat * 2.4);
      float cirrus = smoothstep(0.60, 0.82, fbm3(vec3(p.x * 5.2, p.y * 16.0, p.z * 5.2) + vec3(uTime * 0.02, 0.0, 0.0)));
      if (isNeptune) {
        vec3 darkSpotCenter = normalize(vec3(0.76, -0.32, 0.56));
        float dSpot = length((p - darkSpotCenter) * vec3(1.0, 1.75, 1.0));
        float darkSpot = exp(-dSpot * dSpot * 28.0);
        albedo = mix(vec3(0.05, 0.19, 0.68), vec3(0.16, 0.42, 0.90), band);
        albedo = mix(albedo, vec3(0.02, 0.08, 0.36), darkSpot * 0.72);
        albedo = mix(albedo, vec3(0.92, 0.97, 1.0), cirrus * 0.68);
        atmoCol = vec3(0.18, 0.56, 1.32) * fresnel * max(rawNdl + 0.12, 0.0);
      } else {
        float polarHood = smoothstep(0.55, 0.92, abs(p.y));
        albedo = mix(vec3(0.42, 0.78, 0.84), vec3(0.62, 0.90, 0.93), band * 0.52);
        albedo = mix(albedo, vec3(0.76, 0.95, 0.96), polarHood * 0.42);
        albedo = mix(albedo, vec3(0.90, 0.98, 0.99), cirrus * 0.16);
        atmoCol = vec3(0.45, 0.88, 1.08) * fresnel * max(rawNdl + 0.12, 0.0);
      }
    } else if (vKind > 4.5) {
      // JUPITER (Kelvin-Helmholtz festoons + multi-ringed Great Red Spot) vs SATURN (butterscotch + hexagon + ring shadow)
      bool isSaturn = dist > 142.0;
      shadingModel = 2.0;
      if (isSaturn) {
        float w1 = fbm3(p * 2.5 + vec3(uTime * 0.015, 0.0, 0.0));
        float lat = p.y * 10.5 + w1 * 0.48;
        float b1 = 0.5 + 0.5 * sin(lat * 2.2);
        float b2 = 0.5 + 0.5 * cos(lat * 4.6);
        vec3 champagne = vec3(0.94, 0.87, 0.68);
        vec3 butterscotch = vec3(0.82, 0.69, 0.48);
        vec3 ochreBelt = vec3(0.68, 0.56, 0.39);
        vec3 polarHex = vec3(0.38, 0.49, 0.56);
        albedo = mix(mix(ochreBelt, butterscotch, b1), champagne, b2 * 0.58);
        albedo = mix(albedo, polarHex, smoothstep(0.74, 0.95, abs(p.y)));
        atmoCol = vec3(0.96, 0.84, 0.56) * fresnel * max(rawNdl + 0.10, 0.0) * 0.70;

        // Analytical ring-shadow projection onto Saturn's cloud tops (matches 26.7 deg obliquity in GenesisStage)
        vec3 ringN = normalize(vec3(0.0, cos(0.466), -sin(0.466)));
        float denom = dot(L, ringN);
        if (abs(denom) > 0.02 && vRadius > 0.01) {
          vec3 rel = vWorldPos - vCenterW;
          float tHit = -dot(rel, ringN) / denom;
          if (tHit > 0.0) {
            vec3 hitPt = rel + L * tHit;
            float rNorm = length(hitPt) / vRadius;
            if (rNorm > 1.26 && rNorm < 2.55) {
              float uR = (rNorm - 1.26) / (2.55 - 1.26);
              float cSh = smoothstep(0.0, 0.10, uR) * (1.0 - smoothstep(0.18, 0.24, uR)) * 0.28;
              float bSh = smoothstep(0.20, 0.26, uR) * (1.0 - smoothstep(0.57, 0.61, uR)) * 0.78;
              float aSh = smoothstep(0.65, 0.69, uR) * (1.0 - smoothstep(0.95, 1.0, uR)) * 0.55;
              float fineSh = 0.82 + 0.18 * sin(uR * 85.0);
              ringShadow = 1.0 - clamp((cSh + bSh + aSh) * fineSh, 0.0, 0.82);
            }
          }
        }
      } else {
        float w1 = fbm3(p * 3.8 + vec3(uTime * 0.024, 0.0, 0.0));
        float w2 = fbm3(p * 8.2 + vec3(w1 * 1.6, -uTime * 0.016, w1 * 1.1));
        float festoon = sin(atan(p.z, p.x) * 14.0 + w2 * 3.5) * exp(-pow((p.y - 0.12) / 0.12, 2.0)) * 0.22;
        float lat = p.y * 11.2 + w1 * 1.85 + w2 * 0.65 + festoon;
        float b1 = 0.5 + 0.5 * sin(lat * 2.2);
        float b2 = 0.5 + 0.5 * cos(lat * 4.8 + w2 * 2.5);

        // Multi-ringed Great Red Spot (pale cream collar + deep terracotta vortex eye)
        vec3 grsCenter = normalize(vec3(0.82, -0.34, 0.46));
        vec3 grsDiff = (p - grsCenter) * vec3(1.0, 1.65, 1.0);
        float grsD = length(grsDiff);
        float grsCollar = exp(-pow((grsD - 0.16) / 0.055, 2.0));
        float grsEye = exp(-grsD * grsD * 52.0);
        // White anticyclonic oval south of GRS
        vec3 ovalCenter = normalize(vec3(0.62, -0.52, -0.58));
        float oval = exp(-dot(p - ovalCenter, p - ovalCenter) * 140.0);

        vec3 cream = vec3(0.95, 0.89, 0.76);
        vec3 ochre = vec3(0.78, 0.53, 0.31);
        vec3 sienna = vec3(0.49, 0.24, 0.14);
        vec3 slateFestoon = vec3(0.46, 0.50, 0.58);
        albedo = mix(mix(sienna, ochre, b1), cream, b2 * 0.70);
        albedo = mix(albedo, slateFestoon, clamp(abs(festoon) * 1.8, 0.0, 0.45));
        albedo = mix(albedo, cream, grsCollar * 0.65 + oval * 0.78);
        albedo = mix(albedo, vec3(0.88, 0.29, 0.13), grsEye * 0.90);
        atmoCol = vec3(0.95, 0.76, 0.48) * fresnel * max(rawNdl + 0.10, 0.0) * 0.72;
      }
    } else if (vKind > 3.5) {
      // Distinct MERCURY (< 33) vs VENUS (33..48) vs MARS (>= 48)
      if (dist < 33.0) {
        // MERCURY: High-contrast charcoal-ash cratered regolith + bright ejecta rays
        shadingModel = 1.0;
        float terrain = fbm3(p * 4.8);
        float cBig = craterField(p * 5.8);
        float cSmall = craterField(p * 14.5);
        float height = terrain * 0.38 + cBig * 0.42 + cSmall * 0.20;
        N = perturbNormal(N0, vWorldPos, height, 1.05);
        float ejecta = smoothstep(0.72, 0.94, cBig);
        albedo = mix(vec3(0.18, 0.17, 0.17), vec3(0.52, 0.50, 0.48), terrain * 0.6 + cSmall * 0.4);
        albedo = mix(albedo, vec3(0.74, 0.72, 0.70), ejecta * 0.45);
      } else if (dist < 48.0) {
        // VENUS: Creamy sulfuric-acid cloud deck with V-shaped equatorial chevron bands
        shadingModel = 2.0;
        float lon = atan(p.z, p.x);
        float chevron = sin(lon * 2.0 - abs(p.y) * 5.8 + uTime * 0.04);
        float cloud1 = fbm3(vec3(p.x * 3.5 + uTime * 0.02, p.y * 6.0, p.z * 3.5));
        float cloud2 = fbm3(p * 7.5 + cloud1 * 1.3);
        float swirl = clamp(cloud1 * 0.65 + cloud2 * 0.35 + chevron * 0.10, 0.0, 1.0);
        albedo = mix(vec3(0.78, 0.62, 0.36), vec3(0.97, 0.90, 0.70), swirl);
        atmoCol = vec3(1.10, 0.80, 0.38) * fresnel * (0.18 + 0.82 * max(rawNdl + 0.14, 0.0)) * 0.85;
      } else {
        // MARS: Ferric-ochre highlands, dark Syrtis-Major basalt plains, craters & polar ice caps
        shadingModel = 1.0;
        float terrain = fbm3(p * 4.2 + vec3(0.7, 0.3, 1.1));
        float craters = craterField(p * 6.8) * 0.62 + craterField(p * 15.0) * 0.38;
        float height = terrain * 0.55 + craters * 0.45;
        N = perturbNormal(N0, vWorldPos, height, 0.88);
        vec3 darkBasalt = vec3(0.28, 0.13, 0.09);
        vec3 rustyOchre = vec3(0.84, 0.42, 0.21);
        vec3 dustyGold = vec3(0.92, 0.58, 0.34);
        albedo = mix(darkBasalt, rustyOchre, smoothstep(0.28, 0.64, terrain));
        albedo = mix(albedo, dustyGold, smoothstep(0.66, 0.88, terrain)) * (0.76 + 0.34 * craters);
        albedo = mix(albedo, vec3(0.94, 0.95, 0.98), smoothstep(0.83, 0.93, abs(p.y)));
        atmoCol = vec3(0.98, 0.54, 0.28) * fresnel * (0.12 + 0.68 * max(rawNdl + 0.06, 0.0));
      }
    } else if (vKind > 2.5) {
      // EARTH: Deep bathymetry oceans + GGX sun-glint + lush/arid biomes + 2-layer cyclonic clouds + twilight terminator
      float cont = fbm3(p * 3.1 + vec3(1.4, 0.2, 2.1));
      float detail = fbm3(p * 11.5);
      float isLand = smoothstep(0.47, 0.515, cont);
      float polar = smoothstep(0.76, 0.90, abs(p.y) + (cont - 0.5) * 0.24);

      vec3 deepOcean = vec3(0.018, 0.10, 0.36);
      vec3 shelfOcean = vec3(0.04, 0.34, 0.62);
      vec3 forest = vec3(0.10, 0.36, 0.15);
      vec3 savanna = vec3(0.46, 0.44, 0.22);
      vec3 desert = vec3(0.70, 0.56, 0.34);
      vec3 alpine = vec3(0.56, 0.53, 0.50);

      vec3 ocean = mix(deepOcean, shelfOcean, smoothstep(0.32, 0.48, cont));
      vec3 land = mix(forest, savanna, smoothstep(0.51, 0.62, cont + detail * 0.15));
      land = mix(land, desert, smoothstep(0.62, 0.72, cont + detail * 0.18));
      land = mix(land, alpine, smoothstep(0.72, 0.84, cont + detail * 0.22));
      albedo = mix(ocean, land, isLand);
      albedo = mix(albedo, vec3(0.95, 0.97, 1.0), polar);

      float landHeight = isLand * (cont * 0.6 + detail * 0.4);
      N = perturbNormal(N0, vWorldPos, landHeight, 0.78);

      // Two-layer swirling weather clouds + crisp drop shadow offset toward Sun
      vec3 cloudP1 = p * 4.2 + vec3(uTime * 0.032, 0.0, -uTime * 0.022);
      vec3 cloudP2 = p * 8.6 + vec3(-uTime * 0.018, uTime * 0.010, uTime * 0.024);
      float cRaw = fbm3(cloudP1) * 0.72 + fbm3(cloudP2) * 0.28;
      float clouds = smoothstep(0.47, 0.72, cRaw);
      float cloudShadow = smoothstep(0.49, 0.74, fbm3(cloudP1 + L * 0.055) * 0.72 + fbm3(cloudP2 + L * 0.055) * 0.28);
      albedo *= (1.0 - cloudShadow * 0.32 * (1.0 - clouds));
      albedo = mix(albedo, vec3(0.99, 0.995, 1.0), clouds * 0.84);

      // Physically inspired GGX sun-glint specular on open water
      vec3 H = normalize(L + V);
      float ndh = max(dot(N, H), 0.0);
      float rough = 0.20;
      float a2 = rough * rough * rough * rough;
      float denomGGX = ndh * ndh * (a2 - 1.0) + 1.0;
      float ggx = a2 / max(3.14159 * denomGGX * denomGGX, 0.001);
      spec = min(ggx * 0.16, 1.35) * (1.0 - isLand) * (1.0 - clouds) * max(rawNdl, 0.0);

      // Rayleigh blue atmosphere + fiery twilight sunset band along the terminator
      float twilight = exp(-pow(rawNdl / 0.16, 2.0)) * 0.45;
      atmoCol = (vec3(0.20, 0.60, 1.42) * max(rawNdl + 0.14, 0.0) + vec3(1.30, 0.44, 0.14) * twilight) * fresnel;
    } else {
      // MOLTEN PROTOPLANET / COOLED MOON: Obsidian basalt plates over recessed Planck blackbody magma fissures
      shadingModel = 1.0;
      float crust = fbm3(p * 3.8 + vec3(0.0, uTime * 0.01, 0.0));
      float ridge = 1.0 - abs(fbm3(p * 5.6 + crust * 1.5) * 2.0 - 1.0);
      float lavaVeins = pow(clamp(ridge, 0.0, 1.0), 3.6);
      float craters = craterField(p * 7.5);
      float height = (1.0 - lavaVeins) * (0.55 * crust + 0.45 * craters);
      N = perturbNormal(N0, vWorldPos, height, 0.98);

      vec3 obsidian = vec3(0.10, 0.09, 0.095);
      vec3 ashRock = vec3(0.44, 0.42, 0.39);
      albedo = mix(obsidian, ashRock, smoothstep(0.25, 0.78, crust * 0.6 + craters * 0.4));

      vec3 glow = blackbodyGlow(vTemp);
      float moltenFrac = smoothstep(1050.0, 2900.0, vTemp);
      emissive = glow * (lavaVeins * 1.95 + moltenFrac * 0.58);
      atmoCol = glow * fresnel * 0.44;
    }

    float diffuse = max(dot(N, L), 0.0);
    if (shadingModel > 1.5) {
      // Minnaert limb darkening for thick planetary atmospheres (gas/ice giants & Venus)
      float k = 0.78;
      diffuse = pow(max(diffuse, 0.0), k) * pow(ndv, 1.0 - k);
    } else if (shadingModel > 0.5) {
      diffuse = orenNayar(N, L, V, 0.78);
    }

    float earlyDiskShine = (1.0 - smoothstep(0.45, 0.72, uTimelineT)) * 0.032;
    float deepAmbient = 0.012 + earlyDiskShine;
    vec3 lit = albedo * (deepAmbient + diffuse * starBright * 1.18 * ringShadow) * starLightCol
             + vec3(spec) * starLightCol * ringShadow
             + emissive
             + atmoCol;
    gl_FragColor = vec4(lit, 1.0);
  }
`;

export const GENESIS_BOULDER_VERT = /* glsl */ `
  attribute vec4 aPosRad;   // [px, py, pz, radius]
  attribute vec4 aThermal;  // [temp_k, spin_phase, kind, alive]

  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying float vTemp;
  varying float vKind;
  varying float vSeed;
  varying vec3 vLocalPos;

  mat3 axisAngleMat(vec3 axis, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    float t = 1.0 - c;
    return mat3(
      t * axis.x * axis.x + c,          t * axis.x * axis.y - s * axis.z, t * axis.x * axis.z + s * axis.y,
      t * axis.x * axis.y + s * axis.z, t * axis.y * axis.y + c,          t * axis.y * axis.z - s * axis.x,
      t * axis.x * axis.z - s * axis.y, t * axis.y * axis.z + s * axis.x, t * axis.z * axis.z + c
    );
  }

  void main() {
    float alive = aThermal.w;
    float rad = aPosRad.w * alive;

    if (rad <= 0.0001) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      vNormalW = vec3(0.0, 1.0, 0.0);
      vWorldPos = vec3(0.0);
      vTemp = 0.0;
      vKind = 0.0;
      vSeed = 0.0;
      vLocalPos = vec3(0.0);
      return;
    }

    float id = float(gl_InstanceID);
    vec3 axis = normalize(vec3(
      sin(id * 12.9898) * 1.1 + 0.17,
      cos(id * 78.233)  * 1.3 + 0.23,
      sin(id * 39.425)  * 1.1 - 0.19
    ));

    mat3 rot = axisAngleMat(axis, aThermal.y);
    vec3 rotatedPos = rot * (position * rad);
    vec3 worldPos = aPosRad.xyz + rotatedPos;

    vLocalPos = position;
    vWorldPos = worldPos;
    vNormalW = normalize(rot * normal);
    vTemp = aThermal.x;
    vKind = aThermal.z;
    vSeed = fract(sin(id * 91.3458) * 47453.5453);

    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

/** 20,000 Oren-Nayar Rough Silicate / Carbonaceous / Icy Planetesimals */
export const GENESIS_BOULDER_FRAG = /* glsl */ `
  uniform float uTimelineT;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying float vTemp;
  varying float vKind;
  varying float vSeed;
  varying vec3 vLocalPos;

  ${NOISE_AND_CRATERS_GLSL}

  vec3 blackbodyGlow(float tempK) {
    float t = clamp((tempK - 700.0) / 3100.0, 0.0, 1.0);
    vec3 cherry = vec3(0.88, 0.11, 0.015);
    vec3 magma = vec3(1.95, 0.56, 0.08);
    vec3 incand = vec3(2.95, 2.25, 1.45);
    vec3 c = t < 0.45
      ? mix(vec3(0.0), cherry, t / 0.45)
      : mix(magma, incand, (t - 0.45) / 0.55);
    return c * smoothstep(700.0, 1140.0, tempK);
  }

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 L = normalize(-vWorldPos);
    vec3 V = normalize(cameraPosition - vWorldPos);

    float dist = length(vWorldPos);
    float redGiant = smoothstep(0.88, 0.93, uTimelineT) * (1.0 - smoothstep(0.955, 0.975, uTimelineT));
    float whiteDwarf = smoothstep(0.96, 0.985, uTimelineT);

    float starBright = (0.58 + 0.88 * smoothstep(0.03, 0.22, uTimelineT))
                     * clamp(96.0 / max(dist, 18.0), 0.48, 1.58);

    float rockVar = noise3(vLocalPos * 2.2) * 0.70 + noise3(vLocalPos * 4.6) * 0.30;
    float diffuse = orenNayar(N, L, V, 0.85);

    // Per-instance mineral diversity: C-type dark chondrite, S-type warm silicate, M-type iron-bronze, or KBO ice
    vec3 cType = mix(vec3(0.11, 0.10, 0.10), vec3(0.28, 0.25, 0.23), rockVar);
    vec3 sType = mix(vec3(0.22, 0.16, 0.12), vec3(0.56, 0.43, 0.33), rockVar);
    vec3 silicate = mix(cType, sType, smoothstep(0.18, 0.82, vSeed));
    vec3 icy = mix(vec3(0.26, 0.35, 0.48), vec3(0.64, 0.75, 0.86), rockVar * 0.75 + vSeed * 0.25);
    bool isIce = vKind >= 0.5;
    vec3 albedo = isIce ? icy : silicate;

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    float backRim = fresnel * smoothstep(-0.2, 0.8, dot(-V, L)) * 0.24;

    vec3 H = normalize(L + V);
    float ndl = max(dot(N, L), 0.0);
    float sheen = isIce ? pow(max(dot(N, H), 0.0), 20.0) * 0.10 * ndl : 0.0;

    vec3 starLightCol = mix(vec3(1.0, 0.64, 0.35), vec3(1.0, 0.95, 0.86), smoothstep(0.03, 0.22, uTimelineT));
    starLightCol = mix(starLightCol, vec3(1.28, 0.44, 0.16), redGiant);
    starLightCol = mix(starLightCol, vec3(0.76, 0.91, 1.24), whiteDwarf);

    float diskPresence = (1.0 - smoothstep(0.46, 0.76, uTimelineT)) * smoothstep(0.02, 0.12, uTimelineT);
    float rCyl = length(vWorldPos.xz);
    float flareH = 1.1 + 0.082 * rCyl * pow(max(rCyl, 1.0) / 170.0, 0.25);
    float midplaneDepth = exp(-pow(vWorldPos.y / max(flareH * 0.42, 0.25), 2.0)) * smoothstep(14.0, 38.0, rCyl);
    float diskShadow = mix(1.0, 0.34, diskPresence * midplaneDepth);

    float deepAmb = 0.014 + diskPresence * 0.026;
    vec3 lit = albedo * (deepAmb + diffuse * starBright * 1.18 * diskShadow) * starLightCol
             + (vec3(sheen) + albedo * backRim) * starLightCol * diskShadow
             + blackbodyGlow(vTemp) * 0.95;
    gl_FragColor = vec4(lit, 1.0);
  }
`;

export const GENESIS_SPARK_VERT = /* glsl */ `
  attribute vec3 aSparkPos;   // [x, y, z]
  attribute vec3 aSparkMeta;  // [size, temp_norm, age_norm]

  varying vec2 vUv;
  varying float vTemp;
  varying float vAge;

  void main() {
    vUv = uv;
    vTemp = aSparkMeta.y;
    vAge = aSparkMeta.z;

    if (aSparkMeta.x <= 0.001 || vAge >= 0.999) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }

    float rad = aSparkMeta.x * (1.0 - 0.55 * vAge);
    vec4 mvCenter = modelViewMatrix * vec4(aSparkPos, 1.0);
    mvCenter.xy += position.xy * rad;
    gl_Position = projectionMatrix * mvCenter;
  }
`;

export const GENESIS_SPARK_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying float vTemp;
  varying float vAge;

  void main() {
    if (vAge >= 0.999) discard;

    vec2 p = vUv * 2.0 - 1.0;
    float d2 = dot(p, p);
    if (d2 > 1.0) discard;

    float cool = clamp(vTemp * (1.0 - vAge * 0.85), 0.0, 1.0);
    vec3 ember = vec3(1.15, 0.20, 0.025);
    vec3 molten = vec3(2.35, 0.96, 0.20);
    vec3 whiteHot = vec3(3.2, 2.65, 1.95);
    vec3 col = cool < 0.5
      ? mix(ember, molten, cool * 2.0)
      : mix(molten, whiteHot, (cool - 0.5) * 2.0);

    float core = exp(-d2 * 5.2);
    float alpha = core * (1.0 - smoothstep(0.65, 1.0, vAge));
    if (alpha < 0.02) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

/** Deep-Space Astrophotography Milky Way Backdrop with Sub-Pixel Spectral Stars & Great Rift */
export const GENESIS_MILKYWAY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const GENESIS_MILKYWAY_FRAG = /* glsl */ `
  uniform float uExposure;
  varying vec3 vDir;
  ${NOISE_AND_CRATERS_GLSL}

  // Sub-pixel pinpoint spectral stars (no blocky grid cells)
  vec3 starLayer(vec3 d, float scale, float density, float boost) {
    vec3 p = d * scale;
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 rnd = hash33(i);
    if (rnd.x < density) return vec3(0.0);
    vec3 starPos = 0.2 + 0.6 * rnd;
    float dist = length(f - starPos);
    float mag = pow(clamp((rnd.x - density) / (1.0 - density), 0.0, 1.0), 2.2);
    float core = exp(-dist * dist * (52.0 - 24.0 * mag));
    // O/B blue-white -> A white -> G solar -> K/M warm amber spectral classes
    vec3 tint = rnd.y < 0.25
      ? vec3(0.68, 0.84, 1.0)
      : rnd.y < 0.65
        ? vec3(0.96, 0.97, 1.0)
        : rnd.y < 0.88
          ? vec3(1.0, 0.92, 0.76)
          : vec3(1.0, 0.74, 0.50);
    return tint * core * (0.28 + 1.15 * mag) * boost;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 galUp = normalize(vec3(0.32, 0.86, -0.40));
    float galLat = dot(d, galUp);
    float band = exp(-pow(galLat / 0.21, 2.0));
    float coreBand = exp(-pow(galLat / 0.082, 2.0));

    float n1 = fbm3(d * 4.5 + vec3(1.2, 3.4, 2.1));
    float n2 = fbm3(d * 11.5 + vec3(n1 * 1.7));
    float rift = smoothstep(0.34, 0.72, n2) * exp(-pow(galLat / 0.058, 2.0));
    float bulge = pow(max(dot(d, normalize(vec3(-0.75, 0.18, -0.64))), 0.0), 3.2);

    vec3 deepVoid = vec3(0.004, 0.006, 0.014);
    vec3 outerMilk = vec3(0.045, 0.075, 0.145) * band * (0.42 + 0.88 * n1);
    vec3 warmCore = vec3(0.25, 0.16, 0.095) * (coreBand * 0.52 + bulge * band * 0.95) * (0.48 + 0.75 * n1);
    vec3 hAlphaNeb = vec3(0.16, 0.045, 0.085) * smoothstep(0.64, 0.88, n1) * band * 0.55;
    vec3 oIIINeb = vec3(0.035, 0.10, 0.14) * smoothstep(0.68, 0.90, n2) * band * 0.45;

    vec3 col = deepVoid + (outerMilk + warmCore + hAlphaNeb + oIIINeb) * (1.0 - rift * 0.88);
    col += starLayer(d, 155.0, 0.975, 0.85 + 0.9 * band);
    col += starLayer(d, 285.0, 0.986, 0.65 + 1.1 * band);

    gl_FragColor = vec4(col * uExposure, 1.0);
  }
`;

/** 32-Step IGN-Dithered Raymarched Flared Volumetric Protoplanetary Disk (JWST / ALMA Cinema) */
export const GENESIS_VOL_DISK_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const GENESIS_VOL_DISK_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTimelineT;
  varying vec3 vWorldPos;

  ${NOISE_AND_CRATERS_GLSL}

  vec2 intersectCylinder(vec3 ro, vec3 rd, float R, float halfH) {
    float a = rd.x * rd.x + rd.z * rd.z;
    float b = 2.0 * (ro.x * rd.x + ro.z * rd.z);
    float c = ro.x * ro.x + ro.z * ro.z - R * R;
    float disc = b * b - 4.0 * a * c;
    if (disc < 0.0) return vec2(1e9, -1e9);
    float sq = sqrt(disc);
    float t0 = a > 1e-6 ? (-b - sq) / (2.0 * a) : -1e9;
    float t1 = a > 1e-6 ? (-b + sq) / (2.0 * a) :  1e9;

    float ty0 = -1e9;
    float ty1 =  1e9;
    if (abs(rd.y) > 1e-6) {
      float ya = (-halfH - ro.y) / rd.y;
      float yb = ( halfH - ro.y) / rd.y;
      ty0 = min(ya, yb);
      ty1 = max(ya, yb);
    } else if (abs(ro.y) > halfH) {
      return vec2(1e9, -1e9);
    }
    return vec2(max(t0, ty0), min(t1, ty1));
  }

  float gapCarve(float r, float center, float width, float depth) {
    float d = (r - center) / width;
    return 1.0 - depth * exp(-d * d);
  }

  void main() {
    float diskFade = 1.0 - smoothstep(0.56, 0.84, uTimelineT);
    if (diskFade < 0.005) discard;

    vec3 ro = cameraPosition;
    vec3 rayVec = vWorldPos - ro;
    float maxDist = length(rayVec);
    vec3 rd = rayVec / max(maxDist, 1e-5);

    vec2 hit = intersectCylinder(ro, rd, 314.0, 46.0);
    float tNear = max(0.0, hit.x);
    float tFar = min(maxDist, hit.y);
    if (tFar <= tNear) discard;

    const int STEPS = 32;
    float span = tFar - tNear;
    float dt = span / float(STEPS);

    // Interleaved Gradient Noise (IGN) dithering eliminates raymarch banding cleanly
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float t = tNear + ign * dt;

    float gapAmt = smoothstep(0.24, 0.60, uTimelineT);
    float cloudFlare = 1.0 + 0.75 * (1.0 - smoothstep(0.0, 0.18, uTimelineT));

    vec3 accum = vec3(0.0);
    float trans = 1.0;

    for (int i = 0; i < STEPS; i++) {
      vec3 p = ro + rd * t;
      float r = length(p.xz);

      if (r > 15.0 && r < 310.0) {
        float H = (1.1 + 0.082 * r * pow(r / 170.0, 0.25)) * cloudFlare;
        float yNorm = p.y / H;
        float vert = exp(-0.58 * yNorm * yNorm);

        if (vert > 0.012) {
          float ang = atan(p.z, p.x);
          float kepler = uTime * (1.8 / pow(r * 0.048, 1.08));
          float spiralArg = ang * 2.0 - log(r / 18.0) * 6.4 + kepler;
          float spiral = 0.70 + 0.30 * sin(spiralArg);
          float ringlets = 0.84 + 0.16 * sin(r * 0.42 + spiralArg * 0.35);

          vec3 np = vec3(cos(ang + kepler * 0.25) * r * 0.019, p.y * 0.13, sin(ang + kepler * 0.25) * r * 0.019);
          float warpN = noise3(np * 1.9);
          float wisp = 0.48 + 0.78 * noise3(np * 2.4 + vec3(warpN * 0.9)) + 0.34 * noise3(np * 5.8);

          float innerWall = smoothstep(15.0, 24.0, r);
          float outerFall = 1.0 - smoothstep(225.0, 310.0, r);
          float frostRidge = 1.0 + 0.46 * exp(-pow((r - 96.0) / 8.5, 2.0));

          float gaps = 1.0;
          gaps *= gapCarve(r, 56.0, 4.2, 0.56 * gapAmt);
          gaps *= gapCarve(r, 122.0, 8.2, 0.92 * gapAmt);
          gaps *= gapCarve(r, 162.0, 7.2, 0.86 * gapAmt);
          gaps *= gapCarve(r, 204.0, 6.2, 0.74 * gapAmt);
          gaps *= gapCarve(r, 244.0, 6.2, 0.66 * gapAmt);

          float density = innerWall * outerFall * vert * spiral * ringlets * wisp * frostRidge * gaps * diskFade;

          // Deep JWST Butterfly-Star equatorial midplane self-shadowing
          float midplaneOcclusion = exp(-pow(yNorm / 0.40, 2.0)) * smoothstep(25.0, 76.0, r);
          float surfaceLit = 1.0 - 0.84 * midplaneOcclusion;

          // Anisotropic Mie forward scattering (warm gold toward Sun, cool indigo away)
          vec3 toStar = normalize(-p);
          float cosTheta = dot(rd, toStar);
          float g = 0.54;
          float hg = (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * cosTheta, 0.10), 1.5);
          float scatterBoost = 0.68 + 0.38 * clamp(hg, 0.0, 3.0);

          float frost = smoothstep(84.0, 114.0, r);
          float rimGlow = exp(-pow((r - 20.5) / 5.8, 2.0)) * 2.15;
          vec3 hotSilicate = vec3(1.62, 0.96, 0.46);
          vec3 copperDust = vec3(0.96, 0.48, 0.20);
          vec3 frostCyan = vec3(0.56, 0.78, 1.02);
          vec3 outerIndigo = vec3(0.24, 0.42, 0.76);
          vec3 darkMid = vec3(0.028, 0.018, 0.020);

          vec3 baseCol = mix(mix(hotSilicate, copperDust, smoothstep(20.0, 78.0, r)), outerIndigo, frost);
          float frostCond = exp(-pow((r - 96.0) / 8.0, 2.0)) * 0.42;
          baseCol = mix(baseCol, frostCyan, frostCond);
          vec3 sampleCol = mix(darkMid, baseCol * scatterBoost, surfaceLit) + vec3(1.75, 1.05, 0.52) * rimGlow;

          float sigma = density * 0.030;
          float stepAlpha = 1.0 - exp(-sigma * dt);
          accum += trans * sampleCol * stepAlpha;
          trans *= (1.0 - stepAlpha);
          if (trans < 0.018) break;
        }
      }
      t += dt;
    }

    float finalAlpha = clamp(1.0 - trans, 0.0, 0.94);
    if (finalAlpha < 0.004) discard;
    gl_FragColor = vec4(accum / finalAlpha, finalAlpha);
  }
`;

/** Instanced Backlit Rayleigh/Mie Atmosphere Shell for Smooth Worlds */
export const GENESIS_ATMO_VERT = /* glsl */ `
  attribute vec4 aPosRad;
  attribute vec4 aThermal;

  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec3 vViewDirW;
  varying float vKind;
  varying float vTemp;
  varying float vDist;

  void main() {
    float alive = aThermal.w;
    float rad = aPosRad.w * alive;
    if (rad <= 0.001) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      vNormalW = vec3(0.0, 1.0, 0.0);
      vWorldPos = vec3(0.0);
      vViewDirW = vec3(0.0, 0.0, 1.0);
      vKind = 0.0;
      vTemp = 0.0;
      vDist = 0.0;
      return;
    }
    vec3 worldPos = aPosRad.xyz + position * (rad * 1.11);
    vWorldPos = worldPos;
    vNormalW = normalize(position);
    vViewDirW = normalize(cameraPosition - worldPos);
    vKind = aThermal.z;
    vTemp = aThermal.x;
    vDist = length(aPosRad.xyz);
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

export const GENESIS_ATMO_FRAG = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec3 vViewDirW;
  varying float vKind;
  varying float vTemp;
  varying float vDist;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(vViewDirW);
    vec3 L = normalize(-vWorldPos);

    float ndv = max(dot(N, V), 0.0);
    float limb = pow(1.0 - ndv, 3.2);
    float ndl = dot(N, L);
    float day = smoothstep(-0.22, 0.55, ndl);
    float twilight = exp(-pow(ndl / 0.20, 2.0));

    vec3 atmoTint = vec3(0.35, 0.65, 1.0);
    vec3 sunsetTint = vec3(1.15, 0.42, 0.14);
    float intensity = 0.85;

    if (vKind > 5.5) {
      atmoTint = vDist > 224.0 ? vec3(0.22, 0.62, 1.38) : vec3(0.45, 0.90, 1.08);
      sunsetTint = vec3(0.32, 0.72, 1.10);
    } else if (vKind > 4.5) {
      atmoTint = vec3(0.95, 0.78, 0.50);
      sunsetTint = vec3(1.08, 0.56, 0.22);
      intensity = 0.64;
    } else if (vKind > 3.5) {
      if (vDist < 33.0) {
        // Airless Mercury: no atmosphere shell
        discard;
      } else if (vDist < 48.0) {
        // Thick golden Venusian atmosphere
        atmoTint = vec3(1.05, 0.82, 0.44);
        sunsetTint = vec3(1.22, 0.58, 0.22);
        intensity = 0.88;
      } else {
        // Thin dusty Martian atmosphere
        atmoTint = vec3(0.96, 0.54, 0.28);
        sunsetTint = vec3(1.12, 0.38, 0.16);
        intensity = 0.54;
      }
    } else if (vKind > 2.5) {
      atmoTint = vec3(0.20, 0.64, 1.48);
      sunsetTint = vec3(1.36, 0.46, 0.15);
      intensity = 1.18;
    } else {
      float hot = smoothstep(1100.0, 2600.0, vTemp);
      atmoTint = vec3(1.28, 0.46, 0.12) * hot;
      sunsetTint = vec3(1.40, 0.62, 0.18) * hot;
      intensity = 0.62 * hot;
    }

    vec3 col = (atmoTint * day + sunsetTint * twilight * 0.58) * limb * intensity;
    float alpha = clamp(length(col), 0.0, 0.85);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Saturn's Procedural Cassini Ring Sheet with Planet Shadow & Icy Phase Scattering */
export const GENESIS_SATURN_RING_VERT = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const GENESIS_SATURN_RING_FRAG = /* glsl */ `
  uniform vec3 uSaturnPos;
  uniform float uSaturnRad;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

  void main() {
    float r = length(vLocalPos.xy);
    float u = (r - 1.26) / (2.55 - 1.26);
    if (u < 0.0 || u > 1.0) discard;

    float ringlets = 0.70 + 0.15 * sin(u * 95.0) + 0.09 * cos(u * 215.0) + 0.06 * sin(u * 390.0);

    float cRing = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.18, 0.25, u)) * 0.34;
    float bRing = smoothstep(0.20, 0.27, u) * (1.0 - smoothstep(0.57, 0.61, u)) * 0.96;
    float aRing = smoothstep(0.65, 0.69, u) * (1.0 - smoothstep(0.95, 1.0, u)) * 0.74;
    float encke = 1.0 - 0.84 * exp(-pow((u - 0.87) / 0.011, 2.0));
    float density = (cRing + bRing + aRing * encke) * ringlets;
    if (density < 0.02) discard;

    vec3 sunDir = normalize(-uSaturnPos);
    vec3 rel = vWorldPos - uSaturnPos;
    float proj = dot(rel, sunDir);
    float shadow = 1.0;
    if (proj < 0.0) {
      vec3 perp = rel - sunDir * proj;
      float dPerp = length(perp);
      shadow = smoothstep(uSaturnRad * 0.95, uSaturnRad * 1.03, dPerp);
    }

    // Icy ring particle phase-angle scattering (opposition surge + Cassini backlit shimmer)
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float phase = dot(viewDir, sunDir);
    float phaseBoost = 0.88 + 0.28 * pow(max(phase, 0.0), 3.0) + 0.35 * pow(max(-phase, 0.0), 4.0);

    vec3 cCol = vec3(0.56, 0.54, 0.52);
    vec3 bCol = vec3(0.96, 0.89, 0.75);
    vec3 aCol = vec3(0.84, 0.81, 0.74);
    vec3 col = mix(cCol, bCol, smoothstep(0.18, 0.34, u));
    col = mix(col, aCol, smoothstep(0.62, 0.72, u));

    gl_FragColor = vec4(col * phaseBoost * (0.04 + 0.96 * shadow), clamp(density * 0.85, 0.0, 0.90));
  }
`;

/** Anti-Solar Dual Comet Tails (Cyan Ion Plasma + Golden Dust) for Late Heavy Bombardment */
export const GENESIS_COMET_TAIL_VERT = /* glsl */ `
  attribute vec4 aCometHead; // [x, y, z, length]
  varying vec2 vUv;
  void main() {
    vUv = uv;
    float len = aCometHead.w;
    if (len <= 0.01) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    vec3 head = aCometHead.xyz;
    vec3 antiSun = normalize(head);
    vec3 toCam = normalize(cameraPosition - head);
    vec3 side = normalize(cross(antiSun, toCam));
    float along = uv.x * len;
    float width = (0.14 + uv.x * 1.15) * position.y;
    vec3 worldPos = head + antiSun * along + side * width;
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

export const GENESIS_COMET_TAIL_FRAG = /* glsl */ `
  varying vec2 vUv;
  void main() {
    float along = vUv.x;
    float across = abs(vUv.y - 0.5) * 2.0;
    float ion = exp(-across * across * 24.0) * (1.0 - smoothstep(0.0, 1.0, along));
    float dust = exp(-pow(across - 0.14 * along, 2.0) * 6.5) * (1.0 - smoothstep(0.0, 0.92, along));
    float headFade = smoothstep(0.0, 0.08, along);
    vec3 col = (vec3(0.28, 0.78, 1.52) * ion * 0.98 + vec3(1.18, 0.84, 0.44) * dust * 0.56) * headFade;
    float alpha = clamp((ion + dust * 0.6) * headFade * 0.72, 0.0, 0.85);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Looping Magnetic Plasma Solar Prominences (T-Tauri Protostar & Red Giant) */
export const GENESIS_PROMINENCE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const GENESIS_PROMINENCE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTimelineT;
  varying vec2 vUv;

  void main() {
    float tTauri = smoothstep(0.05, 0.14, uTimelineT) * (1.0 - smoothstep(0.32, 0.48, uTimelineT));
    float redGiant = smoothstep(0.87, 0.92, uTimelineT) * (1.0 - smoothstep(0.955, 0.975, uTimelineT));
    float power = max(tTauri * 0.9, redGiant * 1.25);
    if (power < 0.01) discard;

    float along = sin(vUv.x * 3.14159265);
    float across = sin(vUv.y * 3.14159265);
    float pulse = 0.65 + 0.35 * sin(vUv.x * 16.0 - uTime * 2.4);
    float alpha = pow(max(along, 0.0), 1.4) * pow(max(across, 0.0), 2.2) * pulse * power * 0.64;
    if (alpha < 0.01) discard;

    vec3 col = mix(vec3(1.75, 0.74, 0.16), vec3(1.55, 0.22, 0.05), redGiant);
    gl_FragColor = vec4(col, alpha);
  }
`;
