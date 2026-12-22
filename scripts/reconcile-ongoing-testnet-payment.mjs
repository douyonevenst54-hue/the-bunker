// One incident-scoped Testnet cancellation. Never submits or signs a transaction.
import { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { Horizon } from "@stellar/stellar-sdk";
const expected="026d098c579cb3a0088f2fd29ea8eeaede7eb205fe0201b4fa412119c0bcea44";
const expectedWallet="GCMC6WWLSAETFYOQFNPPFTN5YPWLNAJD6MBU63N54EXUGS5TOZGWPRID";
if(process.argv[2]!=="--execute"||process.argv[3]!==expected||process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="fix/player-entry-retention"||process.env.BUNKER_ISOLATED_PREVIEW_DB!=="1"||process.env.PI_CHRISTMAS_TESTNET!=="1"||!process.env.PI_API_KEY_TESTNET||!process.env.DATABASE_URL||process.env.PI_A2U_FAKE_CHAIN==="1"){
  console.error("[testnet-reconcile] target guard failed");process.exit(1);
}
const db=new PrismaClient();
const horizon=new Horizon.Server("https://api.testnet.minepi.com");
const hash=s=>createHash("sha256").update(s).digest("hex");
async function chainEvidence(p) {
  const created=Date.parse(p.created_at??"");
  if(!Number.isFinite(created)||p.from_address!==expectedWallet)return {status:"unknown_wallet_or_time"};
  const matches=[];
  let complete=false;
  let page=await horizon.transactions().forAccount(expectedWallet).order("desc").limit(100).call();
  scan: for(let i=0;i<30;i++){
    for(const tx of page.records){
      if(tx.memo===p.identifier)matches.push(tx);
      if(!Number.isFinite(Date.parse(tx.created_at)))return {status:"unknown_timestamp"};
      if(Date.parse(tx.created_at)<created-60000){complete=true;break scan;}
    }
    if(page.records.length<100){complete=true;break;}
    page=await page.next();
  }
  if(!complete)return {status:"incomplete_chain_history"};
  if(!matches.length)return {status:"no_matching_transaction",completeHistory:true};
  if(matches.length!==1)return {status:"multiple_matching_transactions"};
  const tx=matches[0];
  if(!tx.successful||tx.source_account!==expectedWallet)return {status:"failed_or_wrong_source"};
  const ops=await horizon.operations().forTransaction(tx.hash).limit(100).call();
  const payment=ops.records.filter(o=>o.type==="payment" && o.from===expectedWallet && o.to===p.to_address && o.asset_type==="native" && Number(o.amount)===Number(p.amount));
  if(ops.records.length!==1||payment.length!==1)return {status:"transaction_operation_mismatch"};
  return {status:"verified_matching_transaction",apiTxMatches:!p.transaction?.txid||p.transaction.txid===tx.hash,txid:tx.hash};
}
async function api(path,body){const r=await fetch("https://api.minepi.com/v2/payments"+path,{method:body===undefined?"GET":"POST",headers:{Authorization:"Key "+process.env.PI_API_KEY_TESTNET,"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("Pi HTTP "+r.status);return r.json();}
function valid(p,row){
 return typeof p.identifier==="string" && /^[A-Za-z0-9_-]{1,128}$/.test(p.identifier) && hash(p.identifier)===expected &&
 p.direction==="app_to_user" && p.network==="Pi Testnet" && p.from_address===expectedWallet && p.user_uid===row.piUid && Number(p.amount)===0.1 && Number(row.amount)===0.1 &&
 p.metadata?.kind==="christmas_2026_reward" && p.metadata?.campaign==="christmas_2026" && (p.metadata.payoutId===undefined||p.metadata.payoutId===row.id) &&
 row.kind==="christmas_2026_reward" && row.campaign==="christmas_2026" && p.memo==="THE BUNKER: Christmas Testnet gift" && typeof p.to_address==="string" && /^G[A-Z2-7]{55}$/.test(p.to_address) &&
 (!row.giftRecipientHash||row.giftRecipientHash===hash(p.to_address)) && p.status && !p.status.developer_completed && !p.status.transaction_verified && p.transaction==null && row.txid==null && row.paymentId===p.identifier &&
 Number.isFinite(Date.parse(p.created_at??"")) && Date.now()-Date.parse(p.created_at)>600000;
}
let lock=null, cancellationAttempted=false, reset=false;
try {
 const initial=await api("/incomplete_server_payments");
 const list=initial.incomplete_server_payments;
 if(!Array.isArray(list))throw Error("Unreadable pending list");
 if(list.length===0){console.log("[testnet-reconcile] no pending payment; no mutation");}
 else {
  if(list.length!==1||typeof list[0].identifier!=="string"||hash(list[0].identifier)!==expected)throw Error("Unexpected pending payment; no mutation");
  const p=list[0];const row=await db.piPayout.findUnique({where:{paymentId:p.identifier}});
  if(!row||row.status!=="created"||row.giftClaimLocked||!valid(p,row)||p.status.cancelled||p.status.user_cancelled)throw Error("Identity or status guard failed");
  const locked=await db.piPayout.updateMany({where:{id:row.id,paymentId:p.identifier,kind:"christmas_2026_reward",campaign:"christmas_2026",status:"created",txid:null,giftClaimLocked:false},data:{giftClaimLocked:true}});
  if(locked.count!==1)throw Error("Claim busy");
  lock=row.id;
  const fresh=await api("/"+p.identifier);
  if(!valid(fresh,row)||fresh.status.cancelled||fresh.status.user_cancelled)throw Error("Payment changed before cancellation");
  const ledger=await chainEvidence(fresh);
  if(ledger.status!=="no_matching_transaction"||!ledger.completeHistory)throw Error("Chain guard failed");
  const again=await api("/"+p.identifier);
  if(!valid(again,row)||again.status.cancelled||again.status.user_cancelled)throw Error("Payment changed after ledger check");
  cancellationAttempted=true;
  await api("/"+p.identifier+"/cancel",{});
  const cancelled=await api("/"+p.identifier);
  if(!valid(cancelled,row)||!cancelled.status.cancelled)throw Error("Cancellation not verified");
  const release=await db.piPayout.updateMany({where:{id:row.id,paymentId:p.identifier,status:"created",txid:null,giftClaimLocked:true},data:{paymentId:null,status:"pending",giftClaimLocked:false,error:"Stale unsent Testnet payment cancelled during incident reconciliation"}});
  if(release.count!==1)throw Error("Local reset not verified");
  reset=true;
  const after=await api("/incomplete_server_payments");
  if(!Array.isArray(after.incomplete_server_payments))throw Error("Could not confirm pending count");
  console.log("[testnet-reconcile] "+JSON.stringify({cancelled:true,localReset:true,remainingIncomplete:after.incomplete_server_payments.length,fingerprint:expected}));
 }
} catch(e){
 console.error("[testnet-reconcile] guarded reconciliation stopped; cancellationAttempted="+cancellationAttempted+"; localReset="+reset);
 process.exitCode=1;
} finally {
 if(lock&&!cancellationAttempted&&!reset)await db.piPayout.updateMany({where:{id:lock,giftClaimLocked:true,status:"created",txid:null},data:{giftClaimLocked:false}}).catch(()=>{});
 // Once a cancellation is attempted, an ambiguous result must retain the lock for human review.
 await db.$disconnect();
}
