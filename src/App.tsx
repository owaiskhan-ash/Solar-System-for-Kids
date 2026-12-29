import { DeepSpace } from "./components/DeepSpace";
import { useLayoutEffect } from "react";
import { Sandbox } from "@/components/Sandbox";
import { usePreferences } from "@/components/Preferences";
import { Scene } from "@/components/Scene";
import { HUD } from "@/components/ui/HUD";
import { LensFlare } from "@/components/ui/LensFlare";
import { Loader } from "@/components/ui/Loader";
import { PovHUD } from "@/components/ui/PovHUD";
import { useStore } from "@/store";

export default function App() {
  const viewMode = useStore((s) => s.viewMode);
  const solarFocus = useStore((s) => s.focus === "sun");
  const {sandbox, size, deepSpace} = usePreferences();
  useLayoutEffect(() => {
    document.documentElement.style.fontSize = size + "%";
  }, [size]);
  if (deepSpace) return <DeepSpace />;
  if (sandbox) return <Sandbox />;
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <Scene />
      {viewMode === "orbit" && !solarFocus ? <LensFlare /> : null}
      {viewMode === "pov" ? <PovHUD /> : <HUD />}
      <Loader />
    </div>
  );
}
