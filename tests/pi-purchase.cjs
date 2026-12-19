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
console.log("Pi purchase validation tests passed (mock DTOs only)");
