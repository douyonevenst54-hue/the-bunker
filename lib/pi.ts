/** What the Pi edition sells. Rooms 1–2 stay free; the Bunker Pass opens the rest. */
export const SUPPORT_AMOUNT = Number(process.env.PI_SUPPORT_AMOUNT ?? "1");
export const PASS_AMOUNT = Number(process.env.PI_PASS_AMOUNT ?? "4");
export const PASS_DAYS = 30;

/** Price of each product, by the kind sent in the payment's metadata. */
export const PI_PRICES: Record<string, number> = { supporter: SUPPORT_AMOUNT, pass30: PASS_AMOUNT };

/** New end date when a 30-day pass is added: from today, or from the current end if still running. */
export function extendPass(current: Date | null | undefined, now = new Date()): Date {
  const from = current && current > now ? current : now;
  return new Date(from.getTime() + PASS_DAYS * 864e5);
}

/** The parts of a Pi payment (from Pi's API) that decide whether it can be granted. */
export type PiPaymentCheck = {
  amount: number | string;
  metadata?: { kind?: string } | null;
  status?: { developer_approved?: boolean; transaction_verified?: boolean; cancelled?: boolean; user_cancelled?: boolean } | null;
  transaction?: { txid?: string } | null;
};

/** The product a payment buys, or null when its kind is unknown or its amount isn't that product's price. */
export function paidKind(p: PiPaymentCheck): string | null {
  const kind = p.metadata?.kind;
  if (typeof kind !== "string" || !Object.hasOwn(PI_PRICES, kind)) return null;
  return Number(p.amount) === PI_PRICES[kind] ? kind : null;
}

/** True only when Pi says we approved the payment, its blockchain transaction is verified, and nobody cancelled it. */
export function isVerifiedPayment(p: PiPaymentCheck): boolean {
  const s = p.status;
  return !!(s?.developer_approved && s.transaction_verified && !s.cancelled && !s.user_cancelled && p.transaction?.txid);
}
