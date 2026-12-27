import type { PracticeRef } from "./scoring";
import { activeCards, cardKey, summarize, type Memory, type ReviewedRoom } from "./learningMemory";

export type Pathway = "beginner" | "intermediate" | "advanced";
export type DecisionFormat = "sort" | "place" | "quiz";
export type Challenge = PracticeRef & { roomId: string; version: string; format: DecisionFormat; safety: boolean };
export type ChallengeAnswer = { challenge: Challenge; pathway: Pathway; correct: boolean };
export type ChallengeSession = { pathway: Pathway; streak: number; answers: ChallengeAnswer[] };
export const CHALLENGE_LENGTH = 6;
const LEVELS: Pathway[] = ["beginner","intermediate","advanced"];

/** The server supplies only accessible, passed, exactly signed-off rooms. */
export function challengePool(rooms: ReviewedRoom[]): Challenge[] {
  return rooms.flatMap(({room,version})=>{
    const base = {roomId:room.id,version};
    const sort: Challenge[] = room.items.map((it,index)=>({...base,stage:"sort",index,format:"sort",safety:!!it.critical}));
    const stages: Challenge[] = room.stages.flatMap(s=>s.kind==="place"
      ? s.items.map((it,index):Challenge=>({...base,stage:s.key,index,format:"place",safety:!!it.unsafe?.length}))
      : s.qs.map((q,index):Challenge=>({...base,stage:s.key,index,format:"quiz",safety:!!q.critical})));
    return [...sort,...stages];
  });
}

/** Provisional learning evidence, not an official grade or emergency-readiness certification. */
export function pathwayEvidence(memory: Memory | null, rooms: ReviewedRoom[], now: number) {
  const cards = memory ? activeCards(memory,rooms) : [];
  const stats = summarize(cards,now);
  const reviewed = cards.filter(c=>c.reviews>0).length;
  const unresolvedSafety = cards.filter(c=>c.critical && c.step<3).length;
  const pathway: Pathway = stats.completed>=5 && reviewed>=5 && (stats.accuracy??0)>=85 && !unresolvedSafety ? "advanced"
    : reviewed>=3 && (stats.accuracy??0)>=75 ? "intermediate" : "beginner";
  return {pathway,reviewed,unresolvedSafety,...stats};
}

export const startChallenge = (pathway: Pathway): ChallengeSession => ({pathway,streak:0,answers:[]});
const formatOrder: Record<Pathway,DecisionFormat[]> = {
  beginner:["sort","place","quiz"],
  intermediate:["place","quiz","sort"],
  advanced:["quiz","place","sort"]
};

/** Format-based progression, with safety/recurrence prioritization and no repeated decision per session. */
export function nextChallenge(pool: Challenge[], memory: Memory | null, session: ChallengeSession, now: number): Challenge | null {
  if(session.answers.length>=CHALLENGE_LENGTH) return null;
  const seen=new Set(session.answers.map(a=>cardKey(a.challenge)));
  const known=new Map((memory?.cards??[]).map(c=>[cardKey(c),c]));
  const last=session.answers.at(-1)?.challenge;
  const order=formatOrder[session.pathway];
  return pool.filter(c=>!seen.has(cardKey(c))).sort((a,b)=>{
    const ma=known.get(cardKey(a)), mb=known.get(cardKey(b));
    const urgent=(c:Challenge,m:typeof ma)=>Number(c.safety && !!m && m.dueAt!==null && m.dueAt<=now);
    const aFormat=order.indexOf(a.format),bFormat=order.indexOf(b.format);
    const concerns=(m:typeof ma)=>m && m.step<3 ? m.misses : 0;
    // Prioritize overdue safety, then task format, then recurring and safety-sensitive decisions.
    // In advanced practice, alternate formats when possible to exercise transfer without new safety advice.
    const mix=(c:Challenge)=>session.pathway==="advanced" && last?.format===c.format?1:0;
    return urgent(b,mb)-urgent(a,ma) || mix(a)-mix(b) || aFormat-bFormat ||
      concerns(mb)-concerns(ma) || Number(b.safety)-Number(a.safety) ||
      Number(a.roomId===last?.roomId)-Number(b.roomId===last?.roomId) ||
      cardKey(a).localeCompare(cardKey(b));
  })[0]??null;
}

/** Adapt the current practice session only; memory, official scoring and rewards are not mutated. */
export function submitChallenge(session: ChallengeSession, challenge: Challenge, correct: boolean): ChallengeSession {
  if(session.answers.length>=CHALLENGE_LENGTH || session.answers.some(a=>cardKey(a.challenge)===cardKey(challenge))) return session;
  let level=LEVELS.indexOf(session.pathway), streak=correct?session.streak+1:0;
  if(!correct) level=challenge.safety?0:Math.max(0,level-1);
  else if(streak>=2){ level=Math.min(LEVELS.length-1,level+1);streak=0; }
  return {pathway:LEVELS[level],streak,answers:[...session.answers,{challenge,pathway:session.pathway,correct}]};
}
export function challengeSummary(session: ChallengeSession) {
  const correct=session.answers.filter(a=>a.correct).length;
  const safety=session.answers.filter(a=>a.challenge.safety && !a.correct).length;
  return {answered:session.answers.length,correct,safety,missed:session.answers.filter(a=>!a.correct).map(a=>a.challenge),
    formats:(["sort","place","quiz"] as const).map(format=>{
      const answers=session.answers.filter(a=>a.challenge.format===format);
      return {format,total:answers.length,correct:answers.filter(a=>a.correct).length};
    })};
}
