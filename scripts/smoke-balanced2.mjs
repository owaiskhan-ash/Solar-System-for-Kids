/**
 * Deeper smoke test: verify the 3D scene actually renders (non-black pixels)
 * and that the device graphics preset appears in the Settings panel.
 */
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:4179/";
const browser = await chromium.launch({
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });

const errors = [];
const failed = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(String(err)));
page.on("requestfailed", (req) => failed.push(`${req.url()} :: ${req.failure()?.errorText}`));

await page.goto(BASE, { waitUntil: "networkidle", timeout: 120000 });
console.log("page loaded, waiting for first frames (SwiftShader is slow)...");
await page.waitForTimeout(30000);

// Sample canvas pixels via screenshot buffer analysis
const shot = await page.screenshot({ path: "/tmp/smoke2_orrery.png" });
console.log("screenshot bytes:", shot.length);

// Count non-black pixels in the screenshot using raw PNG decode via page canvas
const stats = await page.evaluate(async () => {
  const canvas = document.querySelector("canvas");
  if (!canvas) return { ok: false, reason: "no canvas" };
  // Draw the WebGL canvas into a 2D canvas and sample
  const c2 = document.createElement("canvas");
  c2.width = 200;
  c2.height = 112;
  const ctx = c2.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, 200, 112);
  const data = ctx.getImageData(0, 0, 200, 112).data;
  let nonBlack = 0;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const l = data[i] + data[i + 1] + data[i + 2];
    sum += l;
    if (l > 24) nonBlack++;
  }
  return { ok: true, nonBlack, total: data.length / 4, avg: sum / (data.length / 4) };
});
console.log("canvas pixel stats:", JSON.stringify(stats));

// Open Settings -> Graphics and check which quality is active
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  const settings = btns.find((b) => b.textContent.trim().toLowerCase().includes("settings"));
  settings?.click();
});
await page.waitForTimeout(800);
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  const graphics = btns.find((b) => b.textContent.trim() === "Graphics");
  graphics?.click();
});
await page.waitForTimeout(800);
const activeQuality = await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  const qs = btns.filter((b) => ["balanced", "high", "ultra"].includes(b.textContent.trim().toLowerCase()));
  const active = qs.find((b) => b.getAttribute("aria-pressed") === "true" || b.className.includes("bg-white/15"));
  return { found: qs.map((b) => b.textContent.trim()), active: active?.textContent.trim() ?? "none" };
});
console.log("quality buttons:", JSON.stringify(activeQuality));
await page.screenshot({ path: "/tmp/smoke2_settings.png" });

console.log("\n=== RESULT ===");
console.log("errors:", errors.length, "| failed requests:", failed.length);
errors.slice(0, 5).forEach((e) => console.log("  ERR:", e.slice(0, 160)));
failed.slice(0, 5).forEach((f) => console.log("  FAIL:", f.slice(0, 160)));

await browser.close();
process.exit(errors.length || failed.length ? 1 : 0);
