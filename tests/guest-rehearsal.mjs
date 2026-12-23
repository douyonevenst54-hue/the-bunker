// Guest-only screenshots from a local Pi edition build. Never contact live services.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
const base = "http://127.0.0.1:3098";
const out = "readiness-shots";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  async function freshGuest() {
    const ctx = await browser.newContext({ recordVideo:{dir:"raw", size:{width:390,height:844}},viewport: {width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const unexpected = [];
    await ctx.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === base && !/^\/api\/(auth|pi|share)(\/|$)/.test(url.pathname)) return route.continue();
      // Offline SDK diagnostics and funnel beacons are discarded at the browser.
      // Every Pi route stays blocked. Any other attempted POST here fails the take.
      if (url.origin === base && route.request().method() === "POST" &&
          ["/api/pi/diag","/api/pi/gift-funnel"].includes(url.pathname)) {
        console.log("Discarding isolated telemetry",url.pathname);
        return route.abort();
      }
      if (url.origin === base && route.request().method() !== "GET") unexpected.push(url.pathname);
      return route.abort();
    });
    return { page, unexpected };
  }
  // All captures are rehearsal-only, using guests on the isolated loopback host.
  const wait = ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function take(id, fn) {
    const {page,unexpected}=await freshGuest();
    const video=page.video();
    const log=[];
    const start=Date.now();
    const errors=[];
    page.on("pageerror",e=>errors.push(e.name));
    const mark=async (label,ms,still)=>{
      log.push({label,ms:Date.now()-start});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label);
      if (still) await page.screenshot({path:out+"/"+still+".png",animations:"disabled"});
      await wait(ms);
    };
    try {
      await fn(page,mark);
      assert.deepEqual(errors,[]);
      assert.deepEqual(unexpected,[]);
      console.log("PASS guest recording", id, log);
    } finally {
      await page.context().close();
      await video.saveAs(out+"/"+id+".webm");
      await writeFile(out+"/"+id+".json",JSON.stringify(log));
    }
  }
  await take("bilingual",async (p,mark)=>{
    const btn=name=>p.getByRole("button",{name,exact:true});
    await p.goto(base);
    await p.locator(".hero-cta").waitFor();
    assert.equal(await p.locator("header a[href='/account']").count(),0);
    await mark("home",3400);
    await btn("KREYÒL").tap();
    await p.getByRole("link",{name:/Kòmanse Chanm 1/}).waitFor();
    await mark("language",2800);
    await p.locator(".hero-cta").tap();
    await btn("Kòmanse misyon an").waitFor();
    await mark("brief",2700);
    await btn("Kòmanse misyon an").tap();
    await p.locator(".bin").first().waitFor();
    await mark("options",3100);
    await p.locator(".bin").first().tap();
    await p.locator(".fb p").waitFor();
    const text=await p.locator(".fb p").innerText();
    await mark("response",3900);
    await btn("EN").tap();
    await btn("Next").waitFor();
    assert.notEqual(await p.locator(".fb p").innerText(),text);
    await mark("english",4300);
  });
  await take("tour",async(p,mark)=>{
    await p.goto(base+"/room/water/3d");
    const guide=p.getByRole("button",{name:/Guided entry/});
    await guide.waitFor({timeout:60000});
    await mark("entrance",2200);
    await guide.tap();
    const inspect=p.getByRole("button",{name:/Inspect the next supply/});
    await inspect.waitFor({timeout:60000});
    await p.waitForFunction(()=>document.querySelector("canvas")?.width>0);
    await mark("guided",3200);
    await inspect.tap();
    await p.locator(".b3-panel h2").waitFor({timeout:45000});
    assert.equal(await p.locator(".b3-panel .bin").count(),3);
    await mark("inspect",4500,"07-inspect.png");
  });
  await take("hurricane",async(p,mark)=>{
    await p.goto(base+"/survival");
    const btn=name=>p.getByRole("button",{name});
    await btn(/Pack my kit/).waitFor();
    await mark("briefing",3600,"08-hurricane.png");
    await btn(/Pack my kit/).tap();
    await p.locator(".sv-item").first().waitFor();
    await mark("pack",2000);
    const names=[/15 US gallons/,/3 days of canned/,/Manual can opener/,/Flashlights and extra/,/Battery or hand-crank/,/Grandma/,/Ready-to-feed infant/];
    for (const name of names) {
      await btn(name).tap();
      assert.equal(await btn(name).getAttribute("aria-pressed"),"true");
      await wait(800);
    }
    assert.equal(await p.locator(".sv-item.on").count(),7);
    await p.evaluate(()=>window.scrollTo(0,0));
    await wait(800);
    await mark("packed",2400,"09-kit.png");
    await btn(/Start the 72/).tap();
    const water=btn(/If authorities say staying is safe/);
    await water.waitFor();
    await wait(550);
    await mark("choice",4000,"10-choice.png");
    await water.tap();
    const fb=p.locator(".fb p");
    await fb.waitFor();
    assert.match(await fb.innerText(),/Evacuation orders take priority/);
    await fb.evaluate(el=>el.scrollIntoView({block:"center"}));
    await wait(650);
    await mark("reason",5300,"11-consequence.png");
    await btn(/6 hours pass/).tap();
    await p.locator(".opt:not([disabled])").first().waitFor();
    await wait(450);
    await mark("next",3000);
  });
} finally { await browser.close(); }
