export const GIFT_EVENT_KINDS = ["gift_view","gift_auth_start","gift_sdk_missing","gift_auth_waiting","gift_auth_failed","gift_auth_verified","gift_session_missing","gift_claim_click","gift_claim_success","gift_claim_failed","gift_wallet_unavailable","gift_wrong_app","gift_duplicate","gift_claim_busy","gift_claim_review","gift_closed","gift_full"] as const;
export type GiftEvent = typeof GIFT_EVENT_KINDS[number];
let memoryId = "";
export function trackGift(kind: GiftEvent) {
  try {
    let visitor = "";
    try { visitor = localStorage.getItem("bunker_gift_vid") || ""; } catch { /* private browser */ }
    if (!/^[a-z0-9]{8,40}$/.test(visitor)) {
      visitor = memoryId ||= crypto.randomUUID().replace(/-/g, "");
      try { localStorage.setItem("bunker_gift_vid", visitor); } catch { /* session only */ }
    }
    const body = JSON.stringify({ kind, visitor, device: matchMedia("(pointer: coarse)").matches ? "phone" : "desktop" });
    fetch("/api/pi/gift-funnel", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true, credentials: "same-origin" }).catch(() => {});
  } catch { /* analytics must never block auth or payouts */ }
}
