import { usePhoton } from "@/lib/photon";
import { PhotonHUD } from "./components/ui/PhotonHUD";
import { useAssets } from "./lib/assets";
import { DeepSpace } from "./components/DeepSpace";
import { useLayoutEffect } from "react";
import { usePreferences } from "@/components/Preferences";
import { Scene } from "@/components/Scene";
import { HUD } from "@/components/ui/HUD";
import { LensFlare } from "@/components/ui/LensFlare";
import { Loader } from "@/components/ui/Loader";
import { PovHUD } from "@/components/ui/PovHUD";
import { useStore } from "@/store";

export default function App() {
  const viewMode = useStore((s) => s.viewMode);
  const flight = usePhoton(s => s.active);
  const solarFocus = useStore((s) => s.focus === "sun");
  const { size, deepSpace } = usePreferences();
  useLayoutEffect(() => {
    document.documentElement.style.fontSize = size + "%";
  }, [size]);
  useLayoutEffect(() => { useAssets.setState({ready:false}); }, [deepSpace]);
  if (deepSpace) return <DeepSpace />;
  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-black">
      <Scene />
      {!flight && viewMode === "orbit" && !solarFocus ? <LensFlare /> : null}
      {flight ? <PhotonHUD /> : viewMode === "pov" ? <PovHUD /> : <HUD />}
      <Loader />
    </div>
  );
}
