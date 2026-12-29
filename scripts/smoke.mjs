import { chromium } from "playwright";

const BASE = process.env.BASE_URL || "http://127.0.0.1:4173/";
const out = (name) => `.smoke/${name}.png`;

const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const consoleMsgs = [];
page.on("console", (m) => consoleMsgs.push(`[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => consoleMsgs.push(`[pageerror] ${e.message}`));

await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });

// Wait for the HUD to boot (headless software rendering is slow)
await page.locator('[aria-controls="settings-panel"]').waitFor({ timeout: 60000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: out("1-initial") });

// No popup should exist — the True-scale button carries a subtle pulse hint instead
const popupCount = await page.locator("#true-scale-tip").count();
console.log("popup elements on load (expect 0):", popupCount);

// Settings button must be clickable and not covered by anything
await page.locator('[aria-controls="settings-panel"]').click();
await page.waitForTimeout(600);
await page.screenshot({ path: out("2-settings-open") });
await page.locator('[aria-controls="settings-panel"]').click();
await page.waitForTimeout(400);

// 1) Click the 1:1 True scale switch button
await page.getByRole("button", { name: "1:1 True scale", exact: true }).first().click();
await page.waitForTimeout(1500);
await page.screenshot({ path: out("3-true-scale") });

// 2) Zoom in close in True scale
await page.mouse.move(800, 450);
for (let i = 0; i < 14; i++) {
  await page.mouse.wheel(0, -420);
  await page.waitForTimeout(90);
}
await page.waitForTimeout(1200);
await page.screenshot({ path: out("3b-true-scale-zoomed") });

// 3) Switch back to sightseeing, reload, confirm the app still boots cleanly
await page.getByRole("button", { name: "Sightseeing", exact: true }).click();
await page.waitForTimeout(800);
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(7000);
console.log("popup elements after reload (expect 0):", await page.locator("#true-scale-tip").count());
await page.screenshot({ path: out("4-reloaded") });

const errors = consoleMsgs.filter((m) => /\[pageerror\]|\[error\]/.test(m));
console.log("--- console errors (" + errors.length + "):");
for (const e of errors.slice(0, 12)) console.log(e.slice(0, 400));
console.log("--- total console messages:", consoleMsgs.length);

await browser.close();
