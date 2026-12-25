// Deliberately local-only. No external Pi service, wallet or production database.
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
const BASE = "http://127.0.0.1:3000";
const MOCK = "http://localhost:3999";
assert.equal(process.env.DATABASE_URL,"postgresql://bunker_ci:bunker_ci_only@127.0.0.1:5432/bunker_ci");
assert.equal(process.env.PI_API_BASE,MOCK);
assert.equal(process.env.PI_APPSTUDIO_LOGIN_URL,MOCK+"/appstudio/login");
assert.equal(process.env.PI_A2U_FAKE_CHAIN,"1");
const db = new PrismaClient();
const checks = [];
async function post(path, body, cookie) {
  const r = await fetch(BASE+path,{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json",...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
  return {status:r.status,json:await r.json(),cookie:r.headers.getSetCookie()[0]?.split(";")[0]};
}
async function login(uid) {
  const r=await post("/api/auth/pi",{accessToken:"pi-good-"+uid});
  assert.equal(r.status,200); assert.ok(r.cookie?.startsWith("bunker_session=")); return r.cookie;
}
const seed=async p=>{
  const r=await fetch(MOCK+"/__seed",{method:"POST",body:JSON.stringify({network:"Pi Testnet",user_uid:"buyer",direction:"user_to_app",amount:4,metadata:{kind:"pass30"},...p})});
  assert.equal(r.status,200);
};
const action=(action,paymentId,cookie,txid)=>post("/api/pi/payments",{action,paymentId,txid},cookie);
const paid={developer_approved:true,developer_completed:true,transaction_verified:true};
const verified=txid=>({txid,verified:true});
const days=async()=>{const p=await db.player.findUnique({where:{piUid:"buyer"}}); return p?.piPassUntil ? Math.round((p.piPassUntil.getTime()-Date.now())/864e5):0;};
async function expect(label,actual,expected){assert.equal((await actual).status,expected,label);checks.push(label);}
try {
  const buyer=await login("buyer"), other=await login("other");
  await seed({identifier:"test_paid_1",status:{developer_approved:true}});
  await expect("anonymous recovery rejected",action("recover","test_paid_1"),401);
  await expect("cross-user cancellation rejected",action("recover","test_paid_1",other),403);
  await expect("cross-user completion rejected",action("complete","test_paid_1",other,"tx1"),403);
  await expect("approve correct purchase",action("approve","test_paid_1",buyer),200);
  await expect("complete verified purchase",action("complete","test_paid_1",buyer,"tx1"),200);
  assert.equal(await days(),30);
  await expect("replay same payment",action("complete","test_paid_1",buyer,"tx1"),200);
  assert.equal(await days(),30);
  await expect("replay mismatching txid rejected",action("complete","test_paid_1",buyer,"different"),400);
  for(const [id,patch] of [
    ["test_bad_kind",{metadata:{kind:"toString"}}],
    ["test_bad_amount",{amount:1}],
    ["test_bad_direction",{direction:"app_to_user"}],
    ["test_bad_network",{network:"Pi Network"}],
    ["test_cancelled",{status:{...paid,cancelled:true}}],
  ]) {
    await seed({identifier:id,status:paid,transaction:verified("tx2"),...patch});
    await expect(id+" denied on recover",action("recover",id,buyer),400);
    await expect(id+" denied on complete",action("complete",id,buyer,"tx2"),400);
  }
  await seed({identifier:"test_unverified",status:{...paid,transaction_verified:false},transaction:{txid:"tx2",verified:false}});
  await expect("completed flag without verified chain denied",action("recover","test_unverified",buyer),409);
  assert.equal(await days(),30);
  // Provider completed, local grant missing: reconcile exactly once even under concurrent callbacks.
  await seed({identifier:"test_reconcile",status:paid,transaction:verified("tx3")});
  const responses=await Promise.all(Array.from({length:4},()=>action("recover","test_reconcile",buyer)));
  for(const r of responses)assert.equal(r.status,200);
  assert.equal(await days(),60);
  assert.equal(await db.piPayment.count({where:{paymentId:"test_reconcile",status:"completed"}}),1);
  checks.push("parallel retries reconcile exactly once");
  // Two different purchases must each extend the entitlement, without losing an update.
  await seed({identifier:"test_concurrent_a",status:paid,transaction:verified("tx4")});
  await seed({identifier:"test_concurrent_b",status:paid,transaction:verified("tx5")});
  const two=await Promise.all(["test_concurrent_a","test_concurrent_b"].map(id=>action("recover",id,buyer)));
  for(const r of two)assert.equal(r.status,200);
  assert.equal(await days(),120);
  checks.push("parallel distinct purchases each add 30 days");
  await seed({identifier:"test_unpaid"});
  await expect("owner may recover/cancel unpaid purchase",action("recover","test_unpaid",buyer),200);
  // A payment that belongs to another Pi app is invisible to this app's key: no fallback key, no grant.
  await seed({identifier:"test_other_app",metadata:{kind:"supporter"},amount:1,appKey:"appstudio-key",status:paid,transaction:verified("tx6")});
  await expect("another Pi app's payment is never recovered with a borrowed key",action("recover","test_other_app",buyer),502);
  assert.equal((await db.player.findUnique({where:{piUid:"buyer"}})).piSupporterAt,null);
  await seed({identifier:"test_supporter",metadata:{kind:"supporter"},amount:1,status:paid,transaction:verified("tx7")});
  await expect("verified supporter purchase",action("recover","test_supporter",buyer),200);
  assert.ok((await db.player.findUnique({where:{piUid:"buyer"}})).piSupporterAt);
  // One transaction id pays for one purchase.
  await seed({identifier:"test_reused_tx",status:paid,transaction:verified("tx7")});
  await expect("a second payment quoting a used transaction id grants nothing",action("recover","test_reused_tx",buyer),502);
  assert.equal(await days(),120);
  assert.equal(await db.piPayment.count({where:{status:"completed"}}),5);
  for(const label of checks)console.log("PASS",label);
  console.log("Pi purchase integration checks:",checks.length,"(local mock, not Pi acceptance)");
} finally { await db.$disconnect(); }
