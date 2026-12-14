"use client";
import { useState } from "react";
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
export default function PiReward({ passed, claimed }: { passed: boolean; claimed: boolean }) {
  const { lang } = useLang();
  const u = U[lang];
  const [state, setState] = useState<"idle" | "busy" | "done" | "error" | "noWallet" | "otherApp">(claimed ? "done" : "idle");
  async function claim() {
    setState("busy");
    try {
      const r = await fetch("/api/pi/reward", { method: "POST" });
      if (r.ok) { setState("done"); return; }
      const code = (await r.json().catch(() => ({})))?.error;
      setState(code === "otherApp" ? "otherApp" : r.status === 409 ? "noWallet" : "error");
    } catch { setState("error"); }
  }
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="stage">{u.title}</div>
      {state === "done" ? <p className="ok-msg">✅ {claimed ? u.claimed : u.done}</p>
        : !passed ? (<><p>{u.todo}</p><Link className="btn ghost" href="/room/water">{u.play}</Link></>)
        : (<><button className="btn" disabled={state === "busy"} onClick={claim}>{state === "busy" ? u.busy : u.claim}</button>
          {(state === "error" || state === "noWallet" || state === "otherApp") && <p className="note" style={{ color: "var(--bad)" }}>{state === "noWallet" ? u.noWallet : state === "otherApp" ? u.otherApp : u.err}</p>}</>)}
      <p className="note">{u.note}</p>
    </div>
  );
}
