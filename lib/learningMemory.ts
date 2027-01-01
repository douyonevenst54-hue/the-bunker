import type { Room } from "./rooms/types";
import type { PracticeRef, RoomResult } from "./scoring";

export const MEMORY_KEY = "bunker.learning.v1";
export const DAY = 86400000;
const INTERVALS = [1, 3, 7] as const;
const LIMIT = 512, ATTEMPTS = 128;
export type ReviewedRoom = { room: Room; version: string };
export type MemoryCard = PracticeRef & {
  roomId: string; version: string; critical: boolean; misses: number; step: number;
  dueAt: number | null; reviews: number; correct: number;
};
export type Memory = { schema: 1; cards: MemoryCard[]; attempts: string[] };
export const emptyMemory = (): Memory => ({ schema: 1, cards: [], attempts: [] });
const integer = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const token = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
const versionValid = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
export const cardKey = (c: Pick<MemoryCard, "roomId" | "version" | "stage" | "index">) =>
  [c.roomId, c.version, c.stage, c.index].join(":");
export function parseMemory(raw: string | null): Memory | null {
  if (!raw || raw.length > 500000) return null;
  try {
    const m = JSON.parse(raw);
    if (m?.schema !== 1 || !Array.isArray(m.cards) || m.cards.length > LIMIT ||
        !Array.isArray(m.attempts) || m.attempts.length > ATTEMPTS || !m.attempts.every(token)) return null;
    if (!m.cards.every((c: MemoryCard) => c && token(c.roomId) && versionValid(c.version) &&
        token(c.stage) && integer(c.index, 0, 999) && typeof c.critical === "boolean" &&
        integer(c.misses, 1) && integer(c.step, 0, 3) && integer(c.reviews) &&
        integer(c.correct, c.step, c.reviews) && (c.step === 3 ? c.dueAt === null : integer(c.dueAt, 0, 8640000000000000)))) return null;
    if (new Set(m.cards.map(cardKey)).size !== m.cards.length) return null;
    return m as Memory;
  } catch { return null; }
}
export function validRef(room: Room, ref: PracticeRef): boolean {
  if (!integer(ref.index)) return false;
  if (ref.stage === "sort") return ref.index < room.items.length;
  const s = room.stages.find(x => x.key === ref.stage);
  return !!s && ref.index < (s.kind === "place" ? s.items.length : s.qs.length);
}
/** Record one explicitly saved, completed attempt; no score, identity or answer text is stored. */
export function recordMisses(m: Memory, reviewed: ReviewedRoom, attempt: string, result: Pick<RoomResult, "practice" | "review">, now: number): Memory {
  if (!token(attempt) || !versionValid(reviewed.version) || m.attempts.includes(attempt)) return m;
  const { room, version } = reviewed;
  const cards = new Map(m.cards.filter(c => c.roomId !== room.id || c.version === version).map(c => [cardKey(c), c]));
  const seen = new Set<string>();
  for (const [refs, critical] of [[result.practice ?? [], true], [result.review ?? [], false]] as const) {
    for (const ref of refs) {
      if (!validRef(room, ref)) continue;
      const c = { roomId: room.id, version, stage: ref.stage, index: ref.index };
      const key = cardKey(c);
      if (seen.has(key)) continue;
      seen.add(key);
      const prev = cards.get(key);
      cards.set(key, { ...c, critical: critical || !!prev?.critical, misses: (prev?.misses ?? 0) + 1,
        step: 0, dueAt: now + DAY, reviews: prev?.reviews ?? 0, correct: prev?.correct ?? 0 });
    }
  }
  // Prefer active safety review and recently repeated mistakes over completed history if capacity is reached.
  const all = [...cards.values()].sort((a,b) => Number(a.dueAt === null) - Number(b.dueAt === null) ||
    Number(b.critical) - Number(a.critical) || b.misses - a.misses || (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity));
  return { schema: 1, cards: all.slice(0, LIMIT), attempts: [...m.attempts, attempt].slice(-ATTEMPTS) };
}
/** Only accessible, currently signed-off versions may be recommended or shown. */
export function activeCards(m: Memory, rooms: ReviewedRoom[]): MemoryCard[] {
  const by = new Map(rooms.map(x => [x.room.id, x]));
  return m.cards.filter(c => { const r = by.get(c.roomId); return !!r && c.version === r.version && validRef(r.room, c); });
}
export function dueCards(cards: MemoryCard[], now: number): MemoryCard[] {
  return cards.filter(c => c.dueAt !== null && c.dueAt <= now).sort((a,b) =>
    Number(b.critical) - Number(a.critical) || b.misses - a.misses ||
    (a.dueAt ?? 0) - (b.dueAt ?? 0) || cardKey(a).localeCompare(cardKey(b)));
}
/** First response only; a failed recall restarts the 1-day interval. No changes to official scores. */
export function answerRecall(m: Memory, reviewed: ReviewedRoom, expected: MemoryCard, right: boolean, now: number): Memory {
  if (!activeCards({ ...m, cards: [expected] }, [reviewed]).length || expected.dueAt === null || expected.dueAt > now) return m;
  const key = cardKey(expected);
  const current = m.cards.find(c => cardKey(c) === key);
  if (!current || current.dueAt !== expected.dueAt || current.reviews !== expected.reviews ||
      current.misses !== expected.misses || current.step !== expected.step) return m;
  const step = right ? current.step + 1 : 0;
  const next = { ...current, step, dueAt: step === 3 ? null : now + INTERVALS[step] * DAY,
    reviews: current.reviews + 1, correct: current.correct + Number(right) };
  return { ...m, cards: m.cards.map(c => cardKey(c) === key ? next : c) };
}
export function summarize(cards: MemoryCard[], now: number) {
  const reviews = cards.reduce((n,c) => n+c.reviews,0), correct = cards.reduce((n,c)=>n+c.correct,0);
  return { tracked: cards.length, recurring: cards.filter(c=>c.misses > 1).length,
    due: dueCards(cards,now).length, completed: cards.filter(c=>c.step===3).length, reviews, correct,
    accuracy: reviews ? Math.round(correct * 100 / reviews) : null };
}
export function recommendRoom(cards: MemoryCard[], now: number): string | null {
  const due = dueCards(cards, now);
  if (due.length) return due[0].roomId;
  const pending = cards.filter(c=>c.dueAt!==null).sort((a,b)=>
    Number(b.critical)-Number(a.critical) || b.misses-a.misses || (a.dueAt??0)-(b.dueAt??0) || cardKey(a).localeCompare(cardKey(b)));
  return pending[0]?.roomId ?? null;
}
