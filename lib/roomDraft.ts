import { stageLength, type Room, type RoomAnswers } from "./rooms/types";

/**
 * Unfinished room answers, kept on this device so a player who leaves can pick up where they stopped
 * (2D and 3D share the same draft). Nothing here is trusted: the server scores the final answers.
 */
const KEY = (id: string) => `bunker-draft:${id}`;
const MAX_AGE = 7 * 864e5;

export function loadDraft(room: Room): RoomAnswers | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY(room.id)) ?? "null");
    if (!d || d.v !== 1 || Date.now() - d.at > MAX_AGE || !Array.isArray(d.a?.sort)) return null;
    return answeredCount(room, d.a) > 0 ? d.a : null;
  } catch { return null; }
}
// A stable per-draft token makes a completion retry safe within the same player identity.
export function saveDraft(room: Room, a: RoomAnswers): string | undefined {
  try {
    const previous = JSON.parse(localStorage.getItem(KEY(room.id)) ?? "null");
    const token = previous?.v === 1 && Date.now() - previous.at <= MAX_AGE && typeof previous.attemptId === "string"
      ? previous.attemptId : crypto.randomUUID();
    localStorage.setItem(KEY(room.id), JSON.stringify({ v: 1, at: Date.now(), a, attemptId: token }));
    return token;
  } catch { return undefined; /* private mode etc. */ }
}
export function clearDraft(room: Room) {
  try { localStorage.removeItem(KEY(room.id)); } catch { /* ignore */ }
}

/** Total quick choices in a room: each supply, each placement, each question. */
export const totalChoices = (room: Room) => room.items.length + room.stages.reduce((n, s) => n + stageLength(s), 0);

export function answeredCount(room: Room, a: RoomAnswers): number {
  let n = a.sort.filter((x) => x != null).length;
  for (const s of room.stages) {
    const v = a.stages[s.key];
    if (Array.isArray(v)) n += s.kind === "place" ? (v.length === stageLength(s) ? v.length : 0) : v.filter((x) => x != null).length;
  }
  return n;
}

/** Where to continue: the first unanswered supply, else the first unfinished stage and question. */
export function resumePoint(room: Room, a: RoomAnswers): { sort: number } | { stage: number; q: number } | { done: true } {
  const s = a.sort.findIndex((x) => x == null);
  if (s >= 0 || a.sort.length < room.items.length) return { sort: s >= 0 ? s : a.sort.length };
  for (let k = 0; k < room.stages.length; k++) {
    const st = room.stages[k];
    const v = a.stages[st.key];
    if (st.kind === "place") { if (!Array.isArray(v) || v.length !== stageLength(st)) return { stage: k, q: 0 }; continue; }
    const done = Array.isArray(v) ? v.findIndex((x) => x == null) : 0;
    const len = Array.isArray(v) ? v.length : 0;
    if (done >= 0 || len < stageLength(st)) return { stage: k, q: done >= 0 ? done : len };
  }
  return { done: true };
}
