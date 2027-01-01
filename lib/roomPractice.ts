import type { Room, Lang } from "./rooms/types";
import type { PracticeRef, RoomResult } from "./scoring";
import { optionOrder } from "./shuffle";

/** Critical practice stays available; ordinary misses require exact content sign-off. */
export function practiceRefs(result: Pick<RoomResult, "practice" | "review">, reviewed: boolean): PracticeRef[] {
  return [...(result.practice ?? []), ...(reviewed ? result.review ?? [] : [])];
}

export function practiceCard(room: Room, ref: PracticeRef, lang: Lang, bins: string[]) {
  const { stage, index } = ref;
  if (stage === "sort") {
    const it = room.items[index];
    return { prompt: it[lang][0], icon: it.e, scene: room.ui[lang].catSort,
      choices: bins, correct: [["u","s","a"].indexOf(it.b)], why: it[lang][1] };
  }
  const s = room.stages.find(entry => entry.key === stage)!;
  if (s.kind === "place") {
    const it = s.items[index];
    return { prompt: it.name[lang], icon: it.e, scene: s.label[lang],
      choices: s.zones.map(z => z.label[lang]),
      correct: s.zones.flatMap((z,i) => it.ok.includes(z.id) ? [i] : []),
      why: it.why.ok[lang] };
  }
  const q = s.qs[index];
  const order = optionOrder(q[lang].o.length, room.id + "/practice/" + stage + "/" + index);
  return { prompt: q[lang].q, icon: null, scene: s.scene?.[lang] ?? s.label[lang],
    choices: order.map(i => q[lang].o[i]), correct: [order.indexOf(q.a)], why: q[lang].x };
}

// A miss returns to the end of the practice queue. No score or progress writes.
export function advancePractice(queue: number[], right: boolean) {
  if (!queue.length) return [];
  return right ? queue.slice(1) : [...queue.slice(1), queue[0]];
}
