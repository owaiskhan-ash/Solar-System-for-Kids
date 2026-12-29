// Run against npm run dev. Isolate layout from the GPU for deterministic touch tests.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: {width: 390,height: 844} });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  for (const file of ["Scene","ui/Loader"]) {
    await page.route("**/src/components/" + file + ".tsx*", route => route.fulfill({
      contentType: "application/javascript",
      body: "export function " + file.split("/").pop() + "(){return null}"
    }));
  }
  await page.goto(process.env.BASE_URL || "http://127.0.0.1:5173");
  const dock = page.locator(".mobile-dock");
  const tap = name => dock.getByRole("button",{ name, exact:true }).tap();
  await tap("Explore");
  await page.getByRole("button",{ name:"Info about Earth" }).tap();
  await page.locator(".mobile-hud aside").waitFor();
  for (const [width, height] of [[320,568],[390,844],[844,390],[768,1024]]) {
    await page.setViewportSize({width,height});
    for (const [name,selector] of Object.entries({Time:".time-controls",Lab:".lab-controls",Settings:"#settings-panel",Explore:"nav",Info:"aside"})) {
      await tap(name);
      const panel = page.locator(".mobile-hud " + selector);
      await panel.waitFor();
      const box = await panel.boundingBox();
      const bottom = await dock.boundingBox();
      assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= bottom.y, name + " overlap");
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), name + " overflow at " + width);
    }
    console.log("Passed", width, height);
  }
  await page.getByRole("button",{name:/Stand on Earth/i}).tap();
  await page.getByLabel("Switch POV world").selectOption("mars");
  await page.getByRole("button",{name:"Back to orbit",exact:true}).tap();
  await page.setViewportSize({width:1440,height:900});
  await dock.waitFor({state:"detached"});
  await page.locator("nav").waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
