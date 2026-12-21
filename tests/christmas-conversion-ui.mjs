// Local fake Pi SDK only; never connects to a real Pi wallet.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.env.CHRISTMAS_TEST_BASE || "http://127.0.0.1:3099";
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(process.env.BUNKER_ISOLATED_PREVIEW_DB, "1");
assert.equal(process.env.PI_A2U_FAKE_CHAIN, "1");
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.route("https://sdk.minepi.com/**", route => route.fulfill({ contentType: "application/javascript", body: "" }));
  await page.addInitScript(() => {
    window.Pi = { init: () => {}, authenticate: async (scopes) => {
      if (!scopes.includes("wallet_address")) throw new Error("wallet scope missing");
      const count = Number(sessionStorage.getItem("test_auth_attempts") || "0") + 1;
      sessionStorage.setItem("test_auth_attempts", String(count));
      if (count === 1) { await new Promise(resolve => setTimeout(resolve, 6700)); throw new Error("simulated declined permission"); }
      return { accessToken: "pi-good-conversionui", user: { uid: "conversionui", username: "pioneer_conversionui" } };
    }};
  });
  await page.goto(base);
  const connect = page.getByRole("button", {name: /Connect & claim my gift/});
  await connect.waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem("test_auth_attempts")), null, "no auto consent");
  await connect.click();
  await page.getByText("Waiting for Pi consent", {exact:false}).waitFor({timeout:12000});
  assert.equal(await page.getByRole("button",{name:/Connecting/}).first().isDisabled(),true);
  const retry=page.getByRole("button",{name:/Retry Pi sign-in/}).last();
  await retry.waitFor({timeout:10000});
  await retry.click();
  await page.getByRole("button",{name:/Claim 0.1 Test/}).waitFor({timeout:30000});
  assert.equal(await page.evaluate(() => sessionStorage.getItem("test_auth_attempts")), "2", "signed-in render must not reopen Pi consent");
  assert.match(await page.locator("body").innerText(), /100 gifts remaining/);
  console.log("PASS mobile explicit sign-in, waiting state, safe retry, verified session, claim button (no transfer)");
} finally { await browser.close(); }
