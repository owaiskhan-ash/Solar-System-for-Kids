/**
 * Headless smoke test: drives the real UI and captures screenshots.
 *   node scripts/smoke.mjs [baseUrl] [outDir]
 * Requires `npx playwright install chromium` once.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const outDir = resolve(process.argv[3] ?? "scripts/shots");
await mkdir(outDir, { recursive: true });

// Tiny static server for dist/ so we don't depend on vite preview
const dist = resolve("dist");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp" };
let baseUrl = process.argv[2];
let server;
if (!baseUrl) {
  server = createServer(async (req, res) => {
    try {
      const path = join(dist, decodeURIComponent((req.url ?? "/").split("?")[0]).replace(/^\/+/, "") || "index.html");
      const body = await readFile(path);
      res.writeHead(200, { "content-type": MIME[extname(path)] ?? "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end("not found");
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}/`;
}
console.log("serving", baseUrl);

const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--enable-webgl",
    "--disable-dev-shm-usage",
  ],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();

const errors = [];
const logs = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" || m.type() === "warning") logs.push(`[${m.type()}] ${t.slice(0, 400)}`);
});
page.on("pageerror", (e) => errors.push(`PAGEERROR ${e.message?.slice(0, 600)}`));
page.on("crash", () => errors.push("PAGE CRASHED"));

const shot = async (name) => {
  await page.screenshot({ path: join(outDir, `${name}.png`), timeout: 60000 });
  console.log("shot", name);
};
const step = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    console.log(`STEP FAILED ${name}: ${String(e).slice(0, 300)}`);
  }
};

await page.goto(baseUrl, { waitUntil: "load", timeout: 120000 });
await page.waitForSelector("canvas", { timeout: 60000 });
// Wait for the loading splash to clear and the intro fly-in to settle.
await page.waitForTimeout(14000);
await shot("01-orbit-earth");

// Open the view settings popover and pick Balanced (faster on SwiftShader).
await step("balanced", async () => {
  await page.getByRole("button", { name: "View settings" }).click();
  await page.waitForTimeout(400);
  await shot("02-settings");
  await page.getByRole("button", { name: "Balanced" }).click();
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
});

// Toggle ACES off, screenshot, then back on.
await step("aces", async () => {
  const sw = page.getByRole("switch", { name: "ACES Filmic tone mapping" });
  console.log("aces checked before:", await sw.getAttribute("aria-checked"));
  await sw.click();
  await page.waitForTimeout(1200);
  console.log("aces checked after:", await sw.getAttribute("aria-checked"));
  await shot("03-orbit-earth-aces-off");
  await sw.click();
  await page.waitForTimeout(800);
});

// Pick Mars via the world index rail (desktop), then enter surface POV.
await step("mars-pov", async () => {
  await page.locator('nav[aria-label="World index"]').getByRole("button", { name: "Mars", exact: true }).click();
  await page.waitForTimeout(3500);
  await shot("04-orbit-mars");
  await page.getByRole("button", { name: /Stand on Mars/i }).click();
  await page.waitForTimeout(5000);
  await shot("05-pov-mars");
  // drag to look around
  await page.mouse.move(760, 480);
  await page.mouse.down();
  await page.mouse.move(520, 430, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(1600);
  await shot("06-pov-mars-look");
});

// Switch POV world using the select in the POV HUD (Saturn = cloud tops).
await step("saturn-pov", async () => {
  await page.getByRole("combobox", { name: "Switch POV world" }).selectOption("saturn");
  await page.waitForTimeout(5000);
  await shot("07-pov-saturn");
});

// Back to orbit.
await step("back-orbit", async () => {
  await page.getByRole("button", { name: /Leave surface POV/i }).click();
  await page.waitForTimeout(3500);
  await shot("08-orbit-saturn");
});

// Mobile viewport check of the orrery HUD.
await step("mobile-orbit", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(2500);
  await shot("09-mobile-orbit");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1500);
});

// Probe gallery.
await step("probes", async () => {
  await page.getByRole("button", { name: /Probes/i }).first().click();
  await page.waitForTimeout(9000);
  await shot("10-probe-voyager");
  await page.getByRole("button", { name: /Cassini/i }).first().click();
  await page.waitForTimeout(7000);
  await shot("11-probe-cassini");
  await page.getByRole("button", { name: /Juno/i }).first().click();
  await page.waitForTimeout(7000);
  await shot("12-probe-juno");
  await page.getByRole("button", { name: /New Horizons/i }).first().click();
  await page.waitForTimeout(7000);
  await shot("13-probe-newhorizons");
});

// Hotspot selection on New Horizons.
await step("hotspot", async () => {
  await page.getByRole("button", { name: /Inspect part 4/i }).click();
  await page.waitForTimeout(1200);
  await shot("14-probe-hotspot");
});

console.log("ERRORS:", errors.length);
for (const e of errors.slice(0, 12)) console.log(e);
console.log("CONSOLE:", logs.length);
for (const l of logs.slice(0, 24)) console.log(l);

await browser.close();
server?.close();
