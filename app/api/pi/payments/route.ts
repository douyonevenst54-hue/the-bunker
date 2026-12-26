import { NextResponse } from "next/server";
import { prisma, dbEnabled } from "@/lib/db";
import { getPlayer } from "@/lib/session";
import { isPiEdition, piApiKeys, piNetwork, piPaymentsOpen } from "@/lib/edition";

const PI_API = process.env.PI_API_BASE ?? "https://api.minepi.com";
import { extendPass } from "@/lib/pi";
import { purchaseKind, verifiedPurchase, type PiPaymentDTO } from "@/lib/piPurchase";


/** Calls Pi's payments API for one payment with the key of the app that owns it. */
function piClient(key: string, label: number) {
  return async function pi(path: string, body?: unknown) {
    const r = await fetch(`${PI_API}/v2/payments/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (!r.ok) {
      console.warn(`[pi-pay] key#${label} status=${r.status}`);
      throw new Error("Pi payments API rejected the request");
    }
    return r.json() as Promise<PiPaymentDTO>;
  };
}

/** Finds which of this host's Pi apps owns the payment (Pi only shows an app its own payments). */
async function openPayment(paymentId: string) {
  const keys = await piApiKeys();
  if (!keys.length) throw new Error("PI_API_KEY missing");
  let last: unknown = null;
  for (const [n, key] of keys.entries()) {
    const pi = piClient(key, n + 1);
    try { return { pi, p: await pi(paymentId) }; } catch (e) { last = e; }
  }
  throw last;
}

/** Atomic entitlement grant; provider completion and local grant can be retried independently. */
async function markComplete(p: PiPaymentDTO, txid: string, kind: "pass30" | "supporter", playerId: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      await prisma.$transaction(async (tx) => {
        const owner = await tx.player.findUnique({ where: { id: playerId } });
        if (!owner || owner.piUid !== p.user_uid) throw new Error("Payment owner changed");
        const prev = await tx.piPayment.findUnique({ where: { paymentId: p.identifier } });
        if (prev && (prev.piUid !== p.user_uid || prev.playerId !== playerId || prev.kind !== kind || prev.amount !== Number(p.amount))) {
          throw new Error("Payment binding changed");
        }
        if (prev?.status === "completed") {
          if (prev.txid !== txid) throw new Error("Transaction binding changed");
          return;
        }
        // One blockchain transaction pays for one purchase: never grant twice on the same txid.
        const reused = await tx.piPayment.findFirst({ where: { txid, NOT: { paymentId: p.identifier } }, select: { id: true } });
        if (reused) throw new Error("Transaction already used by another payment");
        await tx.piPayment.upsert({
          where: { paymentId: p.identifier },
          create: { paymentId: p.identifier, piUid: p.user_uid, playerId, amount: Number(p.amount), kind, status: "completed", txid },
          update: { status: "completed", txid },
        });
        if (kind === "pass30") await tx.player.update({ where: { id: playerId }, data: { piPassUntil: extendPass(owner.piPassUntil) } });
        else if (!owner.piSupporterAt) await tx.player.update({ where: { id: playerId }, data: { piSupporterAt: new Date() } });
      }, { isolationLevel: "Serializable" });
      return;
    } catch (e) {
      const code = (e as { code?: string })?.code;
      // Retry only the local atomic grant, not the provider's payment completion.
      // Immediate retries can repeatedly collide with the same concurrent callbacks.
      // The fresh transaction rechecks ownership, payment and txid bindings and the
      // latest entitlement each time. Other errors remain fail-closed.
      if (attempt >= 7 || (code !== "P2034" && code !== "P2002")) throw e;
      const delay = Math.min(20 * 2 ** attempt, 250);
      await new Promise<void>(resolve => setTimeout(resolve, delay + Math.floor(Math.random() * delay)));
    }
  }
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  if (!(await isPiEdition())) return fail("pi_only", 404);
  if (!dbEnabled) return fail("no_db", 503);
  const b = await req.json().catch(() => null);
  const action = b?.action, paymentId = b?.paymentId, txid = b?.txid;
  if (action !== "approve" && action !== "complete" && action !== "recover") return fail("bad_action", 400);
  if (typeof paymentId !== "string" || !/^[A-Za-z0-9_-]{6,80}$/.test(paymentId)) return fail("bad_payment", 400);
  if (action === "complete" && (typeof txid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(txid))) return fail("txid_required", 400);

  // New purchases stop here while this app's wallet is not connected; finishing or recovering a
  // payment that already exists stays possible so nobody is left with a paid, ungranted purchase.
  if (action === "approve" && !(await piPaymentsOpen())) return fail("payments_closed", 503);

  try {
    // Authenticate before contacting Pi, including incomplete-payment recovery.
    const player = await getPlayer();
    if (!player?.piUid) return fail("sign_in_with_pi", 401);
    const uid = player.piUid, network = await piNetwork();
    const { pi, p } = await openPayment(paymentId);
    if (p.user_uid !== uid) return fail("not_yours", 403);
    const kind = purchaseKind(p, paymentId, uid, network);
    if (!kind) return fail("bad_amount_or_payment", 400);

    if (action === "approve") {
      // The supporter badge is bought once: a second payment would charge for nothing.
      if (kind === "supporter" && player.piSupporterAt) return fail("already_supporter", 409);
      const approved = p.status?.developer_approved ? p : await pi(`${paymentId}/approve`, {});
      if (purchaseKind(approved, paymentId, uid, network) !== kind || approved.status?.developer_approved !== true) return fail("not_approved", 502);
      await prisma.piPayment.upsert({
        where: { paymentId },
        create: { paymentId, piUid: uid, playerId: player.id, amount: Number(p.amount), kind, status: "approved" },
        update: {},
      });
      return NextResponse.json({ ok: true });
    }

    const providerTx = p.transaction?.txid;
    if (action === "recover" && !providerTx) {
      // Never cancel a provider-completed payment or a payment with an existing transaction object.
      if (p.status?.developer_completed || p.transaction || p.status?.transaction_verified) return fail("payment_needs_review", 409);
      const cancelled = await pi(`${paymentId}/cancel`, {});
      if (cancelled.identifier !== paymentId || cancelled.user_uid !== uid || cancelled.status?.cancelled !== true
          || cancelled.transaction || cancelled.status?.developer_completed) return fail("payment_needs_review", 409);
      await prisma.piPayment.updateMany({ where: { paymentId, playerId: player.id, status: "approved" }, data: { status: "cancelled" } });
      return NextResponse.json({ ok: true, state: "cancelled" });
    }

    const submittedTx = action === "recover" ? providerTx : txid;
    if (typeof submittedTx !== "string" || !submittedTx || (providerTx && providerTx !== submittedTx) || p.status?.developer_approved !== true) return fail("invalid_transaction", 400);
    const finished = p.status?.developer_completed ? p : await pi(`${paymentId}/complete`, { txid: submittedTx });
    if (!verifiedPurchase(finished, paymentId, uid, network, submittedTx) || purchaseKind(finished, paymentId, uid, network) !== kind) return fail("unverified_payment", 409);
    // Even when Pi previously completed the payment, reconcile the local grant.
    await markComplete(finished, submittedTx, kind, player.id);
    return NextResponse.json({ ok: true, state: "completed" });
  } catch {
    console.error("[pi-pay] Payment operation failed; no new entitlement granted");
    return fail("pi_error", 502);
  }
}
