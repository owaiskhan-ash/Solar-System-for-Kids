import { SIMPLEX_NOISE_3D } from "./noise";

// Illustrative solar atmosphere and photosphere.
export const SUN_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vPos;
void main() {
  vUv = uv;
  vPos = position;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const SUN_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D map;
uniform float time;
uniform float brightness;
uniform float uGranulation;
uniform float uSunspots;
uniform vec4 uGroups[12];
uniform float uFlare;
uniform float uDiffRot;
uniform float uBand;
uniform float uCompare;
uniform vec2 uResolution;
uniform vec3 sunCenter;
uniform float sunRadius;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vPos;

${SIMPLEX_NOISE_3D}

float ridge(float x) {
  return pow(clamp(0.5 + 0.5 * x, 0.0, 1.0), 1.65);
}

void main() {
  vec3 p0 = normalize(vPos);
  vec3 Nw = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float mu = max(dot(Nw, V), 0.0);

  // Differential rotation: equator pulls ahead of the poles (Snodgrass & Ulrich).
  float lat2 = p0.y * p0.y;
  float shear = uDiffRot * 0.015 * (1.0 - lat2);
  float cs = cos(shear);
  float ss = sin(shear);
  vec3 p = vec3(p0.x * cs - p0.z * ss, p0.y, p0.x * ss + p0.z * cs);

  float t = time * 0.045;
  float camR = length(cameraPosition - sunCenter) / max(sunRadius, 1e-4);
  float nearD = 1.0-smoothstep(1.7,7.5,camR);

  // Southern-hemisphere turbulence like a real active belt (bends the filaments).
  float south = 1.0-smoothstep(-0.42,0.22,p.y);
  float north = smoothstep(-0.22, 0.42, p.y);
  vec3 wq = vec3(p.x * 2.6, p.y * 3.4, p.z * 2.6);
  float w1 = snoise(wq + vec3(t * 0.35, 1.7, -t * 0.2));
  float w2 = snoise(wq * 1.8 + vec3(4.2, -t * 0.25, 2.1));
  float latW = p.y + (w1 * 0.085 + w2 * 0.04) * south + w2 * 0.02 * north;

  // Horizontal plasma filaments (constant-latitude ridges, phase-wobbled, seamless).
  float phase = snoise(vec3(p.x * 1.6, p.y * 2.2, p.z * 1.6) + vec3(t * 0.15, 0.0, -t * 0.1));
  float fBroad = sin(latW * 46.0 + phase * 2.4);
  float fMid   = sin(latW * 108.0 + phase * 1.6 + 1.3);
  float fFine  = sin(latW * 240.0 + snoise(p * 5.0 + t * 0.2) * 1.1);
  float fHair  = sin(p.y * 520.0 + snoise(p * 9.0) * 0.7);

  float filaments =
      0.46 * ridge(fBroad)
    + 0.32 * ridge(fMid)
    + 0.16 * ridge(fFine) * (0.35 + 0.65 * nearD)
    + 0.10 * ridge(fHair) * nearD;

  // Boiling granulation — brightness wobble, never a black sponge.
  float g1 = 1.0 - pow(abs(snoise(p * 22.0 + vec3(t * 1.1, -t * 0.7, t * 0.4))), 1.25);
  float g2 = 1.0 - pow(abs(snoise(p * 58.0 - vec3(t * 1.6, t * 0.9, -t * 1.2))), 1.35);
  float gran = clamp(g1 * 0.65 + g2 * 0.35, 0.0, 1.0);
  float granMul = mix(1.0, 0.86 + 0.28 * gran, clamp(uGranulation, 0.0, 1.6) * (0.45 + 0.55 * nearD));

  float belt = 0.0;
  float jet = 0.0;
  float cells = snoise(p*210.0 + t*2.0);
  float heat = clamp(0.48 + (gran-0.65)*uGranulation + cells*0.22*uGranulation + w1*0.09,0.0,1.0);
  vec3 col = mix(vec3(0.74,0.22,0.035),vec3(1.55,1.05,0.46),heat);
  float spots = 0.0;
  float activity = 0.0;
  for(int i=0;i<12;i++){
    float d = distance(p0,uGroups[i].xyz)/uGroups[i].w;
    d *= 1.0+0.14*cells;
    spots = max(spots,0.57*(1.0-smoothstep(0.56,1.1,d))+0.42*(1.0-smoothstep(0.24,0.54,d)));
    activity += exp(-d*d*0.16);
  }
  col *= 1.0-clamp(spots*uSunspots,0.0,0.98);
  float flareDist = distance(p0,uGroups[0].xyz);
  float flash = uFlare * (exp(-flareDist*flareDist*340.0)+3.0*exp(-flareDist*flareDist*3100.0));

  // Mild limb darkening (blue falls off faster → golden limb, still bright).
  float ld = 0.58 + 0.42 * pow(mu, 0.42);
  col *= vec3(ld, ld * (0.90 + 0.10 * mu), ld * (0.72 + 0.28 * mu));
  // Chromosphere peeking at the edge.
  col += vec3(1.0, 0.72, 0.28) * pow(1.0 - mu, 3.6) * 0.85;

  col *= brightness;

  // Split compare: left = quiet gold disc, right = full photosphere.
  if (uCompare > 0.5 && gl_FragCoord.x < uResolution.x * 0.5) {
    vec3 plain = mix(vec3(1.0, 0.72, 0.22), vec3(1.0, 0.9, 0.55), 0.35 + 0.65 * mu);
    plain *= (0.7 + 0.3 * pow(mu, 0.45)) * brightness;
    if (abs(gl_FragCoord.x - uResolution.x * 0.5) < 1.25) plain = vec3(1.0, 0.96, 0.8);
    col = plain;
  }

  // SDO inspection bands — always a filled disc.
  if (uBand > 0.5 && uBand < 1.5) {
    float net = ridge(sin(latW * 80.0 + phase * 3.0));
    float v = clamp(0.35 + net * 0.45 + jet * 0.4 + gran * 0.2, 0.0, 1.4);
    col = mix(vec3(0.35, 0.04, 0.01), vec3(1.0, 0.32, 0.06), v);
    col = mix(col, vec3(1.0, 0.86, 0.45), smoothstep(0.75, 1.2, v));
    col *= (0.85 + pow(1.0 - mu, 2.0) * 0.6) * brightness;
  } else if (uBand > 1.5 && uBand < 2.5) {
    float loops = ridge(sin(latW * 36.0 + w1 * 2.0));
    float v = clamp(0.3 + loops * 0.5 + belt * 0.35, 0.0, 1.4);
    col = mix(vec3(0.18, 0.08, 0.01), vec3(1.0, 0.62, 0.12), v);
    col = mix(col, vec3(1.0, 0.95, 0.7), smoothstep(0.7, 1.15, v));
    col *= (0.8 + pow(1.0 - mu, 1.8) * 0.7) * brightness;
  } else if (uBand > 2.5 && uBand < 3.5) {
    float v = clamp(0.32 + filaments * 0.4 + jet * 0.3, 0.0, 1.3);
    col = mix(vec3(0.16, 0.06, 0.02), vec3(0.95, 0.42, 0.16), v);
    col = mix(col, vec3(1.0, 0.9, 0.7), smoothstep(0.72, 1.15, v));
    col *= (0.8 + pow(1.0 - mu, 1.6) * 0.55) * brightness;
  } else if (uBand > 3.5) {
    float pol = 0.5 + 0.28 * snoise(p * 18.0) + jet * 0.15 * (w1);
    col = vec3(clamp(pol, 0.0, 1.0)) * (0.65 + 0.35 * mu) * 1.4;
  }

  if(uBand < 3.5 && (uCompare < 0.5 || gl_FragCoord.x >= uResolution.x*0.5)){
    col += vec3(1.0,0.79,0.46)*flash;
    if(uBand > 0.5) col += vec3(1.0,0.55,0.18)*activity;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const CHROMOSPHERE_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CHROMOSPHERE_FRAG = /* glsl */ `
precision highp float;
uniform float time;
uniform float uBand;
uniform float uStrength;
varying vec3 vNormalW;
varying vec3 vWorldPos;
${SIMPLEX_NOISE_3D}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float mu = max(dot(N, V), 0.0);
  // Hair-thin gold rim only. Center of the disc stays untouched.
  float rim = pow(1.0 - mu, 6.5) * smoothstep(0.0, 0.05, mu);
  float n = 0.75 + 0.25 * snoise(normalize(vWorldPos) * 40.0 + time * 0.2);
  float alpha = clamp(rim * n * 1.1 * uStrength, 0.0, 0.8);
  vec3 col = vec3(1.0, 0.78, 0.32);
  if (uBand > 0.5 && uBand < 1.5) col = vec3(1.0, 0.35, 0.08);
  else if (uBand > 1.5 && uBand < 2.5) col = vec3(1.0, 0.75, 0.28);
  else if (uBand > 2.5 && uBand < 3.5) col = vec3(1.0, 0.55, 0.22);
  else if (uBand > 3.5) { col = vec3(0.7, 0.75, 0.8); alpha *= 0.2; }
  gl_FragColor = vec4(col * alpha * 1.6, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const PROMINENCE_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const PROMINENCE_FRAG = /* glsl */ `
precision highp float;
uniform float time;
uniform float phase;
uniform float uBand;
uniform float uStrength;
uniform vec3 sunCenter;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
${SIMPLEX_NOISE_3D}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float edge = pow(abs(dot(N, V)), 0.7);

  // Real prominences are seen at the limb, not as wires across the disc.
  vec3 radial = normalize(vWorldPos - sunCenter);
  float face = abs(dot(radial, V));
  float limbGate = 1.0-0.48*smoothstep(0.22,0.7,face);

  float along = vUv.x;
  float around = vUv.y * 6.2831853;
  float flow = snoise(vec3(along * 8.0 - time * 0.35 + phase, cos(around) * 1.6, sin(around) * 1.6));
  float strand = smoothstep(-0.2, 0.7, flow);
  float foot = smoothstep(0.0, 0.12, along) * (1.0-smoothstep(0.88,1.0,along));
  float intensity = edge * (0.85 + 0.95 * strand) * foot * limbGate * uStrength;
  if (intensity < 0.01) discard;

  vec3 col = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.9, 0.55), strand);
  if (uBand > 1.5 && uBand < 2.5) col = mix(vec3(1.0, 0.6, 0.1), vec3(1.0, 0.95, 0.7), strand);
  else if (uBand > 2.5 && uBand < 3.5) col = mix(vec3(0.9, 0.4, 0.12), vec3(1.0, 0.85, 0.6), strand);
  else if (uBand > 3.5) { col = vec3(0.75, 0.82, 0.95); intensity *= 0.25; }

  gl_FragColor = vec4(col * intensity * 1.5, clamp(intensity * 0.75, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const CORONA_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const CORONA_FRAG = /* glsl */ `
precision highp float;
uniform float time;
uniform float discR;
uniform vec3 colorInner;
uniform vec3 colorOuter;
uniform float strength;
uniform float uBand;
varying vec2 vUv;
${SIMPLEX_NOISE_3D}

void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float d = length(c);
  float ang = atan(c.y, c.x);
  vec2 dir = vec2(cos(ang), sin(ang));

  // Soft visible-light halo. Streamers are a whisper, not a hard orange ring.
  float s1 = snoise(vec3(dir * 3.0, time * 0.08 + d));
  float s2 = snoise(vec3(dir * 8.0, -time * 0.05 + d * 0.6)) * 0.45;
  float streak = 0.72 + 0.28 * (s1 + s2);
  float eq = 0.75 + 0.35 * pow(abs(dir.x), 1.6);

  float rel = max(d - discR, 0.0) / max(1.0 - discR, 1e-3);
  float limb = exp(-rel * 16.0) * 1.35;
  float mid  = exp(-rel * 4.2) * streak * eq * 0.55;
  float halo = exp(-rel * 1.7) * 0.28;
  float a = (limb + mid + halo) * (1.0-smoothstep(0.55,1.0,d));
  a *= smoothstep(discR - 0.012, discR + 0.02, d);

  vec3 cIn = colorInner;
  vec3 cOut = colorOuter;
  if (uBand > 0.5 && uBand < 1.5) {
    cIn = vec3(1.0, 0.45, 0.14);
    cOut = vec3(0.8, 0.16, 0.05);
  } else if (uBand > 1.5 && uBand < 2.5) {
    cIn = vec3(1.0, 0.82, 0.4);
    cOut = vec3(0.9, 0.5, 0.12);
  } else if (uBand > 2.5 && uBand < 3.5) {
    cIn = vec3(1.0, 0.62, 0.3);
    cOut = vec3(0.7, 0.28, 0.1);
  } else if (uBand > 3.5) {
    cIn = vec3(0.55, 0.6, 0.68);
    cOut = vec3(0.25, 0.28, 0.34);
    a *= 0.2;
  }

  vec3 col = mix(cIn, cOut, smoothstep(0.0, 0.6, rel));
  gl_FragColor = vec4(col * a * strength, a * 0.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
