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
  const simple = ["username","payments"];
  const wallet = [...simple,"wallet_address"];
  const rewardRequests = [], authRequests = [], stages = [], actions = [];
  const history = p => p.evaluate(() => JSON.parse(sessionStorage.getItem("test_scopes") || "[]"));
  await page.route("**/api/pi/diag", route => {
    stages.push(route.request().postDataJSON());
    return route.fulfill({status:204});
  });
  await page.route("**/api/auth/pi", route => {
    authRequests.push(route.request().postDataJSON());
    return route.continue();
  });
  await page.route("**/api/pi/payments", route => {actions.push("purchase");return route.abort();});
  await page.route("**/api/pi/reward", route => {
    const data = route.request().postDataJSON();
    rewardRequests.push(data);
    if (data.accessToken === "pi-wallet-other") return route.continue();
    // No payouts in the UI test. API tests use the isolated test chain after this.
    return route.fulfill({status:409,contentType:"application/json",body:JSON.stringify({error:"noWallet"})});
  });
  await page.addInitScript(() => {
    window.Pi = {init:()=>{}, authenticate:async (scopes,onIncomplete) => {
      const seen = JSON.parse(sessionStorage.getItem("test_scopes") || "[]");
      seen.push(scopes);
      sessionStorage.setItem("test_scopes", JSON.stringify(seen));
      if (seen.length === 1) {
        await new Promise(resolve => setTimeout(resolve,6700));
        throw new Error("simulated declined permission secret-never-log");
      }
      if (seen.length === 2) return {accessToken:"pi-good-conversionui",user:{uid:"conversionui",username:"pioneer_conversionui"}};
      onIncomplete({identifier:"unrelated-purchase",user_uid:"conversionui",direction:"user_to_app"});
      if (seen.length === 3) throw new Error("user declined secret-never-log");
      if (seen.length === 4) return {accessToken:"pi-wallet-other",user:{uid:"conversionui"}};
      return await new Promise(resolve => {window.allowWallet = () => resolve({accessToken:"pi-wallet-conversionui",user:{uid:"conversionui"}});});
    }};
  });
  await page.goto(base);
  const connect = page.getByRole("button", {name:/Sign in with Pi/});
  await connect.waitFor();
  assert.deepEqual(await history(page),[],"no auto consent");
  assert.equal(await page.getByRole("button",{name:/Claim 0.1 Test/}).count(),0);
  await connect.click();
  await page.getByText("Waiting for Pi consent", {exact:false}).waitFor({timeout:12000});
  assert.equal(await page.getByRole("button",{name:/Connecting/}).first().isDisabled(),true);
  await page.getByRole("button",{name:"Reload if no permission prompt appears"}).waitFor();
  const retry=page.getByRole("button",{name:/Retry Pi sign-in/}).last();
  await retry.waitFor({timeout:10000});
  assert.deepEqual(authRequests,[]);
  assert.deepEqual(await history(page),[simple]);
  await retry.click();
  const claim = page.getByRole("button",{name:/Claim 0.1 Test/});
  await claim.waitFor({timeout:30000});
  await page.getByText(/@pioneer_conversionui/i).first().waitFor();
  assert.deepEqual(await history(page),[simple,simple],"basic consent establishes a real isolated session without requesting wallet access");
  assert.deepEqual(authRequests,[{accessToken:"pi-good-conversionui"}]);
  assert.deepEqual(rewardRequests,[]);
  assert.match(await page.locator("body").innerText(), /100 gifts remaining/);
  await page.reload();
  await claim.waitFor();
  assert.deepEqual(await history(page),[simple,simple],"saved session and page reload never trigger wallet consent");
  await claim.click();
  await page.getByText(/Wallet access was declined/).waitFor();
  assert.deepEqual(await history(page),[simple,simple,wallet]);
  assert.deepEqual(rewardRequests,[]);
  await page.reload();
  await page.getByText(/@pioneer_conversionui/i).first().waitFor();
  await claim.waitFor();
  await claim.click();
  await page.getByText(/doesn’t match the signed-in player/).waitFor();
  assert.deepEqual(rewardRequests,[{campaign:"christmas",accessToken:"pi-wallet-other"}]);
  await page.reload();
  await page.getByText(/@pioneer_conversionui/i).first().waitFor();
  await claim.waitFor();
  await page.getByRole("button",{name:/Claim 0.1 Test/, disabled:false}).waitFor();
  assert.equal(await claim.evaluate(button=>{
    button.click();button.click();
    return typeof window.allowWallet;
  }),"function","the claim tap invokes Pi synchronously");
  assert.deepEqual(await history(page),[simple,simple,wallet,wallet,wallet],"duplicate taps cannot trigger parallel wallet requests");
  assert.equal(rewardRequests.length,1);
  await page.evaluate(()=>window.allowWallet());
  await page.getByText("Your Testnet wallet is not activated",{exact:true}).waitFor();
  await page.getByText(/use the Testnet faucet/).waitFor();
  await page.getByText(/Do not send real Pi/).waitFor();
  assert.equal(await page.getByRole("button",{name:"Retry after wallet activation"}).count(),1);
  assert.deepEqual(rewardRequests[1],{campaign:"christmas",accessToken:"pi-wallet-conversionui"});
  assert.equal(rewardRequests.length,2);
  assert.equal(authRequests.length,1,"claim token cannot replace the session");
  assert.deepEqual(actions,[],"wallet consent never recovers a purchase");
  assert.ok(stages.every(d => Object.keys(d).length===1 && /^gift_[a-z0-9_]+$/.test(d.stage)));
  assert.doesNotMatch(JSON.stringify(stages)+await page.locator("body").innerText(),/secret-never-log|pi-good-conversionui|pi-wallet-/);
  console.log("PASS basic sign-in and session first, wallet only on claim, denial keeps session, wrong UID rejected, duplicate taps guarded, inactive wallet guidance and safe diagnostics");
  await page.close();

  const header = await browser.newPage({ viewport:{width:390,height:844},isMobile:true,hasTouch:true });
  await header.route("https://sdk.minepi.com/**", route => route.fulfill({contentType:"application/javascript",body:""}));
  await header.addInitScript(() => {
    window.initCount = 0;
    window.Pi = {
      init: () => { window.initCount++; return new Promise(resolve => { window.sdkReady = resolve; }); },
      authenticate: scopes => {
        window.requestedScopes = scopes;
        throw Error("Authentication failed secret-never-log");
      }
    };
  });
  await header.goto(base);
  await header.waitForFunction(() => typeof window.sdkReady === "function");
  const badge = header.getByRole("button",{name:/^π Sign in$/});
  assert.equal(await badge.isDisabled(),true);
  await header.evaluate(()=>window.sdkReady());
  await header.getByText("Getting Pi ready…").waitFor({state:"hidden"});
  assert.equal(await header.evaluate(()=>window.initCount),1);
  assert.deepEqual(await badge.evaluate(button=>{button.click();return window.requestedScopes;}),simple);
  await header.getByText(/Pi couldn’t sign you in/).waitFor();
  assert.doesNotMatch(await header.locator("body").innerText(),/secret-never-log|in two steps|Allow Testnet wallet access/);
  await header.close();
  console.log("PASS both login buttons wait for the SDK and request only basic permissions on tap");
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
  await slow.getByRole("button",{name:/Sign in with Pi/}).click();
  await slow.getByText("Waiting for Pi consent",{exact:false}).waitFor({timeout:20000});
  await slow.getByRole("button",{name:/Reload & retry Pi sign-in/}).last().waitFor({timeout:45000});
  await slow.getByText("Pi did not respond.",{exact:false}).waitFor();
  await slow.evaluate(() => window.finishConsent({accessToken:"pi-good-too-late",user:{uid:"too-late",username:"too-late"}}));
  await slow.waitForTimeout(300);
  assert.equal(latePosts,0,"a stale SDK response after timeout must not establish a session");
  await slow.close();
  console.log("PASS delayed SDK and bounded consent; late response discarded without a payment");
} finally { await browser.close(); }
