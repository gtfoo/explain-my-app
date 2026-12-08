// The page: picks a map, shows a view, and keeps the side panel in step. The only module that touches the DOM.
import { esc, colorVar } from "./util.js";
import { parseImport, isMsg, journeysOf, journeyFlow, choiceShowing, sourceLinks, IMPORT_MAX_BYTES, normalizeFlow } from "./model.js";
import { renderSequence } from "./sequence.js";
import { renderBigPicture, linesOf, classify, lineKey } from "./bigpicture.js";
import { loadMaps, addMaps, removeMap, loadCurrent, saveCurrent } from "./store.js";
import { buildStory } from "./story.js";
import { jargonHTML, statusMeaning } from "./glossary.js";
import { factsStageHTML, factSummary, servicesWithoutFailureFacts } from "./facts.js";
import { compareMaps, projectKey } from "./diff.js";
import { decisionsStageHTML, decisionsSummary } from "./decisions.js";

/* global EXAMPLES: injected by scripts/build.mjs, the example maps in examples/ */
const $ = id => document.getElementById(id);
const ui = {
  stored: loadMaps(),
  examples: (typeof EXAMPLES !== "undefined" ? EXAMPLES : []).map(x => ({ id: x.id, example: true, history: !!x.history, date: x.date || "", flow: normalizeFlow(x.flow) })),
  cur: null,          // { id, flow, example?, history?, date? }
  cmp: null,          // What changed: { of: current map id, with: other version's id, curIsAfter }
  view: "big",        // "big" | "journeys"
  sel: null,          // big picture: a line key or a participant id
  story: null,        // the open journey: see openJourney()
  how: false          // the "how do I get a map" page
};
const allMaps = () => [...ui.stored, ...ui.examples];
const KIND_WORD = { person: "Person", part: "Part of your app", store: "Where your app keeps data", service: "Outside service" };

function pick(id) {
  const m = allMaps().find(x => x.id === id) || ui.stored[0] || ui.examples[0];
  stopPlay();
  ui.cur = m; ui.sel = null; ui.story = null; ui.how = false;
  if (m) saveCurrent(m.id);
  render();
}

/* ---------- render ---------- */
function render() {
  renderPicker(); renderTabs();
  const stage = $("stage"), side = $("side");
  if (ui.how || !ui.cur) { stage.innerHTML = howHTML(); side.innerHTML = aboutHTML(); return; }
  if (ui.view === "journeys" && ui.story) { renderStory(); return; }
  if (ui.view === "changes") { renderChanges(); return; }
  if (ui.view === "decisions") { stage.innerHTML = decisionsStageHTML(ui.cur.flow); side.innerHTML = decisionsSideHTML(); return; }
  if (ui.view === "facts") { stage.innerHTML = factsStageHTML(ui.cur.flow); side.innerHTML = factsSideHTML(); return; }
  if (ui.view === "journeys") { stage.innerHTML = journeyListHTML(); side.innerHTML = mapSideHTML(); return; }
  const { svg } = renderBigPicture(ui.cur.flow, { sel: ui.sel });
  stage.innerHTML = svg + `<p class="hint">Click a line to see what travels along it, or a box to see what it does.</p>`;
  side.innerHTML = ui.sel ? (ui.sel.includes("~") ? lineSideHTML(ui.sel) : nodeSideHTML(ui.sel)) : mapSideHTML();
}

function renderPicker() {
  const sel = $("mapSel");
  const opt = m => `<option value="${esc(m.id)}"${ui.cur && ui.cur.id === m.id ? " selected" : ""}>${esc(versionLabel(m))}</option>`;
  sel.innerHTML = (ui.stored.length ? `<optgroup label="Your maps">${ui.stored.map(opt).join("")}</optgroup>` : "")
    + `<optgroup label="Examples">${ui.examples.filter(m => !m.history).map(opt).join("")}</optgroup>`
    + `<optgroup label="Earlier versions of the examples">${ui.examples.filter(m => m.history).map(opt).join("")}</optgroup>`;
}
function renderTabs() {
  const tab = (v, label) => `<button class="tab${ui.view === v && !ui.how ? " on" : ""}" type="button" data-tab="${v}"${!ui.cur ? " disabled" : ""}>${label}</button>`;
  const soon = label => `<button class="tab" type="button" disabled title="Coming later">${label}<span class="soon">soon</span></button>`;
  $("tabs").innerHTML = tab("big", "Big picture") + tab("journeys", "Journeys") + tab("facts", "Fact sheets") + tab("decisions", "Decisions") + tab("changes", "What changed");
}

const notice = `<p class="notice">This map is what an AI agent found by reading the code. It describes what the app does; it is not a security review, and it can miss things. Each step links to the lines of code it came from, so you can check.</p>`;

function mapSideHTML() {
  const f = ui.cur.flow, js = journeysOf(f);
  const repo = f.repo ? `<p class="src">Mapped from <a href="${esc(f.repo)}${f.ref ? `/tree/${esc(f.ref)}` : ""}" target="_blank" rel="noopener">${esc(f.repo.replace(/^https:\/\//, ""))}</a>${f.ref ? ` at ${esc(f.ref.slice(0, 7))}` : ""}</p>` : "";
  return `<div class="eyebrow">${ui.cur.example ? "Example map" : "Your map"}</div><h2>${esc(f.title)}</h2>
    ${f.summary ? `<p>${esc(f.summary)}</p>` : ""}${repo}
    <h3>How to read the picture</h3>
    <div class="key"><div><i class="k-person"></i>A person using the app</div><div><i class="k-part"></i>A part of your app, or an outside service it uses</div><div><i class="k-store"></i>Where your app keeps data</div>
    <div>Each line joins two things that talk to each other; its label is one thing they say, and "+3" means three more.</div></div>
    <h3>Journeys in this map</h3>
    <div class="journeys">${js.map(j => `<button class="jcard" type="button" data-journey="${esc(j.id)}"><b>${esc(j.title)}</b><span>${j.items.filter(isMsg).length} steps${j.note ? ` · ${esc(j.note.length > 90 ? j.note.slice(0, 89) + "…" : j.note)}` : ""}</span></button>`).join("")}</div>
    ${ui.cur.example ? "" : `<h3>This map</h3><p class="mapsrc"><span>Kept in this browser only.</span><button class="btn" type="button" data-act="remove">Remove it</button></p>`}
    ${notice}`;
}

function lineSideHTML(key) {
  const f = ui.cur.flow, L = linesOf(f).find(l => l.key === key);
  if (!L) { ui.sel = null; return mapSideHTML(); }
  const P = Object.fromEntries(f.participants.map(p => [p.id, p]));
  const A = P[L.a], B = P[L.b];
  // one row per distinct thing said, with who says it to whom, and the first note the map gives for it
  const rows = [];
  for (const m of L.msgs) {
    const r = rows.find(x => x.title === m.title && x.from === m.from);
    if (r) { r.count++; continue; }
    rows.push({ title: m.title, from: m.from, to: m.to, kind: m.kind, ui: m.ui, webhook: m.webhook, note: m.note || "", count: 1 });
  }
  const how = r => r.kind === "response" ? "answers" : r.webhook ? "pushes to" : r.ui ? (P[r.from] && classify(f)[r.from].side === "people" ? "does this on" : "shows") : r.kind === "async" ? "sends to" : "asks";
  return `<div class="eyebrow">Between</div><h2>${esc(A.name)} and ${esc(B.name)}</h2>
    <p>${L.says.length === 1 ? "One thing travels" : `${L.says.length} kinds of thing travel`} along this line, in ${L.journeys.length === 1 ? "one journey" : `${L.journeys.length} journeys`}.</p>
    <h3>What travels along it</h3>
    <ul class="says">${rows.map(r => `<li><span class="dir">${esc(P[r.from].name)} ${how(r)} ${esc(P[r.to].name)}</span><span class="t">${esc(r.title)}</span>${r.note ? `<span class="n">${jargonHTML(r.note)}</span>` : ""}</li>`).join("")}</ul>
    <h3>Journeys that use this line</h3>
    <div class="journeys">${L.journeys.map(j => { const n = L.msgs.filter(m => journeyOfMsg(f, m.id) === j.id).length; return `<button class="jcard" type="button" data-journey="${esc(j.id)}" data-line="${esc(L.key)}"><b>${esc(j.title)}</b><span>${n} step${n === 1 ? "" : "s"} on this line · open the journey</span></button>`; }).join("")}</div>
    <p style="margin-top:16px"><button class="linkish" type="button" data-act="clear">← Back to the whole map</button></p>`;
}

function journeyOfMsg(f, id) { const j = journeysOf(f).find(x => x.items.some(m => m.id === id)); return j ? j.id : null; }

function nodeSideHTML(id) {
  const f = ui.cur.flow, p = f.participants.find(x => x.id === id);
  if (!p) { ui.sel = null; return mapSideHTML(); }
  const c = classify(f)[id], lines = linesOf(f).filter(l => l.a === id || l.b === id);
  const P = Object.fromEntries(f.participants.map(x => [x.id, x]));
  return `<div class="eyebrow">${KIND_WORD[c.kind]}</div><h2>${esc(p.name)}</h2>
    ${p.sub ? `<p class="src">${esc(p.sub)}</p>` : ""}
    ${p.role ? `<p>${esc(p.role)}</p>` : ""}${p.desc ? `<p>${esc(p.desc)}</p>` : ""}
    ${p.checklist.length ? `<h3>What it does here</h3><ul class="facts">${p.checklist.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    <h3>Talks to</h3>
    <div class="chips">${lines.map(l => { const o = P[l.a === id ? l.b : l.a]; return `<button class="chip" type="button" data-line="${esc(l.key)}" style="${colorVar(o.color)}"><span class="dot"></span>${esc(o.name)}</button>`; }).join("")}</div>
    <p style="margin-top:16px"><button class="linkish" type="button" data-act="clear">← Back to the whole map</button></p>`;
}

function journeyListHTML() {
  const f = ui.cur.flow;
  return `<div class="empty" style="margin-top:8px"><h2>Journeys</h2><p>A journey is one thing someone (or something) starts, followed to the end: signing in, paying, a timer that runs every five minutes. Pick one to see every step in order.</p>
    <div class="journeys">${journeysOf(f).map(j => `<button class="jcard" type="button" data-journey="${esc(j.id)}"><b>${esc(j.title)}</b><span>${j.items.filter(isMsg).length} steps${j.note ? ` · ${esc(j.note)}` : ""}</span></button>`).join("")}</div></div>`;
}

/* ---------- a journey: the whole diagram to explore, and Play to be told it step by step ----------
   ui.story = { id, choice, i, playing, started, line, highlight }
   Not started: the whole journey, with a line's steps highlighted if we came from one.
   Started (Play, Next, or clicking a step): one step at a time, in plain sentences. */
let playTimer = 0;
function stopPlay() { clearInterval(playTimer); playTimer = 0; if (ui.story) ui.story.playing = false; }
function openJourney(jid, line) {
  const f = ui.cur.flow, jf = journeyFlow(f, jid);
  if (!jf) return;
  stopPlay();
  const hl = new Set(line ? jf.messages.filter(m => isMsg(m) && lineKey(m.from, m.to) === line).map(m => m.id) : []);
  ui.view = "journeys"; ui.how = false;
  ui.story = { id: jid, choice: choiceShowing(jf, hl), i: 0, playing: false, started: false, line: line || null, highlight: hl };
  render();
  // start where the highlighted steps are, not at the top of a long journey
  const first = document.querySelector("#stage .msg.is-hl"), stage = $("stage");
  if (first && first.getBoundingClientRect().top > stage.getBoundingClientRect().bottom - 120)
    stage.scrollTo(0, first.getBoundingClientRect().top - stage.getBoundingClientRect().top + stage.scrollTop - 160);
  else stage.scrollTo(0, 0);
}
function storyNow() {
  const f = ui.cur.flow;
  if (!ui.story) return null;
  const S = ui.story, jf = journeyFlow(f, S.id);
  if (!jf) return null;
  jf.decisions.forEach(d => { if (!d.options.some(o => o.id === S.choice[d.id])) S.choice[d.id] = d.options[0].id; });
  const steps = buildStory(jf, S.choice, classify(f));
  S.i = Math.max(0, Math.min(S.i, steps.length - 1));
  return { jf, steps, S };
}
function renderStory() {
  const f = ui.cur.flow, now = storyNow();
  if (!now) { ui.story = null; return render(); }
  const { jf, steps, S } = now, st = S.started ? steps[S.i] : null;
  const opts = st ? { highlight: new Set(steps.slice(0, S.i + 1).map(x => x.m.id)), current: st.m.id } : { highlight: S.highlight };
  const r = renderSequence(jf, { choice: S.choice, ...opts });
  const P = Object.fromEntries(f.participants.map(p => [p.id, p]));
  const last = S.i >= steps.length - 1;
  $("stage").innerHTML = `<div class="jhead story-head">
      <button class="btn" type="button" data-act="back">← ${S.line ? "Big picture" : "All journeys"}</button>
      <label><span class="sr">Journey</span><select id="storySel" aria-label="Which journey">${journeysOf(f).map(j => `<option value="${esc(j.id)}"${j.id === S.id ? " selected" : ""}>${esc(j.title)}</option>`).join("")}</select></label>
      <span class="spacer"></span>
      ${S.started ? `<button class="btn" type="button" data-act="s-restart" aria-label="Back to the first step">⏮</button>
      <button class="btn" type="button" data-act="s-prev"${S.i === 0 ? " disabled" : ""}>← Back</button>` : ""}
      <button class="btn btn-primary" type="button" data-act="s-play">${S.playing ? "Pause" : !S.started ? "▶ Play it step by step" : last ? "Play again" : "Play"}</button>
      ${S.started ? `<button class="btn" type="button" data-act="s-next"${last ? " disabled" : ""}>Next →</button>` : ""}
    </div><div class="seqwrap">${r.svg}</div>`;
  if (!st) {
    const line = S.line && S.line.split("~");
    $("side").innerHTML = `<div class="eyebrow">Journey</div><h2>${esc(jf.title)}</h2>${jf.summary ? `<p>${jargonHTML(jf.summary)}</p>` : ""}
      ${line ? `<p class="notice" style="margin-top:0">Highlighted: the ${S.highlight.size} step${S.highlight.size === 1 ? "" : "s"} between <b>${esc(P[line[0]].name)}</b> and <b>${esc(P[line[1]].name)}</b>. <button class="linkish" type="button" data-act="unhl">Show all steps equally</button></p>` : ""}
      <p>Read it top to bottom: each arrow is one thing passing from one part to another. A solid arrow asks and waits; a dashed arrow is the answer. Where the journey can go two ways, a box shows one way at a time, with a button to show the other.</p>
      <p><b>Play it step by step</b> to have each step told in a plain sentence, or click any step to start there.</p>${notice}`;
    return;
  }
  const seenTerms = new Set();
  const status = st.m.kind === "response" && st.m.status ? `<p class="status-line">Answer: <b>${jargonHTML(st.m.status, { status: true, seen: seenTerms })}</b></p>` : "";
  $("side").innerHTML = `<div class="eyebrow">${esc(jf.title)}</div>
    <div class="story-progress" aria-hidden="true"><span style="width:${((S.i + 1) / steps.length) * 100}%"></span></div>
    <p class="story-count">${st.end ? "End" : `Step ${st.n} of ${steps.filter(x => !x.end).length}`}${st.m.section ? ` · ${esc(st.m.section)}` : ""}</p>
    ${st.branch ? `<div class="branch-card"><p>Here the journey depends on: <b>${esc(st.branch.question)}</b> This telling follows <b>${esc(st.branch.chosen)}</b>.${st.branch.desc ? ` ${jargonHTML(st.branch.desc, { seen: seenTerms })}` : ""}</p>
      <div class="chips">${st.branch.others.map(o => `<button class="chip" type="button" data-act="s-branch" data-d="${esc(st.branch.d)}" data-v="${esc(o.id)}">Follow “${esc(o.label)}” instead</button>`).join("")}</div></div>` : ""}
    <h2 class="story-headline">${jargonHTML(st.headline, { seen: seenTerms })}</h2>
    ${st.end ? "" : `<p class="story-who"><span style="${colorVar(P[st.from].color)}" class="who">${esc(P[st.from].name)}</span> → <span style="${colorVar(P[st.to].color)}" class="who">${esc(P[st.to].name)}</span></p>`}
    <p class="story-sentence">${esc(st.sentence)}</p>${status}
    ${st.m.note ? `<p class="story-note">${jargonHTML(st.m.note, { seen: seenTerms })}</p>` : ""}
    ${st.m.illustrative ? `<p class="notice" style="margin-top:0">The agent guessed this step's details rather than reading them from the code.</p>` : ""}
    ${st.m.source ? `<p class="src">From the code: ${sourceLinks(f, st.m.source).map(l => l.href ? `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.text)}</a>` : esc(l.text)).join(", ")}</p>` : ""}
    <p class="hint" style="text-align:left">Underlined words have a plain explanation: hover or tap them. Arrow keys step through. <button class="linkish" type="button" data-act="s-stop">See the whole journey</button></p>`;
  const cur = document.querySelector("#stage .msg.is-sel, #stage .msg.end.is-hl");
  if (cur) { const stage = $("stage"), top = cur.getBoundingClientRect().top - stage.getBoundingClientRect().top + stage.scrollTop; stage.scrollTo({ top: Math.max(0, top - stage.clientHeight / 2), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
}
function storyGo(delta) {
  const now = storyNow(); if (!now) return;
  const { steps, S } = now;
  if (!S.started) { S.started = true; S.i = 0; }
  else S.i = Math.max(0, Math.min(steps.length - 1, S.i + delta));
  if (S.i >= steps.length - 1) stopPlay();
  render();
}
function togglePlay() {
  const now = storyNow(); if (!now) return;
  if (now.S.playing) { stopPlay(); return render(); }
  if (!now.S.started || now.S.i >= now.steps.length - 1) { now.S.started = true; now.S.i = 0; }
  now.S.playing = true;
  playTimer = setInterval(() => storyGo(1), 4500);
  render();
}

function decisionsSideHTML() {
  const f = ui.cur.flow, S = decisionsSummary(f);
  return `<div class="eyebrow">Decisions</div><h2>${esc(f.title)}</h2>
    <p><b>${S.branches}</b> point${S.branches === 1 ? "" : "s"} where a journey can go more than one way.</p>
    ${S.choices === null ? `<p>No design decisions in this map: it was made with an earlier version of the skill.</p>` : `<p><b>${S.choices}</b> design decision${S.choices === 1 ? "" : "s"}; the project wrote down the reason for <b>${S.withWhy}</b>.</p>`}
    <p>The reasons are the project's own words, paraphrased by the agent, with a link to where each is written. The agent is told never to guess a reason it couldn't find.</p>${notice}`;
}

function factsSideHTML() {
  const f = ui.cur.flow, S = factSummary(f), P = Object.fromEntries(f.participants.map(p => [p.id, p]));
  const n = (v, one, many) => v === null ? "not covered" : `${v} ${v === 1 ? one : many}`;
  const gaps = servicesWithoutFailureFacts(f, classify(f));
  return `<div class="eyebrow">Fact sheets</div><h2>${esc(f.title)}</h2>
    ${S.covered.length ? `<ul class="fs-jump">
      <li><a href="#fs-data">What it keeps</a>: ${n(S.data, "place", "places")}${S.data ? `, ${S.personal} personal or possibly personal` : ""}</li>
      <li><a href="#fs-costs">What can cost money</a>: ${n(S.costs, "paid service call", "paid service calls")}</li>
      <li><a href="#fs-secrets">Keys and passwords</a>: ${n(S.secrets, "key", "keys")}</li>
      <li><a href="#fs-failures">If a service is down</a>: ${n(S.failures, "service", "services")}</li>
      <li><a href="#fs-access">Who can use what</a>: ${n(S.access, "way in", "ways in")}${S.access ? `, ${S.open} with no sign-in` : ""}</li></ul>`
      : `<p>This map has no fact sheet. It was made with an earlier version of the skill, which mapped only the journeys.</p><p>Download the current skill from <button class="linkish" type="button" data-act="openhow">How do I get a map?</button> and ask your agent to map the app again.</p>`}
    ${gaps.length ? `<h3>Not covered</h3><p>The map draws ${gaps.map(p => `<b>${esc(p.name)}</b>`).join(", ")} but says nothing about what happens when ${gaps.length === 1 ? "it is" : "they are"} down.</p>` : ""}
    ${notice}`;
}

/* ---------- what changed ---------- */
const fmtDate = iso => { const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso); return isNaN(d) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); };
function versionLabel(m) {
  const when = m.date ? fmtDate(m.date) : m.added ? `added ${fmtDate(m.added)}` : "";
  const ref = m.flow.ref ? m.flow.ref.slice(0, 7) : "";
  return m.flow.title + (when || ref ? ` (${[when, ref && `at ${ref}`].filter(Boolean).join(", ")})` : "");
}
function versionsOf(m) { const k = projectKey(m.flow); return allMaps().filter(x => x.id !== m.id && projectKey(x.flow) === k); }
function renderChanges() {
  const cur = ui.cur, others = versionsOf(cur);
  if (!others.length) {
    $("stage").innerHTML = `<div class="empty"><h2>What changed</h2><p>This compares two maps of the same app: one from before a change and one from after. There is only one map of <b>${esc(cur.flow.title)}</b> here so far.</p>
      <p>After your agent adds or changes a feature, ask it to map the app again and add the new map here. Maps of the same repository are recognised as versions of one app.</p>
      <p>To see how it looks, pick <b>Carpark SG</b> in the menu at the top: its first version is included.</p></div>`;
    $("side").innerHTML = mapSideHTML(); return;
  }
  if (!ui.cmp || ui.cmp.with !== undefined && !others.some(o => o.id === ui.cmp.with) || ui.cmp.of !== cur.id) ui.cmp = { of: cur.id, with: (others.find(o => o.history) || others[0]).id, curIsAfter: true };
  const other = others.find(o => o.id === ui.cmp.with);
  const [before, after] = ui.cmp.curIsAfter ? [other, cur] : [cur, other];
  const c = compareMaps(before.flow, after.flow);
  const P = { ...Object.fromEntries(before.flow.participants.map(p => [p.id, p])) }, Q = Object.fromEntries(after.flow.participants.map(p => [p.id, p]));
  const sideB = classify(after.flow), sideA = classify(before.flow);
  const KIND = { person: "person", part: "part of the app", store: "place it keeps data", service: "outside service" };
  const li = (sign, html) => `<li class="ch ch-${sign === "+" ? "add" : sign === "−" ? "del" : "mod"}"><span class="ch-sign" aria-hidden="true">${sign}</span><span>${html}</span></li>`;
  const pname = (map, id, text) => esc(id && map[id] ? map[id].name : text || "?");
  let parts = "", journeys = "", facts = "";
  parts += c.parts.added.map(p => li("+", `New ${KIND[sideB[p.id].kind]}: <b>${esc(p.name)}</b>${p.sub ? ` (${esc(p.sub)})` : ""}`)).join("");
  parts += c.parts.removed.map(p => li("−", `No longer there: <b>${esc(p.name)}</b>${p.sub ? ` (${esc(p.sub)})` : ""}`)).join("");
  parts += c.parts.changed.map(x => li("~", `<b>${esc(x.before.name)}</b>${x.before.sub ? ` (${esc(x.before.sub)})` : ""} is now <b>${esc(x.after.name)}</b>${x.after.sub ? ` (${esc(x.after.sub)})` : ""}`)).join("");
  parts += c.lines.added.map(l => li("+", `<b>${pname(Q, l.a)}</b> and <b>${pname(Q, l.b)}</b> now talk: ${esc(l.says.join("; "))}`)).join("");
  parts += c.lines.removed.map(l => li("−", `<b>${pname(P, l.a)}</b> and <b>${pname(P, l.b)}</b> no longer talk (was: ${esc(l.says.join("; "))})`)).join("");
  journeys += c.journeys.added.map(j => li("+", `New journey: <b>${esc(j.title)}</b>${j.note ? ` — ${esc(j.note)}` : ""}`)).join("");
  journeys += c.journeys.removed.map(j => li("−", `Journey gone: <b>${esc(j.title)}</b>`)).join("");
  journeys += c.journeys.changed.map(j => li("~", `<b>${esc(j.after.title)}</b>: ${j.steps[0]} steps before, ${j.steps[1]} now.
    ${j.noteBefore !== null && j.after.note ? `<span class="ch-note">Now: ${esc(j.after.note)}</span>` : ""}
    ${j.added.length ? `<span class="ch-steps"><span class="ch-k">New steps:</span> ${j.added.map(m => esc(m.title)).join("; ")}</span>` : ""}
    ${j.removed.length ? `<span class="ch-steps"><span class="ch-k">Steps gone:</span> ${j.removed.map(m => esc(m.title)).join("; ")}</span>` : ""}
    <button class="linkish" type="button" data-journey="${esc(j.after.id)}" data-from-changes="1">Open the journey now</button>`)).join("");
  const FACT_TITLE = { data: "What it keeps", costs: "What can cost money", secrets: "Keys and passwords", failures: "If a service is down", access: "Who can use what" };
  const FIELD = { personal: "personal", who: "who can see or change it", kept: "kept", when: "when", limits: "cap in the code", what: "what it's for", then: "what happens", signin: "sign-in", note: "detail" };
  const VAL = { none: "no sign-in", required: "sign-in needed", secret: "a shared secret", local: "only from the server itself", yes: "personal", no: "not personal", maybe: "could be personal" };
  const subject = (k, x, map) => k === "secrets" ? `<code>${esc(x.name)}</code>` : k === "failures" ? `<b>${pname(map, x.service, x.serviceText)}</b>` : k === "costs" ? `<b>${pname(map, x.service, x.serviceText)}</b>: ${esc(x.what)}` : `<b>${esc(x.what)}</b>`;
  for (const [k, f] of Object.entries(c.facts)) {
    let items = "";
    if (f.coverage) items = li("~", f.coverage === "now" ? "Now covered by the map (the earlier map didn't look)." : "Not covered by the newer map.");
    else {
      items += f.added.map(x => li("+", subject(k, x, Q) + (k === "access" ? ` (${esc(VAL[x.signin] || x.signin)})` : k === "costs" && x.when ? ` — ${esc(x.when)}` : ""))).join("");
      items += f.removed.map(x => li("−", subject(k, x, P))).join("");
      items += f.changed.map(x => li("~", subject(k, x.after, Q) + x.fields.map(y => `<span class="ch-steps"><span class="ch-k">${esc(FIELD[y.field] || y.field)}:</span> ${esc(VAL[y.before] || y.before || "none stated")} <span aria-label="changed to">→</span> ${esc(VAL[y.after] || y.after || "none stated")}</span>`).join(""))).join("");
    }
    if (items) facts += `<h3>${esc(FACT_TITLE[k])}</h3><ul class="ch-list">${items}</ul>`;
  }
  const compare = after.flow.repo && before.flow.ref && after.flow.ref && after.flow.repo === before.flow.repo && /github\.com/.test(after.flow.repo) ? `${after.flow.repo}/compare/${before.flow.ref}...${after.flow.ref}` : "";
  $("stage").innerHTML = `<div class="fs-wrap">
    <div class="ch-pick"><label>Compare <b>${esc(versionLabel(cur))}</b> with <select id="cmpSel">${others.map(o => `<option value="${esc(o.id)}"${o.id === other.id ? " selected" : ""}>${esc(versionLabel(o))}</option>`).join("")}</select></label>
      <button class="btn" type="button" data-act="cmp-swap">Swap before and after</button></div>
    <p class="ch-dir">Before: <b>${esc(versionLabel(before))}</b><br>After: <b>${esc(versionLabel(after))}</b></p>
    ${c.count === 0 ? `<p class="notice">The two maps describe the same parts, journeys and facts.</p>` : ""}
    ${parts ? `<section class="fs-sheet"><h2>Parts and services</h2><ul class="ch-list">${parts}</ul></section>` : ""}
    ${journeys ? `<section class="fs-sheet"><h2>Journeys</h2><ul class="ch-list">${journeys}</ul></section>` : ""}
    ${facts ? `<section class="fs-sheet"><h2>Fact sheets</h2>${facts}</section>` : ""}</div>`;
  $("side").innerHTML = `<div class="eyebrow">What changed</div><h2>${c.count} change${c.count === 1 ? "" : "s"}</h2>
    <p>Worked out by comparing what the two maps say: parts and services by name, journeys by title, steps by who talks to whom and what the step is called, and facts by their subject.</p>
    <p>A step that was only reworded shows as one step gone and one new. A change the agent didn't map can't show here.</p>
    ${compare ? `<p><a href="${esc(compare)}" target="_blank" rel="noopener">See every code change between the two on GitHub</a></p>` : ""}
    ${notice}`;
}

function howHTML() {
  return `<div class="empty"><h2>Get a map of your app</h2>
    <p>The map is written by your own coding agent (Claude Code, Codex, or another), which reads your code and lists who and what takes part, and every step of the main journeys, each with the file and line it came from. This page never sees your code: only the map.</p>
    <ol class="steps">
      <li>Download the skill: <a href="skill/SKILL.md" download>SKILL.md</a>, <a href="skill/format.md" download>format.md</a> and <a href="skill/validate.mjs" download>validate.mjs</a>. Put the three files together in your project, for example in <code>.claude/skills/map-my-app/</code> for Claude Code.</li>
      <li>Ask your agent: <pre class="cmd">Use the skill in .claude/skills/map-my-app to map this app, and save the map as app-map.json.</pre></li>
      <li>Press <b>Add a map…</b> above and choose the file, or drop it anywhere on this page. It stays in this browser; nothing is uploaded.</li>
    </ol>
    <p>The skill tells your agent never to copy keys or passwords into the map, and its checker looks for common key formats and for your <code>.env</code> values before it hands the file over. Look the file over yourself before you share it.</p>
    ${ui.cur ? `<p><button class="btn" type="button" data-act="closehow">Back to the map</button></p>` : ""}</div>`;
}
function aboutHTML() {
  return `<div class="eyebrow">About</div><h2>Explain My App</h2><p>For anyone whose app was written by an AI coding agent and who wants to know what it actually does: which parts it has, which outside services it uses, and what happens, step by step, when someone uses it.</p>
    <p>Try an example from the menu at the top while you wait for your own map.</p>${notice}`;
}

/* ---------- events ---------- */
function onClick(e) {
  const t = e.target.closest("[data-tab],[data-journey],[data-line],[data-p],[data-p-goto],[data-act],[data-msg],[data-step]");
  if (!t) { if (e.target.closest(".bp") && ui.sel) { ui.sel = null; render(); } return; }
  const d = t.dataset;
  if (d.tab) { stopPlay(); ui.view = d.tab; ui.story = null; ui.how = false; ui.sel = null; return render(); }
  if (d.act && d.act.startsWith("s-")) {
    if (d.act !== "s-play") stopPlay();
    if (d.act === "s-next") return storyGo(1);
    if (d.act === "s-prev") return storyGo(-1);
    if (d.act === "s-restart") { ui.story.i = 0; return render(); }
    if (d.act === "s-stop") { ui.story.started = false; return render(); }
    if (d.act === "s-play") return togglePlay();
    if (d.act === "s-branch") { ui.story.choice[d.d] = d.v; const now = storyNow(); ui.story.i = Math.max(0, now.steps.findIndex(x => x.branch && x.branch.d === d.d)); return render(); }
  }
  if (d.journey && d.branch) { openJourney(d.journey); const [dd, oo] = d.branch.split(":"); ui.story.choice[dd] = oo; ui.story.started = false; render(); const first = document.querySelector("#stage .frame"); if (first) $("stage").scrollTo(0, Math.max(0, first.getBoundingClientRect().top - $("stage").getBoundingClientRect().top + $("stage").scrollTop - 120)); return; }
  if (d.journey) return openJourney(d.journey, d.line);
  if (d.act === "choose") { stopPlay(); ui.story.choice[d.d] = d.v; return render(); }
  if (d.act === "back") { stopPlay(); const line = ui.story && ui.story.line; ui.story = null; if (line) { ui.view = "big"; ui.sel = line; } return render(); }
  if (d.act === "unhl") { ui.story.highlight = new Set(); ui.story.line = null; return render(); }
  if (d.act === "clear") { ui.sel = null; return render(); }
  if (d.act === "closehow") { ui.how = false; return render(); }
  if (d.act === "cmp-swap") { ui.cmp.curIsAfter = !ui.cmp.curIsAfter; return render(); }
  if (d.act === "openhow") { ui.how = true; return render(); }
  if (d.pGoto) { ui.view = "big"; ui.sel = d.pGoto; ui.story = null; return render(); }
  if (d.act === "remove") { if (confirm(`Remove "${ui.cur.flow.title}" from this browser?`)) { ui.stored = removeMap(ui.stored, ui.cur.id); pick(""); } return; }
  if (d.msg && ui.story) { stopPlay(); const now = storyNow(), k = now ? now.steps.findIndex(x => x.m.id === d.msg) : -1; if (k >= 0) { ui.story.started = true; ui.story.i = k; render(); } return; }
  if (d.line) { ui.view = "big"; ui.sel = ui.sel === d.line ? null : d.line; return render(); }
  if (d.p && ui.view === "big") { ui.sel = ui.sel === d.p ? null : d.p; return render(); }
}
document.addEventListener("click", onClick);
document.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches('svg [role="button"]')) { e.preventDefault(); onClick({ target: e.target }); }
  if (ui.view === "journeys" && ui.story && !ui.how && !e.target.closest("select,input,textarea") && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); stopPlay(); storyGo(e.key === "ArrowRight" ? 1 : -1); return; }
  if (e.key === "Escape") { if (ui.story && ui.story.started) { stopPlay(); ui.story.started = false; } else if (ui.sel) ui.sel = null; else return; render(); }
});
$("mapSel").addEventListener("change", e => pick(e.target.value));
document.addEventListener("change", e => { if (e.target.id === "cmpSel") { ui.cmp.with = e.target.value; render(); } if (e.target.id === "storySel") openJourney(e.target.value); });
$("howBtn").addEventListener("click", () => { ui.how = true; render(); });
$("addBtn").addEventListener("click", () => $("fileIn").click());
$("fileIn").addEventListener("change", e => { importFiles([...e.target.files]); e.target.value = ""; });

async function importFiles(files) {
  let added = [], problems = [];
  for (const file of files) {
    if (file.size > IMPORT_MAX_BYTES) { problems.push(`${file.name} is over 5 MB`); continue; }
    let text; try { text = await file.text(); } catch (_) { problems.push(`couldn't read ${file.name}`); continue; }
    const r = parseImport(text);
    if (r.error) { problems.push(`${file.name}: ${r.error}`); continue; }
    const res = addMaps(ui.stored, r.flows);
    ui.stored = res.list; added.push(...res.made);
    if (!res.saved) problems.push("this browser won't let the page keep maps, so they'll be gone when you close it");
    problems.push(...r.bad);
  }
  if (added.length) { ui.cur = added[0]; saveCurrent(added[0].id); ui.sel = null; ui.story = null; ui.view = "big"; ui.how = false; render(); }
  toast(added.length ? `Added ${added.length === 1 ? `"${added[0].flow.title}"` : `${added.length} maps`}.${problems.length ? " " + problems.join("; ") + "." : ""}` : problems.join("; ") || "Nothing to add.");
}
let dragDepth = 0;
addEventListener("dragenter", e => { if ([...(e.dataTransfer && e.dataTransfer.types || [])].includes("Files")) { dragDepth++; $("drop").hidden = false; } });
addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; $("drop").hidden = true; } });
addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => { e.preventDefault(); dragDepth = 0; $("drop").hidden = true; const fs = [...(e.dataTransfer && e.dataTransfer.files || [])]; if (fs.length) importFiles(fs); });

let toastTimer = 0;
function toast(msg) { const el = $("toast"); el.textContent = msg; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 6000); }

/* theme: follows the system unless the visitor picks one */
const THEME_KEY = "explain-my-app:theme";
const SUN = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/></svg>`;
const MOON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M13.5 9.8A5.8 5.8 0 0 1 6.2 2.5a5.8 5.8 0 1 0 7.3 7.3z"/></svg>`;
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
function paintTheme() { $("themeBtn").innerHTML = isDark() ? SUN : MOON; $("themeBtn").setAttribute("aria-label", isDark() ? "Switch to light theme" : "Switch to dark theme"); }
try { const t = localStorage.getItem(THEME_KEY); if (t === "dark" || t === "light") document.documentElement.dataset.theme = t; } catch (_) { /* default */ }
$("themeBtn").addEventListener("click", () => { const t = isDark() ? "light" : "dark"; document.documentElement.dataset.theme = t; try { localStorage.setItem(THEME_KEY, t); } catch (_) { /* fine */ } paintTheme(); });
paintTheme();

pick(loadCurrent());
