// Structural and scoring regression tests; not clinical/content sign-off.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const path = require("node:path");
require.extensions[".ts"] = (module, filename) => {
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  module._compile(code, filename);
};
const { ROOMS } = require("../lib/rooms/index.ts");
const { scoreRoom, validateAnswers } = require("../lib/scoring.ts");
const { SCENARIOS, scoreScenario, validateScenarioAnswers } = require("../lib/scenarios/index.ts");
const { SURVIVAL_MODES, simulate, isLocked, validateKit } = require("../lib/survival/index.ts");
const bilingual = t => { assert.ok(t && typeof t.en === "string" && t.en.trim()); assert.ok(typeof t.ht === "string" && t.ht.trim()); };
const sources = s => { assert.ok(s.length); for(const [label,url] of s){ assert.ok(label.trim()); assert.equal(new URL(url).protocol,"https:"); } };
const roomIds = new Set(ROOMS.map(r=>r.id));
const { practiceCard, advancePractice } = require("../lib/roomPractice.ts");
assert.deepEqual(advancePractice([2,1],false),[1,2]);
assert.deepEqual(advancePractice([2,1],true),[1]);
assert.deepEqual(advancePractice([0],false),[0]);
assert.deepEqual(advancePractice([0],true),[]);
let practiceChecks=0;
let checks=0;
for(const r of ROOMS){
  sources(r.sources);
  assert.equal(r.check.en.length,r.check.ht.length);
  for(const item of r.items){assert.equal(item.en.length,2);assert.equal(item.ht.length,2);assert.ok(item.en.every(Boolean)&&item.ht.every(Boolean));}
  const best={sort:r.items.map(i=>i.b),stages:{}};
  for(const s of r.stages){
    bilingual(s.label); bilingual(s.cat);
    if(s.kind==="place"){
      const ids=s.zones.map(z=>z.id);assert.equal(new Set(ids).size,ids.length);
      for(const z of s.zones)bilingual(z.label);
      for(const it of s.items){bilingual(it.name);bilingual(it.why.ok);bilingual(it.why.wrong);assert.ok(it.ok.length);assert.ok(it.ok.every(id=>ids.includes(id)));assert.ok((it.unsafe??[]).every(id=>ids.includes(id)&&!it.ok.includes(id)));if(it.unsafe?.length)bilingual(it.why.unsafe);}
      best.stages[s.key]=s.items.map(it=>ids.indexOf(it.ok[0]));
    }else{
      for(const q of s.qs){assert.equal(q.en.o.length,q.ht.o.length);assert.ok(q.en.o.length>=2);assert.ok(Number.isInteger(q.a)&&q.a>=0&&q.a<q.en.o.length);assert.ok(q.en.q&&q.ht.q&&q.en.x&&q.ht.x);assert.ok(q.en.o.every(Boolean)&&q.ht.o.every(Boolean));}
      best.stages[s.key]=s.qs.map(q=>q.a);
    }
  }
  assert.equal(scoreRoom(r,validateAnswers(r,best)).score,100);assert.equal(scoreRoom(r,best).passed,true);checks++;
  assert.deepEqual(scoreRoom(r,best).practice,[]);
  const reject=a=>{
    const result=scoreRoom(r,validateAnswers(r,a));
    assert.equal(result.passed,false);
    assert.equal(result.practice.length,1);
    const [ref]=result.practice;
    const stage=r.stages.find(s=>s.key===ref.stage);
    const i=ref.index;
    for(const lang of ["en","ht"]){
      const bins=["u","s","a"];
      const card=practiceCard(r,ref,lang,bins);
      assert.ok(card.why.trim() && card.scene.trim() && card.prompt.trim());
      const expected=!stage ? [r.items[i].b] : stage.kind==="place"
        ? stage.zones.filter(z=>stage.items[i].ok.includes(z.id)).map(z=>z.label[lang])
        : [stage.qs[i][lang].o[stage.qs[i].a]];
      assert.deepEqual(card.correct.map(n=>card.choices[n]),expected);
      if(lang==="en")assert.equal(card.prompt,result.criticalMisses[0]);
      practiceChecks++;
    }
    assert.equal(scoreRoom(r,a).passed,false);
    checks++;
  };
  r.items.forEach((i,n)=>{if(i.critical){const a=structuredClone(best);a.sort[n]=i.b==="u"?"a":"u";reject(a);}});
  for(const s of r.stages){
    if(s.kind==="place"){s.items.forEach((it,n)=>{for(const id of it.unsafe??[]){const a=structuredClone(best);a.stages[s.key][n]=s.zones.findIndex(z=>z.id===id);reject(a);}});}
    else{s.qs.forEach((q,n)=>{if(q.critical){for(let wrong=0;wrong<q.en.o.length;wrong++){if(wrong===q.a)continue;const a=structuredClone(best);a.stages[s.key][n]=wrong;reject(a);}}});}
  }
}
console.log("Bilingual practice checks passed:",practiceChecks);
for(const sc of SCENARIOS){
  sources(sc.sources);bilingual(sc.title);sc.briefing.forEach(bilingual);
  const best=sc.events.map(e=>{bilingual(e.text);bilingual(e.time);assert.ok(roomIds.has(e.room));e.choices.forEach(c=>{bilingual(c.text);bilingual(c.why);assert.ok(["best","poor","unsafe"].includes(c.outcome));});const i=e.choices.findIndex(c=>c.outcome==="best");assert.ok(i>=0);return i;});
  assert.equal(scoreScenario(sc,validateScenarioAnswers(sc,best)).passed,true);checks++;
  sc.events.forEach((e,n)=>e.choices.forEach((c,i)=>{if(c.outcome==="unsafe"){const a=[...best];a[n]=i;assert.equal(scoreScenario(sc,a).passed,false);checks++;}}));
}
for(const m of SURVIVAL_MODES){
  sources(m.sources);bilingual(m.title);m.briefing.forEach(bilingual);
  const ids=new Set(m.kit.map(k=>k.id));assert.equal(ids.size,m.kit.length);
  for(const k of m.kit){bilingual(k.name);bilingual(k.note);assert.ok(Number.isInteger(k.slots)&&k.slots>0);}
  let last=-1;for(const t of m.turns){assert.ok(t.hour>last);last=t.hour;bilingual(t.text);bilingual(t.time);assert.ok(roomIds.has(t.room));assert.ok(t.choices.some(c=>c.outcome==="best"));for(const c of t.choices){bilingual(c.text);bilingual(c.why);assert.ok(["best","poor","unsafe"].includes(c.outcome));assert.ok((c.needs??[]).every(id=>ids.has(id)));}}
  // Every unsafe choice reachable with a legal kit must produce a critical failure.
  const kit=m.kit.filter(k=>["water3","food3","opener","flashlight","radio","powerbank","firstaid","baby","meds"].includes(k.id)).map(k=>k.id);
  validateKit(m,kit);
  const choices=m.turns.map(t=>{let i=t.choices.findIndex(c=>c.outcome==="best"&&!isLocked(c,kit));if(i<0)i=t.choices.findIndex(c=>c.outcome!=="unsafe"&&!isLocked(c,kit));assert.ok(i>=0);return i;});
  // The simulator can terminate early. Find the valid prefix for this run.
  const play=a=>{for(let n=a.length;n>0;n--){try{return simulate(m,kit,a.slice(0,n));}catch(e){if(e.message!=="Wrong number of answers"&&e.message!=="Invalid choice")throw e;}}throw new Error("No valid run");};
  const baseline=play(choices);assert.equal(baseline.criticalMisses.length,0);checks++;
  m.turns.forEach((t,n)=>{if(n>=baseline.steps.length)return;t.choices.forEach((c,i)=>{if(c.outcome==="unsafe"&&!isLocked(c,kit)){const a=[...choices];a[n]=i;const result=play(a);assert.equal(result.passed,false);assert.ok(result.criticalMisses.length);checks++;}});});
}
const water=ROOMS.find(r=>r.id==="water");
const dose=water.stages.flatMap(s=>s.kind==="place"?[]:s.qs).find(q=>q.en.q.includes("6% bleach"));
assert.ok(dose.en.q.includes("still cloudy"));assert.equal(dose.en.o[dose.a],"16 drops");assert.equal(dose.ht.o[dose.a],"16 gout");
const food=ROOMS.find(r=>r.id==="food");
assert.ok(food.items.some(i=>i.en[1].includes("cooling it again does not make it safe")));
const flood=SCENARIOS.find(s=>s.id==="flood");
assert.ok(flood.events.some(e=>e.choices.some(c=>c.outcome==="best"&&c.why.en.includes("Boiling cannot remove fuel"))));
console.log("Content structure and safety scoring checks passed:",checks);

/* December 16: regression for draft clinical and infant-feeding corrections.
 * These assertions are not evidence of medical or translation approval. */
const med=ROOMS.find(r=>r.id==="medical");
const questions=med.stages.flatMap(s=>s.kind==="place"?[]:s.qs);
const arrest=questions.find(q=>q.en.q.includes("An adult collapses"));
assert.ok(arrest.critical);
assert.ok(arrest.en.o[arrest.a].includes("AED")&&arrest.ht.o[arrest.a].includes("AED"));
assert.ok(arrest.en.x.includes("AED")&&arrest.ht.x.includes("AED"));
const cpr=questions.find(q=>q.en.q.includes("trained lay rescuer"));
assert.ok(cpr.en.x.includes("5–6 cm")&&cpr.ht.x.includes("5–6 cm"));
assert.ok(cpr.en.x.includes("Children and infants")&&cpr.ht.x.includes("timoun")&&cpr.ht.x.includes("tibebe"));
assert.ok(questions.some(q=>q.en.q.includes("completed his primary tetanus vaccine series")));
const storm=SCENARIOS.find(s=>s.id==="storm");
const feeding=storm.events.find(e=>e.text.en.includes("formula-fed baby"));
assert.ok(feeding.choices.some(c=>c.outcome==="best"&&c.text.en.includes("without adding water")&&c.text.ht.includes("san ajoute dlo")));
const hurricane=SURVIVAL_MODES.find(m=>m.id==="survival-72");
const infant=hurricane.turns.find(t=>t.text.en.includes("formula-fed baby"));
const ready=infant.choices.find(c=>c.outcome==="best");
assert.ok(ready.text.en.includes("ready-to-feed")&&ready.text.ht.includes("san ajoute dlo"));
assert.ok(!ready.effects?.water);
assert.ok(ready.needs.includes("baby"));
console.log("Clinical and infant feeding draft regression checks passed");

// Verify both runtime geometry and the inventory art that selects it.
const { buildProduct, productFor, products } = require("../lib/waterModels.ts");
const productIds = water.items.map(it=>productFor(it.e));
assert.deepEqual(productIds,["sealed-water","water-jug","milk-jug","soda","paint-pail",
  "plain-bleach","scented-bleach","dropper","pot","paper-filter","fountain","balloons"]);
const placements=water.stages.find(s=>s.kind==="place").items;
assert.deepEqual(Object.fromEntries(placements.map(it=>[it.id,productFor(it.e)])),
  {jugs:"water-jug",bleach:"bleach-kit",pot:"pot",filters:"paper-filter"});
const art = {
  medical: [{1:"gauze",2:"bandage",5:"medicine-list"},{kit:"first-aid"}],
  security: [{4:"whistle"},{}],
  food: [{5:"cooler"},{jugs:"water-jug"}],
  air: [{5:"kettle-grill",9:"fan"},{grill:"kettle-grill"}],
  energy: [{1:"power-bank"},{}]
};
for(const [id,[inventory,placement]] of Object.entries(art)){
  const room=ROOMS.find(r=>r.id===id);
  for(const [index,name] of Object.entries(inventory)) assert.equal(productFor(room.items[index].e),name);
  for(const [key,name] of Object.entries(placement)){
    const item=room.stages.find(s=>s.kind==="place").items.find(i=>i.id===key);
    assert.equal(productFor(item.e),name);
  }
}
assert.equal(productFor("🔦"),undefined);
for(const name of products){
  const png=fs.readFileSync(require("node:path").join(__dirname,"..","public","supplies",name+".png"));
  assert.equal(png.readUInt32BE(0),0x89504e47);
  assert.equal(png.readUInt32BE(16),160);
  assert.equal(png.readUInt32BE(20),160);
  const {xyz,colors}=buildProduct(name);
  assert.equal(xyz.length,colors.length*9);
  assert.ok(colors.length>0 && colors.length<6000);
  assert.ok(xyz.every((v,i)=>Number.isFinite(v) && (i%3===1 ? v>=0 && v<=1.01 : Math.abs(v)<=.57)));
}
console.log("Room models, icons, and placement mappings passed:",products.length);

// Exercise real obstacle footprints and automatic walks, including both doors.
{
  const { blocked, roomObstacles, walkRoute, standSpot } = require("../components/bunker3d/nav.ts");
  const { bench, crateSpot, fixtures, LAYOUTS, SLOTS } = require("../components/bunker3d/fixtures.ts");
  let runs=0;
  for (const room of ROOMS) {
    const n=room.stages.find(s=>s.kind==="place").zones.length;
    const layout=LAYOUTS[room.id];
    const obs=roomObstacles(room.id,n,true,true);
    const entry=[4,-7.5];
    assert.deepEqual(walkRoute([0,9],entry,roomObstacles(room.id,n,false,false)),[]);
    assert.deepEqual(walkRoute([0,-1.6],entry,roomObstacles(room.id,n,true,false)),[]);
    const targets=[entry, [0,9], [0,-1.6], [.2,-7.5], [5.5,-7.5], standSpot(1.62,-10.6,1.4)];
    for(const {at} of SLOTS.slice(0,n)) targets.push(standSpot(at[0],at[2],1.8));
    room.items.forEach((_,i)=>{
      const [x,,z]=layout ? layout.items[i].at : crateSpot(i);
      targets.push(layout ? standSpot(x,z,1.4) : [bench.x0-.75,z]);
    });
    const destinations=targets.map(target=>{
      const route=walkRoute(entry,target,obs);
      assert.ok(route.length,room.id+' unreachable '+target);
      const last=route.at(-1);
      assert.ok(Math.hypot(last[0]-target[0],last[1]-target[1])<1.5,room.id+' distant '+target);
      return last;
    });
    for(const from of destinations) for(const to of destinations){
      let prev=from;
      const path=walkRoute(from,to,obs);
      assert.deepEqual(path.at(-1),to,room.id+' '+from+' to '+to);
      for(const point of path){
        const dx=point[0]-prev[0], dz=point[1]-prev[1];
        const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.035));
        for(let i=1;i<=steps;i++) assert.ok(!blocked(prev[0]+dx*i/steps,prev[1]+dz*i/steps,obs),room.id+' collision '+prev+' to '+point);
        prev=point;
      }
      runs++;
    }
    const parts=fixtures("#123456","#abcdef",!layout);
    assert.ok(parts.length<90 && parts.every(p=>p.size.every(d=>d>0)&&p.at.every(Number.isFinite)));
  }
  console.log("Clear automatic routes checked:",runs);
}

// Dec 17 draft corrections: preserve bilingual safety qualifiers and scoring.
{
  const air = ROOMS.find(r=>r.id==="air");
  assert.ok(air.items[1].en[1].includes("monthly") && air.items[1].ht[1].includes("chak mwa"));
  assert.ok(air.check.en[1].includes("monthly") && air.check.ht[1].includes("chak mwa"));
  assert.ok(!air.items[0].en[1].includes("only way"));
  const fire = ROOMS.find(r=>r.id==="security");
  const q = fire.stages.flatMap(s=>s.kind==="place"?[]:s.qs).find(q=>q.en.q.includes("small contained fire"));
  assert.ok(q.en.q.includes("help has been called") && q.ht.q.includes("yo rele sekou"));
  assert.ok(q.en.x.includes("Never delay escape") && q.ht.x.includes("Pa janm retade"));
  const power = SCENARIOS.find(s=>s.id==="power-outage");
  const backfeed = power.events.find(e=>e.text.en.includes("dryer outlet"));
  const best = backfeed.choices.find(c=>c.outcome==="best");
  assert.ok(best.text.en.includes("device-approved backup") && best.text.ht.includes("plan sekou ki apwouve"));
  assert.ok(!best.effects?.food);
  assert.ok(backfeed.choices.some(c=>c.outcome==="unsafe"));
  for(const s of SCENARIOS) { assert.ok(s.briefing.some(b=>b.en.includes("fictional game estimates")&&b.ht.includes("estimasyon jwèt"))); }
  console.log("Alarm, extinguisher, backup power and simulation disclaimer draft checks passed");
}

// Content revision chain and exact snapshot identity; no database connection required.
{
  const { contentVersion, buildCandidate } = require("../lib/contentVersion.ts");
  const base = { id: "sample", items: [{ e: "x", b: "u", en: ["Item","Safe source"], ht: ["Atik","Sous ki san danje"] }], sources: [["Source","https://example.org"]] };
  const v = contentVersion(base);
  const rev = { id:"r1", path:"items.0.en.1", oldValue:"Safe source", newValue:"Reviewed wording", baseVersion:v };
  const result = buildCandidate(base,[rev]);
  assert.equal(result.content.items[0].en[1],"Reviewed wording");
  assert.equal(base.items[0].en[1],"Safe source");
  assert.notEqual(result.version,v);
  assert.equal(result.version,contentVersion(result.content));
  assert.deepEqual(buildCandidate(base,[{...rev,baseVersion:null}]).skipped,["r1"]);
  assert.deepEqual(buildCandidate(base,[{...rev,baseVersion:"old"}]).skipped,["r1"]);
  assert.deepEqual(buildCandidate(base,[{...rev,path:"items.0.b",oldValue:"u",newValue:"a"}]).skipped,["r1"]);
  assert.deepEqual(buildCandidate(base,[{...rev,path:"sources.0.1",oldValue:"https://example.org"}]).skipped,["r1"]);
  assert.deepEqual(buildCandidate(base,[{...rev,path:"__proto__.foo"}]).skipped,["r1"]);
  const chained = {...rev,id:"r2",oldValue:"Reviewed wording",newValue:"New reviewed wording"};
  assert.equal(buildCandidate(base,[rev,chained]).content.items[0].en[1],"New reviewed wording");
  assert.deepEqual(buildCandidate(base,[rev,{...chained,oldValue:"Safe source"}]).skipped,["r2"]);
  const changed=structuredClone(base); changed.items[0].ht[1]="Nouvo tèks";
  assert.deepEqual(buildCandidate(changed,[rev]).skipped,["r1"]);
  assert.notEqual(contentVersion(changed),v);
  assert.notEqual(buildCandidate(base,[rev,chained]).version,result.version);
  console.log("Content revision identity and stale override checks passed");
}


// Personalized practice: every ordinary miss is optional and requires exact sign-off.
// These structural checks do not constitute content approval.
{
  const { practiceRefs } = require("../lib/roomPractice.ts");
  let ordinary = 0, mixed = 0;
  for (const room of ROOMS) {
    const best = {sort: room.items.map(it => it.b), stages: {}};
    for (const s of room.stages) best.stages[s.key] = s.kind === "place"
      ? s.items.map(it => s.zones.findIndex(z => it.ok.includes(z.id))) : s.qs.map(q => q.a);
    assert.deepEqual(practiceRefs(scoreRoom(room, best), true), []);
    const allWrong = structuredClone(best);
    const ordinaryMiss = (answer, ref) => {
      const r = scoreRoom(room, validateAnswers(room, answer));
      assert.deepEqual(r.criticalMisses, []);
      assert.deepEqual(r.practice, []);
      assert.deepEqual(r.review, [ref]);
      assert.deepEqual(practiceRefs(r, false), []);
      assert.deepEqual(practiceRefs(r, true), [ref]);
      assert.equal(r.passed, r.score >= 60);
      for (const lang of ["en", "ht"]) {
        const card = practiceCard(room, ref, lang, ["u","s","a"]);
        assert.ok(card.prompt.trim() && card.why.trim() && card.correct.length);
        assert.ok(card.correct.every(i => i >= 0 && i < card.choices.length));
      }
      ordinary++;
    };
    room.items.forEach((it, i) => {
      const a = structuredClone(best); a.sort[i] = it.b === "u" ? "a" : "u"; allWrong.sort[i] = a.sort[i];
      if (!it.critical) ordinaryMiss(a, {stage:"sort", index:i});
    });
    for (const s of room.stages) {
      if (s.kind === "place") s.items.forEach((it, i) => {
        s.zones.forEach((z, j) => {
          if (it.ok.includes(z.id) || it.unsafe?.includes(z.id)) return;
          const a = structuredClone(best); a.stages[s.key][i] = j;
          ordinaryMiss(a, {stage:s.key, index:i});
        });
      });
      else s.qs.forEach((q, i) => {
        const a = structuredClone(best); a.stages[s.key][i] = (q.a + 1) % q.en.o.length;
        allWrong.stages[s.key][i] = a.stages[s.key][i];
        if (!q.critical) ordinaryMiss(a, {stage:s.key, index:i});
      });
    }
    const r = scoreRoom(room, allWrong);
    assert.deepEqual(practiceRefs(r, false), r.practice);
    assert.deepEqual(practiceRefs(r, true), [...r.practice, ...r.review]);
    assert.equal(new Set(practiceRefs(r, true).map(ref=>JSON.stringify(ref))).size, r.practice.length + r.review.length);
    if (r.practice.length && r.review.length) { assert.equal(r.passed, false); mixed++; }
  }
  assert.ok(ordinary > 0 && mixed > 0);
  assert.deepEqual(practiceRefs({}, true), []);
  console.log("Reviewed ordinary practice cases:", ordinary, "mixed critical/ordinary rooms:", mixed);
}


/** Local learning memory: no clinical sign-off, score, DB or payment behavior changes. */
{
  const { emptyMemory, recordMisses, activeCards, dueCards, answerRecall, summarize, recommendRoom, parseMemory, DAY } = require("../lib/learningMemory.ts");
  const room = ROOMS[0], version = "a".repeat(64), rev = {room,version}, changed = {room,version:"b".repeat(64)};
  const t0 = 1800000000000;
  const ordinaryIndex = room.items.findIndex(it=>!it.critical), criticalIndex = room.items.findIndex(it=>it.critical);
  assert.ok(ordinaryIndex>=0 && criticalIndex>=0);
  const critical = {stage:"sort",index:criticalIndex}, ordinary = {stage:"sort",index:ordinaryIndex};
  const result = {practice:[critical],review:[ordinary]};
  let m = recordMisses(emptyMemory(),rev,"attempt-1",result,t0);
  assert.equal(m.cards.length,2);
  assert.deepEqual(parseMemory(JSON.stringify(m)),m);
  assert.equal(recordMisses(m,rev,"attempt-1",result,t0),m);
  assert.equal(activeCards(m,[]).length,0);
  assert.equal(activeCards(m,[changed]).length,0);
  assert.equal(dueCards(m.cards,t0+DAY-1).length,0);
  assert.equal(dueCards(m.cards,t0+DAY)[0].critical,true);
  assert.equal(recommendRoom(m.cards,t0),room.id);
  const first = dueCards(m.cards,t0+DAY)[0];
  assert.equal(answerRecall(m,rev,first,true,t0),m);
  assert.equal(answerRecall(m,changed,first,true,t0+DAY),m);
  m=answerRecall(m,rev,first,true,t0+DAY);
  assert.equal(answerRecall(m,rev,first,true,t0+DAY),m);
  let next=m.cards.find(c=>c.critical);
  assert.equal(next.step,1);assert.equal(next.dueAt,t0+4*DAY);
  m=answerRecall(m,rev,next,true,t0+4*DAY);
  next=m.cards.find(c=>c.critical);assert.equal(next.step,2);assert.equal(next.dueAt,t0+11*DAY);
  m=answerRecall(m,rev,next,true,t0+11*DAY);
  next=m.cards.find(c=>c.critical);assert.equal(next.step,3);assert.equal(next.dueAt,null);
  assert.deepEqual(summarize(m.cards,t0+11*DAY),{tracked:2,recurring:0,due:1,completed:1,reviews:3,correct:3,accuracy:100});
  const other=m.cards.find(c=>!c.critical);
  m=answerRecall(m,rev,other,false,t0+11*DAY);
  assert.equal(m.cards.find(c=>!c.critical).dueAt,t0+12*DAY);
  assert.equal(summarize(m.cards,t0).accuracy,75);
  m=recordMisses(m,rev,"attempt-2",{practice:[critical],review:[ordinary,ordinary,{stage:"bad",index:0}]},t0+12*DAY);
  assert.equal(m.cards.length,2);assert.equal(summarize(m.cards,t0).recurring,2);
  assert.equal(m.cards.find(c=>c.critical).step,0);
  assert.equal(m.cards.find(c=>c.critical).dueAt,t0+13*DAY);
  const fresh=recordMisses(m,changed,"attempt-3",{practice:[critical]},t0+13*DAY);
  assert.equal(fresh.cards.length,1);assert.equal(fresh.cards[0].version,changed.version);
  assert.equal(parseMemory("oops"),null);
  assert.equal(parseMemory(JSON.stringify({...m,cards:[m.cards[0],m.cards[0]]})),null);
  assert.equal(parseMemory(JSON.stringify({...m,cards:[{...m.cards[0],index:-1}]})),null);
  assert.equal(parseMemory(JSON.stringify({...m,cards:[{...m.cards[0],step:3,dueAt:1}]})),null);
  console.log("Learning memory: duplicate protection, version gating, review intervals, recurrence, reset and retention passed");
}


// Adaptive practice exercises pathway transitions without changing scores or persistent memory.
{
  const { challengePool, pathwayEvidence, CHALLENGE_LENGTH, startChallenge, nextChallenge, submitChallenge, challengeSummary } = require("../lib/adaptiveLearning.ts");
  const { emptyMemory, cardKey } = require("../lib/learningMemory.ts");
  const time=1800000000000, version="a".repeat(64), rooms=ROOMS.map(room=>({room,version}));
  const pool=challengePool(rooms);
  assert.ok(pool.length>=CHALLENGE_LENGTH);
  assert.equal(new Set(pool.map(cardKey)).size,pool.length);
  assert.deepEqual(challengePool([]),[]);
  const sample=pool.find(c=>c.safety), ordinary=pool.find(c=>!c.safety);
  assert.ok(sample&&ordinary);
  const makeCard=(c,step=3)=>({stage:c.stage,index:c.index,roomId:c.roomId,version:c.version,critical:c.safety,
    misses:2,step,dueAt:step===3?null:time,reviews:3,correct:3});
  const completed=pool.slice(0,5).map(c=>makeCard(c));
  const advanced={...emptyMemory(),cards:completed};
  assert.equal(pathwayEvidence(null,rooms,time).pathway,"beginner");
  assert.equal(pathwayEvidence(advanced,[],time).pathway,"beginner");
  assert.equal(pathwayEvidence(advanced,rooms.map(r=>({...r,version:"b".repeat(64)})),time).pathway,"beginner");
  assert.equal(pathwayEvidence({...advanced,cards:completed.slice(0,3)},rooms,time).pathway,"intermediate");
  assert.equal(pathwayEvidence(advanced,rooms,time).pathway,"advanced");
  const urgent={...emptyMemory(),cards:[makeCard(sample,0)]};
  assert.equal(cardKey(nextChallenge(pool,urgent,startChallenge("beginner"),time)),cardKey(sample));
  assert.equal(nextChallenge([],null,startChallenge("advanced"),time),null);
  assert.equal(pathwayEvidence({...advanced,cards:[...completed.filter(c=>cardKey(c)!==cardKey(sample)),makeCard(sample,0)]},rooms,time).pathway,"intermediate");
  let adapt=startChallenge("beginner");
  adapt=submitChallenge(adapt,ordinary,true);
  assert.equal(adapt.pathway,"beginner");
  assert.equal(submitChallenge(adapt,ordinary,true),adapt);
  adapt=submitChallenge(adapt,sample,true);
  assert.equal(adapt.pathway,"intermediate");
  const s2=submitChallenge(startChallenge("advanced"),sample,false);
  assert.equal(s2.pathway,"beginner");
  assert.equal(challengeSummary(s2).safety,1);
  let runs=0;
  for(const pathway of ["beginner","intermediate","advanced"]) {
    for(let mask=0;mask<2**CHALLENGE_LENGTH;mask++) {
      let s=startChallenge(pathway);
      const snapshot=JSON.stringify(advanced);
      for(let i=0;i<CHALLENGE_LENGTH;i++){
        const c=nextChallenge(pool,advanced,s,time);
        assert.ok(c&&!s.answers.some(a=>cardKey(a.challenge)===cardKey(c)));
        const room=rooms.find(r=>r.room.id===c.roomId&&r.version===c.version).room;
        for(const lang of ["en","ht"]){
          const card=practiceCard(room,c,lang,["u","s","a"]);
          assert.ok(card.prompt.trim()&&card.why.trim()&&card.correct.length);
          assert.ok(card.correct.every(n=>n>=0&&n<card.choices.length));
        }
        s=submitChallenge(s,c,!!(mask & (1<<i)));
        assert.ok(["beginner","intermediate","advanced"].includes(s.pathway));
      }
      const summary=challengeSummary(s);
      assert.equal(summary.answered,CHALLENGE_LENGTH);
      assert.equal(summary.correct,mask.toString(2).replace(/0/g,"").length);
      assert.equal(summary.formats.reduce((n,x)=>n+x.total,0),CHALLENGE_LENGTH);
      assert.equal(nextChallenge(pool,advanced,s,time),null);
      assert.equal(JSON.stringify(advanced),snapshot);
      runs++;
    }
  }
  console.log("Adaptive pathway simulations passed:",runs);
}

require("./learning-integration.cjs");
