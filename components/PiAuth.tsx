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
  // Fixed stage labels only: no token, username, wallet or referrer in the payload.
  void fetch("/api/pi/diag", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ stage }), keepalive: true }).catch(() => {});
}
/** Explicit, single-flight Testnet gift authentication. Existing non-Testnet PiAuth is unchanged. */
type GiftAuthState = "idle" | "connecting" | "waiting" | "failed" | "missing" | "session" | "connected" | "expired";
let giftAuthState: GiftAuthState = "idle";
let giftAuthFlight: Promise<void> | null = null;
const giftListeners = new Set<(s: GiftAuthState) => void>();
function setGiftAuth(s: GiftAuthState) {
  giftAuthState = s;
  giftListeners.forEach((notify) => notify(s));
}
async function connectGift() {
  if (giftAuthFlight) return giftAuthFlight;
  // The Pi SDK exposes no cancellation API. After a hung consent, reload before starting another.
  if (giftAuthState === "expired") { window.location.reload(); return; }
  setGiftAuth("connecting");
  giftDiag("gift_sdk_start");
  trackGift("gift_auth_start");
  giftAuthFlight = (async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    try {
      const pi = await piSdk(true);
      if (!pi) { giftDiag("gift_sdk_missing"); trackGift("gift_sdk_missing"); setGiftAuth("missing"); return; }
      giftDiag("gift_sdk_ready");
      timer = setTimeout(() => { giftDiag("gift_consent_waiting"); trackGift("gift_auth_waiting"); setGiftAuth("waiting"); }, 6000);
      const auth = await withDeadline(pi.authenticate([...PI_SCOPES, "wallet_address"], p => {
        if (active) void onIncomplete(p);
      }), 35000);
      if (timer) clearTimeout(timer);
      giftDiag("gift_consent_ok");
      setGiftAuth("connecting");
      const response = await giftFetch("/api/auth/pi", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ accessToken: auth.accessToken }),
      }, 20000);
      giftDiag("gift_server_" + response.status);
      if (!response.ok) { trackGift("gift_auth_failed"); setGiftAuth("failed"); return; }
      const session = await giftFetch("/api/pi/gift-funnel", { cache: "no-store", credentials: "same-origin" }, 10000);
      const verified = session.ok && (await session.json()).signedIn === true;
      if (!verified) { giftDiag("gift_session_missing"); trackGift("gift_session_missing"); setGiftAuth("session"); return; }
      giftDiag("gift_session_ok");
      trackGift("gift_auth_verified");
      setGiftAuth("connected");
      window.location.reload();
    } catch (e) {
      giftDiag(e instanceof GiftTimeout ? "gift_consent_timeout" : "gift_auth_failed");
      trackGift("gift_auth_failed");
      setGiftAuth(e instanceof GiftTimeout ? "expired" : "failed");
    } finally { active = false; if (timer) clearTimeout(timer); }
  })();
  try { await giftAuthFlight; } finally { giftAuthFlight = null; }
}
export function GiftConnect({ compact = false }: { compact?: boolean }) {
  const { lang } = useLang();
  const [state, setState] = useState<GiftAuthState>(giftAuthState);
  useEffect(() => {
    giftListeners.add(setState);
    // Warm SDK when the campaign is visible without opening a consent prompt.
    void piSdk(true);
    return () => { giftListeners.delete(setState); };
  }, []);
  const ht = lang === "ht";
  const busy = state === "connecting" || state === "waiting" || state === "connected";
  const label = state === "expired" ? (ht ? "Rechaje epi eseye ankò" : "Reload & retry Pi sign-in") : busy ? (ht ? "N ap konekte…" : "Connecting…") : state === "idle" ? (ht ? "Konekte pou resevwa kado a" : "Connect & claim my gift") : (ht ? "Eseye konekte ankò" : "Retry Pi sign-in");
  return <>
    <button className={compact ? "pi-badge off" : "btn"} type="button" disabled={busy} onClick={() => void connectGift()}>π {compact && state === "idle" ? (ht ? "Konekte" : "Sign in") : label}</button>
    {!compact && <div aria-live="polite">
      {state === "waiting" && <><p className="note">{ht ? "Ap tann otorizasyon Pi. Tcheke fenèt otorizasyon an. Si ou nan yon lòt navigatè, ouvri lyen ofisyèl la nan Pi Browser." : "Waiting for Pi consent. Check the Pi permission prompt. If you opened this in another browser, open the official link in Pi Browser."}</p><button type="button" className="btn ghost" onClick={() => window.location.reload()}>{ht ? "Rechaje paj la si pa gen fenèt otorizasyon" : "Reload if no permission prompt appears"}</button></>}
      {state === "expired" && <p className="note" role="status">{ht ? "Pi pa reponn. Rechaje paj la pou rekòmanse koneksyon an. Pa gen kado ki voye." : "Pi did not respond. Reload to restart sign-in. No gift has been sent."}</p>}
      {(state === "missing" || state === "session" || state === "failed") && <p className="note">{ht ? "Koneksyon an poko fini. Ouvri lyen ofisyèl la nan Pi Browser epi eseye ankò." : "Sign-in is not complete. Open the official link in Pi Browser and retry. No gift has been sent."}</p>}
      <p className="note">{ht ? "Itilize Pi Browser: " : "Use Pi Browser: "}<a href="https://thebunker7670.pinet.com" target="_top">thebunker7670.pinet.com</a>. {ht ? "Pa janm pataje fraz sekrè bous ou." : "Never share your wallet passphrase."}</p>
    </div>}
  </>;
}
