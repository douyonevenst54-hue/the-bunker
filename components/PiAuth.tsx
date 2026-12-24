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

/** Pi's own error text for the sign-in log: no tokens or identities, clipped again by the server. */
function errText(e: unknown): string {
  try {
    const o = e as { name?: unknown; code?: unknown; message?: unknown };
    const parts = [typeof e === "string" ? e : "", o?.name, o?.code, o?.message].filter((v) => typeof v === "string" && v) as string[];
    return (parts.join(" ") || Object.prototype.toString.call(e)).slice(0, 160);
  } catch { return "unreadable"; }
}

/** A purchase Pi reports as unfinished, handed to the server once the Pioneer is signed in (see /api/pi/payments). */
async function recoverIncomplete(p: unknown) {
  const id = (p as { identifier?: unknown } | null)?.identifier;
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{6,80}$/.test(id)) return;
  await fetch("/api/pi/payments", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "recover", paymentId: id }) }).catch(() => {});
}

/** The Testnet app pays rewards, so its sign-in also asks for the wallet address (as it did before Dec 23). */
function testnetHost(): boolean {
  try { return /^(testnet\.|bunker-testnet\.)/.test(window.location.hostname); } catch { return false; }
}
/** Token from this page's automatic sign-in when it carried the wallet scope; reused by a reward claim. */
let walletToken: string | null = null;
/** The automatic sign-in in progress, so a tap on "Sign in" joins it instead of opening a second prompt. */
let autoAuth: Promise<boolean> | null = null;

/** Incomplete callbacks are queued until the server has authenticated the Pioneer. */
export default function PiAuth({ username }: { username: string | null }) {
  const router = useRouter();
  const { t } = useLang();
  const [state, setState] = useState<"checking" | "in" | "outside" | "failed">(username ? "in" : "checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let off = false;
    let authenticated = false;
    const pending = new Set<string>();
    async function recover(id: string) {
      if (off) return;
      const response = await fetch("/api/pi/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "recover", paymentId: id }) }).catch(() => null);
      if (!response?.ok) { diag("recovery_pending"); return; }
      pending.delete(id);
    }
    function onIncomplete(p: unknown) {
      const id = (p as { identifier?: unknown } | null)?.identifier;
      if (typeof id !== "string" || !/^[A-Za-z0-9_-]{6,80}$/.test(id) || pending.has(id)) return;
      pending.add(id);
      if (authenticated) void recover(id);
    }
    (async () => {
      let settle: (ok: boolean) => void = () => {};
      const mine = new Promise<boolean>((r) => { settle = (ok) => { if (!ok && autoAuth === mine) autoAuth = null; r(ok); }; });
      autoAuth = mine;
      const pi = await piSdk(attempt > 0);
      if (!pi) { settle(false); diag("no_sdk"); if (!off && !username) setState("outside"); return; }
      diag("init_ok");
      const withWallet = testnetHost();
      // Outside the Pi Browser authenticate() never answers, so show the hint after a few seconds,
      // but keep waiting: a first-time Pioneer may take longer to approve Pi's consent prompt.
      const hint = setTimeout(() => { diag("auth_waiting_6s"); if (!off && !username) setState("outside"); }, 6000);
      const auth = await pi.authenticate(withWallet ? [...PI_SCOPES, "wallet_address"] : [...PI_SCOPES], onIncomplete).catch((e: unknown) => { diag("auth_error", errText(e)); return null; });
      clearTimeout(hint);
      if (!auth) { settle(false); if (!off && !username) setState("failed"); return; }
      if (withWallet) walletToken = auth.accessToken;
      if (off) { settle(false); return; }
      diag("auth_ok");
      // Always hand the token to the server, even if this device is already signed in:
      // the server's check (App Studio's login exchange) is what App Studio's verification looks for.
      const already = username === auth.user.username;
      const r = await fetch("/api/auth/pi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accessToken: auth.accessToken }) });
      settle(r.ok);
      if (off) return;
      diag(r.ok ? "server_ok" : "server_" + r.status);
      if (r.ok) {
        authenticated = true;
        const hadPending = pending.size > 0;
        await Promise.all([...pending].map(recover));
        if (off) return;
        setState("in");
        if (!already || hadPending) router.refresh();
      } else if (!already) setState("failed");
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
function giftDiag(stage: string, msg = "") {
  // Never forward an identity, token or URL. A failure may carry Pi's error text, clipped by the server.
  try {
    void fetch("/api/pi/diag", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage, msg, framed: window.top !== window.self }), keepalive: true }).catch(() => {});
  } catch { /* diagnostics are optional */ }
}

type GiftAuthState = "loading" | "idle" | "connecting" | "waiting" | "failed" | "missing" | "session"
  | "connected" | "expired" | "declined" | "origin" | "network" | "basicFailed";
let giftAuthState: GiftAuthState = "loading";
let giftSdk: PiSdk | null = null;
let giftWarmup: Promise<void> | undefined;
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

async function connectGift() {
  if (giftAuthState === "missing" || giftAuthState === "expired") { window.location.reload(); return; }
  const pi = giftSdk;
  if (!pi || ["loading", "connecting", "waiting", "connected"].includes(giftAuthState)) return;
  if (walletBusy) return;
  if (autoAuth) {
    // The page is already signing in by itself: wait for that instead of opening a second Pi prompt.
    setGiftAuth("connecting");
    const pending = autoAuth; autoAuth = null;
    const ok = await withDeadline(pending, 35000).catch(() => false);
    if (ok) { window.location.reload(); return; }
    setGiftAuth("idle");
    return;
  }
  setGiftAuth("connecting");
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = true;
  let pendingPurchase: { user_uid?: string; direction?: string } | undefined;
  let phase = "invoke";
  try {
    // Keep the SDK call on the original mobile tap stack, before any await or fetch.
    const prompt = pi.authenticate([...PI_SCOPES], p => {
      // Pi may call back before consent succeeds. Do not act on an unverified account.
      if (active && p && typeof p === "object") {
        pendingPurchase = p as { user_uid?: string; direction?: string };
      }
    });
    phase = "consent";
    giftDiag("gift_sdk_ready_basic");
    trackGift("gift_auth_start");
    timer = setTimeout(() => { giftDiag("gift_consent_waiting"); trackGift("gift_auth_waiting"); setGiftAuth("waiting"); }, 6000);
    const auth = await withDeadline(prompt, 35000);
    clearTimeout(timer);
    if (typeof auth?.accessToken !== "string" || !auth.accessToken.trim() || !auth.user?.uid) {
      giftDiag("gift_basic_invalid_result");
      trackGift("gift_auth_failed");
      setGiftAuth("failed");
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
      await withDeadline(recoverIncomplete(pendingPurchase), 8000).catch(() => giftDiag("gift_recovery_deferred"));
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
      giftDiag("gift_basic_" + phase + "_" + reason, errText(e));
      if (reason === "declined" || reason === "origin" || reason === "network") setGiftAuth(reason);
      else if (reason === "init" || reason === "busy") setGiftAuth("missing");
      else setGiftAuth("basicFailed");
    }
  } finally { active = false; if (timer) clearTimeout(timer); }
}
// A reward is the only place in the Testnet flow that needs the wallet address.
// The token lives only for this claim. The server checks the actual scopes and UID.
let walletBusy = false;
let walletExpired = false;
type WalletResult = { accessToken: string } | { error: "walletDeclined" | "walletUnavailable" | "walletTimeout" };
export async function authorizeReward(): Promise<WalletResult> {
  if (walletToken) return { accessToken: walletToken };
  if (walletExpired) return { error: "walletTimeout" };
  if (!giftSdk || walletBusy || giftAuthState !== "idle") return { error: "walletUnavailable" };
  walletBusy = true;
  try {
    const prompt = giftSdk.authenticate([...PI_SCOPES, "wallet_address"], () => {
      // A wallet permission prompt must never act on an unfinished purchase.
      giftDiag("gift_wallet_incomplete_seen");
    });
    giftDiag("gift_wallet_requested");
    const auth = await withDeadline(prompt, 35000);
    if (typeof auth?.accessToken !== "string" || !auth.accessToken.trim()) {
      giftDiag("gift_wallet_invalid_result");
      return { error: "walletUnavailable" };
    }
    giftDiag("gift_wallet_returned");
    return { accessToken: auth.accessToken };
  } catch (e) {
    if (e instanceof GiftTimeout) {
      walletExpired = true;
      giftDiag("gift_wallet_timeout");
      return { error: "walletTimeout" };
    }
    const reason = consentReason(e);
    giftDiag("gift_wallet_" + reason, errText(e));
    return { error: reason === "declined" ? "walletDeclined" : "walletUnavailable" };
  } finally { walletBusy = false; }
}

export function usePiConnection(enabled = true) {
  const [state, setState] = useState<GiftAuthState>(giftAuthState);
  useEffect(() => {
    if (!enabled) return;
    giftListeners.add(setState);
    setState(giftAuthState);
    void prepareGiftSdk();
    return () => { giftListeners.delete(setState); };
  }, [enabled]);
  return state;
}

export function GiftConnect({ compact = false }: { compact?: boolean }) {
  const { lang } = useLang();
  const state = usePiConnection();
  const ht = lang === "ht";
  const busy = state === "connecting" || state === "waiting" || state === "connected";
  const label = state === "expired" || state === "missing" ? (ht ? "Rechaje epi eseye ankò" : "Reload & retry Pi sign-in")
    : busy ? (ht ? "N ap konekte…" : "Connecting…")
    : state === "idle" || state === "loading" ? (compact ? (ht ? "Konekte" : "Sign in") : (ht ? "Konekte ak Pi" : "Sign in with Pi"))
    : (ht ? "Eseye konekte ankò" : "Retry Pi sign-in");
  const short = ht ? "Eseye ankò" : "Retry";
  const messages: Partial<Record<GiftAuthState, string>> = {
    loading: ht ? "N ap prepare Pi…" : "Getting Pi ready…",
    missing: ht ? "Pi poko pare. Rechaje paj la nan Pi Browser." : "Pi isn’t ready. Reload this page in Pi Browser.",
    declined: ht ? "Otorizasyon an pa t fini. Eseye ankò si ou vle." : "Pi permission wasn’t granted. Retry only if you want to continue.",
    origin: ht ? "Pi pa rekonèt paj sa a. Ouvri lyen ofisyèl ki anba a dirèkteman nan Pi Browser." : "Pi couldn’t connect to this page. Open the official link below directly in Pi Browser.",
    network: ht ? "Koneksyon ak Pi koupe. Tcheke entènèt ou epi eseye ankò." : "Couldn’t reach Pi. Check your connection and try again.",
    idle: ht ? "Konekte pou w jwe. Se sèlman lè ou mande yon rekonpans Pi ap mande aksè ak adrès bous Testnet ou." : "Sign in to play. Pi will ask for your Testnet wallet address only when you claim a reward.",
    basicFailed: ht ? "Pi pa t ka konekte w. Ou ka kontinye jwe san bous." : "Pi couldn’t sign you in. You can keep playing without a wallet.",
    session: ht ? "Koneksyon an pa t anrejistre. Reouvri lyen ofisyèl la nan Pi Browser." : "Your sign-in didn’t stay saved. Reopen the official link in Pi Browser.",
    failed: ht ? "Nou pa t ka verifye koneksyon Pi a. Ou poko mande kado a." : "We couldn’t verify Pi sign-in. No gift was claimed.",
  };
  return <>
    <button className={compact ? "pi-badge off" : "btn"} type="button" disabled={busy || state === "loading"} onClick={() => void connectGift()}>π {compact && !busy && state !== "idle" && state !== "loading" ? short : label}</button>
    {!compact && <div aria-live="polite">
      {messages[state] && <p className="note">{messages[state]}</p>}
      {state === "waiting" && <><p className="note">{ht ? "Ap tann otorizasyon Pi. Tcheke fenèt otorizasyon an. Si ou nan yon lòt navigatè, ouvri lyen ofisyèl la nan Pi Browser." : "Waiting for Pi consent. Check the Pi permission prompt. If you opened this in another browser, open the official link in Pi Browser."}</p><button type="button" className="btn ghost" onClick={() => window.location.reload()}>{ht ? "Rechaje paj la si pa gen fenèt otorizasyon" : "Reload if no permission prompt appears"}</button></>}
      {state === "expired" && <p className="note" role="status">{ht ? "Pi pa reponn. Rechaje paj la pou rekòmanse koneksyon an. Pa gen kado ki voye." : "Pi did not respond. Reload to restart sign-in. No gift has been sent."}</p>}

      <p className="note">{ht ? "Itilize Pi Browser: " : "Use Pi Browser: "}<a href="https://thebunker7670.pinet.com" target="_top">thebunker7670.pinet.com</a>. {ht ? "Pa janm pataje fraz sekrè bous ou." : "Never share your wallet passphrase."}</p>
    </div>}
  </>;
}
