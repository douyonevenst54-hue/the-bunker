"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLang } from "./LangProvider";
import { activeCards, dueCards, summarize, recommendRoom, answerRecall, cardKey, type Memory, type MemoryCard, type ReviewedRoom } from "@/lib/learningMemory";
import { readMemory, writeMemory, clearMemory } from "@/lib/learningStorage";
import { practiceCard } from "@/lib/roomPractice";

export default function LearningDashboard({ rooms }: { rooms: ReviewedRoom[] }) {
  const {lang,t} = useLang(), ht = lang === "ht";
  const [memory,setMemory] = useState<Memory|null>(null);
  const [loaded,setLoaded] = useState(false);
  const [now,setNow] = useState(0);
  const [selected,setSelected] = useState<MemoryCard|null>(null);
  const [picked,setPicked] = useState<number|null>(null);
  const [error,setError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    const refresh=()=>{setMemory(readMemory());setNow(Date.now());setLoaded(true)};
    refresh();
    window.addEventListener("storage",refresh);
    window.addEventListener("focus",refresh);
    const timer=window.setInterval(refresh,60000);
    return ()=>{window.removeEventListener("storage",refresh);window.removeEventListener("focus",refresh);window.clearInterval(timer)};
  },[]);
  const cards = memory ? activeCards(memory,rooms) : [];
  const stats = summarize(cards,now), due = dueCards(cards,now);
  const rec = rooms.find(r=>r.room.id===recommendRoom(cards,now));
  const selectedRoom = selected && rooms.find(r=>r.room.id===selected.roomId && r.version===selected.version);
  const card = selected && selectedRoom ? practiceCard(selectedRoom.room,selected,lang,[t("use"),t("skip"),t("avoid")]) : null;
  const start = (c: MemoryCard) => {setSelected(c);setPicked(null);setError(false);requestAnimationFrame(()=>heading.current?.focus());};
  const current = selected && cards.find(c=>cardKey(c)===cardKey(selected));
  const stillDue = !!current && current.dueAt===selected?.dueAt && current.reviews===selected?.reviews && current.misses===selected?.misses && current.step===selected?.step;
  const fmt = (time: number)=>new Intl.DateTimeFormat(ht?"ht":"en",{dateStyle:"medium",timeStyle:"short"}).format(time);
  return <div className="card">
    <h1>{ht?"Memwa aprantisaj mwen":"My learning memory"}</h1>
    <p>{ht?"Revizyon opsyonèl sou navigatè sa a sèlman. Nòt, rekonpans ak aksè ofisyèl yo pa chanje.":"Optional review on this browser only. Official scores, rewards and access do not change."}</p>
    {!loaded ? <p role="status">{ht?"Ap chaje":"Loading…"}</p> : !memory ? <p>{ht?"Fini yon chanm ki gen kontni apwouve epi chwazi sove erè yo pou kòmanse.":"Finish a room with approved content and choose Save for later review to start."}</p> : <>
      <div className="ready-areas">
        <p>{ht?"Pou revize kounye a":"Due now"}: <strong>{stats.due}</strong></p>
        <p>{ht?"Desizyon ki sove":"Tracked decisions"}: <strong>{stats.tracked}</strong></p>
        <p>{ht?"Erè ki repete":"Recurring mistakes"}: <strong>{stats.recurring}</strong></p>
        <p>{ht?"Sik revizyon ki fini":"Completed review cycles"}: <strong>{stats.completed}/{stats.tracked}</strong></p>
        <p>{ht?"Bon repons nan premye esè revizyon":"First-try review accuracy"}: <strong>{stats.accuracy===null?"—":stats.accuracy+"%"} ({stats.correct}/{stats.reviews})</strong></p>
      </div>
      <p className="note">{ht?"Sa a mezire pratik sèlman, li pa yon sètifika preparasyon.":"These are practice measures, not certification of emergency readiness."}</p>
      {memory.cards.length>cards.length && <p className="note">{ht?"Gen revizyon ki pa disponib paske aksè oswa apwobasyon kontni an chanje.":"Some saved reviews are unavailable because access or content approval has changed."}</p>}
      {rec && <div style={{marginTop:12}}><strong>{ht?"Chanm rekòmande":"Recommended room"}: {rec.room.ui[lang].title}</strong>
        <Link className="btn ghost" href={"/room/"+rec.room.id}>{ht?"Retounen nan chanm nan":"Return to room"}</Link></div>}
      {!selected && due.length>0 && <button className="btn" type="button" onClick={()=>start(due[0])}>{ht?"Kòmanse revizyon":"Start due review"} ({due.length})</button>}
      {!selected && due.length===0 && cards.some(c=>c.dueAt!==null) && <p>{ht?"Pwochen revizyon":"Next review"}: {fmt(Math.min(...cards.flatMap(c=>c.dueAt===null?[]:[c.dueAt])))}</p>}
      {selected && card && <section style={{marginTop:16}}>
        <h2 ref={heading} tabIndex={-1}>{card.scene}: {card.prompt}</h2>
        <div className="opts">{card.choices.map((choice,i)=><button key={i} type="button" className={"opt"+(picked!==null&&card.correct.includes(i)?" right":picked===i?" wrong":"")} disabled={picked!==null||!stillDue}
          onClick={()=>{
            const latest=readMemory();
            if(!latest||!selectedRoom){setError(true);return;}
            const next=answerRecall(latest,selectedRoom,selected,card.correct.includes(i),Date.now());
            if(next===latest||!writeMemory(next)){setError(true);setMemory(latest);return;}
            setMemory(next);setNow(Date.now());setPicked(i);setError(false);
          }}>{choice}</button>)}</div>
        {picked!==null && <div role="status"><p><b>{card.correct.includes(picked)?t("right"):t("wrong")}</b> — {card.why}</p>
          <p>{ht?"Rezilta revizyon an sove sou aparèy sa a.":"Review result saved on this device."}</p></div>}
        {picked!==null || !stillDue ? <button className="btn" type="button" onClick={()=>{setSelected(null);setPicked(null);setError(false)}}>{ht?"Retounen nan plan an":"Return to plan"}</button> : <button className="btn ghost" type="button" onClick={()=>setSelected(null)}>{ht?"Anile":"Cancel"}</button>}
      </section>}
      <button type="button" className="btn ghost" onClick={()=>{
        if(!window.confirm(ht?"Efase tout memwa aprantisaj ki sou navigatè sa a?":"Erase all learning memory in this browser?"))return;
        if(clearMemory()){setMemory(null);setSelected(null);setPicked(null);setError(false)}else setError(true);
      }}>{ht?"Efase memwa lokal":"Clear local learning memory"}</button>
    </>}
    {error && <p role="alert">{ht?"Memwa a pa t kapab sove oswa li te chanje. Eseye ankò.":"Memory could not be saved or has changed. Return to the plan and try again."}</p>}
    <Link className="btn" href="/learning/adaptive">{ht?"Pratik adaptatif":"Adaptive practice"}</Link>
    <Link className="btn ghost" href="/">{t("backToBunker")}</Link>
  </div>;
}
