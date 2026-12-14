import { NextResponse } from "next/server";
import { prisma, dbEnabled } from "@/lib/db";
import { getPlayer, setSession } from "@/lib/session";
import { isPiEdition, piApp } from "@/lib/edition";

/** Pi's API. Overridable so tests can point at a local stand-in. */
const PI_API = process.env.PI_API_BASE ?? "https://api.minepi.com";
/** App Studio's login exchange (App Studio listings: testnet.buildthebunker.com and the-bunker-two.vercel.app). */
const APPSTUDIO_LOGIN = process.env.PI_APPSTUDIO_LOGIN_URL ?? "https://backend.appstudio-u7cm9zhmha0ruwv8.piappengine.com/pi/auth/v1/login";

type PiUser = { uid?: string; username?: string };

/** App Studio checks the token with the Pi Platform; its answer is an identity we can trust. */
async function viaAppStudio(token: string): Promise<PiUser | null> {
  const r = await fetch(APPSTUDIO_LOGIN, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken: token }), cache: "no-store",
  });
  console.log(`[pi-auth] appstudio exchange status=${r.status}`);
  if (!r.ok) return null;
  const j = await r.json();
  return j?.user?.uid && j.user.username ? j.user : null;
}

/** Pi's own check, used by the Developer Portal apps. */
async function viaPi(token: string): Promise<PiUser | null> {
  const r = await fetch(`${PI_API}/v2/me`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  console.log(`[pi-auth] pi /v2/me status=${r.status}`);
  return r.ok ? await r.json() : null;
}

/** Ask who owns this accessToken. Returns null if the token isn't confirmed. */
async function verifyToken(token: string): Promise<PiUser | null> {
  try {
    const app = await piApp();
    if (app === "studio") return await viaAppStudio(token);
    if (app === "testnet") {
      // testnet.buildthebunker.com is both the Developer Portal Testnet app and an App Studio listing:
      // App Studio first; if it doesn't confirm the token, Pi's own check (a Developer Portal token).
      return (await viaAppStudio(token).catch(() => null)) ?? (await viaPi(token));
    }
    return await viaPi(token);
  } catch (e) { console.error("pi token check failed", e); return null; }
}

/**
 * Sign in with Pi. The browser sends the accessToken from Pi.authenticate();
 * the only trusted identity is what Pi confirms for that token (Pi's /v2/me, or
 * App Studio's login exchange on the App Studio listing). Any uid/username the browser sends is ignored.
 * A guest's progress on this device is kept by attaching the Pi identity to it.
 */
export async function POST(req: Request) {
  if (!(await isPiEdition())) return NextResponse.json({ error: "pi_only" }, { status: 404 });
  if (!dbEnabled) return NextResponse.json({ error: "no_db" }, { status: 503 });
  let token = "";
  try { token = String((await req.json()).accessToken ?? ""); } catch { /* bad body */ }
  if (!token || token.length > 4096) return NextResponse.json({ error: "token_required" }, { status: 400 });

  const me = await verifyToken(token);
  if (!me?.uid || !me.username) return NextResponse.json({ error: "invalid_token" }, { status: 401 });

  const uid = String(me.uid), username = String(me.username).slice(0, 60);
  let player = await prisma.player.findUnique({ where: { piUid: uid } });
  if (player) {
    if (player.piUsername !== username) player = await prisma.player.update({ where: { id: player.id }, data: { piUsername: username } });
  } else {
    const current = await getPlayer();
    // Same Pioneer (same Pi-verified username) signing in through the other Pi app on this host
    // (Developer Portal Testnet app vs App Studio): Pi gives each app its own uid. Keep their progress
    // and use the uid of the app they're in now, so Testnet rewards can be paid to it.
    // (The browser may keep separate cookies per Pi app, so also match a Testnet reward claim that Pi
    // refused because it was made from the other app.)
    const sameOnTestnet = (await piApp()) !== "testnet" ? null
      : current?.piUid && current.piUsername === username ? current
      : await prisma.player.findFirst({ where: { piUsername: username, id: { in: (await prisma.piPayout.findMany({ where: { status: { not: "completed" }, error: { contains: "user_not_found" } }, select: { playerId: true } })).map((r: { playerId: string }) => r.playerId) } } });
    if (sameOnTestnet) {
      player = await prisma.player.update({ where: { id: sameOnTestnet.id }, data: { piUid: uid } });
      await setSession(player.id);
      return NextResponse.json({ ok: true, username });
    }
    // Keep this device's guest progress: attach Pi to a plain guest (no email, no Pi yet).
    if (current && !current.email && !current.piUid) {
      player = await prisma.player.update({ where: { id: current.id }, data: { piUid: uid, piUsername: username, displayName: current.displayName ?? username } });
    } else {
      player = await prisma.player.create({ data: { piUid: uid, piUsername: username, displayName: username } });
    }
  }
  await setSession(player.id);
  return NextResponse.json({ ok: true, username });
}
