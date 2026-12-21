"use client";
import { useEffect, useState } from "react";
import { useLang } from "./LangProvider";
import { GiftConnect } from "./PiAuth";
import { trackGift } from "@/lib/gift-funnel";
export function useGiftRemaining(initial: number, active = true) {
  const [remaining, setRemaining] = useState(initial);
  useEffect(() => {
    if (!active) return;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/pi/gift-funnel", { cache: "no-store" });
        if (r.ok) { const data = await r.json(); if (typeof data.remaining === "number") setRemaining(data.remaining); }
      } catch { /* retain last known count */ }
    };
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [active]);
  useEffect(() => setRemaining(initial), [initial]);
  return remaining;
}
export default function GiftInvitation({ initialRemaining }: { initialRemaining: number }) {
  const { lang } = useLang();
  const ht = lang === "ht";
  const remaining = useGiftRemaining(initialRemaining);
  useEffect(() => { trackGift("gift_view"); }, []);
  return <section className="card" style={{ marginTop: 14, borderColor: "var(--amber, #ffad36)" }}>
    <div className="stage">{ht ? "🎄 Kado Nwèl: 0.1 Test-π" : "🎄 Christmas gift: 0.1 Test-π"}</div>
    <h2 style={{ margin: "8px 0" }}>{remaining} {ht ? "kado ki rete" : "gifts remaining"}</h2>
    <p>{ht ? "Pa bezwen fini Chanm 1. Yon kado pa bous Testnet." : "No Room 1 completion required. One gift per eligible Testnet wallet."}</p>
    {remaining > 0 ? <GiftConnect /> : <p role="status">{ht ? "Tout kado yo rezève." : "All gift places are reserved."}</p>}
    <p className="note">{ht ? "Testnet sèlman. Pa gen valè lajan." : "Testnet only. No monetary value."}</p>
  </section>;
}
