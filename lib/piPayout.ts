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

type PiPaymentDTO = { identifier: string; to_address?: string; from_address?: string; status?: { developer_completed?: boolean; cancelled?: boolean }; transaction?: { txid?: string } | null };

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
  const seed = (process.env[net.seedVar] ?? "").trim();
  if (!seed) throw new Error(`${net.seedVar} missing`);
  const sdk = await import("@stellar/stellar-sdk");
  let kp;
  try { kp = sdk.Keypair.fromSecret(seed); }
  catch {
    // Never log the value: only its shape, so the owner can see what was pasted by mistake.
    console.error(`[pi-payout] ${net.seedVar} is not a valid wallet secret: startsWithS=${seed.startsWith("S")} startsWithG=${seed.startsWith("G")} length=${seed.length} words=${seed.split(/\s+/).length}`);
    throw new Error(`${net.seedVar} is not a valid wallet secret`);
  }
  return { net, sdk, server: new sdk.Horizon.Server(net.horizon), kp };
}

/** After a crash mid-send: was a transaction for this payment already made from the app wallet? */
async function findSentTx(paymentId: string): Promise<string | null> {
  if (process.env.PI_A2U_FAKE_CHAIN === "1") return null;
  const { server, kp } = await wallet();
  const page = await server.transactions().forAccount(kp.publicKey()).order("desc").limit(100).call();
  return page.records.find((t) => t.memo === paymentId)?.hash ?? null;
}

/** Horizon's error body says why a transaction failed (e.g. op_no_destination); keep that, not just "400". */
function chainError(e: unknown): Error {
  const codes = (e as { response?: { data?: { extras?: { result_codes?: unknown } } } })?.response?.data?.extras?.result_codes;
  return new Error(codes ? `chain: ${JSON.stringify(codes)}` : (e as Error).message);
}

/** Does the player's Testnet wallet exist on-chain yet? A payment to a wallet that was never activated fails. */
async function walletExists(address: string): Promise<boolean> {
  if (process.env.PI_A2U_FAKE_CHAIN === "1") return !address.endsWith("NOWALLET");
  const { server } = await wallet();
  try { await server.loadAccount(address); return true; }
  catch (e) { if ((e as { response?: { status?: number } })?.response?.status === 404) return false; throw chainError(e); }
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
  try { return (await server.submitTransaction(tx)).hash; }
  catch (e) { throw chainError(e); }
}

export type ClaimResult = { status: "completed"; txid: string } | { status: "error"; error: string; code?: "noWallet" | "wrongWallet" | "otherApp" };

/**
 * Pays the Room 1 reward to this Pi player, exactly once. Safe to call again after a crash or timeout:
 * it resumes from the saved state instead of starting a second payout.
 */
export async function payRoom1Reward(player: { id: string; piUid: string }, retried = false): Promise<ClaimResult> {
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
    // Pi cancelled the earlier payment (e.g. it timed out): start a fresh one. A previous on-chain send, if any,
    // is noted in `error`; on Testnet a second 0.1 Test-π is harmless and Pi only counts completed payments.
    if (row.paymentId) {
      const old = await pi(`/${row.paymentId}`);
      if (old.status?.cancelled) {
        row = await prisma.piPayout.update({ where: { id: row.id }, data: {
          paymentId: null, txid: null, status: "pending",
          error: `Pi cancelled payment ${row.paymentId}${row.txid ? ` (tx ${row.txid} was sent)` : ""}; retrying with a new payment`,
        } });
      }
    }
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
      // A send that was interrupted: only resend if the chain shows nothing for this payment.
      if (row.status === "submitting") txid = await findSentTx(row.paymentId!);
    }
    if (!txid) {
      if (process.env.PI_A2U_FAKE_CHAIN !== "1") await wallet(); // fail early (missing key) before marking "submitting"
      if (!(await walletExists(payment.to_address!))) {
        await prisma.piPayout.update({ where: { id: row.id }, data: { status: "created", error: "Recipient Testnet wallet not activated" } });
        return { status: "error", error: "Recipient Testnet wallet not activated", code: "noWallet" };
      }
      // Pi only accepts the payment from this app's own wallet: never send from a different one.
      if (process.env.PI_A2U_FAKE_CHAIN !== "1" && payment.from_address) {
        const { kp } = await wallet();
        if (kp.publicKey() !== payment.from_address) {
          // The app wallet was replaced after this payment was created: the unsent payment is tied to the
          // old wallet. Cancel it and start a fresh one (once), which Pi creates from the current wallet.
          if (!retried && !row.txid) {
            await pi(`/${row.paymentId}/cancel`, {}).catch(() => {});
            await prisma.piPayout.update({ where: { id: row.id }, data: { paymentId: null, status: "pending", error: `App wallet changed; replaced payment ${row.paymentId}` } });
            return payRoom1Reward(player, true);
          }
          console.error(`[pi-payout] wallet seed is for ${kp.publicKey().slice(0, 6)}…, but this app's wallet is ${payment.from_address.slice(0, 6)}…`);
          await prisma.piPayout.update({ where: { id: row.id }, data: { status: "created", error: "Server wallet does not match the app wallet" } });
          return { status: "error", error: "Server wallet does not match the app wallet", code: "wrongWallet" };
        }
      }
      await prisma.piPayout.update({ where: { id: row.id }, data: { status: "submitting" } });
      txid = await sendOnChain(payment.to_address!, amount, row.paymentId!);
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
    // Pi doesn't know this Pioneer in the Testnet app: they signed in through another Pi app (App Studio).
    if (/user_not_found/.test(error)) return { status: "error", error, code: "otherApp" };
    return { status: "error", error };
  }
}
