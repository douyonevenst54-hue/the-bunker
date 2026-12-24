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
  const clip = (v: unknown) => String(v ?? "").replace(/[^\w .:/@()'-]/g, "").slice(0, 160);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  // Which kind of browser this is, as three coarse labels only (never the full browser string):
  // sign-in can only work inside the Pi Browser, so this tells a wrong-browser visit from a real failure.
  const agent = req.headers.get("user-agent") ?? "";
  const pib = /PiBrowser/i.test(agent) ? 1 : 0;
  const os = /iPhone|iPad|iPod/i.test(agent) ? "ios" : /Android/i.test(agent) ? "android" : "other";
  const via = /FBAN|FBAV|FB_IAB/i.test(agent) ? "facebook" : /Instagram/i.test(agent) ? "instagram" : /WhatsApp/i.test(agent) ? "whatsapp"
    : /TikTok|musical_ly|Bytedance/i.test(agent) ? "tiktok" : /Telegram/i.test(agent) ? "telegram" : /Twitter/i.test(agent) ? "x"
    : pib ? "none" : /CriOS|Chrome\//i.test(agent) ? "chrome" : /Safari\//i.test(agent) ? "safari" : "none";
  console.log(`[pi-diag] host=${clip(host)} stage=${clip(b.stage)} msg=${clip(b.msg)} framed=${clip(b.framed)} anc=${clip(b.anc)} ref=${clip(b.ref)} pib=${pib} os=${os} via=${via}`);
  return NextResponse.json({ ok: true });
}
