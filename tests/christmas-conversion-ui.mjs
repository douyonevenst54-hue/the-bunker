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
  assert.equal(await page.getByRole("button",{name:/in two steps/}).count(),0,"no alternate request on decline");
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
  // Reproduce an immediate Pi rejection on the same tap, followed by two explicit gestures.
  const split = await browser.newPage({ viewport: {width:390,height:844}, isMobile:true,hasTouch:true });
  await split.route("https://sdk.minepi.com/**", route => route.fulfill({contentType:"application/javascript", body:""}));
  await split.addInitScript(() => {
    window.scopesSeen = [];
    window.initCount = 0;
    window.Pi = {
      init: () => { window.initCount++; return new Promise(resolve => { window.sdkReady = resolve; }); },
      authenticate: (scopes, onIncomplete) => {
        window.scopesSeen.push(scopes);
        const n = window.scopesSeen.length;
        onIncomplete({identifier:"simulated-payment",user_uid:n === 9 ? "other" : "step_one",direction:"user_to_app"});
        if (n === 1) throw Error("Authentication failed secret-never-log");
        if (n === 2 || n === 5) return Promise.resolve({ accessToken:"intermediate-never-send", user:{uid:"step_one"} });
        if (n === 3) return Promise.resolve({ accessToken:"different-account",user:{uid:"other"} });
        if (n === 8 || n === 9) return Promise.resolve({ accessToken:n===8?"intermediate-never-send":"pi-good-splittest",user:{uid:"splittest"} });
        if (n === 4 || n === 7) return Promise.reject({ message:"Missing scope secret-never-log" });
        return Promise.resolve({ accessToken:"pi-good-step_one",user:{uid:"step_one"} });
      }
    };
  });
  const requests = [], stages = [];
  await split.route("**/api/pi/diag", route => {
    const data = route.request().postDataJSON();
    stages.push(data);
    return route.fulfill({ status:204 });
  });
  await split.route(/\/api\/(auth\/pi|pi\/(payments|reward))$/, route => {
    requests.push([new URL(route.request().url()).pathname, route.request().postDataJSON()]);
    if (requests.at(-1)[0] === "/api/auth/pi" && requests.at(-1)[1].accessToken === "pi-good-splittest") return route.continue();
    return route.fulfill({status:401, contentType:"application/json",body:"{}"});
  });
  await split.goto(base);
  await split.waitForFunction(() => typeof window.sdkReady === "function");
  const full = split.getByRole("button",{name:/Connect & claim my gift/});
  assert.equal(await full.isDisabled(),true);
  await split.evaluate(() => window.sdkReady());
  await split.getByText("Getting Pi ready…").waitFor({state:"hidden"});
  assert.equal(await split.evaluate(() => window.initCount),1);
  assert.equal(await full.evaluate(button => {
    button.click();
    return window.scopesSeen.length;
  }),1,"no asynchronous hop before Pi.authenticate");
  const two = split.getByRole("button",{name:"Try Pi sign-in in two steps"});
  await two.click();
  const wallet = split.getByRole("button",{name:/Allow Testnet wallet access/}).last();
  await wallet.waitFor();
  assert.equal(await split.evaluate(() => window.scopesSeen.length),2);
  assert.deepEqual(requests,[]);
  await wallet.click();
  await split.getByText(/The Pi account changed/).waitFor();
  assert.deepEqual(requests,[]);
  await split.getByRole("button",{name:/Retry Pi sign-in/}).last().click();
  await two.click();
  await wallet.click();
  await split.getByText(/verify Pi sign-in/).waitFor();
  const basic = ["username","payments"];
  const complete = [...basic, "wallet_address"];
  assert.deepEqual(await split.evaluate(() => window.scopesSeen),[complete,basic,complete,complete,basic,complete]);
  assert.deepEqual(requests,[["/api/auth/pi",{accessToken:"pi-good-step_one"}]]);
  assert.ok(stages.some(d => d.stage === "gift_full_invoke_unknown"));
  assert.ok(stages.some(d => d.stage === "gift_full_consent_scope"));
  assert.ok(stages.every(d => Object.keys(d).length===1 && /^gift_[a-z0-9_]+$/.test(d.stage)));
  assert.doesNotMatch(JSON.stringify(stages)+await split.locator("body").innerText(),/secret-never-log|intermediate-never-send|pi-good-step_one/);
  await split.getByRole("button",{name:/Retry Pi sign-in/}).last().click();
  await two.click();
  await wallet.click();
  await split.getByRole("button",{name:/Claim 0.1 Test/}).waitFor({timeout:30000});
  assert.deepEqual(requests,[["/api/auth/pi",{accessToken:"pi-good-step_one"}],["/api/auth/pi",{accessToken:"pi-good-splittest"}]],"only final tokens, no mismatched recovery and no claim");
  await split.close();
  console.log("PASS immediate rejection, tap timing, two-step wallet consent, identity mismatch, rejected token and diagnostic privacy");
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
