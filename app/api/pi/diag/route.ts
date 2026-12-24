import { NextResponse } from "next/server";
import { isPiEdition } from "@/lib/edition";

/**
 * Sign-in diagnostics from the Pi edition: which step a Pi sign-in reached on this device.
 * Logged only (no tokens, no user data) so the developer can see why sign-in stalls inside Pi apps.
 */
export async function POST(req: Request) {
  if (!(await isPiEdition())) return NextResponse.json({ ok: false }, { status: 404 });
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* ignore */ }
  // Accept only known event codes. Never log SDK errors, URLs, host strings or tokens.
  const stage = typeof b.stage === "string" && /^(?:no_sdk|init_ok|auth_waiting_6s|auth_error|auth_ok|recovery_pending|server_ok|(?:gift_)?server_[1-5][0-9]{2}|gift_sdk_missing|gift_sdk_ready_basic|gift_consent_waiting|gift_basic_invalid_result|gift_consent_ok|gift_session_missing|gift_session_ok|gift_recovery_deferred|gift_consent_timeout|gift_(?:invoke|consent|server|session)_unavailable|gift_basic_(?:invoke|consent)_(?:declined|origin|network|scope|init|busy|gesture|unknown)|gift_wallet_(?:incomplete_seen|requested|invalid_result|returned|timeout|declined|origin|network|scope|init|busy|gesture|unknown))$/.test(b.stage) ? b.stage : "unknown";
  const framed = b.framed === true ? 1 : 0;
  // Which kind of browser this is, as three coarse labels only (never the full browser string):
  // sign-in can only work inside the Pi Browser, so this tells a wrong-browser visit from a real failure.
  const agent = req.headers.get("user-agent") ?? "";
  const pib = /PiBrowser/i.test(agent) ? 1 : 0;
  const os = /iPhone|iPad|iPod/i.test(agent) ? "ios" : /Android/i.test(agent) ? "android" : "other";
  const via = /FBAN|FBAV|FB_IAB/i.test(agent) ? "facebook" : /Instagram/i.test(agent) ? "instagram" : /WhatsApp/i.test(agent) ? "whatsapp"
    : /TikTok|musical_ly|Bytedance/i.test(agent) ? "tiktok" : /Telegram/i.test(agent) ? "telegram" : /Twitter/i.test(agent) ? "x"
    : pib ? "none" : /CriOS|Chrome\//i.test(agent) ? "chrome" : /Safari\//i.test(agent) ? "safari" : "none";
  console.log(`[pi-diag] stage=${stage} framed=${framed} pib=${pib} os=${os} via=${via}`);
  return NextResponse.json({ ok: true });
}
