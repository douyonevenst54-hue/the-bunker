import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "./db";
import { piApiKey, piNetwork, piApp } from "./edition";
import { fakeChain, payoutSeedVar } from "./piAccess";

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
  // The App Studio listing never pays out: it has no reward wallet of its own (lib/piAccess.ts).
  if ((await piApp()) === "studio") return false;
  return process.env.PI_A2U_REWARD === "all" || (await piNetwork()) === "testnet";
}

export const CHRISTMAS_CAMPAIGN = "christmas_2026";
export const CHRISTMAS_REWARD = { kind: "christmas_2026_reward", amount: 0.1, memo: "THE BUNKER: Christmas Testnet gift" } as const;
export const CHRISTMAS_LIMIT = 100;
const giftLimit = () => process.env.PI_CHRISTMAS_TESTNET === "pilot" ? 1 : CHRISTMAS_LIMIT;
export async function christmasRemaining() {
  return Math.max(0, giftLimit() - await prisma.piPayout.count({ where: { campaign: CHRISTMAS_CAMPAIGN, giftRecipientHash: { not: null } } }));
}
/** No override for Mainnet; closed by default. Use the paired Developer Portal Testnet only. */
export async function christmasEnabled(piUid?: string | null, now = new Date(), piUsername?: string | null): Promise<boolean> {
  const mode = process.env.PI_CHRISTMAS_TESTNET;
  const pilotUid = process.env.PI_CHRISTMAS_PILOT_UID?.trim();
  const pilotUsername = process.env.PI_CHRISTMAS_PILOT_USERNAME?.trim().toLowerCase();
  // Only the Pi-verified session username may identify the designated pilot. A configured UID takes precedence.
  const selected = !!piUid && (pilotUid ? piUid === pilotUid : !!pilotUsername && piUsername?.toLowerCase() === pilotUsername);
  const enabled = mode === "1" || (mode === "pilot" && selected);
  return enabled
    && (fakeChain(process.env)
      ? (process.env.BUNKER_ISOLATED_PREVIEW_DB === "1" && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(PI_API))
      : PI_API === "https://api.minepi.com")
    && now >= new Date("2026-12-19T05:00:00Z") && now < new Date("2026-12-27T05:00:00Z")
    && (await piApp()) === "testnet" && (await piNetwork()) === "testnet";
}

type PiPaymentDTO = { identifier: string; created_at?: string; memo?: string; metadata?: Record<string, unknown>; user_uid?: string; amount?: number; direction?: string; network?: string; to_address?: string; from_address?: string; status?: { developer_completed?: boolean; transaction_verified?: boolean; cancelled?: boolean; user_cancelled?: boolean }; transaction?: { txid?: string; verified?: boolean } | null };

class PiApiError extends Error {
  constructor(readonly apiCode: string, readonly ongoingId?: string) {
    super("Pi API: " + apiCode);
  }
}
async function pi(path: string, body?: unknown): Promise<PiPaymentDTO> {
  const key = await piApiKey();
  if (!key) throw new Error("Pi API key missing");
  const r = await fetch(`${PI_API}/v2/payments${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store",
  });
  if (!r.ok) {
    const details = await r.json().catch(() => null);
    const code = typeof details?.error === "string" && /^[a-z_]+$/.test(details.error) ? details.error : "unknown";
    const id = details?.payment?.identifier;
    throw new PiApiError(code, typeof id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : undefined);
  }
  return r.json();
}

async function wallet() {
  const network = await piNetwork();
  const net = CHAIN[network];
  // Each app pays only from its own network's wallet; a mismatch means no wallet at all.
  if (payoutSeedVar(await piApp(), network) !== net.seedVar) throw new Error("This Pi app has no reward wallet");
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
  if (fakeChain(process.env)) return null;
  const { server, kp } = await wallet();
  const page = await server.transactions().forAccount(kp.publicKey()).order("desc").limit(100).call();
  return page.records.find((t) => t.memo === paymentId)?.hash ?? null;
}

/** Horizon's error body says why a transaction failed (e.g. op_no_destination); keep that, not just "400". */
async function noPriorTransfer(payment: PiPaymentDTO): Promise<boolean> {
  if (payment.transaction != null || payment.status?.developer_completed || payment.status?.transaction_verified) return false;
  if (fakeChain(process.env)) return process.env.BUNKER_ISOLATED_PREVIEW_DB === "1";
  const created = Date.parse(payment.created_at ?? "");
  if (!Number.isFinite(created)) return false;
  const { server, kp } = await wallet();
  if (kp.publicKey() !== payment.from_address) return false;
  // Scan the app wallet history back past payment creation, failing closed if bounded scan is insufficient.
  let page = await server.transactions().forAccount(kp.publicKey()).order("desc").limit(100).call();
  for (let i = 0; i < 20; i++) {
    for (const tx of page.records) {
      if (tx.memo === payment.identifier) return false;
      const at = Date.parse(tx.created_at);
      if (!Number.isFinite(at)) return false;
      if (at < created - 60000) return true;
    }
    if (page.records.length < 100) return true;
    page = await page.next();
  }
  return false;
}

function chainError(e: unknown): Error {
  const codes = (e as { response?: { data?: { extras?: { result_codes?: unknown } } } })?.response?.data?.extras?.result_codes;
  return new Error(codes ? `chain: ${JSON.stringify(codes)}` : (e as Error).message);
}

/** Does the player's Testnet wallet exist on-chain yet? A payment to a wallet that was never activated fails. */
async function walletExists(address: string): Promise<boolean> {
  if (fakeChain(process.env)) return !address.endsWith("NOWALLET");
  const { server } = await wallet();
  try { await server.loadAccount(address); return true; }
  catch (e) { if ((e as { response?: { status?: number } })?.response?.status === 404) return false; throw chainError(e); }
}

/** Signs and submits the on-chain transfer from the app wallet. Returns the transaction id. */
async function sendOnChain(to: string, amount: number, paymentId: string): Promise<string> {
  if (fakeChain(process.env)) return `fake-tx-${paymentId}`; // tests only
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

export type ClaimResult = { status: "completed"; txid: string } | { status: "error"; error: string; code?: "noWallet" | "wrongWallet" | "otherApp" | "giftFull" | "giftClosed" | "giftBusy" | "giftReview" | "giftDuplicateWallet" };

/** Atomic slot reservation; concurrent claims cannot exceed the campaign cap. */
export async function claimChristmas(player: { id: string; piUid: string; piUsername?: string | null }): Promise<ClaimResult> {
  if (!(await christmasEnabled(player.piUid, new Date(), player.piUsername))) return { status: "error", error: "Campaign closed", code: "giftClosed" };
  const where = { piUid_kind: { piUid: player.piUid, kind: CHRISTMAS_REWARD.kind } };
  let reserved;
  for (let retry = 0; retry < 3; retry++) {
    try {
      reserved = await prisma.$transaction(async tx => {
        // Honor any earlier campaign record made with the legacy Room 1 kind; never issue a second gift.
        const current = await tx.piPayout.findFirst({ where: { piUid: player.piUid, campaign: CHRISTMAS_CAMPAIGN } });
        if (current) return current;
        const conflict = await tx.piPayout.findUnique({ where });
        if (conflict) return conflict;
        const used = await tx.piPayout.count({ where: { campaign: CHRISTMAS_CAMPAIGN, giftRecipientHash: { not: null } } });
        if (used >= giftLimit()) return null;
        return tx.piPayout.create({ data: {
          playerId: player.id, piUid: player.piUid, kind: CHRISTMAS_REWARD.kind, amount: CHRISTMAS_REWARD.amount, campaign: CHRISTMAS_CAMPAIGN,
        } });
      }, { isolationLevel: "Serializable" });
      break;
    } catch (e) {
      if (!["P2034", "P2002"].includes((e as {code?: string}).code ?? "")) throw e;
    }
  }
  if (reserved === undefined) return { status: "error", error: "Please try again", code: "giftBusy" };
  if (!reserved) return { status: "error", error: "All slots reserved", code: "giftFull" };
  if (reserved.campaign !== CHRISTMAS_CAMPAIGN) return { status: "error", error: "Existing reward record requires review", code: "giftReview" };
  if (reserved.status === "completed") return { status: "completed", txid: reserved.txid ?? "" };
  // Lock survives a server crash. An administrator must reconcile a stuck claim before releasing it.
  const locked = await prisma.piPayout.updateMany({ where: { id: reserved.id, giftClaimLocked: false }, data: { giftClaimLocked: true } });
  if (!locked.count) return { status: "error", error: "Reward already processing", code: "giftBusy" };
  try { return await payRoom1Reward(player, false, true, reserved.kind === CHRISTMAS_REWARD.kind ? CHRISTMAS_REWARD.kind : ROOM1_REWARD.kind); }
  finally { await prisma.piPayout.updateMany({ where: { id: reserved.id }, data: { giftClaimLocked: false } }); }
}

/**
 * Pays the Room 1 reward to this Pi player, exactly once. Safe to call again after a crash or timeout:
 * it resumes from the saved state instead of starting a second payout.
 */
export async function payRoom1Reward(player: { id: string; piUid: string; piUsername?: string | null }, retried = false, giftLocked = false, rewardKind: typeof ROOM1_REWARD.kind | typeof CHRISTMAS_REWARD.kind = ROOM1_REWARD.kind): Promise<ClaimResult> {
  const { kind, amount, memo } = rewardKind === CHRISTMAS_REWARD.kind ? CHRISTMAS_REWARD : ROOM1_REWARD;
  // 1. Reserve the payout (unique per Pi account + kind) before anything irreversible.
  let row = await prisma.piPayout.findUnique({ where: { piUid_kind: { piUid: player.piUid, kind } } });
  if (!row) {
    try { row = await prisma.piPayout.create({ data: { playerId: player.id, piUid: player.piUid, kind, amount } }); }
    catch { row = await prisma.piPayout.findUnique({ where: { piUid_kind: { piUid: player.piUid, kind } } }); }
  }
  if (!row) return { status: "error", error: "Could not reserve payout" };
  if (row.status === "completed") return { status: "completed", txid: row.txid ?? "" };
  const gift = row.campaign === CHRISTMAS_CAMPAIGN;
  if (gift && (!giftLocked || !(await christmasEnabled(player.piUid, new Date(), player.piUsername)))) return { status: "error", error: "Use the Christmas claim", code: "giftClosed" };
  const payoutMemo = gift ? "THE BUNKER: Christmas Testnet gift" : memo;

  try {
    // 2. Create the Pi payment once and save its id.
    let payment: PiPaymentDTO;
    // For a Christmas gift, a cancelled payment with possible chain activity must be reconciled manually.
    // The existing Room 1 retry policy is left unchanged.
    if (row.paymentId) {
      const old = await pi(`/${row.paymentId}`);
      if (old.status?.cancelled) {
        if (gift && (row.txid || old.transaction?.txid || row.status === "submitting")) return { status: "error", error: "Prior transfer needs review", code: "giftReview" };
        row = await prisma.piPayout.update({ where: { id: row.id }, data: {
          paymentId: null, txid: null, status: "pending",
          error: `Pi cancelled payment ${row.paymentId}${row.txid ? ` (tx ${row.txid} was sent)` : ""}; retrying with a new payment`,
        } });
      }
    }
    if (!row.paymentId) {
      if (row.txid || (gift && row.status !== "pending")) return { status: "error", error: "Unlinked payout requires review", code: "giftReview" };
      try {
        payment = await pi("", { payment: { amount, memo: payoutMemo, metadata: { kind, ...(gift ? { campaign: CHRISTMAS_CAMPAIGN, payoutId: row.id } : {}) }, uid: player.piUid } });
      } catch (e) {
        if (!(e instanceof PiApiError) || e.apiCode !== "ongoing_payment_found") throw e;
        console.warn("[pi-a2u] ongoing_payment_found; reconciling Testnet claim");
        // An ongoing payment can belong to a different Pioneer or reward. Never cancel automatically.
        if (!gift || row.status !== "pending" || row.txid || row.giftRecipientHash) {
          return { status: "error", error: "Ongoing payment requires reconciliation", code: "giftReview" };
        }
        let ongoingId = e.ongoingId;
        if (!ongoingId) {
          const key = await piApiKey();
          const response = await fetch(PI_API + "/v2/payments/incomplete_server_payments", {
            headers: { Authorization: "Key " + key }, cache: "no-store", redirect: "error",
          });
          const list = response.ok ? (await response.json()).incomplete_server_payments : null;
          if (Array.isArray(list) && list.length === 1 && typeof list[0]?.identifier === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(list[0].identifier)) ongoingId = list[0].identifier;
        }
        if (!ongoingId) return { status: "error", error: "Ongoing payment ID unavailable", code: "giftReview" };
        const prior = await pi("/" + ongoingId);
        if (prior.identifier !== ongoingId || prior.direction !== "app_to_user"
          || prior.network !== "Pi Testnet" || prior.user_uid !== player.piUid
          || Number(prior.amount) !== amount || prior.memo !== payoutMemo
          || prior.metadata?.kind !== kind || prior.metadata?.campaign !== CHRISTMAS_CAMPAIGN
          || (prior.metadata?.payoutId !== undefined && prior.metadata.payoutId !== row.id)
          || !prior.to_address || !prior.status || prior.status.cancelled || prior.status.user_cancelled
          || !Number.isFinite(Date.parse(prior.created_at ?? ""))
          || Date.parse(prior.created_at!) < row.createdAt.getTime() - 60000
          || !(await noPriorTransfer(prior))) {
          return { status: "error", error: "Ongoing payment requires reconciliation", code: "giftReview" };
        }
        const owner = await prisma.piPayout.findUnique({ where: { paymentId: prior.identifier } });
        if (owner) return { status: "error", error: "Ongoing payment already linked", code: "giftReview" };
        payment = prior;
      }
      // Room 1 historically resumes an interrupted legacy row with no payment ID. Keep its existing state transition, while Christmas claims require pending state.
      const linked = await prisma.piPayout.updateMany({ where: { id: row.id, paymentId: null, status: row.status, txid: null }, data: { paymentId: payment.identifier, status: "created" } });
      if (!linked.count) return { status: "error", error: "Payment link changed; retry safely", code: "giftBusy" };
      row = await prisma.piPayout.findUniqueOrThrow({ where: { id: row.id } });
    } else {
      payment = await pi(`/${row.paymentId}`);
    }
    // A gift must be owned by the paired Testnet app and match the server-authorized account and amount.
    if (gift && (payment.identifier !== row.paymentId || payment.direction !== "app_to_user"
      || payment.network !== "Pi Testnet" || payment.user_uid !== player.piUid || Number(payment.amount) !== amount
      || payment.status?.cancelled || payment.status?.user_cancelled || !payment.to_address)) {
      return { status: "error", error: "Payment identity or network requires review", code: "giftReview" };
    }
    if (gift && row.giftRecipientHash && row.giftRecipientHash !== createHash("sha256").update(payment.to_address!).digest("hex")) {
      return { status: "error", error: "Recipient changed", code: "giftReview" };
    }
    // Adopt a previously sent transaction only for a wallet already reserved by this campaign.
    if (gift && (row.txid || payment.transaction?.txid) && !row.giftRecipientHash) {
      return { status: "error", error: "Unreserved transaction requires review", code: "giftReview" };
    }
    // 3. Send on-chain once. If a transaction is already known, reuse it.
    let txid = row.txid ?? payment.transaction?.txid ?? null;
    if (!txid) {
      if (!payment.to_address) throw new Error("Pi didn't return the recipient wallet");
      // A send that was interrupted: only resend if the chain shows nothing for this payment.
      if (row.status === "submitting") {
        txid = await findSentTx(row.paymentId!);
        if (gift && !txid) return { status: "error", error: "Transfer requires reconciliation", code: "giftReview" };
      }
    }
    if (!txid) {
      if (!fakeChain(process.env)) await wallet(); // fail early (missing key) before marking "submitting"
      if (!(await walletExists(payment.to_address!))) {
        await prisma.piPayout.update({ where: { id: row.id }, data: { status: "created", error: "Recipient Testnet wallet not activated" } });
        return { status: "error", error: "Recipient Testnet wallet not activated", code: "noWallet" };
      }
      if (gift) {
        const recipient = createHash("sha256").update(payment.to_address!).digest("hex");
        // Only an eligible, activated wallet consumes one of the 100 slots. Keep a reserved slot
        // after a possible send so a timeout cannot accidentally create an eleventh transfer.
        let allocated = false;
        for (let attempt = 0; attempt < 5; attempt++) {
          try {
            allocated = await prisma.$transaction(async tx => {
              const current = await tx.piPayout.findUniqueOrThrow({ where: { id: row!.id } });
              if (current.giftRecipientHash) return current.giftRecipientHash === recipient;
              if (await tx.piPayout.count({ where: { campaign: CHRISTMAS_CAMPAIGN, giftRecipientHash: { not: null } } }) >= giftLimit()) return false;
              await tx.piPayout.update({ where: { id: row!.id }, data: { giftRecipientHash: recipient } });
              return true;
            }, { isolationLevel: "Serializable" });
            break;
          } catch (e) {
            if ((e as {code?:string}).code === "P2002") return { status: "error", error: "Wallet already reserved", code: "giftDuplicateWallet" };
            if ((e as {code?:string}).code !== "P2034") throw e;
            if (attempt === 4) return { status: "error", error: "Please try again", code: "giftBusy" };
          }
        }
        if (!allocated) return { status: "error", error: "All slots reserved", code: "giftFull" };
      }
      // Pi only accepts the payment from this app's own wallet: never send from a different one.
      if (gift && !fakeChain(process.env) && !payment.from_address) return { status: "error", error: "Missing sender wallet", code: "giftReview" };
      if (!fakeChain(process.env) && payment.from_address) {
        const { kp } = await wallet();
        if (kp.publicKey() !== payment.from_address) {
          // The app wallet was replaced after this payment was created: the unsent payment is tied to the
          // old wallet. Cancel it and start a fresh one (once), which Pi creates from the current wallet.
          if (!gift && !retried && !row.txid) {
            await pi(`/${row.paymentId}/cancel`, {}).catch(() => {});
            await prisma.piPayout.update({ where: { id: row.id }, data: { paymentId: null, status: "pending", error: `App wallet changed; replaced payment ${row.paymentId}` } });
            return payRoom1Reward(player, true, giftLocked);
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
    const completed = payment.status?.developer_completed ? payment : await pi(`/${row.paymentId}/complete`, { txid });
    if (gift && (completed.identifier !== row.paymentId || completed.transaction?.txid !== txid
      || !completed.status?.developer_completed || !completed.status?.transaction_verified || !completed.transaction?.verified
      || completed.status?.cancelled || completed.status?.user_cancelled)) {
      return { status: "error", error: "Awaiting verified Pi completion", code: "giftReview" };
    }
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
