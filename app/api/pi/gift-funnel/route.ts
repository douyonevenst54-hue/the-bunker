import { NextResponse } from "next/server";
import { prisma, dbEnabled } from "@/lib/db";
import { getPlayer } from "@/lib/session";
import { piApp, piNetwork } from "@/lib/edition";
import { christmasEnabled, CHRISTMAS_CAMPAIGN, christmasRemaining } from "@/lib/piPayout";
import { GIFT_EVENT_KINDS } from "@/lib/gift-funnel";

async function permitted() {
  if (!dbEnabled || await piApp() !== "testnet" || await piNetwork() !== "testnet") return false;
  return true;
}
export async function GET() {
  if (!(await permitted())) return NextResponse.json({ error: "notFound" }, { status: 404 });
  const player = await getPlayer();
  const enabled = await christmasEnabled(player?.piUid, new Date(), player?.piUsername);
  return NextResponse.json({ enabled, signedIn: !!player?.piUid, remaining: enabled ? await christmasRemaining() : 0 }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(req: Request) {
  if (process.env.VERCEL_ENV === "preview" && process.env.BUNKER_ISOLATED_PREVIEW_DB !== "1") return new NextResponse(null, { status: 404 });
  if (!(await permitted())) return new NextResponse(null, { status: 404 });
  const player = await getPlayer().catch(() => null);
  if (!(await christmasEnabled(player?.piUid, new Date(), player?.piUsername))) return new NextResponse(null, { status: 204 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.visitor !== "string" || !/^[a-z0-9]{8,40}$/.test(body.visitor) || !GIFT_EVENT_KINDS.includes(body.kind) || !["phone","desktop"].includes(body.device)) return new NextResponse(null, { status: 204 });
  // Browser milestones are diagnostic rather than payment evidence. No username, wallet, token, IP or referrer is persisted.
  try {
    if ((body.kind === "gift_auth_verified" || body.kind === "gift_claim_success") && !player?.piUid) return new NextResponse(null, { status: 204 });
    const recent = await prisma.playEvent.count({ where: { visitor: body.visitor, mode: "gift", createdAt: { gt: new Date(Date.now() - 864e5) } } });
    if (recent < 100) await prisma.playEvent.create({ data: { visitor: body.visitor, kind: body.kind, contentId: CHRISTMAS_CAMPAIGN, mode: "gift", device: body.device } });
  } catch { console.warn("[gift-funnel] event unavailable"); }
  return new NextResponse(null, { status: 204 });
}
