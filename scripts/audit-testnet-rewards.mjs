// Read-only reward reconciliation. No wallet seed, POST, DB writes, or recipient identifiers in output.
import assert from "node:assert/strict";

export function classify(row, payment) {
  if (payment.identifier !== row.paymentId) return "identity_mismatch";
  if (payment.direction !== "app_to_user") return "not_a2u";
  if (payment.network !== "Pi Testnet") return "not_testnet";
  if (payment.user_uid !== row.piUid || Number(payment.amount) !== Number(row.amount)) return "identity_or_amount_mismatch";
  if (payment.status?.cancelled || payment.status?.user_cancelled) return "cancelled";
  if (!payment.status?.developer_completed || !payment.status?.transaction_verified || !payment.transaction?.verified) return "not_completed_verified";
  if (!/^[a-f0-9]{64}$/i.test(payment.transaction?.txid ?? "")) return "not_real_chain_tx";
  if (row.txid && row.txid !== payment.transaction.txid) return "transaction_mismatch";
  if (!/^G[A-Z2-7]{55}$/.test(payment.to_address ?? "")) return "missing_recipient";
  return "verified";
}

export async function audit(rows, readPayment) {
  const buckets = {};
  const wallets = new Set();
  const users = new Set();
  const txs = new Set();
  const count = key => { buckets[key] = (buckets[key] ?? 0) + 1; };
  for (const row of rows) {
    if (!row.paymentId) { count("no_payment_id"); continue; }
    let payment;
    try { payment = await readPayment(row.paymentId); } catch { count("api_unavailable"); continue; }
    const status = classify(row, payment);
    count(status);
    if (status === "verified") {
      wallets.add(payment.to_address);
      users.add(payment.user_uid);
      txs.add(payment.transaction.txid);
    }
  }
  return {
    rowsExamined: rows.length,
    dbMarkedCompleted: rows.filter(r => r.status === "completed").length,
    uniqueVerifiedRecipients: wallets.size,
    distinctVerifiedPiAccounts: users.size,
    distinctVerifiedTransactions: txs.size,
    gapToFiveBasedOnVerifiedRecords: Math.max(0, 5-wallets.size),
    outcomes: buckets,
    note: "Only records available in this database, verified by the paired Testnet app API. The Portal determines actual eligibility.",
  };
}

async function selfTest() {
  const row = { paymentId:"p", piUid:"u", amount:0.1, status:"completed", txid:"a".repeat(64) };
  const p = { identifier:"p", user_uid:"u", amount:0.1, direction:"app_to_user", network:"Pi Testnet", to_address:"G"+"A".repeat(55),
    status:{developer_completed:true,transaction_verified:true,cancelled:false},transaction:{txid:row.txid,verified:true} };
  assert.equal(classify(row,p),"verified");
  assert.equal(classify(row,{...p,network:"Pi Network"}),"not_testnet");
  assert.equal(classify(row,{...p,direction:"user_to_app"}),"not_a2u");
  assert.equal(classify(row,{...p,status:{...p.status,developer_completed:false}}),"not_completed_verified");
  assert.equal(classify(row,{...p,status:{...p.status,cancelled:true}}),"cancelled");
  assert.equal(classify(row,{...p,transaction:{...p.transaction,txid:"fake-tx-1"}}),"not_real_chain_tx");
  const second={...row,paymentId:"p2",piUid:"u2",txid:"b".repeat(64)};
  const r=await audit([row,second,{...row,paymentId:null}], async id=>id==="p"?p:{...p,identifier:"p2",user_uid:"u2",transaction:{txid:second.txid,verified:true}});
  assert.equal(r.uniqueVerifiedRecipients,1);
  assert.equal(r.distinctVerifiedPiAccounts,2);
  assert.equal(r.gapToFiveBasedOnVerifiedRecords,4);
  assert.equal(r.outcomes.no_payment_id,1);
  console.log("PASS: verification filters, duplicate-wallet handling and no-ID exclusion");
}
async function main() {
  if (process.argv.includes("--self-test")) return selfTest();
  // Never use a shared or Mainnet key; require the exact paired Testnet environment.
  if (!process.env.DATABASE_URL || !process.env.PI_API_KEY_TESTNET) {
    console.error("Set DATABASE_URL and PI_API_KEY_TESTNET securely in the local environment; do not print them.");
    process.exitCode=1; return;
  }
  if (process.env.PI_A2U_FAKE_CHAIN === "1") { console.error("Refusing fake-chain environment."); process.exitCode=1; return; }
  const { PrismaClient }=await import("@prisma/client");
  const prisma=new PrismaClient();
  try {
    const rows=await prisma.piPayout.findMany({select:{paymentId:true,piUid:true,amount:true,status:true,txid:true}});
    const summary=await audit(rows,async id=>{
      const response=await fetch("https://api.minepi.com/v2/payments/"+encodeURIComponent(id),{
        headers:{Authorization:"Key "+process.env.PI_API_KEY_TESTNET},
        method:"GET",redirect:"error",signal:AbortSignal.timeout(10000),cache:"no-store",
      });
      if (!response.ok) throw new Error("Lookup failed");
      return response.json();
    });
    console.log(JSON.stringify(summary,null,2));
  } catch { console.error("Read-only reward audit failed; check local DB access and generated Prisma client."); process.exitCode=1; }
  finally {await prisma.$disconnect();}
}
await main();
