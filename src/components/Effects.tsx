import { Bloom, EffectComposer, GodRays, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, KernelSize, ToneMappingMode } from "postprocessing";
import { HalfFloatType } from "three";
import { useStore } from "@/store";

/**
 * The post pipeline is always mounted so final colour grading lives in one place:
 *   ACES on  → ACESFilmicToneMapping in the ToneMapping effect
 *   ACES off → LINEAR (identity) in the same effect, i.e. a true bypass
 *
 * Keying the composer on viewMode/fx/quality prevents stale GodRays framebuffers
 * when switching cleanly between the orbital view and surface POV.
 */
export function Effects() {
  const sunMesh = useStore((s) => s.sunMesh);
  const showEffects = useStore((s) => s.showEffects);
  const quality = useStore((s) => s.quality);
  const aces = useStore((s) => s.aces);
  const viewMode = useStore((s) => s.viewMode);
  const focus = useStore((s) => s.focus);

  const ultra = quality === "ultra";
  const multisampling = quality === "balanced" ? 0 : quality === "high" ? 2 : 4;
  const fx = showEffects;
  const sunCloseup = focus === "sun";
  // Close solar inspection uses the physical corona shader, not screen-space rays.
  const useGodRays = fx && aces && viewMode === "orbit" && Boolean(sunMesh) && !sunCloseup;

  return (
    <EffectComposer
      key={`${viewMode}-${fx ? 1 : 0}-${useGodRays ? 1 : 0}-${quality}`}
      multisampling={multisampling}
      frameBufferType={HalfFloatType}
      autoClear={true}
    >
      {useGodRays && sunMesh ? (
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
      ) : (
        <></>
      )}
      {fx ? (
        <Bloom
          mipmapBlur
          intensity={sunCloseup ? (aces ? 0.22 : 0.1) : viewMode === "pov" ? (aces ? 0.45 : 0.15) : aces ? 1.0 : 0.4}
          luminanceThreshold={sunCloseup ? 1.65 : viewMode === "pov" ? (aces ? 1.15 : 2.1) : aces ? 1.0 : 1.9}
          luminanceSmoothing={0.3}
          radius={0.62}
          levels={ultra ? 7 : 5}
        />
      ) : (
        <></>
      )}
      {fx ? <Noise premultiply blendFunction={BlendFunction.ADD} opacity={0.025} /> : <></>}
      {fx ? <Vignette eskil={false} offset={0.18} darkness={viewMode === "pov" ? 0.42 : 0.6} /> : <></>}
      <ToneMapping mode={aces ? ToneMappingMode.ACES_FILMIC : ToneMappingMode.LINEAR} />
    </EffectComposer>
  );
}
