import { NextResponse } from "next/server";
import { prisma, dbEnabled } from "@/lib/db";
import { getPlayer } from "@/lib/session";
import { isPiEdition, piApiKeys } from "@/lib/edition";

const PI_API = process.env.PI_API_BASE ?? "https://api.minepi.com";
import { PI_PRICES, extendPass } from "@/lib/pi";

type PiPaymentDTO = {
  identifier: string; user_uid: string; amount: number | string; memo?: string;
  metadata?: { kind?: string } | null;
  status?: { developer_approved?: boolean; developer_completed?: boolean; cancelled?: boolean; user_cancelled?: boolean; transaction_verified?: boolean };
  transaction?: { txid?: string } | null;
};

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
      const body = (await r.text().catch(() => "")).slice(0, 200);
      console.log(`[pi-pay] ${path.replace(/^[^/]+/, "<id>")} key#${label} status=${r.status} ${body}`);
      throw new Error(`pi ${path} ${r.status}`);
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

/** Records a finished payment and grants what was bought, exactly once per payment. */
async function markComplete(p: PiPaymentDTO, txid: string) {
  const kind = p.metadata?.kind ?? "supporter";
  await prisma.$transaction(async (tx) => {
    const prev = await tx.piPayment.findUnique({ where: { paymentId: p.identifier } });
    if (prev?.status === "completed") return; // already granted
    const owner = await tx.player.findUnique({ where: { piUid: p.user_uid } });
    await tx.piPayment.upsert({
      where: { paymentId: p.identifier },
      create: { paymentId: p.identifier, piUid: p.user_uid, playerId: owner?.id ?? null, amount: Number(p.amount), kind, status: "completed", txid },
      update: { status: "completed", txid },
    });
    if (!owner) return;
    if (kind === "pass30") await tx.player.update({ where: { id: owner.id }, data: { piPassUntil: extendPass(owner.piPassUntil) } });
    else if (!owner.piSupporterAt) await tx.player.update({ where: { id: owner.id }, data: { piSupporterAt: new Date() } });
  });
}

/**
 * Server side of a Pi payment.
 *  approve  — the signed-in Pioneer's own supporter payment, for the right amount
 *  complete — after the blockchain transaction (txid), finish it and grant the badge
 *  recover  — an incomplete payment found at sign-in: finish it if paid, cancel it if not
 */
export async function POST(req: Request) {
  if (!(await isPiEdition())) return NextResponse.json({ error: "pi_only" }, { status: 404 });
  if (!dbEnabled) return NextResponse.json({ error: "no_db" }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  const action = String(b.action ?? ""), paymentId = String(b.paymentId ?? ""), txid = b.txid ? String(b.txid) : null;
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(paymentId)) return NextResponse.json({ error: "bad_payment" }, { status: 400 });

  try {
    const { pi, p } = await openPayment(paymentId);
    if (action === "recover") {
      // Pi only returns this app's payments for our key; the badge goes to whoever paid.
      if (p.status?.developer_completed) return NextResponse.json({ ok: true, state: "done" });
      if (p.transaction?.txid) { await pi(`${paymentId}/complete`, { txid: p.transaction.txid }); await markComplete(p, p.transaction.txid); return NextResponse.json({ ok: true, state: "completed" }); }
      await pi(`${paymentId}/cancel`, {});
      await prisma.piPayment.updateMany({ where: { paymentId }, data: { status: "cancelled" } });
      return NextResponse.json({ ok: true, state: "cancelled" });
    }

    const player = await getPlayer();
    if (!player?.piUid) return NextResponse.json({ error: "sign_in_with_pi" }, { status: 401 });
    if (p.user_uid !== player.piUid) return NextResponse.json({ error: "not_yours" }, { status: 403 });

    if (action === "approve") {
      const kind = String(p.metadata?.kind ?? "");
      if (!(kind in PI_PRICES) || Number(p.amount) !== PI_PRICES[kind]) return NextResponse.json({ error: "bad_amount" }, { status: 400 });
      if (!p.status?.developer_approved) await pi(`${paymentId}/approve`, {});
      await prisma.piPayment.upsert({
        where: { paymentId },
        create: { paymentId, piUid: p.user_uid, playerId: player.id, amount: Number(p.amount), kind, status: "approved" },
        update: {},
      });
      return NextResponse.json({ ok: true });
    }
    if (action === "complete") {
      if (!txid) return NextResponse.json({ error: "txid_required" }, { status: 400 });
      if (!p.status?.developer_completed) await pi(`${paymentId}/complete`, { txid });
      await markComplete(p, txid);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "bad_action" }, { status: 400 });
  } catch (e) {
    console.error("pi payment failed", e);
    return NextResponse.json({ error: "pi_error" }, { status: 502 });
  }
}
