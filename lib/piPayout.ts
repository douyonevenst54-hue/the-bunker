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

async function wallet() {
  const net = CHAIN[await piNetwork()];
  const seed = process.env[net.seedVar];
  if (!seed) throw new Error(`${net.seedVar} missing`);
  const sdk = await import("@stellar/stellar-sdk");
  return { net, sdk, server: new sdk.Horizon.Server(net.horizon), kp: sdk.Keypair.fromSecret(seed) };
}

/** After a crash mid-send: was a transaction for this payment already made from the app wallet? */
async function findSentTx(paymentId: string): Promise<string | null> {
  if (process.env.PI_A2U_FAKE_CHAIN === "1") return null;
  const { server, kp } = await wallet();
  const page = await server.transactions().forAccount(kp.publicKey()).order("desc").limit(100).call();
  return page.records.find((t) => t.memo === paymentId)?.hash ?? null;
}

/** Signs and submits the on-chain transfer from the app wallet. Returns the transaction id. */
async function sendOnChain(to: string, amount: number, paymentId: string): Promise<string> {
  if (process.env.PI_A2U_FAKE_CHAIN === "1") return `fake-tx-${paymentId}`; // tests only
  const { net, sdk, server, kp } = await wallet();
  const { TransactionBuilder, Operation, Asset, Memo } = sdk;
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

export type ClaimResult = { status: "completed"; txid: string } | { status: "busy" } | { status: "error"; error: string };

/**
 * How long a step may hold a payout before another request may take it over. Longer than the
 * 180 s on-chain time bound, so a send that old has either landed (and findSentTx sees it) or can never land.
 */
const LOCK_MS = 5 * 60 * 1000;

/**
 * Moves the payout from `from` to `to` in one conditional update, so only one request wins each step.
 * A row left in `to` for longer than LOCK_MS (a crashed request) can be taken over; `resumed` says so.
 */
async function lock(id: string, from: string, to: string): Promise<{ ok: boolean; resumed: boolean }> {
  if ((await prisma.piPayout.updateMany({ where: { id, status: from }, data: { status: to } })).count) return { ok: true, resumed: false };
  const stale = new Date(Date.now() - LOCK_MS);
  const r = await prisma.piPayout.updateMany({ where: { id, status: to, updatedAt: { lt: stale } }, data: { status: to } });
  return { ok: r.count === 1, resumed: r.count === 1 };
}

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
    // 2. Create the Pi payment once and save its id. Only the request holding "creating" may create it.
    let payment: PiPaymentDTO;
    if (!row.paymentId) {
      if (!(await lock(row.id, "pending", "creating")).ok) return { status: "busy" };
      try {
        payment = await pi("", { payment: { amount, memo, metadata: { kind }, uid: player.piUid } });
      } catch (e) {
        await prisma.piPayout.updateMany({ where: { id: row.id, status: "creating" }, data: { status: "pending" } }); // let a retry try again
        throw e;
      }
      row = await prisma.piPayout.update({ where: { id: row.id }, data: { paymentId: payment.identifier, status: "created" } });
    } else {
      payment = await pi(`/${row.paymentId}`);
    }
    // 3. Send on-chain once. If a transaction is already known, reuse it.
    let txid = row.txid ?? payment.transaction?.txid ?? null;
    if (!txid) {
      if (!payment.to_address) throw new Error("Pi didn't return the recipient wallet");
      if (process.env.PI_A2U_FAKE_CHAIN !== "1") await wallet(); // fail early (missing key) before taking the send lock
      // Only the request that moves the row to "submitting" sends. Another one in flight → busy.
      const sending = await lock(row.id, "created", "submitting");
      if (!sending.ok) return { status: "busy" };
      // A send that was interrupted: only resend if the chain shows nothing for this payment.
      if (sending.resumed) txid = await findSentTx(row.paymentId!);
      if (!txid) txid = await sendOnChain(payment.to_address, amount, row.paymentId!);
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
