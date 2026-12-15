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
  const reject=a=>{assert.equal(scoreRoom(r,validateAnswers(r,a)).passed,false);assert.ok(scoreRoom(r,a).criticalMisses.length);checks++;};
  r.items.forEach((i,n)=>{if(i.critical){const a=structuredClone(best);a.sort[n]=i.b==="u"?"a":"u";reject(a);}});
  for(const s of r.stages){
    if(s.kind==="place"){s.items.forEach((it,n)=>{for(const id of it.unsafe??[]){const a=structuredClone(best);a.stages[s.key][n]=s.zones.findIndex(z=>z.id===id);reject(a);}});}
    else{s.qs.forEach((q,n)=>{if(q.critical){for(let wrong=0;wrong<q.en.o.length;wrong++){if(wrong===q.a)continue;const a=structuredClone(best);a.stages[s.key][n]=wrong;reject(a);}}});}
  }
}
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
