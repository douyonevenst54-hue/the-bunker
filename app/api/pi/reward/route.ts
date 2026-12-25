import { fakeChain } from "@/lib/piAccess";
import { NextResponse } from "next/server";
import { prisma, dbEnabled } from "@/lib/db";
import { getPlayer } from "@/lib/session";
import { isPiEdition, piApp } from "@/lib/edition";
import { ROOM1_REWARD, payRoom1Reward, rewardsEnabled, claimChristmas, CHRISTMAS_CAMPAIGN } from "@/lib/piPayout";

// Testnet consent is checked independently of the session that allows the player to play.
// A wallet token never signs in a new user or changes the current player.
async function verifyWallet(token: unknown, uid: string) {
  const deny = (error: string, status = 403) => {
    console.info("[pi-claim] " + error);
    return NextResponse.json({ error }, { status });
  };
  if (typeof token !== "string" || !token.trim() || token.length > 4096) return deny("walletPermission");
  const api = process.env.PI_API_BASE ?? "https://api.minepi.com";
  const isolated = process.env.BUNKER_ISOLATED_PREVIEW_DB === "1" && fakeChain(process.env)
    && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(api);
  if (api !== "https://api.minepi.com" && !isolated) return deny("walletUnavailable", 503);
  try {
    const response = await fetch(api + "/v2/me", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
    });
    if (response.status === 401 || response.status === 403) return deny("walletPermission");
    if (!response.ok) return deny("walletUnavailable", 503);
    const me = await response.json();
    if (!me?.uid || me.uid !== uid) return deny("walletAccount");
    const scopes = me.credentials?.scopes;
    if (!Array.isArray(scopes) || !scopes.includes("wallet_address")) return deny("walletPermission");
    const expiry = me.credentials.valid_until?.iso8601;
    if (expiry != null && !(Date.parse(expiry) > Date.now())) return deny("walletPermission");
    console.info("[pi-claim] wallet_verified");
    return null;
  } catch { return deny("walletUnavailable", 503); }
}

/** Claim the Testnet Room 1 reward (0.1 Test-π), once per Pi account, after passing Room 1. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!(await isPiEdition()) || !(await rewardsEnabled()) || !dbEnabled) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const player = await getPlayer();
  if (!player?.piUid) return NextResponse.json({ error: "piOnly" }, { status: 401 });
  const testnet = (await piApp()) === "testnet";
  if (body?.campaign === "christmas") {
    if (!testnet) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const blocked = await verifyWallet(body?.accessToken, player.piUid);
    if (blocked) return blocked;
    const r = await claimChristmas({ id: player.id, piUid: player.piUid, piUsername: player.piUsername });
    return r.status === "completed" ? NextResponse.json({ ok: true, txid: r.txid })
      : NextResponse.json({ error: r.code ?? "payoutFailed" }, { status: r.code === "giftClosed" ? 404 : 409 });
  }
  const existing = await prisma.piPayout.findUnique({ where: { piUid_kind: { piUid: player.piUid, kind: ROOM1_REWARD.kind } } });
  if (existing?.campaign === CHRISTMAS_CAMPAIGN && existing.status !== "completed") return NextResponse.json({ error: "giftReview" }, { status: 409 });
  const passed = await prisma.roomProgress.findFirst({ where: { playerId: player.id, roomId: ROOM1_REWARD.room, passed: true } });
  if (!passed) return NextResponse.json({ error: "notPassed" }, { status: 403 });
  if (testnet) {
    const blocked = await verifyWallet(body?.accessToken, player.piUid);
    if (blocked) return blocked;
  }
  const r = await payRoom1Reward({ id: player.id, piUid: player.piUid });
  return r.status === "completed"
    ? NextResponse.json({ ok: true, txid: r.txid })
    : NextResponse.json({ error: r.code ?? "payoutFailed" }, { status: r.code === "noWallet" || r.code === "otherApp" ? 409 : 502 });
}
