// Guest-only screenshots from a local Pi edition build. Never contact live services.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
const base = "http://127.0.0.1:3098";
const out = "readiness-shots";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  async function freshGuest() {
    const ctx = await browser.newContext({ viewport: {width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const unexpected = [];
    await ctx.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === base && !/^\/api\/(auth|pi|share)(\/|$)/.test(url.pathname)) return route.continue();
      if (url.origin === base && route.request().method() !== "GET") unexpected.push(url.pathname);
      return route.abort();
    });
    return { page, unexpected };
  }
  const first = await freshGuest();
  let { page } = first;
  const button = name => page.getByRole("button", {name, exact:true});
  async function shot(id) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].filter(i => i.loading !== "lazy").map(i=>i.decode().catch(()=>{})));
    });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), id + " overflows");
    await page.screenshot({path:out+"/"+id+".png",animations:"disabled"});
    console.log("PASS guest, mobile width and capture",id);
  }
  await page.goto(base);
  await page.locator(".hero-cta").waitFor();
  assert.equal(await page.locator("header a[href='/account']").count(), 0);
  await shot("01-home-en");
  await button("KREYÒL").tap();
  await page.getByRole("link",{name:/Kòmanse Chanm 1/}).waitFor();
  await shot("02-home-ht");
  await page.locator(".hero-cta").tap();
  await button("Kòmanse misyon an").tap();
  await page.locator(".bin").first().tap();
  await page.locator(".fb p").waitFor();
  const message = await page.locator(".fb p").innerText();
  assert.ok(message.length > 10);
  await shot("03-water-ht");
  await button("EN").tap();
  await button("Next").waitFor();
  assert.notEqual(await page.locator(".fb p").innerText(), message);
  await shot("04-water-en");
  await button("Next").tap();
  for(let i = 1; i < 12; i++) {
    await page.locator(".bin").first().tap();
    await button("Next").tap();
  }
  await page.locator(".place-plan").waitFor();
  await shot("05-placement");
  await page.goto(base + "/room/water/3d");
  await page.getByRole("button",{name:/Guided entry/}).tap({timeout:60000});
  // A completed sort in Quick Play must resume at placement in 3D.
  await page.locator(".b3-zone").first().waitFor({timeout:60000});
  assert.equal(await page.locator(".tray-item").count(),4);
  console.log("PASS guest Quick Play to 3D keeps the placement step");
  assert.deepEqual(first.unexpected, []);
  await page.context().close();

  // Record the guided tour from a new guest profile without erasing a player's draft.
  const second = await freshGuest();
  page = second.page;
  await page.goto(base + "/room/water/3d");
  await page.getByRole("button",{name:/Guided entry/}).tap({timeout:60000});
  await page.getByRole("button",{name:/Inspect the next supply/}).waitFor({timeout:60000});
  await page.waitForFunction(() => document.querySelector("canvas")?.width > 0);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
  await shot("06-guided-3d");
  assert.deepEqual(second.unexpected, []);
} finally { await browser.close(); }
