import { SIMPLEX_NOISE_3D } from "./noise";

/** 4K Catmull-Rom sampling; strict GLSL ES 1.00/3.00 compatible. */
const BICUBIC_4K = /* glsl */ `
vec4 solarCubic(float v) {
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - vec4(v);
  vec4 s = n * n * n;
  return vec4(s.x, s.y - 4.0 * s.x, s.z - 4.0 * s.y + 6.0 * s.x, 6.0 - s.x - (s.y - 4.0 * s.x) - (s.z - 4.0 * s.y + 6.0 * s.x)) * (1.0 / 6.0);
}
vec3 solarTex4K(sampler2D tex, vec2 uv) {
  vec2 size = vec2(4096.0, 2048.0);
  vec2 coord = uv * size - vec2(0.5);
  vec2 f = fract(coord);
  coord -= f;
  vec4 xc = solarCubic(f.x);
  vec4 yc = solarCubic(f.y);
  vec4 c = coord.xxyy + vec4(-0.5, 1.5, -0.5, 1.5);
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 off = (c + vec4(xc.yw, yc.yw) / s) / size.xxyy;
  vec4 t0 = texture2D(tex, vec2(fract(off.x), clamp(off.z, 0.0005, 0.9995)));
  vec4 t1 = texture2D(tex, vec2(fract(off.y), clamp(off.z, 0.0005, 0.9995)));
  vec4 t2 = texture2D(tex, vec2(fract(off.x), clamp(off.w, 0.0005, 0.9995)));
  vec4 t3 = texture2D(tex, vec2(fract(off.y), clamp(off.w, 0.0005, 0.9995)));
  return mix(mix(t3.rgb, t2.rgb, s.x / (s.x + s.y)), mix(t1.rgb, t0.rgb, s.x / (s.x + s.y)), s.z / (s.z + s.w));
}
`;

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
uniform float uDays;
uniform float uGranulation;
uniform vec3 uSunCenter;
uniform float uSunRadius;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vPos;
${BICUBIC_4K}

/* Arithmetic 3D hash (no trigonometric precision drift). */
vec3 solarHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yzz) * p.zyx);
}

/* Spherical Voronoi evaluated in 3D: granules cannot form latitude bands. */
vec2 solarVoronoi(vec3 x) {
  vec3 n = floor(x);
  vec3 f = fract(x);
  float first = 8.0;
  float second = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      for (int k = -1; k <= 1; k++) {
        vec3 g = vec3(float(i), float(j), float(k));
        vec3 o = solarHash(n + g);
        vec3 r = g + o - f;
        float d = dot(r, r);
        if (d < first) {
          second = first;
          first = d;
        } else if (d < second) {
          second = d;
        }
      }
    }
  }
  return vec2(sqrt(first), sqrt(second));
}

void main() {
  vec3 p = normalize(vPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float mu = clamp(dot(normalize(vNormalW), V), 0.0, 1.0);

  /* Differential rotation measured by Snodgrass & Ulrich (1990). */
  float sinLat2 = p.y * p.y;
  float shear = mod((-2.396 * sinLat2 - 1.787 * sinLat2 * sinLat2) * uDays * 0.01745329252, 6.28318530718);
  float cs = cos(shear);
  float sn = sin(shear);
  vec3 pr = vec3(p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs);
  vec2 uv = vec2(fract(vUv.x + shear / 6.28318530718), vUv.y);

  /* Real NASA white-light continuum: quiet photosphere + actual sunspots. */
  vec3 base = max(solarTex4K(map, uv), vec3(0.002));

  /* Camera-distance LOD keeps globe views clean and close views finely detailed. */
  float camR = length(cameraPosition - uSunCenter) / max(uSunRadius, 0.00001);
  float detail = smoothstep(12.0, 2.3, camR);
  float closeDetail = smoothstep(3.4, 1.22, camR);
  float frequency = mix(210.0, 540.0, closeDetail);
  vec2 cells = solarVoronoi(pr * frequency + vec3(time * 0.018, -time * 0.013, time * 0.011));
  float border = max(cells.y - cells.x, 0.0);
  float lanes = 1.0 - smoothstep(0.025, 0.125, border);

  /* Convection is strongly suppressed inside magnetic sunspot umbrae. */
  float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
  float quietSun = smoothstep(0.08, 0.34, lum);
  float contrast = (0.045 + 0.175 * detail) * uGranulation * quietSun;
  vec3 col = base * (1.0 + contrast * (0.70 - 1.35 * lanes));
  col += vec3(1.0, 0.58, 0.18) * (1.0 - lanes) * 0.012 * detail * quietSun;

  /* HMI 6173 Å quadratic limb darkening (Allen): u=0.836, v=-0.204. */
  float limb = 0.368 + 0.836 * mu - 0.204 * mu * mu;
  vec3 spectrum = mix(vec3(1.035, 0.91, 0.72), vec3(1.0), smoothstep(0.12, 0.88, mu));
  col *= max(limb, 0.05) * spectrum;

  /* Only a whisper of chromosphere at the extreme limb — never a blown-out ring. */
  float edge = pow(max(1.0 - mu, 0.0001), 9.0);
  col += vec3(1.0, 0.30, 0.055) * edge * 0.035;
  col *= brightness;

  gl_FragColor = vec4(max(col, vec3(0.001)), 1.0);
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
varying vec2 vUv;
${SIMPLEX_NOISE_3D}
void main() {
  vec2 c = vUv * 2.0 - vec2(1.0);
  float d = length(c);
  if (d > 1.0) discard;
  float ang = atan(c.y, c.x + 0.000001);
  vec2 dir = vec2(cos(ang), sin(ang));

  float n1 = snoise(vec3(dir * 4.0, time * 0.035 + d));
  float n2 = snoise(vec3(dir * 13.0, -time * 0.025 + d * 1.7));
  float stream = clamp(0.68 + 0.24 * n1 + 0.12 * n2, 0.15, 1.0);
  float polar = 0.78 + 0.28 * abs(dir.y);

  float rel = max(d - discR, 0.0) / max(1.0 - discR, 0.001);
  float inner = exp(-rel * 13.0) * 0.58;
  float streamers = exp(-rel * 4.3) * stream * polar * 0.34;
  float halo = exp(-rel * 2.1) * 0.065;
  float a = (inner + streamers + halo) * smoothstep(1.0, 0.72, d);
  a *= smoothstep(discR * 0.91, discR * 0.998, d);

  vec3 col = mix(colorInner, colorOuter, smoothstep(0.0, 0.58, rel));
  gl_FragColor = vec4(col * strength, clamp(a, 0.0, 0.9));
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
uniform vec3 uSunCenter;
uniform float uSunRadius;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  /* Exact solar-disc occlusion prevents loops on the far side bleeding through. */
  vec3 ray = vWorldPos - cameraPosition;
  float dist = length(ray);
  vec3 rd = ray / max(dist, 0.000001);
  vec3 oc = cameraPosition - uSunCenter;
  float b = dot(oc, rd);
  float rr = uSunRadius * 0.995;
  float h = b * b - (dot(oc, oc) - rr * rr);
  if (h > 0.0) {
    float hit = -b - sqrt(h);
    if (hit > 0.0 && hit < dist) discard;
  }

  vec3 N = normalize(vNormalW);
  vec3 V = -rd;
  float profile = pow(max(abs(dot(N, V)), 0.0001), 0.8);
  float flow = 0.5 + 0.5 * sin(vUv.x * 92.0 - time * 1.4 + phase + sin(vUv.y * 12.566) * 1.4);
  float feet = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
  float alpha = profile * feet * (0.20 + 0.36 * flow) * 0.58;
  vec3 col = mix(vec3(1.0, 0.19, 0.035), vec3(1.0, 0.64, 0.24), flow);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
