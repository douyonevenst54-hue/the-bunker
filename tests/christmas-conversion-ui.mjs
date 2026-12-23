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
  await page.getByRole("button",{name:"Reload if no permission prompt appears"}).waitFor();
  const retry=page.getByRole("button",{name:/Retry Pi sign-in/}).last();
  await retry.waitFor({timeout:10000});
  await retry.click();
  await page.getByRole("button",{name:/Claim 0.1 Test/}).waitFor({timeout:30000});
  assert.equal(await page.evaluate(() => sessionStorage.getItem("test_auth_attempts")), "2", "signed-in render must not reopen Pi consent");
  assert.match(await page.locator("body").innerText(), /100 gifts remaining/);
  // Intercept only the browser request; the actual inactive-wallet API path is tested separately.
  let intercepted = 0;
  await page.route("**/api/pi/reward", async route => {
    intercepted++;
    assert.equal(route.request().method(), "POST");
    assert.deepEqual(route.request().postDataJSON(), {campaign:"christmas"});
    await route.fulfill({status:409, contentType:"application/json", body:JSON.stringify({error:"noWallet"})});
  });
  await page.getByRole("button",{name:/Claim 0.1 Test/}).click();
  await page.getByText("Your Testnet wallet is not activated",{exact:true}).waitFor();
  await page.getByText(/use the Testnet faucet/).waitFor();
  await page.getByText(/Do not send real Pi/).waitFor();
  assert.equal(await page.getByRole("button",{name:"Retry after wallet activation"}).count(),1);
  assert.equal(intercepted,1);
  console.log("PASS mobile sign-in and inactive-wallet recovery guidance (intercepted browser response; no transfer)");
  // Fresh context: slow SDK download, no consent resolution, then late result.
  const slow = await browser.newPage({ viewport: {width:390,height:844}, isMobile:true,hasTouch:true });
  await slow.route("https://sdk.minepi.com/**", route => route.fulfill({contentType:"application/javascript",body:""}));
  await slow.addInitScript(() => {
    window.setTimeout(() => {
      window.Pi = { init: () => {}, authenticate: () => new Promise(resolve => { window.finishConsent = resolve; }) };
    }, 2400);
  });
  let latePosts=0;
  await slow.route("**/api/auth/pi", route => {latePosts++; return route.abort();});
  await slow.goto(base);
  await slow.getByRole("button",{name:/Connect & claim my gift/}).click();
  await slow.getByText("Waiting for Pi consent",{exact:false}).waitFor({timeout:20000});
  await slow.getByRole("button",{name:/Reload & retry Pi sign-in/}).last().waitFor({timeout:45000});
  await slow.getByText("Pi did not respond.",{exact:false}).waitFor();
  await slow.evaluate(() => window.finishConsent({accessToken:"pi-good-too-late",user:{uid:"too-late",username:"too-late"}}));
  await slow.waitForTimeout(300);
  assert.equal(latePosts,0,"a stale SDK response after timeout must not establish a session");
  await slow.close();
  console.log("PASS delayed SDK and bounded consent; late response discarded without a payment");
} finally { await browser.close(); }
