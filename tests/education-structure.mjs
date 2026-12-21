// Structural acceptance only. This does not certify medical accuracy or human approval.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function content(path) {
  const input = await readFile(new URL("../" + path, import.meta.url), "utf8");
  const { outputText, diagnostics } = ts.transpileModule(input, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true,
    fileName: path,
  });
  assert.equal(diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, path);
  const exports = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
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
