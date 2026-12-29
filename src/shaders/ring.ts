export const RING_VERT = /* glsl */ `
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

export const RING_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D ringMap;
uniform float hasMap;
uniform vec3 sunPos;
uniform vec3 sunColor;
uniform vec3 tint;
uniform float ambient;
uniform float opacity;
uniform vec2 ringRadii;
uniform mat4 ringMatrixInv;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vNormalW;

// procedural ring profile (used for Uranus-style thin rings)
float proceduralRing(float u) {
  float a = 0.0;
  a += smoothstep(0.02, 0.0, abs(u - 0.08)) * 0.5;
  a += smoothstep(0.015, 0.0, abs(u - 0.22)) * 0.35;
  a += smoothstep(0.02, 0.0, abs(u - 0.4)) * 0.3;
  a += smoothstep(0.03, 0.0, abs(u - 0.6)) * 0.4;
  a += smoothstep(0.06, 0.0, abs(u - 0.93)) * 1.0;
  a += smoothstep(0.025, 0.0, abs(u - 0.78)) * 0.25;
  return clamp(a, 0.0, 1.0);
}

void main() {
  vec4 tex = hasMap > 0.5 ? texture2D(ringMap, vec2(vUv.x, 0.5)) : vec4(tint, proceduralRing(vUv.x));
  vec3 L = normalize(sunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(vNormalW);
  float NL = dot(N, L);
  float NV = dot(N, V);
  float sameSide = step(0.0, NL * NV);
  float elev = abs(NL);
  // lit side: bright; unlit side: dimmer transmitted light
  float bright = mix(0.18 + 0.25 * elev, 0.55 + 0.6 * elev, sameSide);
  // back-scatter / forward-scatter phase
  float phase = pow(max(dot(-V, L), 0.0), 4.0) * 0.4;

  // planet shadow (unit sphere at origin of ring space)
  vec3 p = vLocalPos;
  vec3 lL = normalize((ringMatrixInv * vec4(sunPos, 1.0)).xyz - p);
  float b = dot(p, lL);
  float c = dot(p, p) - 1.0;
  float disc = b * b - c;
  float shadow = 0.0;
  if (b < 0.0) shadow = smoothstep(-0.02, 0.08, disc);

  vec3 col = tex.rgb * tint * (sunColor * (bright + phase) * (1.0 - shadow * 0.96) + ambient * 2.0);
  float alpha = tex.a * opacity;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
