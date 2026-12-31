import { create } from "zustand";

export const useAssets = create(() => ({
  pending: new Set<string>(),
  failed: new Set<string>(),
  total: 0,
  retry: 0,
  ready: false,
}));

const STANDALONE_PROTOCOL =
  typeof window !== "undefined" &&
  (window.location.protocol === "file:" ||
    window.location.protocol === "blob:" ||
    window.location.protocol === "data:" ||
    window.location.protocol === "about:");

let externalAssetsUnavailable = STANDALONE_PROTOCOL;

export function areExternalAssetsUnavailable(): boolean {
  return externalAssetsUnavailable;
}

export function markExternalAssetsUnavailable(): void {
  externalAssetsUnavailable = true;
}

export function track(name: string, status: "start" | "done" | "failed" | "cancel") {
  useAssets.setState((s) => {
    const pending = new Set(s.pending);
    const failed = new Set(s.failed);
    const start = status === "start";
    if (start) pending.add(name);
    else pending.delete(name);
    if (status === "failed") failed.add(name);
    else failed.delete(name);
    return {
      pending,
      failed,
      total:
        s.total +
        Number(start && !s.pending.has(name)) -
        Number(status === "cancel" && s.pending.has(name)),
    };
  });
}

export async function download(url: string, signal?: AbortSignal) {
  if (externalAssetsUnavailable) {
    throw new Error("Standalone offline mode");
  }
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) throw new Error("Cancelled");
  signal?.addEventListener("abort", cancel);
  const timer = setTimeout(cancel, 10000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "default" });
    if (!response.ok) throw new Error(String(response.status));
    const ct = response.headers.get("content-type") ?? "";
    // Reject SPA HTML fallbacks masquerading as 200 OK for missing textures/models
    if (ct.includes("text/html")) throw new Error("HTML fallback");
    return await response.blob();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
