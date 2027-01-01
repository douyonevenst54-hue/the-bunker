"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLang } from "./LangProvider";
import Icon from "./Icon";
import { readMemory } from "@/lib/learningStorage";
import { cardKey, type Memory, type ReviewedRoom } from "@/lib/learningMemory";
import { CHALLENGE_LENGTH, challengePool, challengeSummary, nextChallenge, pathwayEvidence, startChallenge, submitChallenge, type Challenge, type ChallengeSession, type DecisionFormat, type Pathway } from "@/lib/adaptiveLearning";
import { practiceCard } from "@/lib/roomPractice";

export default function AdaptiveChallenge({rooms}:{rooms:ReviewedRoom[]}) {
  const {lang,t}=useLang(), ht=lang==="ht";
  const [memory,setMemory]=useState<Memory|null>(null);
  const [loaded,setLoaded]=useState(false);
  const [now,setNow]=useState(0);
  const [session,setSession]=useState<ChallengeSession|null>(null);
  const [question,setQuestion]=useState<Challenge|null>(null);
  const [picked,setPicked]=useState<number|null>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const next=useRef<HTMLButtonElement>(null);
  const answered=useRef(false);
  const focus=()=>requestAnimationFrame(()=>heading.current?.focus());
  useEffect(()=>{
    const refresh=()=>{setMemory(readMemory());setNow(Date.now());setLoaded(true)};
    refresh();
    window.addEventListener("focus",refresh);window.addEventListener("storage",refresh);
    return ()=>{window.removeEventListener("focus",refresh);window.removeEventListener("storage",refresh)};
  },[]);
  const pool=challengePool(rooms), evidence=pathwayEvidence(memory,rooms,now);
  const labels: Record<Pathway,string> = ht?{beginner:"Debitan",intermediate:"Entèmedyè",advanced:"Avanse"}:{beginner:"Beginner",intermediate:"Intermediate",advanced:"Advanced"};
  const formats: Record<DecisionFormat,string> = ht?{sort:"Idantifye materyèl",place:"Plase materyèl",quiz:"Kesyon sou desizyon"}:{sort:"Identify supplies",place:"Place supplies",quiz:"Decision questions"};
  const reviewed=question&&rooms.find(r=>r.room.id===question.roomId&&r.version===question.version);
  const card=question&&reviewed?practiceCard(reviewed.room,question,lang,[t("use"),t("skip"),t("avoid")]):null;
  const known=question&&memory?.cards.find(c=>cardKey(c)===cardKey(question));
  const begin=()=>{
    const m=readMemory(), time=Date.now(), s=startChallenge(pathwayEvidence(m,rooms,time).pathway);
    setMemory(m);setNow(time);setSession(s);setQuestion(nextChallenge(pool,m,s,time));setPicked(null);answered.current=false;focus();
  };
  const advance=()=>{
    if(!session)return;
    const m=readMemory(),time=Date.now();
    setMemory(m);setNow(time);setQuestion(nextChallenge(pool,m,session,time));setPicked(null);answered.current=false;focus();
  };
  const total=Math.min(CHALLENGE_LENGTH,pool.length);
  const summary=session?challengeSummary(session):null;
  return <div className="card">
    <h1>{ht?"Pratik adaptatif":"Adaptive practice"}</h1>
    <p>{ht?"Pratike sèlman ak kontni apwouve nan chanm ou deja pase. Sa pa chanje nòt, rekonpans oswa revizyon pwograme yo.":"Practice only with approved content in rooms you already passed. This does not change scores, rewards or scheduled reviews."}</p>
    {!loaded ? <p role="status">{ht?"Ap chaje…":"Loading…"}</p> :
      !pool.length ? <p>{ht?"Pase yon chanm ki gen kontni apwouve pou kòmanse.":"Pass a room with approved content to begin."}</p> :
      !session ? <>
        <h2>{ht?"Chemen rekòmande":"Recommended pathway"}: {labels[evidence.pathway]}</h2>
        <p>{ht?"Nivo a baze sou revizyon ki disponib nan navigatè sa a; li se yon estimasyon pou pratik sèlman.":"The pathway uses the review evidence on this browser; it is a provisional practice recommendation."}</p>
        <p>{ht?"Desizyon revize":"Decisions reviewed"}: <strong>{evidence.reviewed}</strong> · {ht?"Sik fini":"Completed cycles"}: <strong>{evidence.completed}</strong> · {ht?"Presizyon premye esè":"First-try recall"}: <strong>{evidence.accuracy===null?"—":evidence.accuracy+"%"}</strong></p>
        <ul>
          <li>{labels.beginner}: {formats.sort}</li>
          <li>{labels.intermediate}: {formats.place}</li>
          <li>{labels.advanced}: {ht?"Melanje desizyon ak sitiyasyon":"Mixed decisions and situations"}</li>
        </ul>
        <button type="button" className="btn" onClick={begin}>{ht?"Kòmanse defi a":"Start challenge"} ({total})</button>
      </> : question&&card&&reviewed ? <>
        <div className="stage">{labels[picked===null?session.pathway:session.answers.at(-1)?.pathway??session.pathway]} · {formats[question.format]}</div>
        <progress aria-label={ht?"Pwogrè nan defi a":"Challenge progress"} value={session.answers.length} max={total} style={{width:"100%",accentColor:"var(--good)"}} />
        <div className="note">{reviewed.room.ui[lang].title} · {Math.min(total,session.answers.length+(picked===null?1:0))}/{total}</div>
        {question.safety && <p className="note">{ht?"Desizyon ki enpòtan pou sekirite":"Safety-focused decision"}</p>}
        {known&&known.misses>1 && <p className="note">{ht?"Ou te rate desizyon sa a plizyè fwa; ann revize l.":"You have missed this decision more than once; let's revisit it."}</p>}
        <h2 ref={heading} tabIndex={-1}>{question.format==="sort"?t("s1t"):question.format==="place"?(ht?"Ki kote w ta mete sa a?":"Where would you put this?"):card.scene} <br/>{card.icon&&<Icon e={card.icon}/>} {card.prompt}</h2>
        <div className="opts">{card.choices.map((choice,i)=><button key={i} type="button" className={"opt"+(picked!==null&&card.correct.includes(i)?" right":picked===i?" wrong":"")} disabled={picked!==null} onClick={()=>{
          if(answered.current)return;answered.current=true;
          setPicked(i);setSession(submitChallenge(session,question,card.correct.includes(i)));
          requestAnimationFrame(()=>next.current?.focus());
        }}>{choice}</button>)}</div>
        {picked!==null&&<><div role="status" aria-atomic="true"><p><b>{card.correct.includes(picked)?t("right"):t("wrong")}.</b> {!card.correct.includes(picked)&&<>{ht?"Bon repons":"Correct answer"}: {card.correct.map(i=>card.choices[i]).join(" / ")}. </>}{card.why}</p>
          <p>{ht?"Chemen pou pwochen kesyon":"Pathway for next question"}: {labels[session.pathway]}</p></div>
          <button ref={next} type="button" className="btn" onClick={advance}>{session.answers.length>=total?(ht?"Gade rezilta":"See results"):t("next")}</button></>}
        <button type="button" className="btn ghost" onClick={()=>{setSession(null);setQuestion(null);setPicked(null);answered.current=false}}>{ht?"Sispann defi a":"End practice"}</button>
      </> : summary ? <>
        <h2 ref={heading} tabIndex={-1}>{ht?"Rezilta pratik":"Practice results"}</h2>
        <p><strong>{summary.correct}/{summary.answered}</strong> {ht?"bon repons premye fwa":"first-try correct"} · {ht?"Chemen final":"Final pathway"}: {labels[session.pathway]}</p>
        {summary.formats.filter(f=>f.total>0).map(f=><p key={f.format}>{formats[f.format]}: {f.correct}/{f.total}</p>)}
        <p>{ht?"Desizyon sekirite pou revize":"Safety-focused decisions to revisit"}: <strong>{summary.safety}</strong></p>
        {summary.missed.length>0&&<ul>{summary.missed.map(c=>{
          const r=rooms.find(r=>r.room.id===c.roomId&&r.version===c.version);
          if(!r)return null;
          const detail=practiceCard(r.room,c,lang,[t("use"),t("skip"),t("avoid")]);
          return <li key={cardKey(c)}>{r.room.ui[lang].title}: {detail.prompt}</li>;
        })}</ul>}
        <p className="note">{ht?"Rezilta defi a tanporè. Fè revizyon pwograme yo pou mezire retansyon sou tan. Sa pa yon sètifika preparasyon.":"Challenge results are temporary. Complete scheduled reviews to measure retention over time. This is not a readiness certificate."}</p>
        <button className="btn" type="button" onClick={begin}>{ht?"Nouvo defi":"New challenge"}</button>
      </>:null}
    <Link className="btn ghost" href="/learning">{ht?"Retounen nan memwa aprantisaj":"Return to learning memory"}</Link>
  </div>;
}
