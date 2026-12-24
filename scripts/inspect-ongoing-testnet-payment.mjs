// Read-only release diagnostic. No transaction signing, mutations, or secret output.
import { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { Horizon } from "@stellar/stellar-sdk";
const expectedWallet="GCMC6WWLSAETFYOQFNPPFTN5YPWLNAJD6MBU63N54EXUGS5TOZGWPRID";
const release=process.argv.includes("--release-check");
if(release && (process.env.VERCEL_ENV!=="preview" || process.env.VERCEL_GIT_COMMIT_REF!=="fix/player-entry-retention" || process.env.BUNKER_ISOLATED_PREVIEW_DB!=="1" || process.env.PI_CHRISTMAS_TESTNET!=="1")) {
  console.error("[testnet-audit] refusing unexpected target");process.exit(1);
}
if(!process.env.PI_API_KEY_TESTNET || !process.env.DATABASE_URL || process.env.PI_A2U_FAKE_CHAIN==="1") {
  console.error("[testnet-audit] requires Testnet config; fake chain refused");process.exit(1);
}
const db=new PrismaClient();
const horizon=new Horizon.Server("https://api.testnet.minepi.com");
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
try{
  const response=await fetch("https://api.minepi.com/v2/payments/incomplete_server_payments",{headers:{Authorization:"Key "+process.env.PI_API_KEY_TESTNET},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error("Pi lookup HTTP "+response.status);
  const {incomplete_server_payments:list}=await response.json();
  if(!Array.isArray(list))throw Error("Unexpected response");
  const result=[];
  for(const p of list){
    if(p.network!=="Pi Testnet"||p.direction!=="app_to_user"){result.push({action:"STOP: unexpected network or direction"});continue;}
    const row=await db.piPayout.findUnique({where:{paymentId:p.identifier}});
    let chain;
    try {chain=await chainEvidence(p);}catch{chain={status:"chain_lookup_failed"};}
    const {txid,...safeChain}=chain;
    result.push({fingerprint:createHash("sha256").update(p.identifier).digest("hex"),kind:p.metadata?.kind==="christmas_2026_reward"?"christmas":p.metadata?.kind==="room1_reward"?"room1":"unknown",createdAt:p.created_at,amount:p.amount,linked:!!row,localState:row?.status??null,locked:row?.giftClaimLocked??null,identityMatches:row?row.piUid===p.user_uid&&Number(row.amount)===Number(p.amount):null,apiTransactionPresent:!!p.transaction?.txid,localTransactionPresent:!!row?.txid,localTxMatches:txid&&row?.txid?txid===row.txid:null,completed:!!p.status?.developer_completed,chain:safeChain});
  }
  console.log("[testnet-audit] "+JSON.stringify({incompleteCount:list.length,payments:result}));
}catch{console.error("[testnet-audit] read-only diagnostic failed");process.exitCode=1;}
finally{await db.$disconnect();}
