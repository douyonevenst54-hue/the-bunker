// Integrated learning acceptance. Fixtures use the actual room definitions, not clinical sign-off.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { ROOMS } = require("../lib/rooms/index.ts");
const { scoreRoom, validateAnswers, judgePlacement } = require("../lib/scoring.ts");
const { practiceRefs, practiceCard, advancePractice } = require("../lib/roomPractice.ts");
const { emptyMemory, recordMisses, activeCards, dueCards, answerRecall, summarize, parseMemory, cardKey, DAY } = require("../lib/learningMemory.ts");
const { challengePool, pathwayEvidence, startChallenge, nextChallenge, submitChallenge, challengeSummary } = require("../lib/adaptiveLearning.ts");
const t0=1800000000000;
const versionOf=room=>createHash("sha256").update(JSON.stringify(room)).digest("hex");
const reviewed=ROOMS.map(room=>({room,version:versionOf(room)}));
const pool=challengePool(reviewed);
let cases=0, critical=0, ordinary=0, bilingual=0, reviewCycles=0, adaptive=0;
let aggregate=emptyMemory();
const formats=new Set();
for (const {room,version} of reviewed) {
  const best={sort:room.items.map(it=>it.b),stages:{}};
  for(const s of room.stages) best.stages[s.key]=s.kind==="place"?s.items.map(it=>s.zones.findIndex(z=>it.ok.includes(z.id))):s.qs.map(q=>q.a);
  assert.equal(scoreRoom(room,validateAnswers(room,best)).score,100);
  const trials=[];
  room.items.forEach((it,i)=>{
    for(const wrong of ["u","s","a"].filter(x=>x!==it.b)){
      const a=structuredClone(best);a.sort[i]=wrong;trials.push({a,ref:{stage:"sort",index:i},critical:!!it.critical,format:"sort",correct:[["u","s","a"].indexOf(it.b)]});
    }
  });
  for(const s of room.stages){
    if(s.kind==="place")s.items.forEach((it,i)=>s.zones.forEach((z,j)=>{
      const verdict=judgePlacement(s,it,j);if(verdict==="correct")return;
      const a=structuredClone(best);a.stages[s.key][i]=j;
      trials.push({a,ref:{stage:s.key,index:i},critical:verdict==="unsafe",format:"place",correct:s.zones.flatMap((zone,k)=>it.ok.includes(zone.id)?[k]:[])});
    }));
    else s.qs.forEach((q,i)=>q.en.o.forEach((_,j)=>{
      if(j===q.a)return;const a=structuredClone(best);a.stages[s.key][i]=j;
      trials.push({a,ref:{stage:s.key,index:i},critical:!!q.critical,format:"quiz",q});
    }));
  }
  for(const trial of trials){
    cases++;
    formats.add(trial.format);
    trial.critical?critical++:ordinary++;
    const r=scoreRoom(room,validateAnswers(room,trial.a)), snapshot=JSON.stringify(r);
    assert.deepEqual(r.practice,trial.critical?[trial.ref]:[]);
    assert.deepEqual(r.review,trial.critical?[]:[trial.ref]);
    assert.deepEqual(practiceRefs(r,false),trial.critical?[trial.ref]:[]);
    assert.deepEqual(practiceRefs(r,true),[trial.ref]);
    if(trial.critical)assert.equal(r.passed,false);
    else assert.equal(r.passed,r.score>=60);
    for(const lang of ["en","ht"]){
      const c=practiceCard(room,trial.ref,lang,["u","s","a"]);
      assert.ok(c.prompt.trim()&&c.why.trim()&&c.correct.length);
      if(trial.format==="quiz")assert.deepEqual(c.correct.map(i=>c.choices[i]),[trial.q[lang].o[trial.q.a]]);
      else assert.deepEqual(c.correct,trial.correct);
      bilingual++;
    }
    assert.deepEqual(advancePractice([0],false),[0]);assert.deepEqual(advancePractice([0],true),[]);
    const rev={room,version}, attempt="integrated-"+cases;
    let m=recordMisses(emptyMemory(),rev,attempt,r,t0);
    assert.equal(m.cards.length,1);
    assert.equal(m.cards[0].critical,trial.critical);
    assert.equal(recordMisses(m,rev,attempt,r,t0),m);
    assert.deepEqual(parseMemory(JSON.stringify(m)),m);
    assert.equal(activeCards(m,[]).length,0);
    assert.equal(activeCards(m,[{room,version:"0".repeat(64)}]).length,0);
    assert.equal(dueCards(activeCards(m,[rev]),t0+DAY-1).length,0);
    let c=dueCards(activeCards(m,[rev]),t0+DAY)[0];
    assert.equal(answerRecall(m,rev,c,true,t0),m);
    m=answerRecall(m,rev,c,false,t0+DAY);
    assert.equal(m.cards[0].step,0);
    assert.equal(m.cards[0].dueAt,t0+2*DAY);
    assert.equal(answerRecall(m,rev,c,true,t0+DAY),m);
    for(const [time,step,due] of [[t0+2*DAY,1,t0+5*DAY],[t0+5*DAY,2,t0+12*DAY],[t0+12*DAY,3,null]]){
      c=dueCards(activeCards(m,[rev]),time)[0];assert.ok(c);
      m=answerRecall(m,rev,c,true,time);
      assert.equal(m.cards[0].step,step);assert.equal(m.cards[0].dueAt,due);
      assert.equal(answerRecall(m,rev,c,true,time),m);
    }
    assert.equal(summarize(m.cards,t0+12*DAY).accuracy,75);
    assert.equal(summarize(m.cards,t0+12*DAY).completed,1);
    reviewCycles++;
    const challenge=pool.find(x=>x.roomId===room.id&&x.stage===trial.ref.stage&&x.index===trial.ref.index);
    assert.ok(challenge);
    const memoryBefore=JSON.stringify(m);
    let session=startChallenge("advanced");
    session=submitChallenge(session,challenge,false);
    assert.equal(challengeSummary(session).correct,0);
    assert.equal(challengeSummary(session).safety,Number(challenge.safety));
    const available=pool.filter(x=>x.roomId===room.id);
    const next=nextChallenge(available,m,session,t0+12*DAY);
    assert.ok(next&&cardKey(next)!==cardKey(challenge));
    assert.equal(JSON.stringify(m),memoryBefore);
    assert.equal(JSON.stringify(scoreRoom(room,trial.a)),snapshot);
    adaptive++;
    aggregate=recordMisses(aggregate,rev,attempt,r,t0);
  }
}
assert.equal(formats.size,3);
assert.ok(critical>0&&ordinary>0);
assert.equal(pathwayEvidence(aggregate,reviewed,t0).pathway,"beginner");
assert.equal(pathwayEvidence(aggregate,[],t0).reviewed,0);
assert.ok(summarize(activeCards(aggregate,reviewed),t0).recurring>0);
assert.equal(challengePool([]).length,0);
// Corrupted progress cannot manufacture mastery or establish a completed cycle without correct reviews.
const c=aggregate.cards[0];
assert.equal(parseMemory(JSON.stringify({...aggregate,cards:[{...c,step:3,dueAt:null,reviews:0,correct:0}]})),null);
assert.equal(parseMemory(JSON.stringify({...aggregate,cards:[{...c,step:2,reviews:1,correct:1}]})),null);
console.log("Integrated learning acceptance:",JSON.stringify({rooms:reviewed.length,cases,critical,ordinary,bilingual,reviewCycles,adaptive,formats:[...formats]}));
