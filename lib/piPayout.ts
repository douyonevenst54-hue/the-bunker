import "server-only";
import { prisma } from "./db";
import { piApiKey, piNetwork } from "./edition";

/**
 * App-to-user payouts (Pi "A2U"). Today: one Testnet reward, 0.1 Test-π for passing Room 1, once per Pi account.
 * The amount and the rule live here on the server; the browser can only ask to claim.
 * Secrets (PI_API_KEY_TESTNET / PI_API_KEY and PI_WALLET_SEED_TESTNET / PI_WALLET_SEED) stay server-side.
 */
export const ROOM1_REWARD = { kind: "room1_reward", amount: 0.1, room: "water", memo: "THE BUNKER: Room 1 reward" } as const;

const PI_API = process.env.PI_API_BASE ?? "https://api.minepi.com";
const CHAIN = {
  testnet: { horizon: "https://api.testnet.minepi.com", passphrase: "Pi Testnet", seedVar: "PI_WALLET_SEED_TESTNET" },
  mainnet: { horizon: "https://api.mainnet.minepi.com", passphrase: "Pi Network", seedVar: "PI_WALLET_SEED" },
} as const;

/** Rewards run on Testnet only, unless PI_A2U_REWARD=all (tests). */
export async function rewardsEnabled(): Promise<boolean> {
  return process.env.PI_A2U_REWARD === "all" || (await piNetwork()) === "testnet";
}

type PiPaymentDTO = { identifier: string; to_address?: string; status?: { developer_completed?: boolean; cancelled?: boolean }; transaction?: { txid?: string } | null };

async function pi(path: string, body?: unknown): Promise<PiPaymentDTO> {
  const key = await piApiKey();
  if (!key) throw new Error("Pi API key missing");
  const r = await fetch(`${PI_API}/v2/payments${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store",
  });
  if (!r.ok) throw new Error(`Pi API ${path || "create"} ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

/** Signs and submits the on-chain transfer from the app wallet. Returns the transaction id. */
async function sendOnChain(to: string, amount: number, paymentId: string): Promise<string> {
  if (process.env.PI_A2U_FAKE_CHAIN === "1") return `fake-tx-${paymentId}`; // tests only
  const net = CHAIN[await piNetwork()];
  const seed = process.env[net.seedVar];
  if (!seed) throw new Error(`${net.seedVar} missing`);
  const { Horizon, Keypair, TransactionBuilder, Operation, Asset, Memo } = await import("@stellar/stellar-sdk");
  const server = new Horizon.Server(net.horizon);
  const kp = Keypair.fromSecret(seed);
  const account = await server.loadAccount(kp.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: String(await server.fetchBaseFee()), networkPassphrase: net.passphrase, timebounds: await server.fetchTimebounds(180),
  })
    .addOperation(Operation.payment({ destination: to, asset: Asset.native(), amount: amount.toFixed(7) }))
    .addMemo(Memo.text(paymentId))
    .build();
  tx.sign(kp);
  const res = await server.submitTransaction(tx);
  return res.hash;
}

export type ClaimResult = { status: "completed"; txid: string } | { status: "error"; error: string };

/**
 * Pays the Room 1 reward to this Pi player, exactly once. Safe to call again after a crash or timeout:
 * it resumes from the saved state instead of starting a second payout.
 */
export async function payRoom1Reward(player: { id: string; piUid: string }): Promise<ClaimResult> {
  const { kind, amount, memo } = ROOM1_REWARD;
  // 1. Reserve the payout (unique per Pi account + kind) before anything irreversible.
  let row = await prisma.piPayout.findUnique({ where: { piUid_kind: { piUid: player.piUid, kind } } });
  if (!row) {
    try { row = await prisma.piPayout.create({ data: { playerId: player.id, piUid: player.piUid, kind, amount } }); }
    catch { row = await prisma.piPayout.findUnique({ where: { piUid_kind: { piUid: player.piUid, kind } } }); }
  }
  if (!row) return { status: "error", error: "Could not reserve payout" };
  if (row.status === "completed") return { status: "completed", txid: row.txid ?? "" };

  try {
    // 2. Create the Pi payment once and save its id.
    let payment: PiPaymentDTO;
    if (!row.paymentId) {
      payment = await pi("", { payment: { amount, memo, metadata: { kind }, uid: player.piUid } });
      row = await prisma.piPayout.update({ where: { id: row.id }, data: { paymentId: payment.identifier, status: "created" } });
    } else {
      payment = await pi(`/${row.paymentId}`);
    }
    // 3. Send on-chain once. If a transaction is already known, reuse it.
    let txid = row.txid ?? payment.transaction?.txid ?? null;
    if (!txid) {
      if (!payment.to_address) throw new Error("Pi didn't return the recipient wallet");
      if (row.status === "submitting") throw new Error("A previous send may be in flight; check the explorer before retrying");
      await prisma.piPayout.update({ where: { id: row.id }, data: { status: "submitting" } });
      txid = await sendOnChain(payment.to_address, amount, row.paymentId!);
      await prisma.piPayout.update({ where: { id: row.id }, data: { status: "submitted", txid } });
    }
    // 4. Tell Pi it's done.
    if (!payment.status?.developer_completed) await pi(`/${row.paymentId}/complete`, { txid });
    await prisma.piPayout.update({ where: { id: row.id }, data: { status: "completed", txid, error: null } });
    return { status: "completed", txid };
  } catch (e) {
    const error = (e as Error).message.slice(0, 300);
    await prisma.piPayout.update({ where: { id: row.id }, data: { error } }).catch(() => {});
    console.error("[pi-a2u]", row.id, error);
    return { status: "error", error };
  }
}
