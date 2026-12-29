/* ------------------------------------------------------------------ */
/*  Surface POV shaders                                                */
/*  A local horizon scene rendered 20 km away from the main orrery.    */
/*  All colours are linear until the shared tone mapping/output pass.  */
/* ------------------------------------------------------------------ */

export const POV_SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const POV_SKY_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform vec3 uZenithDay;
uniform vec3 uZenithNight;
uniform vec3 uHorizonDay;
uniform vec3 uHorizonNight;
uniform vec3 uSunset;
uniform vec3 uSunColor;
uniform float uSunSize;
uniform float uSunGlow;
uniform float uDisc;
uniform float uStars;
uniform float uDay;
uniform float uTime;
uniform float uGradientPower;

varying vec3 vDir;

float h31(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
vec3 h33(vec3 p) {
  return vec3(h31(p), h31(p + 19.19), h31(p + 37.71));
}

void main() {
  vec3 d = normalize(vDir);
  vec3 sd = normalize(uSunDir);
  float el = d.y;
  float day = uDay;

  vec3 zenith = mix(uZenithNight, uZenithDay, day);
  vec3 horizon = mix(uHorizonNight, uHorizonDay, day);

  float up = pow(clamp(el, 0.0, 1.0), clamp(uGradientPower, 0.18, 1.0));
  vec3 sky = mix(horizon, zenith, up);
  // Below the geometric horizon (only visible when pitching down past rising terrain).
  float below = 1.0 - smoothstep(-0.35, 0.0, el);
  sky = mix(sky, mix(horizon, vec3(0.0), 0.5), below * 0.85);

  // Warm scattering band near the Sun's azimuth when the Sun sits low.
  vec2 dh = normalize(d.xz + vec2(1e-5));
  vec2 sh = normalize(sd.xz + vec2(1e-5));
  float az = max(dot(dh, sh), 0.0);
  float lowSun = smoothstep(-0.18, 0.10, sd.y) * (1.0 - smoothstep(0.06, 0.5, sd.y));
  sky += uSunset * pow(az, 2.4) * exp(-max(el, 0.0) * 7.5) * lowSun * (0.35 + 0.65 * day);

  // Sun disc with a tight corona and a wider atmospheric bloom.
  float c = clamp(dot(d, sd), -1.0, 1.0);
  float ang = acos(c);
  float above = smoothstep(-0.035, 0.015, sd.y);
  float disc = (1.0 - smoothstep(uSunSize * 0.9, uSunSize * 1.15, ang)) * uDisc * above;
  float corona = exp(-ang / max(uSunSize, 1e-4) * 1.05) * 0.5
               + pow(max(c, 0.0), 4200.0) * 0.32
               + exp(-ang * 62.0) * 0.05;
  vec3 sun = uSunColor * (corona * uSunGlow * above + disc * 28.0);

  // Two layers of point stars mapped onto direction cells.
  float star = 0.0;
  float starMix = 0.5;
  for (int i = 0; i < 2; i++) {
    float scale = i == 0 ? 210.0 : 105.0;
    vec3 g = d * scale;
    vec3 id = floor(g);
    vec3 f = fract(g) - 0.5;
    vec3 rnd = h33(id + float(i) * 13.0);
    float core = 1.0 - smoothstep(0.0, 0.46, length(f));
    float on = step(i == 0 ? 0.983 : 0.990, rnd.x);
    float twinkle = 0.72 + 0.28 * sin(uTime * (1.4 + rnd.y * 2.0) + rnd.z * 40.0);
    float mag = core * on * twinkle * (0.45 + 0.55 * rnd.y);
    star += mag;
    if (i == 1) starMix = rnd.y;
  }
  float horizonFade = smoothstep(-0.02, 0.28, el);
  vec3 starCol = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.90, 0.78), starMix);
  sky += starCol * star * 2.1 * uStars * horizonFade * mix(1.0, 0.28, day);
  sky += sun;

  gl_FragColor = vec4(sky, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const POV_TERRAIN_VERT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDist;

void main() {
  vLocal = position;
  vDist = length(position.xz);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const POV_TERRAIN_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uPalette[3];
uniform vec3 uHorizonDay;
uniform vec3 uHorizonNight;
uniform vec3 uSunsetColor;
uniform float uDay;
uniform float uCloudDeck;
uniform float uAmbient;
uniform float uBump;
uniform float uCrater;
uniform float uGloss;
uniform float uFogDensity;
uniform float uCloudScale;

varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDist;

float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = h21(i);
  float b = h21(i + vec2(1.0, 0.0));
  float c = h21(i + vec2(0.0, 1.0));
  float d = h21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * vn(p);
    p = r * p * 2.03 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return s;
}
float micro(vec2 p) {
  return vn(p) * 0.62 + vn(p * 2.63 + 7.7) * 0.38;
}
float craterLayer(vec2 p, float grid) {
  vec2 g = p * grid;
  vec2 c = floor(g);
  vec2 f = fract(g);
  float rnd = h21(c + 1.7);
  vec2 center = vec2(0.2) + 0.6 * vec2(h21(c + 7.3), h21(c + 11.9));
  float rad = 0.18 + 0.20 * h21(c + 17.1);
  float d = length(f - center);
  float bowl = 1.0 - smoothstep(rad * 0.35, rad, d);
  float rim = (1.0 - smoothstep(rad * 1.12, rad * 1.3, d)) * smoothstep(rad * 0.86, rad * 1.12, d);
  return (bowl * 0.85 - rim * 0.35) * step(0.62, rnd);
}

void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uSunDir);
  vec3 N = normalize(vNormal);
  vec3 horizon = mix(uHorizonNight, uHorizonDay, uDay);
  vec3 col;

  if (uCloudDeck > 0.5) {
    /* ---------------- Cloud-deck worlds (gas & ice giants) ---------------- */
    vec2 p = vLocal.xz * uCloudScale;
    float t = uTime * 0.004;
    vec2 w = vec2(
      fbm2(p * 0.6 + vec2(0.0, t)),
      fbm2(p * 0.6 + vec2(5.2, -t))
    ) - 0.5;
    vec2 wp = p * 1.25 + w * 1.6;
    float n1 = fbm2(wp + vec2(t, 0.0));
    float bands = fbm2(vec2(wp.x * 1.9 + wp.y * 0.7, wp.y * 0.7) + vec2(4.1, 9.3));
    float billow = fbm2(wp * 2.7 + vec2(9.7, 1.3));
    float detail = fbm2(wp * 6.1 + vec2(2.2, 5.1));

    float cloud = smoothstep(0.38, 0.72, n1 * 0.5 + billow * 0.5);
    float trough = smoothstep(0.55, 0.30, n1 * 0.6 + bands * 0.4);
    vec3 base = mix(uPalette[0], uPalette[1], cloud);
    base = mix(base, uPalette[2], smoothstep(0.50, 0.84, bands * 0.55 + detail * 0.45) * 0.95);
    base *= 0.78 + 0.42 * detail;
    base = mix(base, base * uPalette[0] * 1.05, trough * 0.35);

    float e = 0.045;
    float bx = fbm2((wp + vec2(e, 0.0)) * 2.7 + vec2(9.7, 1.3));
    float bz = fbm2((wp + vec2(0.0, e)) * 2.7 + vec2(9.7, 1.3));
    N = normalize(N + vec3(-(bx - billow), 0.0, -(bz - billow)) * uBump * 2.6);

    float sunAbove = smoothstep(-0.04, 0.06, L.y);
    float ndl = max(dot(N, L), 0.0) * sunAbove;
    float wrap = max((dot(N, L) + 0.12) / 1.12, 0.0) * sunAbove;
    vec3 nightAmb = mix(vec3(0.025, 0.03, 0.042), uPalette[1] * 0.25, 0.35) * (0.8 + uAmbient * 2.5);
    vec3 amb = mix(nightAmb, horizon * 0.30 + uPalette[1] * 0.10, uDay) * (0.35 + uAmbient);
    vec3 lit = base * (uSunColor * (wrap * 0.78 + ndl * 0.42) + amb);
    lit += uSunColor * 0.03 * pow(max(dot(reflect(-L, N), V), 0.0), 8.0) * (1.0 - cloud * 0.5) * sunAbove;
    col = lit;
  } else {
    /* ---------------- Rocky / icy surfaces ---------------- */
    vec2 p = vLocal.xz;
    float n1 = fbm2(p * 0.010 + 3.7);
    float n2 = fbm2(p * 0.047 + 1.3);
    float n3 = fbm2(p * 0.19 + 7.1);
    float n4 = micro(p * 3.1 + 4.4);
    float n5 = micro(p * 11.0 + 1.9);

    vec3 base = mix(uPalette[0], uPalette[1], smoothstep(0.30, 0.68, n1 * 0.62 + n2 * 0.38));
    base = mix(base, uPalette[2], smoothstep(0.52, 0.86, n3 * 0.45 + n2 * 0.35 + n1 * 0.20) * 0.85);
    base *= 0.82 + 0.30 * n4 + 0.10 * n5;

    if (uCrater > 0.01) {
      float c1 = craterLayer(p, 0.055);
      float c2 = craterLayer(p + vec2(31.7, 12.3), 0.12) * 0.60;
      float c3 = craterLayer(p + vec2(7.1, 51.4), 0.27) * 0.35;
      float cr = c1 + c2 + c3;
      base = mix(base, base * vec3(0.62, 0.60, 0.58), clamp(-cr, 0.0, 1.0) * uCrater * 0.9);
      base = mix(base, base * 1.22 + uPalette[2] * 0.06, clamp(cr, 0.0, 1.0) * uCrater * 0.55);
    }

    float m0 = micro(p * 1.6 + 2.0);
    float mx = micro((p + vec2(0.06, 0.0)) * 1.6 + 2.0);
    float mz = micro((p + vec2(0.0, 0.06)) * 1.6 + 2.0);
    N = normalize(N + vec3(-(mx - m0), 0.0, -(mz - m0)) * uBump * 3.4);

    // Mask direct sunlight by geometric horizon so steep bumped facets never sparkle at midnight.
    float sunAbove = smoothstep(-0.04, 0.06, L.y);
    float ndl = max(dot(N, L), 0.0) * sunAbove;
    vec3 nightAmb = mix(vec3(0.055, 0.062, 0.08), uPalette[1] * 0.35, 0.4) * (0.7 + uAmbient * 3.0);
    vec3 amb = mix(nightAmb, (horizon * 0.42 + uPalette[1] * 0.12) * (0.55 + uAmbient), uDay);
    vec3 lit = base * (uSunColor * ndl + amb);
    if (uGloss > 0.01) {
      float spec = pow(max(dot(reflect(-L, N), V), 0.0), 22.0);
      lit += uSunColor * spec * uGloss * sunAbove;
    }
    col = lit;
  }

  /* ---------------- Aerial haze toward the horizon ---------------- */
  float fogAmt = 1.0 - exp(-pow(max(vDist, 0.0) * uFogDensity, 1.35));
  fogAmt = clamp(fogAmt, 0.0, 0.94);
  vec3 vd = normalize(vWorld - cameraPosition);
  float sunward = pow(max(dot(normalize(vd.xz + vec2(1e-5)), normalize(uSunDir.xz + vec2(1e-5))), 0.0), 2.0);
  float lowSun = (1.0 - smoothstep(0.05, 0.55, max(uSunDir.y, 0.0))) * smoothstep(-0.2, 0.05, uSunDir.y);
  vec3 hazeCol = horizon
    + uSunsetColor * sunward * lowSun * 0.35
    + uSunColor * 0.02 * smoothstep(-0.1, 0.2, uSunDir.y);
  col = mix(col, hazeCol, fogAmt);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
