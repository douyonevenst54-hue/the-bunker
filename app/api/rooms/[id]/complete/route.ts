import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Prisma } from "@prisma/client";
import { getRoom } from "@/lib/rooms";
import { scoreRoom, validateAnswers } from "@/lib/scoring";
import { prisma, dbEnabled } from "@/lib/db";
import { getOrCreatePlayer } from "@/lib/session";
import { getBadgeIds } from "@/lib/progress";
import { needsPlan } from "@/lib/plan";

/** The client sends raw answers; the server scores them. The client never sets the score. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const room = getRoom(id);
  if (!room) return NextResponse.json({ error: "Unknown room" }, { status: 404 });
  if (!dbEnabled) return NextResponse.json({ error: "Saving is not enabled" }, { status: 503 });

  let answers: ReturnType<typeof validateAnswers>;
  let attemptId: string | undefined;
  try {
    const body = await req.json();
    if (body?.attemptId !== undefined) {
      if (typeof body.attemptId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.attemptId)) {
        return NextResponse.json({ error: "Invalid attempt ID" }, { status: 400 });
      }
      attemptId = body.attemptId.toLowerCase();
    }
    answers = validateAnswers(room, body?.answers);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  const result = scoreRoom(room, answers);
  try {
    const player = await getOrCreatePlayer();
    if (needsPlan(room.id, player)) return NextResponse.json({ error: "membersOnly" }, { status: 402 });
    // Do not let a client choose another player's attempt; scope the identifier to the session and room.
    const attemptKey = attemptId ? "retry_" + createHash("sha256").update(JSON.stringify([player.id, room.id, attemptId])).digest("hex") : undefined;
    async function replay() {
      if (!attemptKey) return null;
      const existing = await prisma.roomAttempt.findUnique({ where: { id: attemptKey } });
      if (!existing) return null;
      if (existing.playerId !== player.id || existing.roomId !== id || !isDeepStrictEqual(existing.answers, answers) || existing.score !== result.score || existing.passed !== result.passed) {
        return NextResponse.json({ error: "Attempt already saved with different answers or scoring" }, { status: 409 });
      }
      return NextResponse.json({ saved: true, result, newBadges: [], replayed: true });
    }
    const existing = await replay();
    if (existing) return existing;
    const before = new Set(await getBadgeIds(player.id));
    const now = new Date();
    try { await prisma.$transaction(async (tx) => {
      await tx.roomAttempt.create({
        data: {
          ...(attemptKey ? { id: attemptKey } : {}),
          playerId: player.id, roomId: room.id, score: result.score, passed: result.passed,
          criticalErrors: result.criticalMisses.length,
          breakdown: { categories: result.categories, criticalMisses: result.criticalMisses, level: result.level } as unknown as Prisma.InputJsonValue,
          answers: answers as unknown as Prisma.InputJsonValue,
        },
      });
      const prev = await tx.roomProgress.findUnique({ where: { playerId_roomId: { playerId: player.id, roomId: room.id } } });
      if (!prev) {
        await tx.roomProgress.create({
          data: { playerId: player.id, roomId: room.id, bestScore: result.score, passed: result.passed, attempts: 1, lastPlayedAt: now, passedAt: result.passed ? now : null },
        });
      } else {
        await tx.roomProgress.update({
          where: { playerId_roomId: { playerId: player.id, roomId: room.id } },
          data: {
            bestScore: Math.max(prev.bestScore, result.score),
            passed: prev.passed || result.passed,
            attempts: prev.attempts + 1,
            lastPlayedAt: now,
            passedAt: prev.passedAt ?? (result.passed ? now : null),
          },
        });
      }
    }); } catch (e) {
      // Concurrent retries can collide on the primary key. Replay only a matching committed attempt.
      const existing = await replay();
      if (existing) return existing;
      throw e;
    }
    const newBadges = (await getBadgeIds(player.id)).filter((b) => !before.has(b));
    return NextResponse.json({ saved: true, result, newBadges });
  } catch (e) {
    console.error("save failed", e);
    return NextResponse.json({ error: "Could not save" }, { status: 500 });
  }
}
