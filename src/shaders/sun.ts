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

  // Warp in object space so the flow stays seamless at the poles.
  vec3 q = p*5.0;
  float w1 = snoise(q + t);
  float w2 = snoise(q.yzx - t*0.77);
  vec3 flow = p + 0.043*vec3(w1,w2,snoise(q.zxy+1.6*t));
  float phase = snoise(flow*13.0 - t);
  vec3 swirl = flow + 0.012*vec3(phase,snoise(flow*19.0+t),w1);
  float net = snoise(swirl*32.0 + 1.6*t);
  float cells = snoise(swirl*97.0 - 2.1*t);
  float fine = snoise(swirl*240.0 + 3.5*t);
  float filaments = pow(1.0-min(1.0,abs(net)),4.0);
  float gran = 0.5 + 0.5*cells;
  float latW = swirl.y;
  float belt = filaments;
  float jet = max(phase,0.0);
  float heat = clamp(0.42+0.15*w1+0.17*phase+0.19*filaments+
    uGranulation*(0.125*cells+0.065*fine*nearD),0.0,1.0);
  vec3 col = mix(vec3(0.23,0.009,0.001),vec3(1.32,0.21,0.006),heat);
  col += vec3(0.95,0.51,0.065)*smoothstep(0.48,0.98,heat);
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
  float ld = 0.24 + 0.76 * pow(mu, 0.75);
  col *= vec3(ld, ld * (0.90 + 0.10 * mu), ld * (0.72 + 0.28 * mu));
  // Chromosphere peeking at the edge.
  col += vec3(0.68,0.085,0.002)*pow(1.0-mu,6.0);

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
  vec3 col = vec3(1.0, 0.16, 0.012);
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
  float intensity = edge * (1.05 + 1.05 * strand) * foot * limbGate * uStrength;
  if (intensity < 0.01) discard;

  vec3 col = mix(vec3(0.9,0.055,0.002), vec3(1.7,0.46,0.03), strand);
  if (uBand > 1.5 && uBand < 2.5) col = mix(vec3(1.0, 0.6, 0.1), vec3(1.0, 0.95, 0.7), strand);
  else if (uBand > 2.5 && uBand < 3.5) col = mix(vec3(0.9, 0.4, 0.12), vec3(1.0, 0.85, 0.6), strand);
  else if (uBand > 3.5) { col = vec3(0.75, 0.82, 0.95); intensity *= 0.25; }

  gl_FragColor = vec4(col * min(intensity,2.0), clamp(intensity * 0.75, 0.0, 1.0));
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
  float plume = snoise(vec3(dir*46.0 + s1,rel*18.0-time*0.35));
  float limb = exp(-rel * (37.0+15.0*plume)) * (0.78+0.26*plume);
  float mid  = exp(-rel * 6.8) * streak * eq * 0.34;
  float halo = exp(-rel * 2.7) * 0.10;
  float a = (limb + mid + halo) * (1.0-smoothstep(0.55,1.0,d));
  a *= smoothstep(discR - 0.005, discR + 0.001, d);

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
  gl_FragColor = vec4(col * strength, min(a,1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
