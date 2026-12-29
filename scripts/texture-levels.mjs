import sharp from "sharp";
import { readdir, mkdir, stat, copyFile } from "node:fs/promises";

// Serve real small downloads, not client-side resizes of the 4K originals.
const root = "public/textures";
for (const width of [512, 1024, 2048]) {
  const dir = root + "/" + width;
  await mkdir(dir, { recursive: true });
  const files = (await readdir(root)).filter(f => f.endsWith(".webp"));
  async function worker() {
    while (files.length) {
      const name = files.pop();
      const src = root + "/" + name;
      const dst = dir + "/" + name;
      const cached = await stat(dst).catch(() => null);
      if (cached && cached.mtimeMs >= (await stat(src)).mtimeMs) continue;
      const image = sharp(src);
      const meta = await image.metadata();
      if (meta.width <= width) {
        await copyFile(src, dst);
      } else {
        await image.resize({ width }).webp({ quality: 89, effort: 2 }).toFile(dst);
      }
    }
  }
  await Promise.all([worker(), worker()]);
}
