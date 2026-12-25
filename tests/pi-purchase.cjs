const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {purchaseKind, verifiedPurchase}=require("../lib/piPurchase.ts");
const {PI_PRICES}=require("../lib/pi.ts");
const p={identifier:"payment01",user_uid:"uid1",amount:PI_PRICES.pass30,direction:"user_to_app",network:"Pi Testnet",metadata:{kind:"pass30"},status:{developer_approved:true,developer_completed:true,transaction_verified:true},transaction:{txid:"tx1",verified:true}};
const kind=(x)=>purchaseKind(x,"payment01","uid1","testnet");
const verify=(x)=>verifiedPurchase(x,"payment01","uid1","testnet","tx1");
assert.equal(kind(p),"pass30"); assert.equal(verify(p),true);
for(const patch of [{identifier:"other"},{user_uid:"other"},{direction:"app_to_user"},{network:"Pi Network"},{metadata:null},{metadata:{kind:"toString"}},{metadata:{kind:"room1_reward"}},{amount:0},{amount:NaN},{amount:Infinity},{amount:""},{amount:"0x4"},{amount:PI_PRICES.pass30+1},{status:{...p.status,cancelled:true}},{status:{...p.status,user_cancelled:true}}]){
  assert.equal(kind({...p,...patch}),null); assert.equal(verify({...p,...patch}),false);
}
for(const patch of [{status:{...p.status,developer_approved:false}},{status:{...p.status,developer_completed:false}},{status:{...p.status,transaction_verified:false}},{transaction:{txid:"tx1",verified:false}},{transaction:{txid:"wrong",verified:true}},{transaction:null}]){
  assert.equal(verify({...p,...patch}),false);
}
assert.equal(verify({...p,amount:String(p.amount)}),true);
assert.equal(kind({...p,metadata:{kind:"supporter"},amount:PI_PRICES.supporter}),"supporter");
assert.equal(purchaseKind({...p,network:"Pi Network"},"payment01","uid1","mainnet"),"pass30");

// Per-app keys, wallets and payment switches (lib/piAccess.ts): no app borrows another app's secrets.
const {paymentsOpen, piKeyFor, payoutSeedVar, fakeChain, PI_KEY_VAR, PI_SEED_VAR}=require("../lib/piAccess.ts");
const env={PI_API_KEY_TESTNET:"t-key",PI_API_KEY:"m-key",PI_API_KEY_STUDIO:"s-key",PI_API_KEY_APPSTUDIO:"old-key"};
assert.equal(piKeyFor("testnet",env),"t-key"); assert.equal(piKeyFor("mainnet",env),"m-key"); assert.equal(piKeyFor("studio",env),"s-key");
assert.equal(new Set(Object.values(PI_KEY_VAR)).size,3);
for(const app of ["testnet","mainnet","studio"]) assert.equal(piKeyFor(app,{PI_API_KEY_APPSTUDIO:"old-key"}),undefined);
assert.equal(piKeyFor("studio",{PI_API_KEY:"m-key",PI_API_KEY_TESTNET:"t-key"}),undefined);
assert.equal(piKeyFor("mainnet",{PI_API_KEY_TESTNET:"t-key",PI_API_KEY_STUDIO:"s-key"}),undefined);
assert.equal(piKeyFor("testnet",{PI_API_KEY:"m-key",PI_API_KEY_STUDIO:"s-key"}),undefined);
assert.equal(piKeyFor("mainnet",{PI_API_KEY:"   "}),undefined);
// Testnet is open by default; real-Pi apps are closed until the owner opens them.
assert.equal(paymentsOpen("testnet",env),true); assert.equal(paymentsOpen("testnet",{...env,PI_PAYMENTS_TESTNET:"closed"}),false);
assert.equal(paymentsOpen("mainnet",env),false); assert.equal(paymentsOpen("studio",env),false);
assert.equal(paymentsOpen("mainnet",{...env,PI_PAYMENTS_MAINNET:"open"}),true);
assert.equal(paymentsOpen("mainnet",{...env,PI_PAYMENTS_MAINNET:" Open "}),true);
for(const v of ["1","true","yes","on",""]) assert.equal(paymentsOpen("mainnet",{...env,PI_PAYMENTS_MAINNET:v}),false);
assert.equal(paymentsOpen("mainnet",{...env,PI_PAYMENTS_TESTNET:"open",PI_PAYMENTS_STUDIO:"open"}),false);
assert.equal(paymentsOpen("studio",{...env,PI_PAYMENTS_MAINNET:"open"}),false);
assert.equal(paymentsOpen("mainnet",{PI_PAYMENTS_MAINNET:"open",PI_API_KEY_TESTNET:"t-key"}),false);
// Reward wallets: Testnet and Mainnet each use their own secret; the App Studio listing has none.
assert.equal(payoutSeedVar("testnet","testnet"),"PI_WALLET_SEED_TESTNET"); assert.equal(payoutSeedVar("mainnet","mainnet"),"PI_WALLET_SEED");
assert.equal(payoutSeedVar("studio","mainnet"),null); assert.equal(payoutSeedVar("studio","testnet"),null);
assert.equal(payoutSeedVar("testnet","mainnet"),null); assert.equal(payoutSeedVar("mainnet","testnet"),null);
assert.notEqual(PI_SEED_VAR.testnet,PI_SEED_VAR.mainnet); assert.equal(PI_SEED_VAR.studio,null);
// The on-chain test double can never run on the live site.
assert.equal(fakeChain({PI_A2U_FAKE_CHAIN:"1"}),true); assert.equal(fakeChain({PI_A2U_FAKE_CHAIN:"1",VERCEL_ENV:"preview"}),true);
assert.equal(fakeChain({PI_A2U_FAKE_CHAIN:"1",VERCEL_ENV:"production"}),false); assert.equal(fakeChain({}),false);
// Source audit: Pi keys and wallet secrets are read by name in exactly one place each.
const path=require("node:path");
const walk=(d)=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):/\.(ts|tsx)$/.test(e.name)?[path.join(d,e.name)]:[]);
const root=path.join(__dirname,"..");
for(const f of ["app","lib","components"].flatMap(d=>walk(path.join(root,d)))){
  const rel=path.relative(root,f).replace(/\\/g,"/"), src=fs.readFileSync(f,"utf8").replace(/\/\*[\s\S]*?\*\//g,"").replace(/^\s*\/\/.*$/gm,"");
  if(rel!=="lib/piAccess.ts") assert.ok(!/PI_API_KEY(_[A-Z]+)?\b(?! missing)/.test(src),rel+" must get Pi keys through lib/piAccess.ts");
  if(rel!=="lib/piAccess.ts"&&rel!=="lib/piPayout.ts") assert.ok(!/PI_WALLET_SEED/.test(src),rel+" must not read a wallet secret");
  assert.ok(!/NEXT_PUBLIC_[A-Z_]*(KEY|SEED|SECRET)/.test(src),rel+" must not expose a secret to the browser");
  if(/^components\//.test(rel)||/["']use client["']/.test(src)) assert.ok(!/PI_API_KEY|PI_WALLET_SEED|process\.env\.(?!NODE_ENV|NEXT_PUBLIC_)/.test(src),rel+" runs in the browser and must not read server settings");
}
console.log("Pi purchase validation, per-app credential and payment-switch tests passed (mock data only)");
