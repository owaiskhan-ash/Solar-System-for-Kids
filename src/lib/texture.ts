import { Texture } from "three";
import {
  download,
  hasExternalAssets,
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
  let masterLoaded = false;
  let level = 0;
  let requested = 0;

  async function applyEmbedded(signal: AbortSignal): Promise<boolean> {
    if (!embeddedUri) return false;
    if (embeddedLoaded && preview) {
      texture.image = preview;
      texture.generateMipmaps = true;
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
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      return true;
    } catch {
      return false;
    }
  }

  async function set(width: number, retry = false) {
    // Once the uncompressed full-res 4K master from /textures/ is loaded, never re-download it.
    if (masterLoaded && !retry) {
      level = width;
      return;
    }
    if (requested === width && !retry) return;
    requested = width;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;

    if (width === level && !retry) {
      track(url, "cancel");
      return;
    }

    track(url, "start");

    // 1. Paint the embedded real NASA WebP immediately so planets are never blank/grey
    if (!embeddedLoaded && embeddedUri) {
      await applyEmbedded(signal);
      if (signal.aborted) return;
    }

    // 2. Check once whether external full-res /textures/ are hosted on this domain
    const externalAvailable = await hasExternalAssets();
    if (signal.aborted) return;
    if (!externalAvailable) {
      level = width;
      track(url, "done");
      return;
    }

    // 3. On a real domain, fetch the full-resolution 4K master `/textures/<file>.webp` directly
    //    (avoiding 55 wasted 404 requests to non-existent `/textures/512/` subdirectories).
    try {
      const image = await decodeUrl(url, signal);
      if (signal.aborted) return;
      texture.dispose();
      texture.image = image;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      masterLoaded = true;
      level = width;
      track(url, "done");
    } catch {
      if (signal.aborted) return;
      // Stay on embedded NASA WebP for this texture without disabling external assets globally
      if (!embeddedLoaded) {
        await applyEmbedded(signal);
      }
      level = width;
      track(url, "done");
    }
  }

  return {
    texture,
    set,
    retry: () => set(requested || 4096, true),
    dispose() {
      controller?.abort();
      requested = level = 0;
      preview = undefined;
      embeddedLoaded = false;
      masterLoaded = false;
      texture.dispose();
      track(url, "cancel");
    },
  };
}
