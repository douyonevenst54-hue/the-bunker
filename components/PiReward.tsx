"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { trackGift, type GiftEvent } from "@/lib/gift-funnel";
import { useGiftRemaining } from "./GiftInvitation";
import { GiftConnect } from "./PiAuth";
import Link from "next/link";
import { useLang } from "./LangProvider";

const U = {
  en: {
    title: "🎁 Testnet reward: 0.1 Test-π", todo: "Pass Room 1 (Water) to claim 0.1 Test-π from THE BUNKER, once per Pi account.",
    play: "Play Room 1", claim: "Claim 0.1 Test-π", busy: "Sending…", done: "Sent! 0.1 Test-π is on its way to your Pi wallet.",
    claimed: "You already received your Room 1 reward. Thank you for testing!", err: "The payout didn't go through. Try again in a minute.",
    noWallet: "Your Pi Testnet wallet isn't activated yet. In the Pi app, open Wallet, switch to Testnet and unlock or create your Testnet wallet, then come back and tap Claim again.",
    otherApp: "This reward is paid by THE BUNKER's Testnet app. Open thebunker7670.pinet.com in the Pi Browser, sign in there, then tap Claim again (your progress stays).",
    note: "Test-π has no real value. This helps us test THE BUNKER on Pi Testnet.",
  },
  ht: {
    title: "🎁 Rekonpans Testnet: 0.1 Test-π", todo: "Pase Chanm 1 (Dlo) pou resevwa 0.1 Test-π nan men THE BUNKER, yon sèl fwa pa kont Pi.",
    play: "Jwe Chanm 1", claim: "Resevwa 0.1 Test-π", busy: "N ap voye…", done: "Voye! 0.1 Test-π ap rive nan bous Pi ou.",
    claimed: "Ou deja resevwa rekonpans Chanm 1 ou. Mèsi paske w ap teste!", err: "Peman an pa pase. Eseye ankò nan yon minit.",
    noWallet: "Bous Pi Testnet ou a poko aktive. Nan aplikasyon Pi a, louvri Wallet, chanje pou Testnet epi debloke oswa kreye bous Testnet ou, apre sa tounen epi peze Resevwa ankò.",
    otherApp: "Se aplikasyon Testnet THE BUNKER a ki peye rekonpans sa a. Louvri thebunker7670.pinet.com nan Pi Browser, konekte la, epi peze Resevwa ankò (pwogrè ou rete).",
    note: "Test-π pa gen vrè valè. Sa ede nou teste THE BUNKER sou Pi Testnet.",
  },
} as const;

/** Testnet only: claim the Room 1 reward (app-to-user payment). The server decides eligibility and amount. */
export default function PiReward({ passed, claimed, christmas = false, initialRemaining = 0 }: { passed: boolean; claimed: boolean; christmas?: boolean; initialRemaining?: number }) {
  const { lang } = useLang();
  const u = U[lang];
  const router = useRouter();
  const remaining = useGiftRemaining(initialRemaining, christmas);
  const inFlight = useRef(false);
  useEffect(() => { if (christmas) trackGift("gift_view"); }, [christmas]);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error" | "noWallet" | "otherApp" | "giftFull" | "giftClosed" | "giftBusy" | "giftReview" | "giftDuplicateWallet" | "piOnly">(claimed ? "done" : "idle");
  async function claim() {
    if (inFlight.current) return;
    inFlight.current = true;
    if (christmas) trackGift("gift_claim_click");
    setState("busy");
    try {
      const r = await fetch("/api/pi/reward", { method: "POST", ...(christmas ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: "christmas" }) } : {}) });
      if (r.ok) { if (christmas) { trackGift("gift_claim_success"); router.refresh(); } setState("done"); return; }
      const code = (await r.json().catch(() => ({})))?.error;
      if (christmas) {
        const events: Record<string, GiftEvent> = { noWallet: "gift_wallet_unavailable", otherApp: "gift_wrong_app", giftDuplicateWallet: "gift_duplicate", giftBusy: "gift_claim_busy", giftReview: "gift_claim_review", giftClosed: "gift_closed", giftFull: "gift_full", piOnly: "gift_session_missing" };
        trackGift(events[code] ?? "gift_claim_failed");
      }
      setState(["giftFull", "giftClosed", "giftBusy", "giftReview", "giftDuplicateWallet"].includes(code) ? code : code === "otherApp" ? "otherApp" : code === "noWallet" ? "noWallet" : code === "piOnly" ? "piOnly" : "error");
    } catch { if (christmas) trackGift("gift_claim_failed"); setState("error"); }
    finally { inFlight.current = false; }
  }
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="stage">{christmas ? (lang === "ht" ? "🎄 Kado Nwèl: 0.1 Test-π" : "🎄 Christmas gift: 0.1 Test-π") : u.title}</div>
      {christmas && <h2 style={{ margin: "8px 0" }}>{remaining} {lang === "ht" ? "kado ki rete" : "gifts remaining"}</h2>}
      {christmas && <p>{lang === "ht" ? "Pou 100 premye patisipan Testnet ki kalifye. Ou pa bezwen fini Chanm 1. Yon kado 0.1 Test-π pa bous, separe ak rekonpans Chanm 1; se pa lajan reyèl." : "For the first 100 eligible Testnet participants. No Room 1 completion required. One 0.1 Test-Pi gift per wallet, separate from the Room 1 reward; no real value."}</p>}
      {state === "done" ? <p className="ok-msg">✅ {claimed ? (christmas ? (lang === "ht" ? "Ou deja resevwa kado Nwèl ou." : "You already received your Christmas gift.") : u.claimed) : u.done}</p>
        : !passed && !christmas ? (<><p>{u.todo}</p><Link className="btn ghost" href="/room/water">{u.play}</Link></>)
        : (<><button className="btn" disabled={state === "busy" || state === "giftReview"} onClick={claim}>{state === "busy" ? u.busy : christmas && state === "noWallet" ? (lang === "ht" ? "Eseye ankò apre aktivasyon" : "Retry after wallet activation") : u.claim}</button>
          {state.startsWith("gift") && <p className="note" role="status">{lang === "ht" ? (state === "giftReview" ? "Gen yon peman Testnet ki bezwen verifikasyon. Pa eseye ankò jiskaske sipò konfime li rezoud. Pwogrè ou rete." : "Kado a pa disponib oswa li bezwen verifikasyon. Tanpri eseye ankò si li poko trete.") : state === "giftFull" ? "All 100 gift places are reserved." : state === "giftClosed" ? "The Christmas campaign is closed." : state === "giftBusy" ? "Your claim is being processed. Check again shortly." : state === "giftDuplicateWallet" ? "This Testnet wallet has already been reserved for a gift." : "An existing Testnet payment needs review. Your progress is saved. Please wait for support to confirm resolution before retrying."}</p>}
          {state === "piOnly" && <p className="note" role="status">{lang === "ht" ? "Koneksyon an ekspire. Retounen nan Pi Browser epi konekte ankò." : "Pi sign-in expired. Reload in Pi Browser and sign in again."} <a href="https://thebunker7670.pinet.com" target="_top">thebunker7670.pinet.com</a></p>}
          {christmas && (state === "piOnly" || state === "otherApp") && <GiftConnect />}
          {christmas && state === "noWallet" && <div role="status" className="note">
            <strong>{lang === "ht" ? "Bous Testnet ou a poko aktive" : "Your Testnet wallet is not activated"}</strong>
            <ol>
              <li>{lang === "ht" ? "Nan Pi Browser, ouvri aplikasyon ofisyèl Wallet la." : "In Pi Browser, open the official Wallet app."}</li>
              <li>{lang === "ht" ? "Chwazi Pi Testnet nan meni rezo a, epi debloke bous ou." : "Select Pi Testnet in the network menu and unlock your wallet."}</li>
              <li>{lang === "ht" ? "Si bous la poko aktive, sèvi ak faucet Testnet la pou mande Test-Pi gratis." : "If your wallet is not activated, use the Testnet faucet to request free Test-Pi."}</li>
              <li>{lang === "ht" ? "Retounen nan THE BUNKER epi eseye reklame kado a ankò." : "Return to THE BUNKER and retry your gift claim."} <a href="https://thebunker7670.pinet.com" target="_top">thebunker7670.pinet.com</a></li>
            </ol>
            <p>{lang === "ht" ? "Pa voye Pi reyèl, pa peye okenn frè pou kado a epi pa pataje fraz sekrè bous ou. Si pwoblèm nan kontinye, kontakte sipò." : "Do not send real Pi, pay a fee to claim, or share your wallet passphrase. If this continues, contact support."}</p>
          </div>}
          {(state === "error" || (!christmas && state === "noWallet") || state === "otherApp") && <p className="note" role="status" style={{ color: "var(--bad)" }}>{state === "noWallet" ? u.noWallet : state === "otherApp" ? u.otherApp : christmas ? (lang === "ht" ? "Nou poko ka konfime rezilta a. Tcheke bous ou, retounen sou paj la epi kontakte sipò si sa nesesè. Pa fè lòt peman." : "We could not confirm the result. Check your wallet and reload this page; contact support if the status remains unclear. Do not send a payment.") : u.err}</p>}</>)}
      <p className="note">{u.note}</p>
    </div>
  );
}
