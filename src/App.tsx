import { Scene } from "@/components/Scene";
import { HUD } from "@/components/ui/HUD";
import { Loader } from "@/components/ui/Loader";
import { LensFlare } from "@/components/ui/LensFlare";

export default function App() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <Scene />
      <LensFlare />
      <HUD />
      <Loader />
    </div>
  );
}
