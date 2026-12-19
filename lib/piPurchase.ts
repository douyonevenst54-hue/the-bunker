import { PI_PRICES } from "./pi";

// Pi Platform PaymentDTO, not SDK callback data. Do not grant on a callback alone.
export type PiPaymentDTO = {
  identifier: string; user_uid: string; amount: number | string;
  direction?: string; network?: string; metadata?: { kind?: unknown } | null;
  status?: { developer_approved?: boolean; developer_completed?: boolean; cancelled?: boolean; user_cancelled?: boolean; transaction_verified?: boolean };
  transaction?: { txid?: string; verified?: boolean } | null;
};

export function purchaseKind(p: PiPaymentDTO, paymentId: string, uid: string, network: "testnet" | "mainnet"): "pass30" | "supporter" | null {
  const kind = p.metadata?.kind;
  if (p.identifier !== paymentId || p.user_uid !== uid || p.direction !== "user_to_app"
      || p.network !== (network === "testnet" ? "Pi Testnet" : "Pi Network")
      || p.status?.cancelled || p.status?.user_cancelled) return null;
  if (kind !== "pass30" && kind !== "supporter") return null;
  const price = PI_PRICES[kind];
  // Reject nonnumeric/coerced values, zero/negative configuration and wrong prices.
  if (!Number.isFinite(price) || price <= 0 || (typeof p.amount !== "number" && (typeof p.amount !== "string" || !/^\d+(?:\.\d+)?$/.test(p.amount)))
      || Number(p.amount) !== price) return null;
  return kind;
}

export function verifiedPurchase(p: PiPaymentDTO, paymentId: string, uid: string, network: "testnet" | "mainnet", txid: string) {
  return purchaseKind(p, paymentId, uid, network) !== null && !!txid
    && p.status?.developer_approved === true && p.status?.developer_completed === true
    && p.status?.transaction_verified === true && p.transaction?.verified === true && p.transaction.txid === txid;
}
