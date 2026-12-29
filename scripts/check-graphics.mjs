// Run against npm run dev. Load the real store without starting WebGL.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  for (const [width, touch, expected] of [[1440,false,"ultra"],[500,false,"ultra"],[390,true,"balanced"],[1024,true,"balanced"]]) {
    const page = await browser.newPage({viewport:{width,height:900}, hasTouch:touch, isMobile:touch});
    await page.route("**/index.html", route => route.fulfill({ contentType:"text/html", body:"<main></main>" }));
    await page.goto(new URL("/index.html", process.env.BASE_URL || "http://127.0.0.1:5173").href);
    const quality = () => page.evaluate(async () => (await import("/src/store.ts")).useStore.getState().quality);
    assert.equal(await quality(), expected);
    await page.evaluate(async () => (await import("/src/store.ts")).useStore.getState().setQuality("high"));
    assert.equal(await quality(), "high");
    await page.reload();
    assert.equal(await quality(), expected);
    console.log(width, expected, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
