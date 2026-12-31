import { Texture } from "three";
import {
  areExternalAssetsUnavailable,
  download,
  markExternalAssetsUnavailable,
  track,
} from "./assets.ts";
import { EMBEDDED_TEXTURES } from "./embeddedTextures.ts";

function getFilename(url: string): string {
  return url.split("/").pop()?.split("?")[0] ?? "";
}

function placeholder(url: string): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = /normal/.test(url) ? "#8080ff" : /night|cloud|milky/.test(url) ? "#000" : "#888";
  ctx.fillRect(0, 0, 1, 1);
  const tex = new Texture(canvas);
  tex.needsUpdate = true;
  return tex;
}

async function decodeDataUri(dataUri: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = dataUri;
  await image.decode();
  return image;
}

async function decodeUrl(url: string, signal: AbortSignal): Promise<HTMLImageElement> {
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
  const fileName = getFilename(url);
  const embeddedUri = EMBEDDED_TEXTURES[fileName];

  let controller: AbortController | undefined;
  let preview: HTMLImageElement | undefined;
  let embeddedLoaded = false;
  let level = 0;
  let requested = 0;

  async function applyEmbedded(signal: AbortSignal): Promise<boolean> {
    if (!embeddedUri) return false;
    if (embeddedLoaded && preview) {
      texture.image = preview;
      texture.needsUpdate = true;
      return true;
    }
    try {
      const img = await decodeDataUri(embeddedUri);
      if (signal.aborted) return false;
      texture.dispose();
      preview = img;
      embeddedLoaded = true;
      texture.image = img;
      texture.needsUpdate = true;
      return true;
    } catch {
      return false;
    }
  }

  async function set(width: number, retry = false) {
    if (requested === width && !retry) return;
    requested = width;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;

    if (width === level) {
      track(url, "cancel");
      return;
    }

    track(url, "start");

    // 1. Always paint the embedded real NASA WebP immediately so planets are never blank/grey
    if (!embeddedLoaded && embeddedUri) {
      await applyEmbedded(signal);
      if (signal.aborted) return;
    }

    // 2. If running standalone/offline (Canvas or file://), embedded real NASA WebP is final
    if (areExternalAssetsUnavailable()) {
      level = width;
      track(url, "done");
      return;
    }

    // 3. When hosted on a server, upgrade to higher-res /textures/ WebP if available
    try {
      const src = width === 4096 ? url : url.replace("/textures/", "/textures/" + width + "/");
      let image: HTMLImageElement;
      try {
        image = await decodeUrl(src, signal);
      } catch (err) {
        if (signal.aborted) return;
        if (src !== url) {
          image = await decodeUrl(url, signal);
        } else {
          throw err;
        }
      }
      if (signal.aborted) return;
      texture.dispose();
      if (width === 512) preview = image;
      texture.image = image;
      texture.needsUpdate = true;
      level = width;
      track(url, "done");
    } catch {
      if (signal.aborted) return;
      // External /textures/ not hosted alongside this HTML — stay on crisp embedded NASA WebP
      if (!embeddedLoaded) {
        await applyEmbedded(signal);
      }
      markExternalAssetsUnavailable();
      level = width;
      track(url, "done");
    }
  }

  return {
    texture,
    set,
    retry: () => set(requested || 512, true),
    dispose() {
      controller?.abort();
      requested = level = 0;
      preview = undefined;
      embeddedLoaded = false;
      texture.dispose();
      track(url, "cancel");
    },
  };
}
