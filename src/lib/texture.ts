import { Texture } from "three";
import { download, track } from "./assets.ts";

function placeholder(url: string): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = /normal/.test(url) ? "#8080ff" : /night|cloud|milky/.test(url) ? "#000" : "#888";
  ctx.fillRect(0, 0, 1, 1);
  return new Texture(canvas);
}

async function decode(url: string, signal: AbortSignal) {
  const blob = await download(url, signal);
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

// Keep shader uniform references stable. Dispose the old GL allocation before
// switching dimensions and ignore late completions after navigation/unmount.
export function stream(url: string) {
  const texture = placeholder(url);
  let controller: AbortController | undefined;
  let preview: HTMLImageElement | undefined;
  let level = 0;
  let requested = 0;
  let failed = false;
  async function set(width: number, retry = false) {
    if (requested === width && !(retry && failed)) return;
    requested = width;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    failed = false;
    if (width === level) {
      track(url, "cancel");
      return;
    }
    track(url, "start");
    try {
      const src = width === 4096 ? url : url.replace("/textures/", "/textures/" + width + "/");
      const image = width === 512 && preview ? preview : await decode(src, signal);
      if (signal.aborted) return;
      texture.dispose();
      if (width === 512) preview = image;
      texture.image = image;
      texture.needsUpdate = true;
      level = width;
      track(url, "done");
    } catch {
      if (signal.aborted) return;
      failed = true;
      track(url, "failed");
    }
  }
  return {
    texture, set, retry: () => failed ? set(requested, true) : undefined,
    dispose() {
      controller?.abort();
      requested = level = 0;
      preview = undefined;
      texture.dispose();
      track(url, "cancel");
    },
  };
}
