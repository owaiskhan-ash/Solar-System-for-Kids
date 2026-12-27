import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
const outDir = resolve("scripts/shots2");
await mkdir(outDir, { recursive: true });
const dist = resolve("dist");
const MIME = { ".html": "text/html; charset=utf-8" };
const server = createServer(async (req, res) => {
  try {
    const p = join(dist, decodeURIComponent((req.url ?? "/").split("?")[0]).replace(/^\/+/, "") || "index.html");
    const body = await readFile(p);
    res.writeHead(200, { "content-type": MIME[extname(p)] ?? "application/octet-stream" });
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
const safe = async (n, fn) => { try { await fn(); } catch (e) { console.log("FAILED", n, String(e).slice(0, 220)); } };

await page.goto(base, { waitUntil: "load", timeout: 120000 });
await page.waitForSelector("canvas", { timeout: 60000 });
await page.waitForTimeout(13000);
await safe("balanced", async () => {
  await page.getByRole("button", { name: "View settings" }).click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Balanced" }).click();
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
});
await safe("overview", async () => {
  await page.locator('nav[aria-label="World index"]').getByRole("button", { name: "Overview", exact: true }).click();
  await page.waitForTimeout(6000);
  await shot("20-aces-on");
  await page.getByRole("switch", { name: "ACES Filmic tone mapping" }).click();
  await page.waitForTimeout(1800);
  await shot("21-aces-off");
  await page.getByRole("switch", { name: "ACES Filmic tone mapping" }).click();
  await page.waitForTimeout(1200);
});
for (const [id, name] of [["saturn","saturn"],["jupiter","jupiter"],["earth","earth"]]) {
  await safe("pov-" + name, async () => {
    if (name === "saturn") {
      await page.locator('nav[aria-label="World index"]').getByRole("button", { name: "Saturn", exact: true }).click();
      await page.waitForTimeout(2500);
      await page.getByRole("button", { name: /Drift over the cloud tops/i }).click();
    } else {
      await page.getByRole("combobox", { name: "Switch POV world" }).selectOption(id);
    }
    await page.waitForTimeout(5200);
    await shot("22-pov-" + name);
  });
}
await safe("probes", async () => {
  await page.getByRole("button", { name: /Leave surface POV/i }).click();
  await page.waitForTimeout(1800);
  await page.getByRole("button", { name: /Probes/i }).first().click();
  await page.waitForTimeout(6500);
  await page.getByRole("button", { name: /Cassini/i }).first().click();
  await page.waitForTimeout(5200);
  await shot("23-cassini");
  await page.getByRole("button", { name: /Juno/i }).first().click();
  await page.waitForTimeout(5200);
  await shot("24-juno");
  await page.getByRole("button", { name: /New Horizons/i }).first().click();
  await page.waitForTimeout(5200);
  await shot("25-newhorizons");
  await page.getByRole("button", { name: /Inspect part 4/i }).click();
  await page.waitForTimeout(1200);
  await shot("26-hotspot");
});
// mobile probes layout
await safe("mobile", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(2500);
  await shot("27-mobile-probes");
});
console.log("ERRORS", errors.length, errors.slice(0, 8));
await browser.close(); server.close();
