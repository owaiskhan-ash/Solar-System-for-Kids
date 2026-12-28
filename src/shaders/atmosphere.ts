/**
 * Analytic single-shell atmosphere: integrates the view ray's path length
 * through a spherical shell with exponential density, tinted by sun angle
 * (blue zenith → warm sunset band at the terminator).
 */
export const ATMOSPHERE_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ATMOSPHERE_FRAG = /* glsl */ `
precision highp float;
uniform vec3 sunPos;
uniform vec3 planetCenter;
uniform float planetRadius;   // world units
uniform float shellR;         // in planet radii (>1)
uniform vec3 atmColor;
uniform vec3 sunsetColor;
uniform float intensity;
uniform float falloff;

varying vec3 vNormalW;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(sunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 d = -V;

  // impact parameter of the view ray w.r.t. planet center (planet radii)
  vec3 pc = vWorldPos - planetCenter;
  float proj = dot(pc, d);
  float rho = length(pc - d * proj) / planetRadius;
  rho = min(rho, shellR);

  float outer = sqrt(max(shellR * shellR - rho * rho, 0.0));
  float inner = rho < 1.0 ? sqrt(max(1.0 - rho * rho, 0.0)) : 0.0;
  float path = rho < 1.0 ? (outer - inner) : 2.0 * outer;
  float h = max(rho - 1.0, 0.0) / (shellR - 1.0);
  float dens = exp(-h * falloff);
  float optical = (path / (shellR - 1.0)) * dens;

  float sunDot = dot(N, L);
  float lit = smoothstep(-0.42, 0.25, sunDot);
  float tw = exp(-pow(sunDot / 0.22, 2.0));
  vec3 col = mix(atmColor, sunsetColor, tw * 0.75);
  // forward-scattering brightening when looking toward the sun through the limb
  float fwd = pow(max(dot(d, L), 0.0), 6.0) * (rho > 0.97 ? 1.0 : 0.0);
  col += sunsetColor * fwd * 0.5;

  float alpha = (1.0 - exp(-optical * intensity)) * lit;
  alpha = clamp(alpha, 0.0, 1.0);
  gl_FragColor = vec4(col * (1.0 + 0.35 * tw) , alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
