// Isolated integration only: real local Postgres, local fake Pi API, fake blockchain.
// Run during the 2026 campaign window against a server with PI_CHRISTMAS_TESTNET=1.
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
const base = process.env.CHRISTMAS_TEST_BASE || "http://127.0.0.1:3099";
const main = base.replace("127.0.0.1", "localhost");
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(process.env.DATABASE_URL || "", /^postgres(?:ql)?:\/\/[^@]+@(localhost|127\.0\.0\.1):\d+\/christmas_test(?:\?|$)/);
assert.equal(process.env.BUNKER_ISOLATED_PREVIEW_DB, "1");
const db = new PrismaClient();
const pass = msg => console.log("PASS " + msg);
async function req(path, { host = base, cookie, body } = {}) {
  const r = await fetch(host + path, { method: body ? "POST" : "GET", headers: { ...(body ? {"Content-Type":"application/json"} : {}), ...(cookie ? {Cookie:cookie} : {}) }, body:body ? JSON.stringify(body) : undefined});
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch {}
  return {status:r.status,text,json,cookie:r.headers.getSetCookie().map(x=>x.split(";")[0]).join("; ")};
}
const walletByCookie = new Map();
async function login(uid, host=base) {
  const res=await req("/api/auth/pi",{host,body:{accessToken:"pi-good-"+uid}});
  assert.equal(res.status,200, res.text.slice(0,120));
  if (host === base) walletByCookie.set(res.cookie, "pi-wallet-"+uid);
  return res.cookie;
}
const claim=(cookie,host=base,body={campaign:"christmas"})=>req("/api/pi/reward",{cookie,host,body:{accessToken:walletByCookie.get(cookie),...body}});
const count=()=>db.piPayout.count({where:{campaign:"christmas_2026",giftRecipientHash:{not:null}}});
try {
  assert.equal(await db.piPayout.count(),0,"Use a fresh isolated Christmas database");
  assert.equal((await claim()).status,401); pass("unauthenticated rejected");
  if (process.env.PI_CHRISTMAS_TESTNET === "pilot") {
    const guest = await req("/"); assert.doesNotMatch(guest.text,/Christmas gift/); pass("pilot hidden from guests");
    const other = await login("giftother");
    assert.doesNotMatch((await req("/",{cookie:other})).text,/Christmas gift/);
    assert.equal((await claim(other)).status,404); pass("non-pilot account denied by API and UI");
    const selected=await login("giftpilot");
    const pilotPlayer = await db.player.findUniqueOrThrow({where:{piUid:"giftpilot"}});
    await db.piPayout.create({data:{playerId:pilotPlayer.id,piUid:"giftpilot",kind:"room1_reward",amount:0.1,status:"completed",txid:"prior-room1-test"}});
    assert.match((await req("/",{cookie:selected})).text,/Christmas gift/);
    const got = await claim(selected); assert.equal(got.status,200, got.text); assert.match(got.json.txid,/^fake-tx-/);
    assert.equal((await claim(selected)).json.txid,got.json.txid);
    assert.equal(await count(),1);
    assert.equal((await db.piPayout.findUniqueOrThrow({where:{piUid_kind:{piUid:"giftpilot",kind:"room1_reward"}}})).txid,"prior-room1-test");
    assert.equal((await db.piPayout.findUniqueOrThrow({where:{piUid_kind:{piUid:"giftpilot",kind:"christmas_2026_reward"}}})).status,"completed");
    pass("one designated tester can claim exactly once even with a previous Room 1 reward");
  } else {
  const guest=await req("/"); assert.match(guest.text,/Christmas gift/); assert.match(guest.text,/Sign in with Pi/); assert.match(guest.text,/thebunker7670.pinet.com/); pass("guest sees official PiNet sign-in before the claim");
  const guestStatus=await req("/api/pi/gift-funnel"); assert.equal(guestStatus.json.signedIn,false); assert.equal(guestStatus.json.remaining,100);
  const visitor="gifttrialvisitor1";
  const event=(kind, options={})=>req("/api/pi/gift-funnel",{...options,body:{visitor,kind,device:"phone"}});
  assert.equal((await event("gift_view")).status,204);
  assert.equal((await event("gift_claim_success")).status,204);
  assert.equal((await event("bogus_stage")).status,204);
  assert.equal((await event("gift_view",{host:main})).status,404);
  assert.equal(await db.playEvent.count({where:{visitor,mode:"gift"}}),1);
  pass("anonymous campaign event stored; invalid, unauthenticated success and non-Testnet events rejected");
  const mainCookie=await login("giftmain",main);
  assert.equal((await claim(mainCookie,main)).status,404); pass("Mainnet host rejected even with reward override");
  const rejectedStudio=await req("/api/auth/pi",{body:{accessToken:"studio-good-foreign"}});
  assert.equal(rejectedStudio.status,401); assert.equal(await db.player.count({where:{piUid:"studio-foreign"}}),0);
  pass("Developer Portal Testnet does not exchange App Studio-only tokens");
  const legacyCookie=await login("legacyuid");
  await db.player.update({where:{piUid:"legacyuid"},data:{piUsername:"pioneer_newuid"}});
  const newLogin=await req("/api/auth/pi",{cookie:legacyCookie,body:{accessToken:"pi-good-newuid"}});
  assert.equal(newLogin.status,200);
  assert.ok(await db.player.findUnique({where:{piUid:"legacyuid"}}));
  assert.ok(await db.player.findUnique({where:{piUid:"newuid"}}));
  pass("same username never rewrites an existing app-scoped UID");
  const c=await login("giftfirst");
  assert.equal((await req("/api/pi/gift-funnel",{cookie:c})).json.signedIn,true);
  await event("gift_auth_verified",{cookie:c});
  const page=await req("/",{cookie:c}); assert.match(page.text,/No Room 1 completion required/);
  assert.equal((await claim(c,base,{})).status,403); pass("normal reward still requires passing Room 1");
  // Reproduce Pi's app-wide 400 with a previously created, unlinked payment.
  const mock = "http://127.0.0.1:3999";
  const postMock = async (path, body) => {const r=await fetch(mock+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});assert.equal(r.status,200);};
  const pending = {identifier:"orphan-gift",user_uid:"giftfirst",amount:0.1,memo:"THE BUNKER: Christmas Testnet gift",metadata:{kind:"christmas_2026_reward",campaign:"christmas_2026"},created_at:new Date().toISOString(),to_address:"GTESTRECIPIENTGIFTFIRST",from_address:"GTESTSENDER",direction:"app_to_user",network:"Pi Testnet",status:{},transaction:null};
  const before = await (await fetch(mock+"/__a2u_count")).json();
  for (const [accessToken,expected] of [
    [undefined,"walletPermission"],["pi-good-giftfirst","walletPermission"],
    ["studio-good-giftfirst","walletPermission"],["pi-wallet-other","walletAccount"],
    ["pi-expired-giftfirst","walletPermission"],["pi-unscoped-giftfirst","walletPermission"],
    ["pi-unavailable-giftfirst","walletUnavailable"]
  ]) {
    const denied=await claim(c,base,{campaign:"christmas",accessToken,uid:"giftfirst",scopes:["wallet_address"]});
    assert.equal(denied.status,expected==="walletUnavailable"?503:403);
    assert.equal(denied.json.error, expected);
    assert.equal(denied.cookie,"","rejected wallet proofs cannot switch accounts");
  }
  assert.equal((await req("/api/pi/gift-funnel",{cookie:c})).json.signedIn,true);
  assert.equal(await db.piPayout.count(),0);
  assert.deepEqual(await (await fetch(mock+"/__a2u_count")).json(),before);
  pass("basic sign-in persists; missing, forged, unscoped, expired, unavailable and mismatched wallet authorization never reach payouts");
  for(const invalid of [
    {...pending,user_uid:"other-player"},
    {...pending,network:"Pi Network"},
    {...pending,metadata:{kind:"room1_reward"}},
    {...pending,transaction:{txid:"already-sent"}},
  ]) {
    await postMock("/__seed",invalid); await postMock("/__ongoing",{identifier:invalid.identifier});
    const blocked=await claim(c); assert.equal(blocked.json.error,"giftReview",blocked.text);
    assert.equal(await count(),0);
  }
  pass("ongoing payment for other player, network, reward or submitted transaction rejected");
  await postMock("/__seed",pending); await postMock("/__ongoing",{identifier:pending.identifier});
  const p=await claim(c,base,{campaign:"christmas",amount:100}); assert.equal(p.status,200,p.text);
  assert.equal(p.json.txid,"fake-tx-orphan-gift");
  assert.deepEqual(await (await fetch(mock+"/__a2u_count")).json(),before);
  await postMock("/__ongoing",{identifier:null});
  pass("recovered matching pending gift without creating a second Pi payment");
  assert.match(p.json.txid,/^fake-tx-/);
  const row=await db.piPayout.findUniqueOrThrow({where:{piUid_kind:{piUid:"giftfirst",kind:"christmas_2026_reward"}}});
  assert.equal((await req("/api/pi/gift-funnel",{cookie:c})).json.remaining,99);
  assert.equal(row.amount,0.1); assert.equal(row.status,"completed");
  assert.equal(await db.roomProgress.count({where:{playerId:row.playerId}}),0); pass("claim without Room 1; server fixes amount at 0.1");
  const repeated=await Promise.all([claim(c),claim(c)]); assert.ok(repeated.every(r=>r.status===200&&r.json.txid===p.json.txid)); assert.equal(await count(),1); pass("repeat claims idempotent");
  const bad=await claim(await login("giftmainnet")); assert.equal(bad.json.error,"giftReview"); assert.equal(await count(),1); pass("wrong payment network cannot consume a slot");
  const inactive=await claim(await login("giftnowallet")); assert.equal(inactive.json.error,"noWallet"); assert.equal(await count(),1); pass("inactive wallet consumes no slot");
  const d1=await login("giftdupa"),d2=await login("giftdupb");
  assert.equal((await claim(d1)).status,200);
  assert.equal((await claim(d2)).json.error,"giftDuplicateWallet"); assert.equal(await count(),2); pass("duplicate wallet blocked across Pi accounts");
  // Populate 96 slots including the two existing successful gifts; bounded batches avoid stressing CI.
  for (let offset=0; offset<94; offset+=8) {
    const size=Math.min(8,94-offset);
    const batch=await Promise.all(Array.from({length:size},(_,i)=>login("giftfill"+(offset+i))));
    for(let attempt=0;attempt<4;attempt++) await Promise.all(batch.map(x=>claim(x)));
    assert.equal(await count(),2+offset+size);
  }
  assert.equal(await count(),96);
  const users=await Promise.all(Array.from({length:12},(_,i)=>login("giftcap"+i)));
  // Mix simultaneous requests and retries; serializable contention may return giftBusy, never overpay; existing campaign claims count toward the expanded cap.
  for(let round=0;round<4;round++) await Promise.all(users.map(x=>claim(x)));
  assert.equal(await count(),100); assert.equal(await db.piPayout.count({where:{campaign:"christmas_2026",status:"completed"}}),100);
  assert.equal((await claim(await login("giftelev"))).json.error,"giftFull"); pass("concurrent claims stop at 100; 101st rejected");
  const aggregate=await db.piPayout.aggregate({where:{campaign:"christmas_2026",status:"completed"},_sum:{amount:true}});
  assert.ok(Math.abs(aggregate._sum.amount-10)<1e-8); pass("total simulated payout exactly 10 Test-Pi");
  const home=await req("/",{cookie:c}); assert.match(home.text,/already received your Christmas gift/); pass("completed gift shown after refresh");
  const roomCookie=await login("roomwallet");
  const roomPlayer=await db.player.findUniqueOrThrow({where:{piUid:"roomwallet"}});
  await db.roomProgress.create({data:{playerId:roomPlayer.id,roomId:"water",bestScore:100,passed:true,attempts:1,lastPlayedAt:new Date(),passedAt:new Date()}});
  const beforeRoom=await (await fetch(mock+"/__a2u_count")).json();
  for (const accessToken of [undefined,"pi-good-roomwallet","pi-wallet-giftfirst"]) {
    const denied=await claim(roomCookie,base,{accessToken});
    assert.equal(denied.status,403);
    assert.match(denied.json.error,/^wallet(Permission|Account)$/);
  }
  assert.deepEqual(await (await fetch(mock+"/__a2u_count")).json(),beforeRoom);
  const roomResult=await claim(roomCookie,base,{});
  assert.equal(roomResult.status,200,roomResult.text);
  assert.match(roomResult.json.txid,/^fake-tx-/);
  assert.equal(await count(),100);
  pass("Room 1 requires the same signed-in wallet permission and remains separate from Christmas");
  }
} finally {await db.$disconnect();}
