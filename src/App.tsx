import { usePhoton } from "@/lib/photon";
import { PhotonHUD } from "./components/ui/PhotonHUD";
import { useAssets } from "./lib/assets";
import { DeepSpace } from "./components/DeepSpace";
import { Magnetar } from "./components/Magnetar";
import { Pulsar } from "./components/Pulsar";
import { useLayoutEffect } from "react";
import { usePreferences } from "@/components/Preferences";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Scene } from "@/components/Scene";
import { HUD } from "@/components/ui/HUD";
import { VoiceNarrator } from "@/components/ui/VoiceNarrator";
import { LensFlare } from "@/components/ui/LensFlare";
import { Loader } from "@/components/ui/Loader";
import { PovHUD } from "@/components/ui/PovHUD";
import { CompareHUD } from "@/components/ui/CompareHUD";
import { useStore } from "@/store";

export default function App() {
  const viewMode = useStore((s) => s.viewMode);
  const flight = usePhoton((s) => s.active);
  const follow = usePhoton((s) => s.follow);
  const solarFocus = useStore((s) => s.focus === "sun");
  const { size, deepSpace } = usePreferences();
  useLayoutEffect(() => {
    document.documentElement.style.fontSize = size + "%";
  }, [size]);
  useLayoutEffect(() => { useAssets.setState({ ready: false }); }, [deepSpace]);
  if (deepSpace === "blackhole") return <DeepSpace />;
  if (deepSpace === "magnetar") return <Magnetar />;
  if (deepSpace === "pulsar") return <Pulsar />;
  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-black">
      <ErrorBoundary>
        <Scene />
      </ErrorBoundary>
      {!(flight && follow) && viewMode === "orbit" && !solarFocus ? <LensFlare /> : null}
      {viewMode === "pov" ? <PovHUD /> : viewMode === "compare" ? <CompareHUD /> : <HUD />}
      {flight && viewMode === "orbit" ? <PhotonHUD /> : null}
      <VoiceNarrator />
      <Loader />
    </div>
  );
}
