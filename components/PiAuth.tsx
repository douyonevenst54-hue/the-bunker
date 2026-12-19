"use client";
// Pi edition sign-in. The Pi SDK object exists in every browser; only a returned
// Pi.authenticate() proves we're inside the Pi Browser, so it races a short timeout.
import { useEffect, useState } from "react";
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

export function piSdk(): Promise<PiSdk | null> {
  if (ready) return ready;
  ready = (async () => {
    for (let i = 0; i < 10 && !window.Pi; i++) await new Promise((r) => setTimeout(r, 150));
    if (!window.Pi) return null;
    try { await Promise.resolve(window.Pi.init({ version: "2.0", sandbox: inPiSandbox() })); return window.Pi; }
    catch { return null; }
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
