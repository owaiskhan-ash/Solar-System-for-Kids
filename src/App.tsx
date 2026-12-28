import { Scene } from "@/components/Scene";
import { HUD } from "@/components/ui/HUD";
import { LensFlare } from "@/components/ui/LensFlare";
import { Loader } from "@/components/ui/Loader";
import { PovHUD } from "@/components/ui/PovHUD";
import { useStore } from "@/store";

export default function App() {
  const viewMode = useStore((s) => s.viewMode);
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <Scene />
      {viewMode === "orbit" ? <LensFlare /> : null}
      {viewMode === "pov" ? <PovHUD /> : <HUD />}
      <Loader />
    </div>
  );
}
