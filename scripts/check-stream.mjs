// Run with Node 22.18+ after npm run build.
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import sharp from "sharp";
import { stream } from "../src/lib/texture.ts";
import { useAssets } from "../src/lib/assets.ts";

const root = "dist/textures";
const originals = (await readdir(root)).filter(x => x.endsWith(".webp"));
assert(originals.length);
for (const name of originals) {
  for (const width of [512, 1024, 2048]) {
    const image = sharp(root + "/" + width + "/" + name);
    assert((await image.metadata()).width <= width);
    await image.resize(1, 1).raw().toBuffer();
  }
}

// Simulate decoded images and out-of-order downloads without a GPU.
globalThis.document = { createElement: () => ({ getContext: () => ({fillRect() {}}) }) };
globalThis.Image = class { async decode() {} };
const urls = [];
let fail = false, stalled = false, resume;
globalThis.fetch = async url => {
  urls.push(url);
  if (stalled) await new Promise(resolve => { resume = resolve; });
  return new Response("mock", { status: fail ? 503 : 200 });
};
const url = "/textures/earth_day.webp";
const map = stream(url);
await map.set(512);
const preview = map.texture.image;
assert.equal(urls[0], "/textures/512/earth_day.webp");
fail = true;
await map.set(2048);
assert.equal(urls.length, 3);
assert(useAssets.getState().failed.has(url));
assert.equal(map.texture.image, preview);
fail = false;
await map.retry();
assert(!useAssets.getState().failed.size);
assert.notEqual(map.texture.image, preview);
stalled = true;
const late = map.set(4096);
await map.set(512);
resume();
await late;
assert.equal(map.texture.image, preview);
assert.equal(urls.at(-1), url);
map.dispose();
assert.equal(useAssets.getState().pending.size, 0);
console.log("Verified", originals.length * 3, "texture variants, retries, downgrade and cancellation");
