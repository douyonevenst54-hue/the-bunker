// Real-browser test of the 3D bunker map + station directory (accessible alternative to the joystick).
// Runs against BASE (local server or the live site). Phone-sized screen, touch.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:3000";
let failures = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"}  [map] ${m}`); if (!c) failures++; };

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(`${BASE}/room/water/3d`);
await page.getByRole("button", { name: "Enter the bunker" }).waitFor({ timeout: 60000 });
await page.getByRole("button", { name: "Enter the bunker" }).click();

// every on-screen control is at least 44×44 px
const small = await page.$$eval(".b3 button, .b3 a", (els) => els.filter((e) => {
  const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44);
}).map((e) => `${e.className}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
ok(small.length === 0, `all 3D controls are at least 44×44 px${small.length ? " (too small: " + small.join(", ") + ")" : ""}`);

// open the map from the top bar
await page.getByRole("button", { name: "Bunker map" }).click();
const dlg = page.getByRole("dialog", { name: "Bunker map" });
await dlg.waitFor();
ok(await dlg.locator(".b3-where").innerText().then((t) => t.includes("You are here")), "map says where you are");
ok(await dlg.locator("svg.b3-plan").count() === 1, "map shows the bunker plan");
const items = dlg.locator(".b3-dir-item");
const n = await items.count();
ok(n >= 6, `directory lists every station (${n})`);
ok(await page.evaluate(() => document.activeElement?.classList.contains("b3-dir-item")), "keyboard focus moves into the directory");
const smallDir = await dlg.locator(".b3-dir-item").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
ok(smallDir === 0, "directory entries are at least 44 px tall");

const filter = dlg.locator(".b3-filter");
await filter.click();
const remaining = await items.count();
ok(remaining > 0 && remaining < n && await dlg.locator(".b3-dir-item:not(.todo)").count() === 0, "filter shows actionable stations only");
await filter.click();
ok(await items.count() === n, "show all restores the full directory");
await items.last().focus();
await page.keyboard.press("Tab");
ok(await dlg.locator(".b3-map-head button:focus").count() === 1, "Tab stays inside the map");
await page.keyboard.press("Shift+Tab");
ok(await items.last().evaluate(el => el === document.activeElement), "reverse Tab wraps to last station");

// Escape closes, M opens again (keyboard only)
await page.keyboard.press("Escape");
ok(await dlg.count() === 0, "Escape closes the map");
await page.locator("body").click({ position: { x: 5, y: 400 } }).catch(() => {});
await page.keyboard.press("m");
await dlg.waitFor({ timeout: 5000 }).catch(() => {});
ok(await dlg.count() === 1, "M opens the map");

// choose the first supply: you're walked through both doors and its panel opens
const supply = dlg.locator(".b3-dir-item").nth(2);
const name = (await supply.locator(".b3-dir-l").innerText()).trim();
await supply.click();
const panel = page.locator(".b3-panel h2", { hasText: name.replace(/^\S+\s/, "") });
await panel.first().waitFor({ timeout: 40000 }).catch(() => {});
ok(await panel.count() > 0, `directory walks to "${name}" through the doors and opens it`);

// the map can show the room now
await page.getByRole("button", { name: /Hide/ }).first().click().catch(() => {});
await page.getByRole("button", { name: "Bunker map" }).click();
ok((await dlg.locator(".b3-where").innerText()).includes("Water"), "map shows you're in the room");
ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.join(" | ") : ""}`);

await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
