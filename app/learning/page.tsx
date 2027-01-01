import { ROOMS } from "@/lib/rooms";
import { liveRoom, latestSignoff, contentVersion } from "@/lib/content";
import { getPlayer } from "@/lib/session";
import { getRoomStatuses } from "@/lib/progress";
import { needsPlan } from "@/lib/plan";
import type { ReviewedRoom } from "@/lib/learningMemory";
import LearningDashboard from "@/components/LearningDashboard";

export const dynamic = "force-dynamic";
export default async function LearningPage() {
  const player = await getPlayer().catch(()=>null);
  const statuses = await getRoomStatuses(player?.id ?? null);
  const accessible = ROOMS.filter(r=>statuses.some(s=>s.id===r.id && s.unlocked) && !needsPlan(r.id,player));
  const rooms = await Promise.all(accessible.map(async (r): Promise<ReviewedRoom | null> => {
    const room = await liveRoom(r.id);
    if (!room || !(await latestSignoff(room.id,room))) return null;
    return {room,version:contentVersion(room)};
  }));
  return <LearningDashboard rooms={rooms.filter((r): r is ReviewedRoom=>r!==null)} />;
}
