import { create } from "zustand";

export const useAssets = create(() => ({
  pending: new Set<string>(), failed: new Set<string>(), total: 0, retry: 0, ready: false,
}));

export function track(name: string, status: "start" | "done" | "failed" | "cancel") {
  useAssets.setState(s => {
    const pending = new Set(s.pending);
    const failed = new Set(s.failed);
    const start = status === "start";
    if (start) pending.add(name);
    else pending.delete(name);
    if (status === "failed") failed.add(name);
    else failed.delete(name);
    return { pending, failed, total: s.total + Number(start && !s.pending.has(name)) - Number(status === "cancel" && s.pending.has(name)) };
  });
}

export async function download(url: string, signal?: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) throw new Error("Cancelled");
    signal?.addEventListener("abort", cancel);
    const timer = setTimeout(cancel, 15000);
    try {
      const response = await fetch(url, { signal: controller.signal, cache: attempt ? "reload" : "default" });
      if (!response.ok) throw new Error(String(response.status));
      return await response.blob();
    } catch (e) {
      if (attempt || signal?.aborted) throw e;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  }
}
