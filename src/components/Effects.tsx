import { Bloom, EffectComposer, GodRays, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, KernelSize, ToneMappingMode } from "postprocessing";
import { HalfFloatType } from "three";
import { useStore } from "@/store";

/**
 * The post pipeline is ALWAYS mounted while the orrery exists. That keeps the
 * final colour pipeline in one place:
 *   ACES on  → ACESFilmicToneMapping in the ToneMapping effect
 *   ACES off → LINEAR (identity) in the same effect, i.e. a true bypass
 * The optional cinematic layers (god rays, bloom, grain, vignette) can be
 * switched off independently without changing the tone-mapping decision.
 * With ACES off the god-ray pass is skipped and bloom only samples strongly
 * super-white pixels, so the bypassed image reads as raw linear exposure
 * (hard highlight clipping) rather than a flattened HDR glow.
 */
export function Effects() {
  const sunMesh = useStore((s) => s.sunMesh);
  const showEffects = useStore((s) => s.showEffects);
  const quality = useStore((s) => s.quality);
  const aces = useStore((s) => s.aces);
  const viewMode = useStore((s) => s.viewMode);

  const ultra = quality === "ultra";
  const multisampling = quality === "balanced" ? 0 : quality === "high" ? 2 : 4;
  const fx = showEffects;

  return (
    <EffectComposer multisampling={multisampling} frameBufferType={HalfFloatType} autoClear={false}>
      {fx && aces && viewMode === "orbit" && sunMesh ? (
        <GodRays
          sun={sunMesh}
          blendFunction={BlendFunction.SCREEN}
          samples={ultra ? 56 : 36}
          density={0.96}
          decay={0.92}
          weight={0.28}
          exposure={0.17}
          clampMax={1}
          kernelSize={KernelSize.SMALL}
          blur
        />
      ) : null}
      {fx ? (
        <Bloom
          mipmapBlur
          intensity={aces ? 1.0 : 0.4}
          luminanceThreshold={aces ? 1.0 : 1.9}
          luminanceSmoothing={0.3}
          radius={0.62}
          levels={ultra ? 7 : 5}
        />
      ) : null}
      {fx ? <Noise premultiply blendFunction={BlendFunction.ADD} opacity={0.028} /> : null}
      {fx ? <Vignette eskil={false} offset={0.18} darkness={0.6} /> : null}
      <ToneMapping mode={aces ? ToneMappingMode.ACES_FILMIC : ToneMappingMode.LINEAR} />
    </EffectComposer>
  );
}
