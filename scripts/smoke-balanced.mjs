/**
 * Smoke test: verify the app boots with the device graphics preset and that
 * all textures/models load over HTTP (public/) with zero console/page errors.
 *
 *   node scripts/smoke-balanced.mjs
 */
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:4179/";
const browser = await chromium.launch({
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

const errors = [];
const failed = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(String(err)));
page.on("requestfailed", (req) => failed.push(`${req.url()} :: ${req.failure()?.errorText}`));
page.on("response", (res) => {
  if (res.status() >= 400) failed.push(`${res.url()} :: HTTP ${res.status()}`);
});

await page.goto(BASE, { waitUntil: "networkidle", timeout: 120000 });

// Wait for the loader to finish (textures over HTTP take a moment)
await page.waitForTimeout(12000);

// 1. Canvas exists and WebGL is rendering
const canvas = await page.$("canvas");
if (!canvas) throw new Error("No <canvas> found — app did not boot");

// 2. Inspect available quality presets (check the HUD quality buttons)
const qualityState = await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  const q = btns.find((b) => ["balanced", "high", "ultra"].includes(b.textContent.trim().toLowerCase()));
  return q ? q.textContent.trim() : "not-found";
});
console.log("HUD quality button present:", qualityState);

// 3. Check the loader is gone (or mostly done)
const loaderVisible = await page.evaluate(() => {
  const el = [...document.querySelectorAll("div")].find((d) => d.textContent?.includes("Decoding 4K"));
  return el ? getComputedStyle(el).opacity : "gone";
});
console.log("Loader opacity (0 = done):", loaderVisible);

// 4. Screenshot the orrery
await page.screenshot({ path: "/tmp/smoke_orrery.png" });
console.log("Screenshot: /tmp/smoke_orrery.png");

// 5. Click through to Earth focus and screenshot
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  const earth = btns.find((b) => b.textContent.trim() === "Earth");
  earth?.click();
});
await page.waitForTimeout(6000);
await page.screenshot({ path: "/tmp/smoke_earth.png" });
console.log("Screenshot: /tmp/smoke_earth.png");

// 6. Mars focus
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  const mars = btns.find((b) => b.textContent.trim() === "Mars");
  mars?.click();
});
await page.waitForTimeout(6000);
await page.screenshot({ path: "/tmp/smoke_mars.png" });
console.log("Screenshot: /tmp/smoke_mars.png");

// 7. Report
console.log("\n=== RESULT ===");
console.log("Console/page errors:", errors.length);
errors.slice(0, 10).forEach((e) => console.log("  ERR:", e.slice(0, 200)));
console.log("Failed requests:", failed.length);
failed.slice(0, 10).forEach((f) => console.log("  FAIL:", f.slice(0, 200)));

await browser.close();
process.exit(errors.length || failed.length ? 1 : 0);
