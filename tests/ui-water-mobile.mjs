// Real touch-input emulation, isolated local app/database only.
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
const BASE = process.env.BASE || "http://localhost:3000";
const { ROOMS } = await import("../.test-build/rooms.mjs");
const room = ROOMS.find(r => r.id === "water");
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const check = (c, label) => { assert.ok(c, label); console.log("PASS [water-mobile]", label); };
try {
  for (const device of ["iPhone 13", "Pixel 7"]) {
    const context = await browser.newContext({ ...devices[device], defaultBrowserType: "chromium" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto(BASE + "/");
    const quick = page.getByRole("link", { name: /Start Room 1/ });
    const explore = page.getByRole("link", { name: /Explore in 3D/ });
    check(await quick.getAttribute("href") === "/room/water" && await explore.getAttribute("href") === "/room/water/3d", device + ": quick play is primary, 3D remains optional");
    check((await quick.boundingBox())?.height >= 44 && (await explore.boundingBox())?.height >= 44, device + ": both entry buttons are touch-sized");
    await quick.tap();
    await page.waitForURL("**/room/water");
    await page.getByRole("button",{name:"Start mission"}).waitFor({timeout:30000});
    check(true, device + ": quick play opens Room 1 without WebGL navigation");
    await page.goto(BASE + "/room/water/3d");
    await page.getByRole("button", { name: /Guided entry/ }).tap({ timeout: 60000 });
    const inspect = page.getByRole("button", { name: /Inspect the next supply/ });
    await inspect.waitFor({ timeout: 60000 });
    check(true, device + ": guided entry reaches supplies without manual navigation");
    await inspect.tap();
    const bins = page.locator(".b3-panel .bin");
    await bins.first().waitFor({ timeout: 30000 });
    await bins.first().scrollIntoViewIfNeeded();
    check(await bins.evaluateAll(bs => bs.every(b => {
      const r = b.getBoundingClientRect();
      return r.height >= 44 && b.contains(document.elementFromPoint(r.x + r.width/2, r.y+r.height/2));
    })), device + ": answer controls are touch-sized and unobstructed");
    const name = (await page.locator(".b3-panel h2").innerText()).trim();
    const item = room.items.find(it => name.endsWith(it.en[0]));
    assert.ok(item);
    await bins.nth({u:0,s:1,a:2}[item.b]).tap();
    check(await page.evaluate(() => !!localStorage.getItem("bunker-draft:water")), device + ": first answer persisted");
    await page.reload();
    await page.getByRole("button", { name: /Guided entry/ }).tap({ timeout: 60000 });
    await inspect.waitFor({ timeout: 60000 });
    check((await page.locator(".b3-hint").innerText()).includes("1/" + room.items.length), device + ": first answer resumes");
    for (let n=1; n<room.items.length; n++) {
      await inspect.tap();
      const name = (await page.locator(".b3-panel h2").innerText({ timeout: 30000 })).trim();
      const item = room.items.find(it => name.endsWith(it.en[0]));
      assert.ok(item);
      await bins.nth({u:0,s:1,a:2}[item.b]).tap();
      await page.getByRole("button", {name:"Next", exact:true}).tap();
    }
    for (const stage of room.stages) {
      if (stage.kind === "place") {
        for (const item of stage.items) {
          await page.locator(".tray-item", {hasText:item.name.en}).tap();
          await page.locator(".b3-zone", {hasText:stage.zones.find(z=>item.ok.includes(z.id)).label.en}).tap();
        }
        await page.getByRole("button",{name:"Next",exact:true}).tap();
      } else {
        const terminal = page.getByRole("button",{name:/Open the terminal/});
        if (await terminal.count()) await terminal.tap();
        for (const q of stage.qs) {
          await page.locator(".b3-panel .opt",{hasText:q.en.o[q.a]}).first().tap({timeout:30000});
          // Force a failed save only on the final question in the Pixel run.
          if (device === "Pixel 7" && stage === room.stages.at(-1) && q === stage.qs.at(-1)) {
            await page.route("**/api/rooms/water/complete", r=>r.abort());
          }
          await page.getByRole("button",{name:"Next",exact:true}).tap();
        }
      }
    }
    if (device === "Pixel 7") {
      await page.getByText(/not saved/i).first().waitFor({timeout:15000});
      check(await page.evaluate(()=>!!localStorage.getItem("bunker-draft:water")),device+": failed save retains completed answers");
      await page.reload();
      await page.locator(".b3-results").waitFor({timeout:60000});
      check(await page.evaluate(()=>!!localStorage.getItem("bunker-draft:water")),device+": completed draft survives reload");
      await page.unroute("**/api/rooms/water/complete");
      await page.getByRole("button", {name:"Retry saving progress"}).tap();
      await page.getByText("Progress saved",{exact:false}).first().waitFor({timeout:15000});
      check(await page.evaluate(()=>!localStorage.getItem("bunker-draft:water")), device+": retry saves without replaying gameplay");
      check(await page.getByRole("link",{name:/Next room/}).count()===1,device+": next room is available after successful save");
    } else {
      await page.getByText("Progress saved",{exact:false}).first().waitFor({timeout:15000});
      check(await page.evaluate(()=>!localStorage.getItem("bunker-draft:water")),device+": acknowledged save clears draft");
      check((await page.content()).includes("100<small>/100</small>"),device+": complete Room 1 scores 100");
    }
    // After a server-confirmed save, the home continuation must precede the detailed score list.
    for (const lang of ["en", "ht"]) {
      await context.addCookies([{ name: "bunkerLang", value: lang, url: BASE }]);
      await page.goto(BASE + "/");
      const next = page.locator(".ready-next a");
      await next.waitFor({ timeout: 30000 });
      check(await next.getAttribute("href") === "/room/medical", device + " " + lang + ": next unlocked room recommended");
      check((await next.boundingBox())?.height >= 44, device + " " + lang + ": continuation touch target");
      check(await page.locator(".ready").evaluate(card => {
        const action = card.querySelector(".ready-next");
        const detail = card.querySelector(".ready-areas");
        return !!(action && detail && (action.compareDocumentPosition(detail) & Node.DOCUMENT_POSITION_FOLLOWING));
      }), device + " " + lang + ": continuation precedes breakdown in DOM order");
      const label = await next.innerText();
      check(label.includes(lang === "ht" ? "Kòmanse chanm sa a" : "Start this room"), device + " " + lang + ": localized continuation");
      check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), device + " " + lang + ": no horizontal page overflow");
    }
    await page.locator(".ready-next a").tap();
    await page.waitForURL("**/room/medical");
    check(true, device + ": continuation opens accessible Room 2");
    check(!errors.length, device + ": no uncaught page errors (" + errors.join("; ") + ")");
    await context.close();
  }
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
      return /webgl/i.test(kind) ? null : original.call(this, kind, ...args);
    };
  });
  const page = await context.newPage();
  await page.goto(BASE+"/room/water/3d");
  await page.getByRole("link",{name:"Lite mode"}).click();
  await page.waitForURL("**/room/water");
  check(true,"WebGL unsupported: Lite mode remains reachable");
  await context.close();
} finally { await browser.close(); }
