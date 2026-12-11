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
  console.log(`[pi-diag] host=${clip(host)} stage=${clip(b.stage)} msg=${clip(b.msg)} framed=${clip(b.framed)} anc=${clip(b.anc)} ref=${clip(b.ref)}`);
  return NextResponse.json({ ok: true });
}
