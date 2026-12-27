import { ROOMS } from "@/lib/rooms";
import { liveRoom, latestSignoff, contentVersion } from "@/lib/content";
import { getPlayer } from "@/lib/session";
import { getRoomStatuses } from "@/lib/progress";
import { needsPlan } from "@/lib/plan";
import type { ReviewedRoom } from "@/lib/learningMemory";
import AdaptiveChallenge from "@/components/AdaptiveChallenge";

export const dynamic = "force-dynamic";
export default async function AdaptivePage() {
  const player = await getPlayer().catch(()=>null);
  const statuses = await getRoomStatuses(player?.id ?? null);
  // Challenge questions must not preview answers from an unpassed official room.
  const eligible = ROOMS.filter(r=>statuses.some(s=>s.id===r.id && s.unlocked && s.passed) && !needsPlan(r.id,player));
  const rooms=await Promise.all(eligible.map(async (r):Promise<ReviewedRoom|null>=>{
    const room=await liveRoom(r.id);
    if(!room||!(await latestSignoff(room.id,room)))return null;
    return {room,version:contentVersion(room)};
  }));
  return <AdaptiveChallenge rooms={rooms.filter((r):r is ReviewedRoom=>r!==null)} />;
}
