import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import {
  getHalleyOrbit,
  HALLEY_COLOR,
  HALLEY_ID,
  halleyActivity,
  halleyHelioPosition,
  halleyHelioVelocityKmS,
  halleyIonTailDir,
  halleyNucleusRadius,
  halleyTailLengthsAu,
} from "@/data/halley";
import { clock } from "@/lib/clock";
import { auToUnits, helioPath } from "@/lib/orbit";
import { registry, useStore } from "@/store";

/* ------------------------------------------------------------------ */
/*  GLSL helpers & custom volumetric shaders                           */
/* ------------------------------------------------------------------ */

const NOISE_GLSL = /* glsl */ `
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
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * vnoise(p);
    p *= 2.07;
    amp *= 0.5;
  }
  return v;
}
`;

const COMA_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vViewDirW;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const COMA_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uIntensity;
uniform vec3 uColorInner;
uniform vec3 uColorOuter;
varying vec3 vNormalW;
varying vec3 vViewDirW;
${NOISE_GLSL}
void main() {
  float ndv = max(dot(normalize(vNormalW), normalize(vViewDirW)), 0.0);
  // Soft volumetric spherical density: bright tight core fading smoothly to 0 at limb
  float core = pow(ndv, 3.8);
  float halo = pow(ndv, 1.45);
  float swirl = 0.85 + 0.3 * fbm(vec2(ndv * 4.5 - uTime * 0.2, atan(vNormalW.y, vNormalW.x) * 2.0 + uTime * 0.06));
  vec3 col = mix(uColorOuter, uColorInner, smoothstep(0.32, 0.85, ndv));
  float alpha = (core * 0.95 + halo * 0.35) * swirl * uIntensity;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

const ION_TAIL_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const ION_TAIL_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uActivity;
uniform vec3 uColorCore;
uniform vec3 uColorEdge;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;
${NOISE_GLSL}
void main() {
  // vUv.y = 0 at coma root, 1 at far tail tip; vUv.x = 0..1 across width
  float dist = vUv.y;
  float across = abs(vUv.x - 0.5) * 2.0;

  // Fade out when viewed nearly edge-on to avoid flat billboard seams
  float viewFade = smoothstep(0.05, 0.42, abs(dot(normalize(vNormalW), normalize(vViewDirW))));

  // Filamentary solar-wind plasma rays streaming rapidly down the tail
  float ray1 = fbm(vec2(vUv.x * 16.0, dist * 5.0 - uTime * 1.35));
  float ray2 = fbm(vec2(vUv.x * 9.0 + 4.2, dist * 3.2 - uTime * 0.85));
  float filaments = 0.45 + 0.85 * mix(ray1, ray2, 0.45);

  // Subtle plasma kink / disconnection ripple down the tail
  float ripple = 0.88 + 0.22 * sin(dist * 18.0 - uTime * 2.2);

  float widthMask = exp(-across * across * mix(5.5, 2.2, dist));
  float lengthMask = smoothstep(0.0, 0.04, dist) * pow(1.0 - dist, 1.75);

  vec3 col = mix(uColorEdge, uColorCore, exp(-across * across * 6.0) * (1.0 - dist * 0.5));
  float alpha = widthMask * lengthMask * filaments * ripple * viewFade * uActivity * 0.92;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

const DUST_TAIL_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const DUST_TAIL_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uActivity;
uniform vec3 uColorNear;
uniform vec3 uColorFar;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;
${NOISE_GLSL}
void main() {
  // For TubeGeometry: vUv.x = 0 at root -> 1 at tip; vUv.y wraps around tube circumference
  float dist = vUv.x;
  float ndv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float edgeFade = pow(ndv, 1.35);
  float grain = 0.72 + 0.38 * fbm(vec2(dist * 7.5 - uTime * 0.22, vUv.y * 6.0));
  float lengthMask = smoothstep(0.0, 0.05, dist) * pow(1.0 - dist, 1.6);
  vec3 col = mix(uColorNear, uColorFar, smoothstep(0.0, 0.75, dist));
  float alpha = edgeFade * lengthMask * grain * uActivity * 0.58;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

const JET_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const JET_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uStrength;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDirW;
void main() {
  float ndv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  // Cone UV: y=0 at tip (surface vent), y=1 at wide outer end
  float axial = (1.0 - vUv.y) * smoothstep(0.0, 0.12, vUv.y);
  float pulse = 0.8 + 0.2 * sin(uTime * 2.4 + vUv.y * 10.0);
  vec3 col = mix(vec3(0.45, 0.82, 1.0), vec3(1.0, 0.94, 0.82), 1.0 - vUv.y);
  float alpha = pow(ndv, 1.4) * axial * pulse * uStrength * 0.65;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

/* ------------------------------------------------------------------ */
/*  Geometry builders                                                  */
/* ------------------------------------------------------------------ */

/** Deterministic 3D hash for repeatable peanut-shaped Giotto nucleus craters & ridges. */
function hash3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Build bilobate carbonaceous nucleus (~14.4 × 7.4 × 7.4 km aspect ratio). */
function buildNucleusGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 48, 36);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x;
    const ny = v.y;
    const nz = v.z;

    // Bilobate peanut pinch near x = 0, asymmetric larger lobe at x > 0
    const pinch = 1.0 - 0.3 * Math.exp(-nx * nx * 6.5);
    const lobeAsym = 1.0 + 0.14 * Math.tanh(nx * 2.4);
    // Ridges & craters
    const rough =
      0.065 * Math.sin(nx * 5.2 + ny * 3.1) +
      0.045 * Math.cos(nz * 6.4 - nx * 2.7) +
      0.032 * (hash3(Math.round(nx * 6), Math.round(ny * 6), Math.round(nz * 6)) - 0.5);

    const sx = 1.95 * (1.0 + rough * 0.7); // 14.4 / 7.4 ≈ 1.95
    const sy = 1.0 * pinch * lobeAsym * (1.0 + rough);
    const sz = 0.96 * pinch * lobeAsym * (1.0 + rough * 1.1);
    pos.setXYZ(i, nx * sx, ny * sy, nz * sz);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Build 3 crossed planes extending from y=0 (root) to y=1 (tail tip) for volumetric ion rays. */
function buildCrossedTailPlanes(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  for (const ang of angles) {
    const p = new THREE.PlaneGeometry(1, 1, 1, 16);
    // Shift so root sits at y=0 and tip at y=1, flare wider toward tip
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i) + 0.5; // 0..1
      const flare = 0.25 + 1.55 * Math.pow(y, 0.72);
      pos.setXYZ(i, x * flare, y, 0);
    }
    p.rotateY(ang);
    p.computeVertexNormals();
    planes.push(p);
  }
  // Merge into one BufferGeometry manually
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of planes) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index!.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIdx);
  let vOff = 0;
  let iOff = 0;
  for (const g of planes) {
    const pc = g.attributes.position.count;
    positions.set(g.attributes.position.array as Float32Array, vOff * 3);
    normals.set(g.attributes.normal.array as Float32Array, vOff * 3);
    uvs.set(g.attributes.uv.array as Float32Array, vOff * 2);
    const idx = g.index!.array;
    for (let k = 0; k < idx.length; k++) indices[iOff + k] = idx[k] + vOff;
    vOff += pc;
    iOff += idx.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

/** Build a gently tapered curved tube for the Type II dust tail (updated dynamically or via unit curve). */
function buildDustTailGeometry(curve: THREE.CatmullRomCurve3, segs = 36, radial = 10): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  // Taper radius smoothly from narrow coma root (t=0) to broad diffuse fan (t=1)
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, center);
    const radScale = 0.02 + 0.145 * Math.pow(t, 0.85);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(radScale).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Active vent directions on the nucleus surface (in nucleus local space)
const VENT_DIRS = [
  new THREE.Vector3(0.75, 0.35, 0.55).normalize(),
  new THREE.Vector3(0.45, -0.55, 0.7).normalize(),
  new THREE.Vector3(-0.65, 0.45, 0.6).normalize(),
  new THREE.Vector3(0.15, 0.82, -0.55).normalize(),
];

/* ------------------------------------------------------------------ */
/*  Scratch vectors (zero per-frame allocations)                       */
/* ------------------------------------------------------------------ */
const _pos = new THREE.Vector3();
const _truePos = new THREE.Vector3();
const _velKmS = new THREE.Vector3();
const _ionDir = new THREE.Vector3();
const _antiSun = new THREE.Vector3();
const _toSun = new THREE.Vector3();
const _dustEnd = new THREE.Vector3();
const _dustMid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _ventW = new THREE.Vector3();
const _dustSide = new THREE.Vector3();
const _dustX = new THREE.Vector3();
const _dustZ = new THREE.Vector3();
const _dustBasis = new THREE.Matrix4();

/** Helper: convert physical AU tail length into scene units for compressed vs 1:1 true scale. */
function tailLengthUnits(auLen: number, trueScale: boolean): number {
  if (trueScale) return auLen * 1000;
  // Compressed mode: readable, dramatic sweeping tails proportional to inner Solar System
  return auLen * 88;
}

export function HalleyComet() {
  const rootRef = useRef<THREE.Group>(null!);
  const nucleusRef = useRef<THREE.Group>(null!);
  const comaInnerRef = useRef<THREE.Mesh>(null!);
  const comaOuterRef = useRef<THREE.Mesh>(null!);
  const ionTailRef = useRef<THREE.Mesh>(null!);
  const dustTailRef = useRef<THREE.Mesh>(null!);
  const jetRefs = useRef<(THREE.Mesh | null)[]>([]);

  const showOrbits = useStore((s) => s.showOrbits);
  const showLabels = useStore((s) => s.showLabels);
  const trueScale = useStore((s) => s.trueScale);
  const focus = useStore((s) => s.focus);
  const hovered = useStore((s) => s.hovered);
  const setFocus = useStore((s) => s.setFocus);
  const setHovered = useStore((s) => s.setHovered);

  // Track active osculating epoch so the orbit ellipse always matches 1986 / J2000 / 2061 jumps
  const epochForDays = (d: number) => (d < -2557 ? -1 : d > 14610 ? 1 : 0);
  const [epochKey, setEpochKey] = useState<number>(() => epochForDays(clock.days));
  const epochRef = useRef<number>(epochKey);

  // Orbit line geometry (720 segments for sharp perihelion curvature at e = 0.967)
  const orbitPoints = useMemo(() => {
    const repDay = epochKey < 0 ? -5000 : epochKey > 0 ? 22500 : 0;
    const o = getHalleyOrbit(repDay);
    return helioPath(o, 720, trueScale);
  }, [epochKey, trueScale]);

  const nucleusGeo = useMemo(() => buildNucleusGeometry(), []);
  const nucleusMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#221f1c",
        roughness: 0.95,
        metalness: 0.04,
      }),
    [],
  );

  const comaInnerMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: COMA_VERT,
        fragmentShader: COMA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0.4 },
          uColorInner: { value: new THREE.Color("#fff5dc") },
          uColorOuter: { value: new THREE.Color("#ffd9a0") },
        },
      }),
    [],
  );

  const comaOuterMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: COMA_VERT,
        fragmentShader: COMA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0.3 },
          uColorInner: { value: new THREE.Color("#9ef7ec") },
          uColorOuter: { value: new THREE.Color("#3ec8c4") },
        },
      }),
    [],
  );

  const ionTailGeo = useMemo(() => buildCrossedTailPlanes(), []);
  const ionTailMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ION_TAIL_VERT,
        fragmentShader: ION_TAIL_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uActivity: { value: 0.5 },
          uColorCore: { value: new THREE.Color("#b8ebff") },
          uColorEdge: { value: new THREE.Color("#3b9eff") },
        },
      }),
    [],
  );

  const dustCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.35, -0.05),
        new THREE.Vector3(0, 0.72, -0.18),
        new THREE.Vector3(0, 1.0, -0.34),
      ]),
    [],
  );
  const dustTailGeo = useMemo(() => buildDustTailGeometry(dustCurve, 32, 10), [dustCurve]);
  const dustTailMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: DUST_TAIL_VERT,
        fragmentShader: DUST_TAIL_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uActivity: { value: 0.5 },
          uColorNear: { value: new THREE.Color("#fff4db") },
          uColorFar: { value: new THREE.Color("#c9a875") },
        },
      }),
    [],
  );

  const jetGeo = useMemo(() => {
    const c = new THREE.ConeGeometry(0.45, 2.6, 12, 1, true);
    c.translate(0, 1.3, 0);
    return c;
  }, []);
  const jetMats = useMemo(
    () =>
      VENT_DIRS.map(
        () =>
          new THREE.ShaderMaterial({
            vertexShader: JET_VERT,
            fragmentShader: JET_FRAG,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            uniforms: {
              uTime: { value: 0 },
              uStrength: { value: 0 },
            },
          }),
      ),
    [],
  );

  useEffect(() => {
    registry.set(HALLEY_ID, {
      object: rootRef.current,
      getRadius: () => {
        const s = useStore.getState();
        return halleyNucleusRadius(s.trueScale, s.planetScale) * 2.2;
      },
      getPosition: (out) => {
        const wp = rootRef.current.getWorldPosition(out);
        return wp;
      },
      getHelioPosition: (out) => {
        const s = useStore.getState();
        return halleyHelioPosition(clock.days, out, s.trueScale);
      },
      data: null,
    });
    return () => {
      registry.delete(HALLEY_ID);
    };
  }, []);

  useEffect(
    () => () => {
      nucleusGeo.dispose();
      nucleusMat.dispose();
      comaInnerMat.dispose();
      comaOuterMat.dispose();
      ionTailGeo.dispose();
      ionTailMat.dispose();
      dustTailGeo.dispose();
      dustTailMat.dispose();
      jetGeo.dispose();
      jetMats.forEach((m) => m.dispose());
    },
    [nucleusGeo, nucleusMat, comaInnerMat, comaOuterMat, ionTailGeo, ionTailMat, dustTailGeo, dustTailMat, jetGeo, jetMats],
  );

  useFrame((state) => {
    const g = rootRef.current;
    if (!g) return;
    const days = clock.days;
    const ek = epochForDays(days);
    if (ek !== epochRef.current) {
      epochRef.current = ek;
      setEpochKey(ek);
    }
    const t = state.clock.elapsedTime;
    const s = useStore.getState();

    halleyHelioPosition(days, _pos, s.trueScale);
    halleyHelioPosition(days, _truePos, true);
    g.position.copy(_pos);

    const rAu = Math.max(_truePos.length() / 1000, 0.4);
    const act = halleyActivity(rAu);
    const { ionAu, dustAu, comaKm } = halleyTailLengthsAu(rAu);
    const nucR = halleyNucleusRadius(s.trueScale, s.planetScale);

    // Nucleus tumbling rotation: 2.2 d principal spin + 7.4 d precession
    if (nucleusRef.current) {
      nucleusRef.current.scale.setScalar(nucR);
      nucleusRef.current.rotation.set(
        (days / 7.4) * Math.PI * 2,
        (days / 2.2) * Math.PI * 2,
        (days / 3.7) * Math.PI * 2 * 0.35,
      );
    }

    // Coma scale & brightness (glows gently even near aphelion so Halley stays discoverable)
    const comaBase = s.trueScale
      ? Math.max(auToUnits(comaKm / 149_597_870.7, true), nucR * 6.5)
      : Math.max(nucR * (2.6 + 8.5 * Math.pow(act, 0.55)), 0.75 * s.planetScale);

    if (comaInnerRef.current) {
      comaInnerRef.current.scale.setScalar(comaBase * 0.65);
      comaInnerMat.uniforms.uTime.value = t;
      comaInnerMat.uniforms.uIntensity.value = 0.28 + act * 0.92;
    }
    if (comaOuterRef.current) {
      comaOuterRef.current.scale.setScalar(comaBase * 1.45);
      comaOuterMat.uniforms.uTime.value = t;
      comaOuterMat.uniforms.uIntensity.value = 0.16 + act * 0.68;
    }

    // Sunward geyser jets (masked by sunlit hemisphere dot product)
    _toSun.copy(_truePos).negate().normalize();
    for (let i = 0; i < VENT_DIRS.length; i++) {
      const m = jetRefs.current[i];
      if (!m) continue;
      _ventW.copy(VENT_DIRS[i]).applyQuaternion(nucleusRef.current.quaternion).normalize();
      const dotSun = _ventW.dot(_toSun);
      const mask = Math.min(1, Math.max(0, dotSun / 0.25));
      const smooth = mask * mask * (3 - 2 * mask);
      jetMats[i].uniforms.uTime.value = t + i * 1.7;
      jetMats[i].uniforms.uStrength.value = smooth * (0.05 + act * 1.15);
      m.visible = smooth > 0.01 && act > 0.02;
    }

    // Type I Ion/Plasma tail — straight anti-solar tilted by solar-wind aberration
    halleyIonTailDir(days, _truePos, _ionDir);
    const ionLen = tailLengthUnits(ionAu, s.trueScale);
    const ionWidth = Math.max(ionLen * 0.068, comaBase * 0.65);
    if (ionTailRef.current) {
      ionTailRef.current.visible = ionLen > 0.05;
      ionTailRef.current.quaternion.setFromUnitVectors(_up, _ionDir);
      ionTailRef.current.scale.set(ionWidth, ionLen, ionWidth);
      ionTailMat.uniforms.uTime.value = t;
      ionTailMat.uniforms.uActivity.value = 0.18 + act * 1.05;
    }

    // Type II Dust tail — gently curved between -rHat (anti-solar) and -vHat (trailing orbit)
    _antiSun.copy(_truePos).normalize();
    halleyHelioVelocityKmS(days, _velKmS);
    if (_velKmS.lengthSq() > 1e-6) _velKmS.normalize().negate();
    else _velKmS.set(0, 0, -1);

    const dustLen = tailLengthUnits(dustAu, s.trueScale);
    if (dustTailRef.current) {
      dustTailRef.current.visible = dustLen > 0.05;
      // Blend direction: starts anti-solar, bends gracefully ~28° toward -vHat
      _dustMid.copy(_antiSun).lerp(_velKmS, 0.28).normalize();
      _dustEnd.copy(_antiSun).lerp(_velKmS, 0.42).normalize();
      _dustSide.copy(_dustEnd).cross(_antiSun);
      if (_dustSide.lengthSq() < 1e-6) _dustSide.set(1, 0, 0);
      else _dustSide.normalize();
      // Align local +Y along _dustMid and local -Z toward trailing curve side
      _dustX.crossVectors(_dustMid, _dustSide).normalize();
      _dustZ.crossVectors(_dustX, _dustMid).normalize();
      _dustBasis.makeBasis(_dustX, _dustMid, _dustZ);
      _quat.setFromRotationMatrix(_dustBasis);
      dustTailRef.current.quaternion.copy(_quat);
      const dScale = Math.max(dustLen, 0.1);
      dustTailRef.current.scale.set(dScale * 0.9, dScale, dScale * 0.9);
      dustTailMat.uniforms.uTime.value = t;
      dustTailMat.uniforms.uActivity.value = 0.15 + act * 0.95;
    }
  }, -20);

  const active = focus === HALLEY_ID || hovered === HALLEY_ID;

  return (
    <>
      {showOrbits && (
        <Line
          points={orbitPoints}
          color={active ? "#8ad8ff" : "#3d7ea8"}
          lineWidth={active ? 1.5 : 0.9}
          transparent
          opacity={active ? 0.85 : 0.34}
        />
      )}

      <group ref={rootRef}>
        {/* Clickable generous hit sphere so users can select Halley easily from afar */}
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            setFocus(HALLEY_ID);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(HALLEY_ID);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHovered(null);
            document.body.style.cursor = "auto";
          }}
        >
          <sphereGeometry args={[trueScale ? 40 : 2.2, 12, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        {/* Bilobate dark nucleus + sunward geyser jets */}
        <group ref={nucleusRef}>
          <mesh geometry={nucleusGeo} material={nucleusMat} />
          {VENT_DIRS.map((dir, i) => {
            const q = new THREE.Quaternion().setFromUnitVectors(_up, dir);
            const p = dir.clone().multiplyScalar(0.88);
            return (
              <mesh
                key={i}
                ref={(el) => {
                  jetRefs.current[i] = el;
                }}
                geometry={jetGeo}
                material={jetMats[i]}
                position={[p.x, p.y, p.z]}
                quaternion={q}
                renderOrder={1}
              />
            );
          })}
        </group>

        {/* Dual-component volumetric coma */}
        <mesh ref={comaInnerRef} material={comaInnerMat} renderOrder={2}>
          <sphereGeometry args={[1, 24, 20]} />
        </mesh>
        <mesh ref={comaOuterRef} material={comaOuterMat} renderOrder={2}>
          <sphereGeometry args={[1, 24, 20]} />
        </mesh>

        {/* Type I Ion / Plasma Tail (aberration-tilted electric blue-cyan) */}
        <mesh ref={ionTailRef} geometry={ionTailGeo} material={ionTailMat} renderOrder={1} frustumCulled={false} />

        {/* Type II Dust Tail (curved warm cream-gold) */}
        <mesh ref={dustTailRef} geometry={dustTailGeo} material={dustTailMat} renderOrder={1} frustumCulled={false} />

        {/* Optional world label */}
        {(showLabels || active) && (
          <Html
            position={[0, trueScale ? 48 : 2.8, 0]}
            center
            distanceFactor={trueScale ? undefined : 140}
            style={{ pointerEvents: "none" }}
          >
            <div
              className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.2em] transition-opacity"
              style={{
                color: active ? "#d6f2ff" : HALLEY_COLOR,
                opacity: active ? 1 : 0.78,
                textShadow: "0 1px 6px rgba(0,0,0,0.95)",
              }}
            >
              1P/Halley
            </div>
          </Html>
        )}
      </group>
    </>
  );
}
