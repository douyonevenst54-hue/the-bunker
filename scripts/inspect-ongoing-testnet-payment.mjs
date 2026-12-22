// Read-only Testnet app-wide payment incident diagnostic. No POST, no seed or recipient output.
import { PrismaClient } from "@prisma/client";
if (!process.env.PI_API_KEY_TESTNET || !process.env.DATABASE_URL || process.env.PI_A2U_FAKE_CHAIN === "1") {
  console.error("Requires paired Testnet API key and database in secure environment; fake chain refused.");
  process.exit(1);
}
const db = new PrismaClient();
try {
  const response = await fetch("https://api.minepi.com/v2/payments/incomplete_server_payments", {
    headers:{Authorization:"Key "+process.env.PI_API_KEY_TESTNET},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000),
  });
  if(!response.ok) throw Error("Pi lookup failed: HTTP "+response.status);
  const {incomplete_server_payments:list}=await response.json();
  if(!Array.isArray(list)) throw Error("Unexpected Pi response");
  const result=[];
  for(const p of list){
    if(p.network!=="Pi Testnet" || p.direction!=="app_to_user") {result.push({action:"STOP: unexpected network or direction"});continue;}
    const row=await db.piPayout.findUnique({where:{paymentId:p.identifier}});
    result.push({kind: p.metadata?.kind==="christmas_2026_reward"?"christmas":p.metadata?.kind==="room1_reward"?"room1":"unknown",
      createdAt:p.created_at,amount:p.amount,linked:!!row,localState:row?.status??null,identityMatches:row?row.piUid===p.user_uid&&Number(row.amount)===Number(p.amount):null,
      apiTransactionPresent:!!p.transaction?.txid,localTransactionPresent:!!row?.txid,completed:!!p.status?.developer_completed,
      action:p.transaction?.txid||row?.txid?"Verify chain and complete existing payment; never resend":"Verify full app-wallet chain history before resuming or cancelling; absence of API txid alone is insufficient"});
  }
  console.log(JSON.stringify({incompleteCount:list.length,payments:result},null,2));
} catch {console.error("Read-only diagnostic could not finish; check Testnet configuration.");process.exitCode=1;}
finally {await db.$disconnect();}
