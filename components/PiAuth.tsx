"use client";
// Pi edition sign-in. The Pi SDK object exists in every browser; only a returned
// Pi.authenticate() proves we're inside the Pi Browser, so it races a short timeout.
import { useEffect, useState } from "react";
import { trackGift } from "@/lib/gift-funnel";
import { useRouter } from "next/navigation";
import { useLang } from "./LangProvider";

type PiSdk = {
  init: (c: { version: string; sandbox?: boolean }) => void | Promise<void>;
  authenticate: (scopes: string[], onIncomplete: (p: unknown) => void) => Promise<{ accessToken: string; user: { uid: string; username: string } }>;
  createPayment?: unknown;
};
declare global { interface Window { Pi?: PiSdk } }

export const PI_SCOPES = ["username", "payments"];
/** The Testnet app also pays small rewards (app-to-user), which needs the wallet_address scope. */
const scopes = () => (typeof window !== "undefined" && /^(testnet\.|bunker-testnet\.)/.test(window.location.hostname) ? [...PI_SCOPES, "wallet_address"] : PI_SCOPES);

/** Initialise the SDK once; resolves to null when not in the Pi Browser. */
let ready: Promise<PiSdk | null> | null = null;
/** True when the app is open in Pi's developer sandbox (sandbox.minepi.com frames the Development URL). */
function inPiSandbox(): boolean {
  if (process.env.NEXT_PUBLIC_PI_SANDBOX === "true") return true;
  try {
    const anc = (window.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
    if (anc && Array.from(anc).some((o) => o.startsWith("https://sandbox.minepi.com"))) return true;
    return document.referrer.startsWith("https://sandbox.minepi.com");
  } catch { return false; }
}

export function piSdk(retryMissing = false): Promise<PiSdk | null> {
  if (retryMissing && ready) return ready.then((sdk) => { if (sdk) return sdk; ready = null; return startSdk(true); });
  return startSdk(retryMissing);
}
function startSdk(longWait: boolean): Promise<PiSdk | null> {
  if (ready) return ready;
  ready = (async () => {
    for (let i = 0; i < (longWait ? 54 : 10) && !window.Pi; i++) await new Promise((r) => setTimeout(r, 150));
    if (!window.Pi) return null;
    try {
      const init = Promise.resolve(window.Pi.init({ version: "2.0", sandbox: inPiSandbox() }));
      if (longWait) await withDeadline(init, 8000); else await init;
      return window.Pi;
    } catch { return null; }
  })();
  return ready;
}

/** Report how far a Pi sign-in got (no tokens or user data), to diagnose sign-in inside Pi apps. */
function diag(stage: string, msg = "") {
  try {
    const anc = (window.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
    fetch("/api/pi/diag", { method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ stage, msg, framed: window.top !== window.self, anc: anc ? Array.from(anc).join(" ") : "", ref: document.referrer }) }).catch(() => {});
  } catch { /* ignore */ }
}

/** Incomplete payments found at sign-in are finished by the server (see /api/pi/payments). */
async function onIncomplete(p: unknown) {
  const pay = p as { identifier?: string; transaction?: { txid?: string } | null };
  if (!pay?.identifier) return;
  await fetch("/api/pi/payments", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "recover", paymentId: pay.identifier, txid: pay.transaction?.txid ?? null }) }).catch(() => {});
}

export default function PiAuth({ username }: { username: string | null }) {
  const router = useRouter();
  const { t } = useLang();
  const [state, setState] = useState<"checking" | "in" | "outside" | "failed">(username ? "in" : "checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let off = false;
    (async () => {
      const pi = await piSdk();
      if (!pi) { diag("no_sdk"); if (!off && !username) setState("outside"); return; }
      diag("init_ok");
      // Outside the Pi Browser authenticate() never answers, so show the hint after a few seconds,
      // but keep waiting: a first-time Pioneer may take longer to approve Pi's consent prompt.
      const hint = setTimeout(() => { diag("auth_waiting_6s"); if (!off && !username) setState("outside"); }, 6000);
      const auth = await pi.authenticate(scopes(), onIncomplete).catch((e: unknown) => { diag("auth_error", e instanceof Error ? e.message : String(e)); return null; });
      clearTimeout(hint);
      if (off) return;
      if (!auth) { if (!username) setState("failed"); return; }
      diag("auth_ok");
      // Always hand the token to the server, even if this device is already signed in:
      // the server's check (App Studio's login exchange) is what App Studio's verification looks for.
      const already = username === auth.user.username;
      const r = await fetch("/api/auth/pi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accessToken: auth.accessToken }) });
      if (off) return;
      diag(r.ok ? "server_ok" : "server_" + r.status);
      if (r.ok) { setState("in"); if (!already) router.refresh(); } else if (!already) setState("failed");
    })();
    return () => { off = true; };
  }, [username, router, attempt]);

  const retry = () => { setState("checking"); setAttempt((n) => n + 1); };

  if (state === "in" && username) return <span className="pi-badge" title={t("piSignedIn")}>π @{username}</span>;
  if (state === "outside") return <button type="button" className="pi-badge off" title={t("piOpenInBrowser")} onClick={retry}>π {t("piBrowserOnly")}</button>;
  if (state === "failed") return <button type="button" className="pi-badge off" onClick={retry}>π {t("piFailed")} ↻</button>;
  return null;
}

/** Bound Testnet waits without relying on AbortSignal.timeout (older mobile WebViews). */
class GiftTimeout extends Error {}
async function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new GiftTimeout("deadline")), ms);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}
async function giftFetch(url: string, options: RequestInit, ms: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timeout); }
}
function giftDiag(stage: string) {
  // Never forward an SDK exception, identity, token, URL or browser fingerprint.
  try {
    void fetch("/api/pi/diag", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage }), keepalive: true }).catch(() => {});
  } catch { /* diagnostics are optional */ }
}

type GiftMode = "full" | "basic" | "wallet";
type GiftAuthState = "loading" | "idle" | "connecting" | "waiting" | "failed" | "missing" | "session"
  | "connected" | "expired" | "declined" | "origin" | "network" | "split" | "wallet" | "changed" | "walletFailed" | "basicFailed";
let giftAuthState: GiftAuthState = "loading";
let giftSdk: PiSdk | null = null;
let giftWarmup: Promise<void> | undefined;
let firstStepUid: string | undefined;
const giftListeners = new Set<(s: GiftAuthState) => void>();
function setGiftAuth(s: GiftAuthState) {
  giftAuthState = s;
  giftListeners.forEach((notify) => notify(s));
}

// Both buttons share one SDK initialization. Only a fresh tap can open consent.
function prepareGiftSdk() {
  return giftWarmup ??= (async () => {
    try { giftSdk = await withDeadline(piSdk(true), 17000); }
    catch { giftSdk = null; }
    if (!giftSdk || typeof giftSdk.authenticate !== "function") {
      giftDiag("gift_sdk_missing");
      trackGift("gift_sdk_missing");
      setGiftAuth("missing");
      return;
    }
    setGiftAuth("idle");
  })();
}

function consentReason(error: unknown) {
  // Only classify locally. Message contents can include personal data.
  try {
    const e = error as { name?: unknown; code?: unknown; message?: unknown };
    const hint = [error, e?.name, e?.code, e?.message].filter(v => typeof v === "string").join(" ").toLowerCase();
    if (/cancel|declin|denied|access.denied|user.reject|dismiss/.test(hint)) return "declined";
    if (/postmessage|origin|pi.?browser|sandbox|unregistered|invalid.app|domain/.test(hint)) return "origin";
    if (/network|offline|failed to fetch|internet/.test(hint)) return "network";
    if (/wallet|scope|permission/.test(hint)) return "scope";
    if (/initialized|initialised|not ready/.test(hint)) return "init";
    if (/in.progress|pending|already.open/.test(hint)) return "busy";
    if (/gesture|user.activation|popup/.test(hint)) return "gesture";
  } catch { /* unknown SDK error shape */ }
  return "unknown";
}

async function connectGift(mode: GiftMode = "full") {
  if (giftAuthState === "missing" || giftAuthState === "expired") { window.location.reload(); return; }
  const pi = giftSdk;
  if (!pi || ["loading", "connecting", "waiting", "connected"].includes(giftAuthState)) return;
  if (mode === "full" && giftAuthState === "wallet") return;
  if (mode === "basic" && giftAuthState !== "split") return;
  if (mode === "wallet" && (giftAuthState !== "wallet" || !firstStepUid)) return;
  const expectedUid = mode === "wallet" ? firstStepUid : undefined;
  firstStepUid = undefined;
  setGiftAuth("connecting");
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = true;
  let pendingPurchase: { user_uid?: string; direction?: string } | undefined;
  let phase = "invoke";
  try {
    // Keep the SDK call on the original mobile tap stack, before any await or fetch.
    const prompt = pi.authenticate(mode === "basic" ? [...PI_SCOPES] : [...PI_SCOPES, "wallet_address"], p => {
      // Pi may call back before consent succeeds. Do not act on an unverified account.
      if (active && mode !== "basic" && p && typeof p === "object") {
        pendingPurchase = p as { user_uid?: string; direction?: string };
      }
    });
    phase = "consent";
    giftDiag("gift_sdk_ready_" + mode);
    trackGift("gift_auth_start");
    timer = setTimeout(() => { giftDiag("gift_consent_waiting"); trackGift("gift_auth_waiting"); setGiftAuth("waiting"); }, 6000);
    const auth = await withDeadline(prompt, 35000);
    clearTimeout(timer);
    if (typeof auth?.accessToken !== "string" || !auth.accessToken.trim() || !auth.user?.uid) {
      giftDiag("gift_" + mode + "_invalid_result");
      trackGift("gift_auth_failed");
      setGiftAuth("failed");
      return;
    }
    if (mode === "basic") {
      // No backend sign-in, storage, reward or automatic second prompt on partial consent.
      firstStepUid = auth.user.uid;
      giftDiag("gift_basic_ok");
      setGiftAuth("wallet");
      return;
    }
    if (expectedUid && expectedUid !== auth.user.uid) {
      giftDiag("gift_account_changed");
      trackGift("gift_auth_failed");
      setGiftAuth("changed");
      return;
    }
    phase = "server";
    giftDiag("gift_consent_ok");
    setGiftAuth("connecting");
    const response = await giftFetch("/api/auth/pi", {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
      body: JSON.stringify({ accessToken: auth.accessToken }),
    }, 20000);
    giftDiag("gift_server_" + response.status);
    if (!response.ok) { trackGift("gift_auth_failed"); setGiftAuth("failed"); return; }
    phase = "session";
    const session = await giftFetch("/api/pi/gift-funnel", { cache: "no-store", credentials: "same-origin" }, 10000);
    const verified = session.ok && (await session.json()).signedIn === true;
    if (!verified) { giftDiag("gift_session_missing"); trackGift("gift_session_missing"); setGiftAuth("session"); return; }
    giftDiag("gift_session_ok");
    trackGift("gift_auth_verified");
    setGiftAuth("connected");
    // Preserve recovery only for the signed-in user's existing purchase. Never treat a gift as a purchase.
    active = false;
    if (pendingPurchase?.direction === "user_to_app" && pendingPurchase.user_uid === auth.user.uid) {
      await withDeadline(onIncomplete(pendingPurchase), 8000).catch(() => giftDiag("gift_recovery_deferred"));
    }
    window.location.reload();
  } catch (e) {
    trackGift("gift_auth_failed");
    if (e instanceof GiftTimeout) {
      giftDiag("gift_consent_timeout");
      setGiftAuth("expired");
    } else if (phase === "server" || phase === "session") {
      giftDiag("gift_" + phase + "_unavailable");
      setGiftAuth(phase === "session" ? "session" : "failed");
    } else {
      const reason = consentReason(e);
      giftDiag("gift_" + mode + "_" + phase + "_" + reason);
      if (reason === "declined" || reason === "origin" || reason === "network") setGiftAuth(reason);
      else if (reason === "init" || reason === "busy") setGiftAuth("missing");
      else setGiftAuth(mode === "full" ? "split" : mode === "wallet" ? "walletFailed" : "basicFailed");
    }
  } finally { active = false; if (timer) clearTimeout(timer); }
}
export function GiftConnect({ compact = false }: { compact?: boolean }) {
  const { lang } = useLang();
  const [state, setState] = useState<GiftAuthState>(giftAuthState);
  useEffect(() => {
    giftListeners.add(setState);
    setState(giftAuthState);
    void prepareGiftSdk();
    return () => { giftListeners.delete(setState); };
  }, []);
  const ht = lang === "ht";
  const busy = state === "connecting" || state === "waiting" || state === "connected";
  const label = state === "expired" || state === "missing" ? (ht ? "Rechaje epi eseye ankò" : "Reload & retry Pi sign-in")
    : busy ? (ht ? "N ap konekte…" : "Connecting…")
    : state === "wallet" ? (ht ? "Otorize bous Testnet la" : "Allow Testnet wallet access")
    : state === "idle" || state === "loading" ? (compact ? (ht ? "Konekte" : "Sign in") : (ht ? "Konekte pou resevwa kado a" : "Connect & claim my gift"))
    : (ht ? "Eseye konekte ankò" : "Retry Pi sign-in");
  const short = state === "wallet" ? (ht ? "Bous" : "Wallet") : (ht ? "Eseye ankò" : "Retry");
  const messages: Partial<Record<GiftAuthState, string>> = {
    loading: ht ? "N ap prepare Pi…" : "Getting Pi ready…",
    missing: ht ? "Pi poko pare. Rechaje paj la nan Pi Browser." : "Pi isn’t ready. Reload this page in Pi Browser.",
    declined: ht ? "Otorizasyon an pa t fini. Eseye ankò si ou vle." : "Pi permission wasn’t granted. Retry only if you want to continue.",
    origin: ht ? "Pi pa rekonèt paj sa a. Ouvri lyen ofisyèl ki anba a dirèkteman nan Pi Browser." : "Pi couldn’t connect to this page. Open the official link below directly in Pi Browser.",
    network: ht ? "Koneksyon ak Pi koupe. Tcheke entènèt ou epi eseye ankò." : "Couldn’t reach Pi. Check your connection and try again.",
    split: ht ? "Pi pa t fini demann lan. Ou ka eseye an de etap. Premye etap la mande non itilizatè ak otorizasyon peman. Dezyèm lan mande aksè ak adrès bous Testnet la. Pa gen lajan k ap soti." : "Pi couldn’t finish the combined request. You can try two steps. First, Pi asks for your username and payment permission. Then you can allow your Testnet wallet address. You won’t be charged.",
    wallet: ht ? "Pi reponn. Kontinye ak menm kont lan pou otorize adrès bous Testnet la. Ou poko mande kado a." : "Pi responded. Use the same account to allow your Testnet wallet address. This won’t claim the gift.",
    changed: ht ? "Kont Pi a chanje. Rekòmanse ak menm kont lan pou toude etap yo." : "The Pi account changed. Use the same account for both steps.",
    basicFailed: ht ? "Pi pa t fini premye etap la. Pa gen demann pou adrès bous la." : "Pi couldn’t complete the first step. No wallet address was requested.",
    walletFailed: ht ? "Pi pa t fini otorizasyon bous Testnet la. Ou poko mande kado a." : "Pi couldn’t finish Testnet wallet authorization. No gift was claimed.",
    session: ht ? "Koneksyon an pa t anrejistre. Reouvri lyen ofisyèl la nan Pi Browser." : "Your sign-in didn’t stay saved. Reopen the official link in Pi Browser.",
    failed: ht ? "Nou pa t ka verifye koneksyon Pi a. Ou poko mande kado a." : "We couldn’t verify Pi sign-in. No gift was claimed.",
  };
  return <>
    <button className={compact ? "pi-badge off" : "btn"} type="button" disabled={busy || state === "loading"} onClick={() => void connectGift(state === "wallet" ? "wallet" : "full")}>π {compact && !busy && state !== "idle" && state !== "loading" ? short : label}</button>
    {!compact && <div aria-live="polite">
      {messages[state] && <p className="note">{messages[state]}</p>}
      {state === "split" && <button type="button" className="btn ghost" onClick={() => void connectGift("basic")}>{ht ? "Eseye konekte an de etap" : "Try Pi sign-in in two steps"}</button>}
      {state === "waiting" && <><p className="note">{ht ? "Ap tann otorizasyon Pi. Tcheke fenèt otorizasyon an. Si ou nan yon lòt navigatè, ouvri lyen ofisyèl la nan Pi Browser." : "Waiting for Pi consent. Check the Pi permission prompt. If you opened this in another browser, open the official link in Pi Browser."}</p><button type="button" className="btn ghost" onClick={() => window.location.reload()}>{ht ? "Rechaje paj la si pa gen fenèt otorizasyon" : "Reload if no permission prompt appears"}</button></>}
      {state === "expired" && <p className="note" role="status">{ht ? "Pi pa reponn. Rechaje paj la pou rekòmanse koneksyon an. Pa gen kado ki voye." : "Pi did not respond. Reload to restart sign-in. No gift has been sent."}</p>}

      <p className="note">{ht ? "Itilize Pi Browser: " : "Use Pi Browser: "}<a href="https://thebunker7670.pinet.com" target="_top">thebunker7670.pinet.com</a>. {ht ? "Pa janm pataje fraz sekrè bous ou." : "Never share your wallet passphrase."}</p>
    </div>}
  </>;
}
