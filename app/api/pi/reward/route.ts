import { NextResponse } from "next/server";
import { prisma, dbEnabled } from "@/lib/db";
import { getPlayer } from "@/lib/session";
import { isPiEdition } from "@/lib/edition";
import { ROOM1_REWARD, payRoom1Reward, rewardsEnabled, claimChristmas, CHRISTMAS_CAMPAIGN } from "@/lib/piPayout";

/** Claim the Testnet Room 1 reward (0.1 Test-π), once per Pi account, after passing Room 1. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!(await isPiEdition()) || !(await rewardsEnabled()) || !dbEnabled) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const player = await getPlayer();
  if (!player?.piUid) return NextResponse.json({ error: "piOnly" }, { status: 401 });
  if (body?.campaign === "christmas") {
    const r = await claimChristmas({ id: player.id, piUid: player.piUid, piUsername: player.piUsername });
    return r.status === "completed" ? NextResponse.json({ ok: true, txid: r.txid })
      : NextResponse.json({ error: r.code ?? "payoutFailed" }, { status: r.code === "giftClosed" ? 404 : 409 });
  }
  const existing = await prisma.piPayout.findUnique({ where: { piUid_kind: { piUid: player.piUid, kind: ROOM1_REWARD.kind } } });
  if (existing?.campaign === CHRISTMAS_CAMPAIGN && existing.status !== "completed") return NextResponse.json({ error: "giftReview" }, { status: 409 });
  const passed = await prisma.roomProgress.findFirst({ where: { playerId: player.id, roomId: ROOM1_REWARD.room, passed: true } });
  if (!passed) return NextResponse.json({ error: "notPassed" }, { status: 403 });
  const r = await payRoom1Reward({ id: player.id, piUid: player.piUid });
  return r.status === "completed"
    ? NextResponse.json({ ok: true, txid: r.txid })
    : NextResponse.json({ error: r.code ?? "payoutFailed" }, { status: r.code === "noWallet" || r.code === "otherApp" ? 409 : 502 });
}
