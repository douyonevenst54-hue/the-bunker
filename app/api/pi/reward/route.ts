import { NextResponse } from "next/server";
import { prisma, dbEnabled } from "@/lib/db";
import { getPlayer } from "@/lib/session";
import { isPiEdition } from "@/lib/edition";
import { ROOM1_REWARD, payRoom1Reward, rewardsEnabled } from "@/lib/piPayout";

/** Claim the Testnet Room 1 reward (0.1 Test-π), once per Pi account, after passing Room 1. */
export async function POST() {
  if (!(await isPiEdition()) || !(await rewardsEnabled()) || !dbEnabled) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const player = await getPlayer();
  if (!player?.piUid) return NextResponse.json({ error: "piOnly" }, { status: 401 });
  const passed = await prisma.roomProgress.findFirst({ where: { playerId: player.id, roomId: ROOM1_REWARD.room, passed: true } });
  if (!passed) return NextResponse.json({ error: "notPassed" }, { status: 403 });
  const r = await payRoom1Reward({ id: player.id, piUid: player.piUid });
  if (r.status === "completed") return NextResponse.json({ ok: true, txid: r.txid });
  if (r.status === "busy") return NextResponse.json({ error: "payoutBusy" }, { status: 409 }); // another claim is sending it
  return NextResponse.json({ error: "payoutFailed" }, { status: 502 });
}
