import { useMemo } from "react";
import { Bloom, EffectComposer, GodRays, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, KernelSize, ShaderPass, ToneMappingMode } from "postprocessing";
import { HalfFloatType, ShaderMaterial } from "three";
import { useStore } from "@/store";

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

/**
 * The post pipeline is always mounted so final colour grading lives in one place:
 * ACESFilmicToneMapping (or LINEAR when ACES is toggled off).
 */
export function Effects() {
  const sunMesh = useStore((s) => s.sunMesh);
  const showEffects = useStore((s) => s.showEffects);
  const quality = useStore((s) => s.quality);
  const aces = useStore((s) => s.aces);
  const viewMode = useStore((s) => s.viewMode);

  const ultra = quality === "ultra";
  // Disable HalfFloat MSAA resolve inside EffectComposer to prevent Chromium NaN tiles
  const multisampling = 0;
  const fx = showEffects;
  const focus = useStore((s) => s.focus);
  const inspectingSun = focus === "sun";
  const useGodRays = !focus && fx && aces && viewMode === "orbit" && Boolean(sunMesh);

  const bloomIntensity = inspectingSun
    ? 0.24
    : viewMode === "pov"
      ? aces
        ? 0.45
        : 0.15
      : aces
        ? 0.72
        : 0.32;

  const bloomThreshold = viewMode === "pov"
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
          luminanceSmoothing={0.3}
          radius={0.62}
          levels={ultra ? 6 : 5}
        />
      ) : (
        <></>
      )}
      {fx ? <Noise premultiply blendFunction={BlendFunction.ADD} opacity={0.025} /> : <></>}
      {fx ? (
        <Vignette
          eskil={false}
          offset={0.18}
          darkness={viewMode === "pov" ? 0.42 : 0.6}
        />
      ) : (
        <></>
      )}
      <ToneMapping mode={aces ? ToneMappingMode.ACES_FILMIC : ToneMappingMode.LINEAR} />
    </EffectComposer>
  );
}
