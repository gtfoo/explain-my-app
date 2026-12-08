// The pure modules, against the real example maps. No DOM needed: views render to SVG strings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseImport, normalizeFlow, journeysOf, journeyFlow, choiceShowing, sourceLinks, isMsg } from "../src/model.js";
import { classify, linesOf, layoutBigPicture, renderBigPicture, lineKey } from "../src/bigpicture.js";
import { renderSequence } from "../src/sequence.js";

const ex = name => parseImport(readFileSync(new URL(`../examples/${name}.json`, import.meta.url), "utf8")).flows[0];
const NAMES = readdirSync(new URL("../examples/", import.meta.url)).filter(f => f.endsWith(".json")).map(f => f.replace(/\.json$/, ""));

test("every example map imports and renders both views", () => {
  assert.ok(NAMES.length >= 3, "the example maps are there (eleven-labs-interview left out by the owner, 2026-12-08)");
  for (const n of NAMES) {
    const f = ex(n);
    assert.ok(f.participants.length >= 2 && f.messages.length > 10, n);
    const bp = renderBigPicture(f);
    assert.match(bp.svg, /^<svg class="bp"/);
    assert.ok(!/NaN|undefined/.test(bp.svg), `${n}: no NaN or undefined in the big picture`);
    for (const j of journeysOf(f)) {
      const s = renderSequence(journeyFlow(f, j.id));
      assert.ok(!/NaN|undefined/.test(s.svg), `${n} / ${j.title}: no NaN or undefined in the diagram`);
      assert.equal((s.svg.match(/class="msg[ "]/g) || []).length > 0, true);
    }
  }
});

test("carpark: people left, app in the middle, outside services right", () => {
  const f = ex("carpark-sg"), c = classify(f);
  assert.equal(c.you.side, "people");
  assert.deepEqual(["page", "next", "db"].map(id => c[id].side), ["app", "app", "app"]);
  assert.equal(c.db.kind, "store");
  for (const id of ["onemap", "datagov", "datamall", "tavily", "llm"]) assert.equal(c[id].side, "outside", id);
  const L = layoutBigPicture(f);
  assert.ok(L.nodes.you.x < L.nodes.next.x && L.nodes.next.x < L.nodes.onemap.x);
  assert.ok(L.nodes.db.y > L.nodes.next.y, "the data store sits below the server");
});

test("sequence-demo: the invited teammate is a person, the email service is outside", () => {
  const c = classify(ex("sequence-demo"));
  assert.equal(c.mate.side, "people");
  assert.equal(c.resend.side, "outside");
});

test("lines: one per pair that talks, with every message on it and the journeys that use it", () => {
  const f = ex("carpark-sg"), lines = linesOf(f);
  const msgs = f.messages.filter(isMsg);
  assert.equal(lines.reduce((n, l) => n + l.msgs.length, 0), msgs.length, "every message is on exactly one line");
  assert.equal(new Set(lines.map(l => l.key)).size, lines.length);
  const tav = lines.find(l => l.key === lineKey("next", "tavily"));
  assert.ok(tav && tav.journeys.length >= 1);
  for (const l of lines) assert.ok(l.label && !l.says.some(t => t === undefined));
});

test("a line label prefers a plain phrase over jargon", () => {
  const f = normalizeFlow({ participants: [{ id: "a", name: "A" }, { id: "b", name: "B" }], messages: [
    { id: "m1", kind: "request", from: "a", to: "b", title: "Get a CSRF token" },
    { id: "m2", kind: "request", from: "a", to: "b", title: "Send the email" }] });
  assert.equal(linesOf(f)[0].label, "Send the email");
  assert.equal(linesOf(f)[0].more, 1);
});

test("opening a journey from a line shows the branch its steps are in", () => {
  const f = normalizeFlow({ participants: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }],
    decisions: [{ id: "d", question: "Paid?", options: [{ id: "yes", label: "Yes" }, { id: "no", label: "No" }] }],
    messages: [{ id: "f", kind: "divider", title: "Pay" },
      { id: "m1", kind: "request", from: "a", to: "b", title: "Pay" },
      { id: "m2", kind: "async", from: "b", to: "a", title: "Thanks", alt: { d: "d", o: "yes" } },
      { id: "m3", kind: "async", from: "b", to: "c", title: "Alert", alt: { d: "d", o: "no" } }] });
  const jf = journeyFlow(f, "f"), hl = new Set(["m3"]);
  const choice = choiceShowing(jf, hl);
  assert.deepEqual(choice, { d: "no" });
  const s = renderSequence(jf, { choice, highlight: hl });
  assert.match(s.svg, /data-msg="m3"/);
  assert.doesNotMatch(s.svg, /data-msg="m2"/, "the other branch is hidden");
  assert.match(s.svg, /class="msg is-dim"/, "steps off the line are faded");
});

test("normalizeFlow escapes nothing into the SVG unescaped", () => {
  const f = normalizeFlow({ title: "<x>", participants: [{ id: "a", name: "<img src=x onerror=alert(1)>" }, { id: "b", name: "B" }],
    messages: [{ id: "m", kind: "request", from: "a", to: "b", title: "</text><script>" }] });
  for (const svg of [renderBigPicture(f).svg, renderSequence(f).svg]) {
    assert.doesNotMatch(svg, /<img|<script|<\/text><script/);
  }
});

test("source links point at the pinned commit", () => {
  const f = ex("carpark-sg");
  const [l] = sourceLinks(f, "src/app/page.tsx:10-12");
  assert.equal(l.href, `${f.repo}/blob/${f.ref}/src/app/page.tsx#L10-L12`);
  assert.equal(sourceLinks({}, "a.ts:3")[0].href, null, "no repo, no link");
});

test("bundles and bad files", () => {
  const one = JSON.parse(readFileSync(new URL("../examples/rain-sg.json", import.meta.url), "utf8"));
  const r = parseImport(JSON.stringify({ sequence_demo: "bundle", version: 1, demos: [one, { title: "broken" }] }));
  assert.equal(r.flows.length, 1);
  assert.equal(r.bad.length, 1);
  assert.ok(parseImport("{nope").error);
  assert.ok(parseImport(JSON.stringify({ sequence_demo: "bundle", demos: [] })).error);
});

test("the built page carries every module and example, and no import survived", () => {
  const html = readFileSync(new URL("../out/index.html", import.meta.url), "utf8");
  for (const n of NAMES) assert.ok(html.includes(`"ex-${n}"`), n);
  assert.doesNotMatch(html, /^\s*(import|export)\s/m);
  assert.doesNotMatch(html.replace(/<\/script>\s*<\/body>/, ""), /<\/script>[\s\S]*<\/script>/, "one script block, not ended early");
});

import { buildStory } from "../src/story.js";
import { jargonHTML } from "../src/glossary.js";
test("story mode: every journey of every example tells, numbered, with a sentence per step", () => {
  for (const n of NAMES) {
    const f = ex(n), sides = classify(f);
    for (const j of journeysOf(f)) {
      const steps = buildStory(journeyFlow(f, j.id), {}, sides);
      assert.ok(steps.length > 0, `${n} / ${j.title}`);
      steps.filter(s => !s.end).forEach((s, i) => { assert.equal(s.n, i + 1); assert.ok(s.sentence.length > 10); });
    }
  }
});
test("jargon: explained once, escaped, and numbers only in a status", () => {
  const h = jargonHTML("Get a token <b>, then the token again, wait 2 hours");
  assert.equal((h.match(/class="jargon"/g) || []).length, 1);
  assert.doesNotMatch(h, /<b>/);
  assert.match(jargonHTML("409 Conflict", { status: true }), /jargon/);
  assert.doesNotMatch(jargonHTML("every 500 metres"), /jargon/);
});

import { factsStageHTML, factSummary } from "../src/facts.js";
test("facts survive import, with participant ids remapped and verdict-free text escaped", () => {
  const f = normalizeFlow({ participants: [{ id: "A-1", name: "App" }, { id: "b", name: "Stripe" }], messages: [{ id: "m", kind: "request", from: "A-1", to: "b", title: "Pay" }],
    facts: { costs: [{ service: "b", what: "<b>Charge</b>", source: "x.ts:1" }], data: [{ what: "Orders", where: "A-1", personal: "yes", source: "x.ts:2" }, { what: "Odd", where: "ghost", personal: "nope", source: "x.ts:3" }], secrets: [], bogus: [1] } });
  assert.equal(f.facts.costs[0].service, "b");
  assert.equal(f.facts.data[0].where, "a1", "remapped like participants");
  assert.equal(f.facts.data[1].whereText, "ghost");
  assert.equal(f.facts.data[1].personal, undefined, "unknown personal value dropped");
  assert.equal(f.facts.bogus, undefined);
  const html = factsStageHTML(f);
  assert.doesNotMatch(html, /<b>Charge/);
  assert.match(html, /None found/, "an empty list means looked and found none");
  assert.match(html, /doesn't cover this yet/, "a missing list means not looked at");
});
test("every example has a fact sheet covering all five lists, each fact with a source", () => {
  for (const n of NAMES) {
    const f = ex(n), S = factSummary(f);
    assert.deepEqual(S.covered.sort(), ["access", "costs", "data", "failures", "secrets"], n);
    for (const list of Object.values(f.facts)) for (const x of list) assert.ok(x.source, `${n}: ${JSON.stringify(x).slice(0, 60)}`);
    assert.doesNotMatch(JSON.stringify(f.facts), /\b(secure|safe|compliant)\b/i, `${n}: no verdicts`);
  }
});

import { compareMaps, projectKey } from "../src/diff.js";
test("what changed: carpark's first version against today's", () => {
  const before = parseImport(readFileSync(new URL("../examples/history/carpark-sg-2026-07-24.json", import.meta.url), "utf8")).flows[0], after = ex("carpark-sg");
  assert.equal(projectKey(before), projectKey(after), "same repo, so versions of one app");
  const c = compareMaps(before, after);
  assert.deepEqual(c.parts.added.map(p => p.id), ["datamall"]);
  assert.deepEqual(c.parts.changed.map(x => x.after.id), ["llm"], "Gemini became the model chain");
  assert.deepEqual(c.lines.added.map(l => l.key), ["datamall~next"]);
  const add = c.journeys.changed.find(j => j.after.title === "Add a rate yourself");
  assert.ok(add.added.some(m => m.title === "Read the rate from what I pasted"));
  assert.ok(add.removed.some(m => m.title === "Fill in the rate form"));
  const lookup = c.facts.access.changed.find(x => /lookup/.test(x.after.what));
  assert.ok(lookup, "the lookup endpoint's access changed (it gained limits)");
  assert.ok(c.facts.costs.changed.some(x => x.fields.some(f => f.field === "limits" && f.before === "" && f.after)), "a cost that had no cap now has one");
  assert.equal(compareMaps(after, after).count, 0, "a map compared with itself has no changes");
});
test("what changed: a renamed id with the same name is the same participant", () => {
  const mk = (pid, title) => normalizeFlow({ participants: [{ id: "a", name: "App" }, { id: pid, name: "Stripe" }], messages: [{ id: "f", kind: "divider", title: "Pay" }, { id: "m", kind: "request", from: "a", to: pid, title }] });
  const c = compareMaps(mk("stripe", "Charge"), mk("payments", "Charge"));
  assert.equal(c.parts.added.length + c.parts.removed.length, 0);
  assert.equal(c.journeys.changed.length, 0, "the same step under a new participant id is not a change");
});

import { decisionsStageHTML, branchPoints } from "../src/decisions.js";
test("decisions: branch points per journey, and design choices with reasons only where cited", () => {
  const f = ex("carpark-sg");
  const bps = branchPoints(f);
  assert.deepEqual(bps.map(b => b.decision.id).sort(), ["found", "rate"]);
  assert.ok(bps.every(b => b.options.length >= 2));
  for (const n of NAMES) {
    const g = ex(n);
    assert.ok(Array.isArray(g.choices) && g.choices.length >= 5, n);
    for (const c of g.choices) if (c.why) assert.ok(c.whyFrom && c.whySource, `${n}: "${c.topic}" has a reason without saying where it's written`);
  }
  const html = decisionsStageHTML(f);
  assert.match(html, /No reason recorded/, "a decision without a stated reason says so");
  const noChoices = normalizeFlow({ participants: [{ id: "a", name: "A" }, { id: "b", name: "B" }], messages: [{ id: "m", kind: "request", from: "a", to: "b", title: "x" }],
    choices: [{ topic: "T", decided: "D", why: "made up", whyFrom: "vibes" }, { topic: "no decided" }] });
  assert.equal(noChoices.choices.length, 1, "a choice needs a topic and a decision");
  assert.equal(noChoices.choices[0].whyFrom, undefined, "an unknown origin isn't passed off as code, docs or commit");
  assert.match(decisionsStageHTML(noChoices), /an unstated place/);
});
