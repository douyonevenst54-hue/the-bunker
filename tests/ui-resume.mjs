// Real-browser test: leave Room 1 halfway, come back, continue where you stopped (2D).
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:3000";
let failures = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"}  [ui] ${m}`); if (!c) failures++; };

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.goto(BASE + "/room/water");
ok(await page.locator(".room-length").count() === 1, "room intro shows how long the room takes");
await page.getByRole("button", { name: "Start mission" }).click();
for (let i = 0; i < 3; i++) {
  await page.locator(".bin").first().click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
}
ok((await page.locator(".count").textContent())?.startsWith("4"), "played 3 supplies");
await page.goto(BASE + "/"); // leave
await page.goto(BASE + "/room/water");
const cont = page.getByRole("button", { name: /Continue where I left off/ });
await cont.waitFor({ timeout: 10000 });
ok((await page.content()).includes("3 of"), "intro says 3 choices are saved");
await cont.click();
ok((await page.locator(".count").textContent())?.startsWith("4"), "continues at supply 4");
await page.goto(BASE + "/room/water");
await page.getByRole("button", { name: "Start over" }).click();
ok((await page.locator(".count").textContent())?.startsWith("1"), "Start over begins again at supply 1");
await page.goto(BASE + "/room/water");
ok(await page.getByRole("button", { name: /Continue where I left off/ }).count() === 0, "after Start over, the old draft is gone");
await browser.close();
console.log(failures ? `\n${failures} UI FAILED` : "\nUI RESUME PASSED");
process.exit(failures ? 1 : 0);
