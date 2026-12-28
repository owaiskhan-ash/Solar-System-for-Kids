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

// Let the 3D scene boot & textures decode
await page.waitForTimeout(9000);
await page.screenshot({ path: out("1-initial-tooltip") });

const tip = page.locator("#true-scale-tip");
const tipVisibleInitially = await tip.isVisible().catch(() => false);
console.log("tip visible on load:", tipVisibleInitially);

// 1) Press Escape — tooltip must stay
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
console.log("tip after Escape:", await tip.isVisible().catch(() => false));

// 2) Click on empty space (canvas) — tooltip must stay
await page.mouse.click(620, 640);
await page.waitForTimeout(400);
console.log("tip after canvas click:", await tip.isVisible().catch(() => false));

// 4) Click the 1:1 True scale switch button — tooltip must close
await page.getByRole("button", { name: "1:1 True scale", exact: true }).first().click();
await page.waitForTimeout(1500);
console.log("tip after True-scale click:", await tip.isVisible().catch(() => false));
await page.screenshot({ path: out("3-true-scale") });

// 4b) Zoom in close in True scale
await page.mouse.move(800, 450);
for (let i = 0; i < 14; i++) {
  await page.mouse.wheel(0, -420);
  await page.waitForTimeout(90);
}
await page.waitForTimeout(1200);
await page.screenshot({ path: out("3b-true-scale-zoomed") });

// 5) Switch back to sightseeing, reload, confirm tip returns (persisted session state is not stored)
await page.getByRole("button", { name: "Sightseeing", exact: true }).click();
await page.waitForTimeout(800);
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(7000);
console.log("tip visible after reload:", await page.locator("#true-scale-tip").isVisible().catch(() => false));
await page.screenshot({ path: out("4-reloaded") });

const errors = consoleMsgs.filter((m) => /\[pageerror\]|\[error\]/.test(m));
console.log("--- console errors (" + errors.length + "):");
for (const e of errors.slice(0, 12)) console.log(e.slice(0, 400));
console.log("--- total console messages:", consoleMsgs.length);

await page.locator('[aria-controls="settings-panel"]').click();
await page.getByRole("switch", {name:"Sandbox mode"}).click();
const button = name => page.getByRole("button", {name,exact:true});
await button("Pause").click();
await button("+ Add").click();
await button("Place in orbit").click();
await page.getByText(/5 bodies/).waitFor();
await button("Undo").click();
await page.getByText(/4 bodies/).waitFor();
await button("Settings").click();
await button("115%").click();
await page.getByRole("switch", {name:"Sandbox mode"}).click();
await page.locator('[aria-controls="settings-panel"]').waitFor();
await browser.close();
