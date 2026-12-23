"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "./LangProvider";

/** Consent comes before creating a link. The public page can be disabled even if the share sheet is dismissed. */
export default function ShareButton({ text, label, ghost, shared = false }: { text: string; label?: string; ghost?: boolean; shared?: boolean }) {
  const { t } = useLang();
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [err, setErr] = useState<"shareErr" | "stopShareErr" | null>(null);
  const active = !!url || (shared && !stopped);

  async function enable() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const response = await fetch("/api/share", { method: "POST" });
      if (!response.ok) throw new Error();
      const { url: link } = await response.json();
      if (typeof link !== "string" || !link) throw new Error();
      setUrl(link);
      setStopped(false);
      setReview(false);
      setCopied(false);
    } catch { setErr("shareErr"); }
    finally { setBusy(false); router.refresh(); }
  }

  async function stop() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const response = await fetch("/api/share", { method: "DELETE" });
      if (!response.ok || !(await response.json()).ok) throw new Error();
      setUrl(null);
      setReview(false);
      setStopped(true);
    } catch { setErr("stopShareErr"); }
    finally { setBusy(false); router.refresh(); }
  }

  const msg = url ? `${text} ${url}` : text;
  return (
    <div className="share">
      {!url && !review && (
        <button type="button" disabled={busy} className={`btn ${ghost ? "ghost" : "share-btn"}`} onClick={() => { setReview(true); setErr(null); }}>
          {label ?? t("shareProgress")}
        </button>
      )}
      {review && (
        <div role="group" aria-label={t("share")}>
          <p className="note" role="status">{t("shareNotice")}</p>
          <button type="button" className="btn" disabled={busy} onClick={enable}>{t("shareConfirm")}</button>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => { setReview(false); setErr(null); }}>{t("shareCancel")}</button>
        </div>
      )}
      {err && <p role="alert" className="err">{t(err)}</p>}
      {active && (
        <>
          <p className="note" role="status">{t("sharingOn")}</p>
          <button type="button" className="btn ghost" disabled={busy} onClick={stop}>{t("stopSharing")}</button>
        </>
      )}
      {stopped && !review && <p className="note" role="status">{t("sharingOff")}</p>}
      {url && (
        <div className="share-pop" role="group" aria-label={t("share")}>
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="URL" />
          <div className="share-row">
            {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
              <button type="button" className="btn ghost" disabled={busy} onClick={async () => {
                try { await navigator.share({ title: "THE BUNKER", text, url }); }
                catch { /* The direct link and Stop sharing remain visible. */ }
              }}>{t("share")}</button>
            )}
            <button className="btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); } }}>
              {copied ? `✅ ${t("linkCopied")}` : `🔗 ${t("copyLink")}`}
            </button>
            <a className="btn ghost" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(msg)}`}>WhatsApp</a>
            <a className="btn ghost" target="_blank" rel="noopener" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}>Facebook</a>
            <a className="btn ghost" href={`sms:?&body=${encodeURIComponent(msg)}`}>SMS</a>
          </div>
        </div>
      )}
    </div>
  );
}
