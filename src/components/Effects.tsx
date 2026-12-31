import { forwardRef, useMemo } from "react";
import { Bloom, EffectComposer, GodRays, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, Effect, KernelSize, ShaderPass, ToneMappingMode } from "postprocessing";
import { HalfFloatType, ShaderMaterial, Uniform, Vector3 } from "three";
import { useStore } from "@/store";
import { useGenesisStore, type GenesisColorGrade } from "@/lib/genesis/genesisStore";

const CINEMA_GRADE_FRAG = /* glsl */ `
  uniform vec3 uShadowTint;
  uniform vec3 uHighlightTint;
  uniform float uContrast;
  uniform float uVibrance;
  uniform float uLift;
  uniform float uChroma;

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 col = inputColor.rgb;

    // Ultra-subtle radial anamorphic lens chromatic aberration near outer screen edges
    if (uChroma > 0.00001) {
      vec2 offset = (uv - 0.5) * uChroma;
      float r = texture2D(inputBuffer, uv + offset).r;
      float b = texture2D(inputBuffer, uv - offset).b;
      col.r = mix(col.r, r, 0.72);
      col.b = mix(col.b, b, 0.72);
    }

    // Luminance & filmic S-curve contrast (protects true black floor)
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 sCurve = col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0));
    col = mix(col, sCurve, uContrast);

    // Split-toning: cool deep-space shadows + warm incandescent highlights
    float shadowMask = pow(1.0 - clamp(luma * 2.2, 0.0, 1.0), 2.0);
    float highMask = smoothstep(0.32, 0.92, luma);
    col += uShadowTint * shadowMask * (0.35 + 0.65 * smoothstep(0.004, 0.06, luma));
    col *= mix(vec3(1.0), uHighlightTint, highMask);

    // Black-point shadow lift / crush
    col = max(col + uLift * (1.0 - highMask), 0.0);

    // Selective vibrance (lifts muted hues without clipping saturated regions)
    float maxC = max(col.r, max(col.g, col.b));
    float minC = min(col.r, min(col.g, col.b));
    float sat = maxC - minC;
    float vibWeight = (1.0 - clamp(sat * 1.4, 0.0, 1.0)) * uVibrance;
    float newLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(newLuma), col, 1.0 + vibWeight);

    outputColor = vec4(clamp(col, 0.0, 1.0), inputColor.a);
  }
`;

interface GradeParams {
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
  contrast: number;
  vibrance: number;
  lift: number;
  chroma: number;
}

const GRADE_PRESETS: Record<GenesisColorGrade, GradeParams> = {
  imax: {
    shadowTint: [0.004, 0.012, 0.032],
    highlightTint: [1.05, 0.99, 0.91],
    contrast: 0.16,
    vibrance: 0.18,
    lift: -0.002,
    chroma: 0.0014,
  },
  jwst: {
    shadowTint: [0.002, 0.018, 0.044],
    highlightTint: [1.10, 0.96, 0.84],
    contrast: 0.22,
    vibrance: 0.28,
    lift: -0.003,
    chroma: 0.0018,
  },
  cassini: {
    shadowTint: [0.002, 0.003, 0.008],
    highlightTint: [1.01, 1.00, 0.99],
    contrast: 0.24,
    vibrance: -0.08,
    lift: -0.005,
    chroma: 0.0,
  },
  natural: {
    shadowTint: [0.0, 0.0, 0.0],
    highlightTint: [1.0, 1.0, 1.0],
    contrast: 0.0,
    vibrance: 0.0,
    lift: 0.0,
    chroma: 0.0,
  },
};

class CinemaGradeEffectImpl extends Effect {
  constructor(params: GradeParams) {
    super("CinemaGradeEffect", CINEMA_GRADE_FRAG, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ["uShadowTint", new Uniform(new Vector3(...params.shadowTint))],
        ["uHighlightTint", new Uniform(new Vector3(...params.highlightTint))],
        ["uContrast", new Uniform(params.contrast)],
        ["uVibrance", new Uniform(params.vibrance)],
        ["uLift", new Uniform(params.lift)],
        ["uChroma", new Uniform(params.chroma)],
      ]),
    });
  }

  updateParams(params: GradeParams) {
    (this.uniforms.get("uShadowTint")!.value as Vector3).set(...params.shadowTint);
    (this.uniforms.get("uHighlightTint")!.value as Vector3).set(...params.highlightTint);
    this.uniforms.get("uContrast")!.value = params.contrast;
    this.uniforms.get("uVibrance")!.value = params.vibrance;
    this.uniforms.get("uLift")!.value = params.lift;
    this.uniforms.get("uChroma")!.value = params.chroma;
  }
}

const CinemaGrade = forwardRef<CinemaGradeEffectImpl, { grade: GenesisColorGrade }>(
  function CinemaGrade({ grade }, ref) {
    const params = GRADE_PRESETS[grade];
    const effect = useMemo(() => new CinemaGradeEffectImpl(params), []);
    effect.updateParams(params);
    return <primitive ref={ref} object={effect} dispose={null} />;
  }
);

/**
 * The post pipeline is always mounted so final colour grading lives in one place:
 *   Genesis  → AgX ToneMapping + CinemaGrade split-tone/vibrance/S-curve + calibrated HDR Bloom
 *   Orrery   → ACESFilmicToneMapping (or LINEAR when ACES is toggled off)
 */
/**
 * Pre-bloom HDR sanitizer pass: scrubs any NaN, -Inf, or +Inf fragments emitted by
 * HalfFloatType normal/specular shaders before Bloom mipmapBlur downsamples them,
 * permanently preventing flickering black-square artifacts on planets and moons.
 */
function SanitizeHDRPass() {
  const pass = useMemo(() => {
    const mat = new ShaderMaterial({
      uniforms: { inputBuffer: { value: null } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = position.xy * 0.5 + 0.5;
          gl_Position = vec4(position.xy, 1.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D inputBuffer;
        varying vec2 vUv;
        float safeHdr(float v) {
          return (v >= 0.0 && v < 65000.0) ? min(v, 32.0) : 0.0;
        }
        void main() {
          vec4 c = texture2D(inputBuffer, vUv);
          gl_FragColor = vec4(
            safeHdr(c.r),
            safeHdr(c.g),
            safeHdr(c.b),
            (c.a >= 0.0 && c.a <= 1.0) ? c.a : 1.0
          );
        }
      `,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });
    return new ShaderPass(mat, "inputBuffer");
  }, []);
  return <primitive object={pass} dispose={null} />;
}

export function Effects() {
  const sunMesh = useStore((s) => s.sunMesh);
  const showEffects = useStore((s) => s.showEffects);
  const quality = useStore((s) => s.quality);
  const aces = useStore((s) => s.aces);
  const viewMode = useStore((s) => s.viewMode);
  const colorGrade = useGenesisStore((s) => s.colorGrade);

  const ultra = quality === "ultra";
  // Disable HalfFloat MSAA resolve inside EffectComposer to prevent Chromium NaN tiles
  const multisampling = 0;
  const fx = showEffects;
  const focus = useStore((s) => s.focus);
  const inspectingSun = focus === "sun";
  const isGenesis = viewMode === "genesis";
  const useGodRays = !focus && fx && aces && viewMode === "orbit" && Boolean(sunMesh);

  const bloomIntensity = isGenesis
    ? aces
      ? 0.56
      : 0.28
    : inspectingSun
      ? 0.24
      : viewMode === "pov"
        ? aces
          ? 0.45
          : 0.15
        : aces
          ? 0.72
          : 0.32;

  const bloomThreshold = isGenesis
    ? aces
      ? 1.06
      : 1.85
    : viewMode === "pov"
      ? aces
        ? 1.15
        : 2.1
      : aces
        ? 0.85
        : 1.7;

  return (
    <EffectComposer
      key={`${viewMode}-${fx ? 1 : 0}-${useGodRays ? 1 : 0}-${quality}`}
      multisampling={multisampling}
      frameBufferType={HalfFloatType}
      autoClear={!useGodRays}
    >
      <SanitizeHDRPass />
      {useGodRays && sunMesh ? (
        <GodRays
          sun={sunMesh}
          blendFunction={BlendFunction.SCREEN}
          samples={ultra ? 32 : 24}
          density={0.94}
          decay={0.9}
          weight={0.16}
          exposure={0.09}
          clampMax={1}
          kernelSize={KernelSize.SMALL}
          blur
        />
      ) : (
        <></>
      )}
      {fx ? (
        <Bloom
          mipmapBlur
          intensity={bloomIntensity}
          luminanceThreshold={bloomThreshold}
          luminanceSmoothing={isGenesis ? 0.36 : 0.3}
          radius={isGenesis ? 0.72 : 0.62}
          levels={ultra ? 6 : 5}
        />
      ) : (
        <></>
      )}
      {fx ? <Noise premultiply blendFunction={BlendFunction.ADD} opacity={isGenesis ? 0.018 : 0.025} /> : <></>}
      {fx ? (
        <Vignette
          eskil={false}
          offset={isGenesis ? 0.22 : 0.18}
          darkness={isGenesis ? 0.48 : viewMode === "pov" ? 0.42 : 0.6}
        />
      ) : (
        <></>
      )}
      <ToneMapping
        mode={
          aces
            ? isGenesis
              ? ToneMappingMode.AGX
              : ToneMappingMode.ACES_FILMIC
            : ToneMappingMode.LINEAR
        }
      />
      {fx && isGenesis ? <CinemaGrade grade={colorGrade} /> : <></>}
    </EffectComposer>
  );
}
