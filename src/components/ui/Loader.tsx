import { useEffect, useState } from "react";
import { useAssets } from "@/lib/assets";

export function Loader() {
  const { ready, pending, total, failed } = useAssets();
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

  if (!started) return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-black font-mono text-xs text-white">
      <div className="h-16 w-16 animate-spin rounded-full border border-amber-200/25 border-t-amber-200" />
      <h1 className="font-display text-5xl tracking-[0.5em]">SOL</h1>
      <progress aria-label="Loading scene" className="w-64 accent-amber-200" max={Math.max(total, 1)} value={Math.max(0,total-pending.size)} />
      <p role="status">{pending.size ? "Loading " + [...pending][0].split("/").pop() + " · " + pending.size + " remaining" : "Preparing scene"}</p>
      {slow && <button className="border p-3" onClick={() => location.reload()}>Restart loading</button>}
    </div>
  );
  if (!failed.size) return null;
  return (
    <div role="status" className="fixed bottom-3 left-1/2 z-[110] flex max-w-full -translate-x-1/2 items-center gap-3 border border-amber-200/40 bg-black p-3 text-xs text-white">
      <span>Reduced detail · {[...failed][0].split("/").pop()} {failed.size > 1 && " + " + (failed.size-1)}</span>
      <button className="border px-3 py-2" onClick={() => useAssets.setState(s => ({retry:s.retry+1}))}>Retry</button>
      <button aria-label="Dismiss warning" onClick={() => useAssets.setState({failed:new Set()})}>×</button>
    </div>
  );
}
