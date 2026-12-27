import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
const outDir = resolve("scripts/shots4");
await mkdir(outDir, { recursive: true });
const dist = resolve("dist");
const server = createServer(async (req, res) => {
  try {
    const p = join(dist, decodeURIComponent((req.url ?? "/").split("?")[0]).replace(/^\/+/, "") || "index.html");
    const body = await readFile(p);
    res.writeHead(200, { "content-type": extname(p) === ".html" ? "text/html; charset=utf-8" : "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("nf"); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--disable-dev-shm-usage"] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 300)));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 300)); });
const shot = async (n) => { await page.screenshot({ path: join(outDir, n + ".png"), timeout: 60000 }); console.log("shot", n); };
const safe = async (n, fn) => { try { await fn(); } catch (e) { console.log("FAILED", n, String(e).slice(0, 240)); } };

await page.goto(base, { waitUntil: "load", timeout: 120000 });
await page.waitForSelector("canvas", { timeout: 60000 });
await page.waitForTimeout(13000);
await safe("balanced", async () => {
  await page.locator('div.absolute.right-6.top-6').getByRole("button", { name: "Balanced" }).click();
  await page.waitForTimeout(600);
});
await safe("overview", async () => {
  await page.locator('nav').getByRole("button", { name: /Overview/ }).click();
  await page.waitForTimeout(9000);
  await shot("40-overview");
});
await safe("mars-info-icon", async () => {
  await page.locator('nav span[aria-label="Open details for Mars"]').click();
  await page.waitForTimeout(4500);
  await shot("41-mars-panel");
  await page.getByRole("button", { name: /Stand on Mars/i }).click();
  await page.waitForTimeout(8000);
  await shot("42-pov-mars");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(9000);
});
await safe("cassini", async () => {
  await page.locator('nav').getByRole("button", { name: /Cassini/ }).first().click();
  await page.waitForTimeout(8000);
  await shot("43-cassini");
});
await safe("juno", async () => {
  await page.locator('nav').getByRole("button", { name: /Juno/ }).first().click();
  await page.waitForTimeout(8000);
  await shot("44-juno");
});
await safe("aces", async () => {
  await page.locator('nav').getByRole("button", { name: /Overview/ }).click();
  await page.waitForTimeout(7000);
  await page.getByRole("button", { name: "ACES" }).click();
  await page.waitForTimeout(3000);
  await shot("45-aces-off");
  await page.getByRole("button", { name: "ACES" }).click();
  await page.waitForTimeout(1500);
});
await safe("mobile", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(2500);
  await shot("46-mobile");
});
console.log("ERRORS", errors.length, errors.slice(0, 8));
await browser.close(); server.close();
