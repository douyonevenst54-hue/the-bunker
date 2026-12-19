import "server-only";
import { prisma, dbEnabled } from "./db";
import { ROOMS, getRoom } from "./rooms";
import { SCENARIOS, getScenario } from "./scenarios";
import type { Room } from "./rooms/types";
import type { Scenario } from "./scenarios/types";

/** Everything an admin can edit: the six rooms and the scenarios. */
export const CONTENT_IDS = [...ROOMS.map((r) => r.id), ...SCENARIOS.map((s) => s.id)];
export const baseContent = (id: string): Room | Scenario | undefined => getRoom(id) ?? getScenario(id);

import { buildCandidate, contentVersion, textFields } from "./contentVersion";
export { getByPath, textFields, contentVersion } from "./contentVersion";
/** A path is editable only if it points at an existing player-facing string. */
export function isEditablePath(id: string, path: string): boolean {
  const base = baseContent(id);
  return !!base && textFields(base).some((f) => f.path === path);
}


type Content = Room | Scenario;
/** Admin candidate: errors propagate rather than falsely certifying a partial read. */
export async function reviewCandidate<T extends Content>(base: T) {
  const revs = await prisma.contentRevision.findMany({
    where: { contentId: base.id, status: "approved" },
    orderBy: [{ reviewedAt: "asc" }, { id: "asc" }],
    select: { id: true, path: true, oldValue: true, newValue: true, baseVersion: true },
  });
  return buildCandidate(base, revs);
}
/** DB edits become player-visible only when the exact candidate has a recorded sign-off. */
export async function liveContent<T extends Content>(base: T): Promise<T> {
  if (!dbEnabled) return base;
  try {
    const candidate = await reviewCandidate(base);
    const sign = await findSignoff(base.id, candidate.version);
    return sign ? candidate.content : base;
  } catch (e) {
    console.error("content review lookup failed", e);
    return base;
  }
}
export async function liveRoom(id: string) { const b = getRoom(id); return b ? liveContent(b) : undefined; }
export async function liveScenario(id: string) { const b = getScenario(id); return b ? liveContent(b) : undefined; }
export function findSignoff(contentId: string, version: string) {
  return prisma.contentSignoff.findFirst({
    where: { contentId, contentVersion: version }, orderBy: { createdAt: "desc" },
  });
}
export async function latestSignoff(contentId: string, rendered?: Content) {
  if (!dbEnabled) return null;
  try {
    const base = baseContent(contentId);
    if (!base) return null;
    return await findSignoff(contentId, contentVersion(rendered ?? await liveContent(base)));
  } catch { return null; }
}
