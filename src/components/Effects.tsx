import { Bloom, EffectComposer, GodRays, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, KernelSize, ToneMappingMode } from "postprocessing";
import { HalfFloatType } from "three";
import { useStore } from "@/store";

export function Effects() {
  const sunMesh = useStore((s) => s.sunMesh);
  const showEffects = useStore((s) => s.showEffects);
  const quality = useStore((s) => s.quality);
  if (!showEffects || !sunMesh) return null;

  const ultra = quality === "ultra";
  return (
    <EffectComposer multisampling={ultra ? 8 : 4} frameBufferType={HalfFloatType} autoClear={false}>
      <GodRays
        sun={sunMesh}
        blendFunction={BlendFunction.SCREEN}
        samples={ultra ? 64 : 40}
        density={0.96}
        decay={0.92}
        weight={0.3}
        exposure={0.18}
        clampMax={1}
        kernelSize={KernelSize.SMALL}
        blur
      />
      <Bloom mipmapBlur intensity={0.95} luminanceThreshold={1.0} luminanceSmoothing={0.3} radius={0.6} levels={6} />
      <Noise premultiply blendFunction={BlendFunction.ADD} opacity={0.035} />
      <Vignette eskil={false} offset={0.18} darkness={0.62} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
