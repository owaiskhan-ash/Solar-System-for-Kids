import { SIMPLEX_NOISE_3D } from "./noise";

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
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vPos;
${SIMPLEX_NOISE_3D}

void main() {
  vec3 p = normalize(vPos);
  float t = time * 0.05;
  // multi-octave convection cells
  float n1 = snoise(p * 3.5 + vec3(t, -t * 0.7, t * 0.3));
  float n2 = snoise(p * 9.0 - vec3(t * 1.6, t, -t * 1.2)) * 0.5;
  float n3 = snoise(p * 26.0 + vec3(-t * 2.2, t * 1.8, t * 2.5)) * 0.25;
  float n4 = snoise(p * 60.0 + vec3(t * 4.0)) * 0.12;
  float turb = n1 + n2 + n3 + n4;

  // flowing distortion of the photosphere texture
  vec2 uv = vUv + vec2(n2 * 0.5 + n3, n3 - n4) * 0.008;
  vec3 tex = texture2D(map, uv).rgb;

  float granule = smoothstep(0.1, 0.9, n3 * 2.0 + n4 * 4.0 + 0.5);
  float hot = smoothstep(0.25, 1.1, turb);
  float cool = smoothstep(-0.2, -1.0, turb);

  vec3 col = tex * (1.25 + 0.6 * granule + 0.9 * hot);
  col += vec3(1.0, 0.55, 0.18) * hot * 0.9;
  col = mix(col, col * vec3(0.75, 0.45, 0.3), cool * 0.55);  // sunspot-like dark regions

  // limb darkening
  vec3 V = normalize(cameraPosition - vWorldPos);
  float mu = max(dot(normalize(vNormalW), V), 0.0);
  col *= 0.42 + 0.58 * pow(mu, 0.5);
  // hot rim (chromosphere peeking)
  col += vec3(1.0, 0.45, 0.15) * pow(1.0 - mu, 6.0) * 1.5;

  gl_FragColor = vec4(col * brightness, 1.0);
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
uniform float discR;      // sun disc radius in plane-uv units (0..1 half-size)
uniform vec3 colorInner;
uniform vec3 colorOuter;
uniform float strength;
varying vec2 vUv;
${SIMPLEX_NOISE_3D}

void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float d = length(c);
  float ang = atan(c.y, c.x);
  vec2 dir = vec2(cos(ang), sin(ang));

  // radial streamers: low angular frequency, slow radial drift
  float s1 = snoise(vec3(dir * 3.0, time * 0.12 + d * 1.5));
  float s2 = snoise(vec3(dir * 7.0, -time * 0.08 + d * 0.8)) * 0.5;
  float s3 = snoise(vec3(dir * 16.0, time * 0.2 - d * 2.0)) * 0.25;
  float streak = 0.55 + 0.45 * (s1 + s2 + s3);
  streak = pow(max(streak, 0.0), 1.6);

  float rel = max(d - discR, 0.0) / max(1.0 - discR, 1e-3);   // 0 at limb, 1 at plane edge
  float core = exp(-rel * 10.0) * 1.5;                         // tight chromosphere glow
  float mid = exp(-rel * 3.6) * streak * 1.0;                  // streamers
  float halo = exp(-rel * 2.0) * 0.2;                          // wide soft halo
  float a = (core + mid + halo) * smoothstep(1.0, 0.75, d);
  // cut out the disc itself (feathered) – the photosphere mesh renders there
  a *= smoothstep(discR - 0.01, discR + 0.02, d);

  vec3 col = mix(colorInner, colorOuter, smoothstep(0.0, 0.5, rel));
  gl_FragColor = vec4(col * a * strength, a * 0.9);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
