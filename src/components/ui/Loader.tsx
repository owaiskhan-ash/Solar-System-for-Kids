import { Eclipse } from "./Eclipse";
import { useEffect, useState } from "react";
import { useAssets } from "@/lib/assets";
import { useStore } from "@/store";

export function Loader() {
  const { ready, pending, total, failed } = useAssets();
  const viewMode = useStore((s) => s.viewMode);
  const [started, start] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (started) return;
    const timer = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(timer);
  }, [started]);
  useEffect(() => {
    if (ready && (!pending.size || slow)) start(true);
  }, [ready, pending.size, slow]);

  if (!started) {
    const percent = total ? Math.min(ready ? 100 : 99, Math.max(0, Math.floor(100 * (total - pending.size) / total))) : 0;
    const active = Array.from(pending).slice(0, 3);
    return (
      <div className="sol-boot">
        <Eclipse />
        <div className="boot-core">
          <div className="boot-meter">
            <span>{pending.size ? "Loading" : "Preparing scene"}</span>
            <span>{percent}%</span>
          </div>
          <div role="progressbar" aria-label="Scene preparation" aria-valuenow={percent} className="boot-track">
            <div style={{width: percent + "%"}} />
          </div>
          <div className="boot-files">
            {active.map(name => (
              <div key={name}>
                <span>{name.split("/").pop()}</span>
                <span>{name.endsWith(".webp") ? "Texture" : "Model"}</span>
              </div>
            ))}
            {pending.size > 3 && <small>+ {pending.size - 3} more</small>}
          </div>
          {slow && <button className="border border-white/30 p-3 text-xs" onClick={() => location.reload()}>Restart loading</button>}
        </div>
      </div>
    );
  }
  if (!failed.size || viewMode === "genesis") return null;
  return (
    <div role="status" className="fixed bottom-3 left-1/2 z-[110] flex max-w-full -translate-x-1/2 items-center gap-3 border border-amber-200/40 bg-black p-3 text-xs text-white">
      <span>Reduced detail · {[...failed][0].split("/").pop()} {failed.size > 1 && " + " + (failed.size-1)}</span>
      <button className="border px-3 py-2" onClick={() => useAssets.setState(s => ({retry:s.retry+1}))}>Retry</button>
      <button aria-label="Dismiss warning" onClick={() => useAssets.setState({failed:new Set()})}>×</button>
    </div>
  );
}
