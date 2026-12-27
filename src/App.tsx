import { Scene } from "@/components/Scene";
import { HUD } from "@/components/ui/HUD";
import { LensFlare } from "@/components/ui/LensFlare";
import { Loader } from "@/components/ui/Loader";
import { PovHUD } from "@/components/ui/PovHUD";
import { ProbesPage } from "@/components/ui/ProbesPage";
import { TopBar } from "@/components/ui/TopBar";
import { useStore } from "@/store";

/** Opaque-to-clear wipe used whenever the scene cuts (tab or camera mode). */
function SceneFade({ token }: { token: string }) {
  return (
    <div
      key={token}
      aria-hidden="true"
      className="scene-fade pointer-events-none fixed inset-0 z-[70] bg-[#04050a]"
    />
  );
}

export default function App() {
  const tab = useStore((s) => s.tab);
  const viewMode = useStore((s) => s.viewMode);
  const povBody = useStore((s) => s.povBody);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-void text-ivory">
      {tab === "system" ? (
        <>
          <Scene />
          {viewMode === "orbit" ? <LensFlare /> : null}
          {viewMode === "pov" ? <PovHUD /> : <HUD />}
        </>
      ) : (
        <ProbesPage />
      )}

      <TopBar />
      <SceneFade token={`${tab}|${viewMode}|${povBody ?? ""}`} />
      <Loader />
    </div>
  );
}
