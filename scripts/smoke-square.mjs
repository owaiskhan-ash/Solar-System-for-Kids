/**
 * Visual verification that HUD cards, pills, buttons and chips are square-cornered,
 * while genuine circle elements (colour dots, loader rings) stay round.
 */
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:4179/";
const browser = await chromium.launch({
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(BASE, { waitUntil: "networkidle", timeout: 120000 });
await page.waitForTimeout(20000);

// Audit computed border-radius of visible UI chrome vs genuine dots
const audit = await page.evaluate(() => {
  const all = [...document.querySelectorAll("button, input, aside, nav, header, section, div, span")];
  const roundedChrome = [];
  const dots = [];
  for (const el of all) {
    const cs = getComputedStyle(el);
    const r = parseFloat(cs.borderTopLeftRadius) || 0;
    if (r <= 0) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const isTinyDot = rect.width <= 14 && rect.height <= 14;
    const isLoaderOrLens = el.closest("[class*='animate-[spin']") || el.className?.toString().includes("animate-[spin") || rect.width >= 400;
    const entry = { tag: el.tagName, w: Math.round(rect.width), h: Math.round(rect.height), r, cls: (el.className?.toString() || "").slice(0, 90), text: (el.textContent || "").trim().slice(0, 30) };
    if (isTinyDot || isLoaderOrLens) dots.push(entry);
    else roundedChrome.push(entry);
  }
  return { roundedChrome, dotsCount: dots.length };
});

console.log("=== Non-dot elements that STILL have rounded corners (should be ~0) ===");
console.log("count:", audit.roundedChrome.length);
audit.roundedChrome.slice(0, 25).forEach((e) => console.log(`  ${e.tag} ${e.w}x${e.h} r=${e.r} "${e.text}" :: ${e.cls}`));
console.log("genuine dots/rings kept round:", audit.dotsCount);

await page.screenshot({ path: "/tmp/sq_orrery.png" });

// Open Earth to show the Lab + info card
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Earth")?.click());
await page.waitForTimeout(7000);
await page.screenshot({ path: "/tmp/sq_earth.png" });

// Open Settings to show the top-right stack
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim().toLowerCase().includes("settings"))?.click());
await page.waitForTimeout(1000);
await page.screenshot({ path: "/tmp/sq_settings.png" });

console.log("errors:", errors.length);
errors.slice(0, 5).forEach((e) => console.log("  ERR:", e.slice(0, 160)));
await browser.close();
process.exit(errors.length ? 1 : 0);
