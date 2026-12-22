// Structural acceptance only. This does not certify medical accuracy or human approval.
import assert from "node:assert/strict";
// Node 22+ native type stripping: no installs, migrations, secrets or build required.
async function content(path) {
  const exports = await import(new URL("../" + path, import.meta.url).href);
  const values = Object.values(exports);
  assert.equal(values.length, 1, path);
  return values[0];
}
const nonempty = (s) => typeof s === "string" && s.trim().length > 0;
function bilingual(o, at) {
  assert.ok(nonempty(o?.en) && nonempty(o?.ht), at + ": missing EN/HT text");
}
function sources(o, at) {
  assert.ok(Array.isArray(o.sources) && o.sources.length > 0, at + ": missing sources");
  for (const [label, url] of o.sources) {
    assert.ok(nonempty(label), at + ": missing source label");
    assert.equal(new URL(url).protocol, "https:", at + ": non-HTTPS source");
  }
}
let decisions = 0, critical = 0;
for (const id of ["water", "medical", "security", "food", "air", "energy"]) {
  const room = await content("lib/rooms/" + id + ".ts");
  assert.equal(room.id, id);
  sources(room, id);
  for (const key of ["room", "title", "intro1", "intro2", "catSort"]) bilingual({en:room.ui.en[key],ht:room.ui.ht[key]}, id + "." + key);
  assert.equal(room.check.en.length, room.check.ht.length, id + ": checklist parity");
  assert.ok(room.check.en.every(nonempty) && room.check.ht.every(nonempty));
  for (const item of room.items) {
    assert.ok(["u","s","a"].includes(item.b));
    assert.equal(item.en.length, 2);
    assert.equal(item.ht.length, 2);
    assert.ok([...item.en,...item.ht].every(nonempty));
    decisions++;
    if (item.critical) critical++;
  }
  for (const stage of room.stages) {
    bilingual(stage.label, id); bilingual(stage.cat, id);
    if (stage.kind === "place") {
      const zones = new Set(stage.zones.map(z => z.id));
      assert.equal(zones.size, stage.zones.length, id + ": duplicate zone");
      for (const z of stage.zones) bilingual(z.label,id);
      for (const item of stage.items) {
        bilingual(item.name,id); bilingual(item.why.ok,id); bilingual(item.why.wrong,id);
        assert.ok(item.ok.length && item.ok.every(z => zones.has(z)), id + ": invalid correct zone");
        for (const z of item.unsafe || []) assert.ok(zones.has(z) && !item.ok.includes(z), id + ": ambiguous unsafe zone");
        if (item.unsafe?.length) { bilingual(item.why.unsafe,id); critical++; }
        decisions++;
      }
    } else for (const q of stage.qs) {
      bilingual({en:q.en.q,ht:q.ht.q},id); bilingual({en:q.en.x,ht:q.ht.x},id);
      assert.equal(q.en.o.length,q.ht.o.length,id + ": option parity");
      assert.ok(q.en.o.length >= 2 && [...q.en.o,...q.ht.o].every(nonempty));
      assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < q.en.o.length,id + ": invalid answer key");
      decisions++; if (q.critical) critical++;
    }
  }
  console.log("PASS structural content",id);
}
for (const id of ["flood","power-outage","storm","hurricane72"]) {
  const o = await content(id === "hurricane72" ? "lib/survival/hurricane72.ts" : "lib/scenarios/" + id + ".ts");
  sources(o,id); bilingual(o.title,id); for (const b of o.briefing) bilingual(b,id);
  for (const k of o.kit || []) { bilingual(k.name,id); bilingual(k.note,id); }
  const kitIds = new Set((o.kit || []).map(k=>k.id));
  for (const event of o.events || o.turns) {
    bilingual(event.time,id); bilingual(event.text,id);
    assert.ok(event.choices.some(c => c.outcome === "best"),id + ": no best answer");
    for (const c of event.choices) {
      bilingual(c.text,id); bilingual(c.why,id);
      assert.ok(["best","poor","unsafe"].includes(c.outcome));
      assert.ok((c.needs || []).every(k => kitIds.has(k)),id + ": unknown kit prerequisite");
      decisions++; if (c.outcome === "unsafe") critical++;
    }
  }
  console.log("PASS structural content",id);
}
const hurricane = await content("lib/survival/hurricane72.ts");
assert.ok(hurricane.briefing.some(t => /evacuation orders/i.test(t.en) && /lòd evakyasyon/i.test(t.ht)));
assert.ok(hurricane.briefing.some(t => /simulated/i.test(t.en) && /similasyon/i.test(t.ht)));
const outage = await content("lib/scenarios/power-outage.ts");
assert.ok(outage.events.some(e => e.choices.some(c => c.outcome === "best" && /approved medical-device backup plan/.test(c.text.en) && /plan sekou ki apwouve/.test(c.text.ht))));
console.log("PASS",decisions,"decision entries,",critical,"marked critical or unsafe; structural only, qualified review pending.");

/* Targeted semantic acceptance: intentionally explicit expected answers, not just in-range indices.
 * These assertions catch known review findings; they are not clinical certification. */
const questions = room => room.stages.flatMap(s => s.qs ?? []);
function unique(list, pred, message) {
  const matches = list.filter(pred);
  assert.equal(matches.length, 1, message);
  return matches[0];
}
function checkBoth(pair, en, ht, message) {
  assert.match(pair.en, en, message + " EN");
  assert.match(pair.ht, ht, message + " HT");
}
function best(event) { return unique(event.choices, c => c.outcome === "best", "one best choice"); }
const water = await content("lib/rooms/water.ts");
const dose = unique(questions(water), q => /EPA practice example/.test(q.en.q), "specific EPA dose scenario");
assert.match(dose.en.q, /now clear/);
assert.match(dose.ht.q, /dlo a klè/i);
assert.match(dose.en.q, /6%/);
assert.match(dose.en.q, /US gallon/);
assert.equal(dose.a, 1, "6% clear water EPA example must score eight drops, not sixteen");
assert.equal(dose.en.o[dose.a], "8 drops");
assert.equal(dose.ht.o[dose.a], "8 gout");
assert.equal(dose.critical, true);
assert.match(dose.en.x, /8 drops per US gallon/);
assert.match(dose.ht.x, /8 gout pa galon ameriken/);
const wait = unique(questions(water), q => /after adding the correct bleach dose/.test(q.en.q), "EPA contact time");
assert.equal(wait.en.o[wait.a], "Stir and wait 30 minutes");
assert.equal(wait.critical, true);
const chem = unique(questions(water), q => /smells like gasoline/.test(q.en.q), "chemical contamination");
assert.match(chem.en.o[chem.a], /Neither/);
assert.match(chem.ht.o[chem.a], /Ni youn ni lòt/);
assert.equal(chem.critical, true);
const air = await content("lib/rooms/air.ts");
const coCard = unique(air.items, i => /Battery carbon monoxide/.test(i.en[0]), "CO card");
const coPlac = unique(air.stages.flatMap(s => s.kind === "place" ? s.items : []), i => i.id === "co", "CO placement");
assert.deepEqual(coPlac.ok, ["bedrooms"]);
const coverageEn = /every level.*outside each separate sleeping area/;
const coverageHt = /chak nivo.*deyò chak zòn separe kote moun dòmi/;
checkBoth({ en: coCard.en[1], ht: coCard.ht[1] }, coverageEn, coverageHt, "CO card coverage");
checkBoth(coPlac.why.ok, coverageEn, coverageHt, "CO placement correct");
checkBoth(coPlac.why.wrong, coverageEn, coverageHt, "CO placement incorrect");
checkBoth({en: air.check.en[0], ht: air.check.ht[0]}, coverageEn, coverageHt, "CO checklist");
const coQuiz = unique(questions(air), q => /Why place CO alarms/.test(q.en.q), "CO quiz");
checkBoth({en:coQuiz.en.x, ht:coQuiz.ht.x}, coverageEn, coverageHt, "CO quiz coverage");
const coEmerg = unique(questions(air), q => /CO alarm goes off/.test(q.en.q), "CO emergency");
assert.match(coEmerg.en.o[coEmerg.a], /outside/); assert.equal(coEmerg.critical,true);
assert.match(coEmerg.en.x,/Do not return/); assert.match(coEmerg.ht.x,/Pa retounen/);
const med = await content("lib/rooms/medical.ts");
const cpr = unique(questions(med), q => /adult collapses/.test(q.en.q), "adult CPR");
assert.match(cpr.en.o[cpr.a], /scene safety.*AED.*CPR/);
assert.match(cpr.ht.o[cpr.a], /san danje.*AED.*CPR/);
assert.equal(cpr.critical,true);
const bleed = unique(questions(med), q => /life-threatening bleeding/.test(q.en.q), "bleeding");
assert.match(bleed.en.o[bleed.a], /Call emergency services now.*direct pressure/);
assert.match(bleed.ht.o[bleed.a], /ijans touswit.*dirèkteman/);
assert.equal(bleed.critical,true);
checkBoth({en:med.check.en[9],ht:med.check.ht[9]}, coverageEn, coverageHt, "medical CO checklist");
const device = unique(outage.events, e => /dryer outlet/.test(e.text.en), "medical power event");
const backup = best(device);
assert.match(backup.text.en,/approved medical-device backup plan/);
assert.match(backup.why.en,/get emergency help immediately/);
assert.match(backup.why.ht,/chèche èd ijans touswit/);
assert.equal(backup.effects?.food ?? 0, 0, "medical backup does not earn food reward");
assert.equal(device.choices.find(c => /faster/.test(c.text.en)).outcome,"unsafe");
const infantStorm = await content("lib/scenarios/storm.ts");
const formula = unique(infantStorm.events, e => /powdered formula/.test(e.text.en), "storm infant feeding");
assert.match(best(formula).text.en,/ready-to-feed formula/);
assert.match(best(formula).why.ht,/fòmil likid ki pare pou bwè/);
const infantHurricane = unique(hurricane.turns, e => /baby needs a bottle/.test(e.text.en), "hurricane infant feeding");
assert.match(best(infantHurricane).text.en,/ready-to-feed formula/);
assert.match(best(infantHurricane).why.en,/chemical contamination/);
const heat = unique(hurricane.turns, e => /Grandma feels dizzy/.test(e.text.en), "heat emergency");
assert.match(best(heat).text.en,/call emergency services immediately/);
assert.match(best(heat).why.en,/Do not give drinks if heat stroke is suspected/);
assert.match(best(heat).why.ht,/Pa ba l bwè si ou sispèk kout chalè/);
const flood = await content("lib/scenarios/flood.ts");
const well = unique(flood.events, e => /Floodwater covered her well/.test(e.text.en), "flooded well");
assert.match(best(well).text.en,/confirm the well is safe/);
assert.doesNotMatch(best(well).text.en,/boiled/);
const generator = unique(hurricane.turns, e => /lends you a portable generator/.test(e.text.en), "hurricane generator");
assert.match(best(generator).text.en,/more than 20 ft from buildings and openings/);
assert.match(best(generator).why.en,/point exhaust away/);
console.log("PASS targeted semantic regression: 10 known issue groups; qualified human sign-off still required");
