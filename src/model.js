// The map: one diagram (or a bundle of them) in the skill's JSON format (skill/format.md).
// normalizeFlow() and parseImport() are ported from Sequence Demo's src/app.html at 691dc7b.
// normalizeFlow is the only way a map enters the page: it remaps ids, drops dangling
// references and breaks parent loops, and keeps every field it doesn't know about.

export const MSG_KINDS = ["request", "response", "async"], ITEM_KINDS = ["divider", "end", "goto"];
export const COLOR_NAMES = ["slate", "blue", "teal", "violet", "pink", "amber", "green", "red"];
export const isMsg = m => !!m && MSG_KINDS.includes(m.kind);
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024, IMPORT_MAX_DEMOS = 20;

const safeId = s => String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]/g, "");
const newId = pre => pre + Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/g, "0");

export function normalizeFlow(f) {
  if (!f || !Array.isArray(f.participants) || !Array.isArray(f.messages)) throw new Error("A map needs participants and messages arrays.");
  const out = {
    version: 1,
    title: String(f.title || "Untitled map"),
    summary: String(f.summary || ""),
    groups: [], decisions: [], participants: [], messages: [],
    ...(typeof f.repo === "string" && /^https:\/\/(github\.com|gitlab\.com|bitbucket\.org)\/[\w.\-\/]+$/.test(f.repo) ? { repo: f.repo.replace(/\/$/, "").replace(/\.git$/, ""), ...(typeof f.ref === "string" && /^[\w.\-\/]{1,100}$/.test(f.ref) ? { ref: f.ref } : {}) } : {})
  };
  const pMap = {}, seen = new Set();
  const uniq = (raw, pre) => { let id = safeId(raw); if (!id || seen.has(id)) { do { id = newId(pre); } while (seen.has(id)); } seen.add(id); return id; };
  (Array.isArray(f.groups) ? f.groups : []).forEach(g => { if (g && g.id != null) out.groups.push({ id: uniq(g.id, "g"), label: String(g.label || "Group") }); });
  const gIds = new Set(out.groups.map(g => g.id));
  f.participants.forEach(p => {
    if (!p) return;
    const id = uniq(p.id, "p"); pMap[p.id] = id;
    const np = { ...p, id, name: String(p.name || "Participant"), sub: String(p.sub || ""), role: String(p.role || ""), desc: String(p.desc || ""),
      color: COLOR_NAMES.includes(p.color) ? p.color : "slate", checklist: Array.isArray(p.checklist) ? p.checklist.map(String) : [] };
    if (!gIds.has(safeId(p.group))) delete np.group; else np.group = safeId(p.group);
    if (typeof p.api === "string" && /^[a-z0-9]+$/.test(p.api)) np.api = p.api; else delete np.api;
    out.participants.push(np);
  });
  (Array.isArray(f.decisions) ? f.decisions : []).forEach(d => {
    if (!d || !Array.isArray(d.options)) return;
    const nd = { id: uniq(d.id, "d"), question: String(d.question || "Decision?"), options: [], _src: d.id, _parent: d.parent };
    d.options.forEach(o => { if (o) nd.options.push({ id: uniq(o.id, "o"), label: String(o.label || "Option"), guard: String(o.guard || o.label || ""), tone: ["ok", "bad", "neutral"].includes(o.tone) ? o.tone : "neutral", desc: String(o.desc || ""), _src: o.id }); });
    if (nd.options.length) out.decisions.push(nd);
  });
  const mapAlt = alt => {
    if (!alt) return null;
    const d = out.decisions.find(x => x._src === alt.d), o = d && d.options.find(x => x._src === alt.o);
    return d && o ? { d: d.id, o: o.id } : null;
  };
  out.decisions.forEach(d => { const p = mapAlt(d._parent); if (p && p.d !== d.id) d.parent = p; });
  out.decisions.forEach(d => { let cur = d.parent, n = 0; while (cur && n++ < 30) { if (cur.d === d.id) { delete d.parent; break; } const x = out.decisions.find(y => y.id === cur.d); cur = x && x.parent; } });
  const mMap = {};
  f.messages.forEach(m => {
    if (!m) return;
    if (ITEM_KINDS.includes(m.kind)) {
      const defaults = { divider: "New journey", end: "End", goto: "Go back" };
      const nm = { ...m, id: uniq(m.id, "n"), kind: m.kind, title: String(m.title || defaults[m.kind]), section: String(m.section || "") };
      delete nm.from; delete nm.to; delete nm.pair;
      if (m.kind === "divider") { delete nm.alt; delete nm.at; nm.section = ""; }
      else { if (!(m.at in pMap)) return; nm.at = pMap[m.at]; const a = mapAlt(m.alt); if (a) nm.alt = a; else delete nm.alt; }
      mMap[m.id] = nm.id; out.messages.push(nm); return;
    }
    if (!(m.from in pMap) || !(m.to in pMap) || pMap[m.from] === pMap[m.to]) return;
    const nm = { ...m, id: uniq(m.id, "n"), from: pMap[m.from], to: pMap[m.to], title: String(m.title || "Untitled"),
      kind: MSG_KINDS.includes(m.kind) ? m.kind : "request", section: String(m.section || "") };
    delete nm.at; delete nm.target;
    mMap[m.id] = nm.id;
    const a = mapAlt(m.alt); if (a) nm.alt = a; else delete nm.alt;
    out.messages.push(nm);
  });
  const src = new Map(f.messages.filter(Boolean).map(m => [mMap[m.id], m]));
  out.messages.forEach(m => {
    const o = src.get(m.id) || {};
    if (m.kind === "response" && o.pair != null && mMap[o.pair]) m.pair = mMap[o.pair]; else delete m.pair;
    if (m.kind === "goto") { if (o.target != null && mMap[o.target]) m.target = mMap[o.target]; else delete m.target; }
    for (const k of ["actTo", "callerTo"]) { if (o[k] != null && mMap[o[k]] && (m.kind === "request" || (m.kind === "async" && k === "actTo"))) m[k] = mMap[o[k]]; else delete m[k]; }
  });
  out.decisions.forEach(d => { delete d._src; delete d._parent; d.options.forEach(o => delete o._src); });
  const facts = normalizeFacts(f.facts, pMap);
  if (facts) out.facts = facts;
  const choices = normalizeChoices(f.choices);
  if (choices) out.choices = choices;
  return out;
}

/* Facts (skill/format.md, "Facts"): five optional lists. A missing list means "not looked at", an empty one "found none".
   Participant references are remapped like steps; a fact pointing at no participant keeps its text and loses the link. */
export const FACT_LISTS = {
  data: { ref: "where", fields: ["what", "where", "personal", "personalWhat", "who", "kept", "source"] },
  costs: { ref: "service", fields: ["service", "what", "when", "limits", "source"] },
  secrets: { ref: "for", fields: ["name", "for", "what", "where", "source"] },
  failures: { ref: "service", fields: ["service", "then", "source"] },
  access: { ref: null, fields: ["what", "signin", "note", "source"] }
};
function normalizeFacts(facts, pMap) {
  if (!facts || typeof facts !== "object" || Array.isArray(facts)) return null;
  const out = {};
  for (const [k, spec] of Object.entries(FACT_LISTS)) {
    if (!Array.isArray(facts[k])) continue;
    out[k] = facts[k].filter(x => x && typeof x === "object").slice(0, 200).map(x => {
      const o = {};
      for (const f of spec.fields) if (x[f] != null) o[f] = String(x[f]).slice(0, 2000);
      if (spec.ref && o[spec.ref] != null) { if (o[spec.ref] in pMap) o[spec.ref] = pMap[o[spec.ref]]; else { o[spec.ref + "Text"] = o[spec.ref]; delete o[spec.ref]; } }
      if (k === "data" && !["yes", "no", "maybe"].includes(o.personal)) delete o.personal;
      if (k === "access" && !["none", "required", "secret", "local"].includes(o.signin)) o.signin = "unknown";
      return o;
    });
  }
  return Object.keys(out).length ? out : null;
}

/** One diagram or a bundle, as text. Returns { flows, bad, bundle } or { error }. */
export function parseImport(text) {
  let doc;
  try { doc = JSON.parse(text); } catch (e) { return { error: `That file isn't valid JSON (${e.message}).` }; }
  const bundle = doc && doc.sequence_demo === "bundle";
  const list = bundle ? (Array.isArray(doc.demos) ? doc.demos : []) : [doc];
  if (!list.length) return { error: "That bundle has no maps in it." };
  if (list.length > IMPORT_MAX_DEMOS) return { error: `That bundle has ${list.length} maps; import at most ${IMPORT_MAX_DEMOS} at a time.` };
  const flows = [], bad = [];
  list.forEach((d, i) => { try { flows.push(normalizeFlow(d)); } catch (e) { bad.push(`${bundle ? `map ${i + 1}` : "it"}: ${e.message}`); } });
  if (!flows.length) return { error: `Nothing to import: ${bad.join("; ")}` };
  return { flows, bad, bundle };
}

/* ---------- reading a normalized map ---------- */

/** A branch is {d, o}; a decision can sit inside another decision's option, so a branch has a path from the outside in. */
export function pathOf(flow, alt) {
  const out = []; let cur = alt, guard = 0;
  while (cur && guard++ < 24) {
    const d = flow.decisions.find(x => x.id === cur.d);
    if (!d || !d.options.some(o => o.id === cur.o)) break;
    out.unshift({ d: cur.d, o: cur.o }); cur = d.parent;
  }
  return out;
}

/** The journeys (flows) in a map: each divider and the steps under it. Steps before the first divider form an untitled journey. */
export function journeysOf(flow) {
  const out = []; let cur = null;
  flow.messages.forEach(m => {
    if (m.kind === "divider") { cur = { id: m.id, title: m.title, note: m.note || "", items: [] }; out.push(cur); return; }
    if (!cur) { cur = { id: "__start", title: flow.title, note: "", items: [] }; out.push(cur); }
    cur.items.push(m);
  });
  return out.filter(j => j.items.some(isMsg));
}

/** A map holding only one journey's steps, with the decisions those steps use. Ready for renderSequence(). */
export function journeyFlow(flow, journeyId) {
  const j = journeysOf(flow).find(x => x.id === journeyId);
  if (!j) return null;
  const used = new Set();
  j.items.forEach(m => pathOf(flow, m.alt).forEach(p => used.add(p.d)));
  return { ...flow, title: j.title, summary: j.note, decisions: flow.decisions.filter(d => used.has(d.id)), messages: j.items.slice() };
}

/** Pick, for each decision, the option that shows as many of the wanted message ids as possible (so a highlight isn't hidden in another branch). */
export function choiceShowing(flow, ids) {
  const choice = {};
  for (const id of ids) {
    const m = flow.messages.find(x => x.id === id);
    if (!m) continue;
    for (const p of pathOf(flow, m.alt)) if (!(p.d in choice)) choice[p.d] = p.o;
  }
  return choice;
}

/** GitHub/GitLab/Bitbucket links for a step's source ("a.ts:10, b.ts:20-30"). */
export function sourceLinks(flow, src) {
  return String(src || "").split(",").map(s => s.trim()).filter(Boolean).map(part => {
    const m = /^(.+?):(\d+)(?:-(\d+))?$/.exec(part);
    if (!m || !flow.repo) return { text: part, href: null };
    const [, path, a, b] = m, ref = flow.ref || "HEAD", repo = flow.repo;
    let href;
    if (repo.includes("github.com")) href = `${repo}/blob/${ref}/${path}#L${a}${b ? `-L${b}` : ""}`;
    else if (repo.includes("gitlab.com")) href = `${repo}/-/blob/${ref}/${path}#L${a}${b ? `-${b}` : ""}`;
    else href = `${repo}/src/${ref}/${path}#lines-${a}${b ? `:${b}` : ""}`;
    return { text: part, href };
  });
}

/* Choices (skill/format.md, "Choices"): design decisions, with a reason only where the repo states one.
   A reason whose origin isn't one of code, docs or commit keeps its text but loses the claim of where it came from. */
function normalizeChoices(list) {
  if (!Array.isArray(list)) return null;
  const out = list.filter(x => x && typeof x === "object" && x.topic && x.decided).slice(0, 100).map(x => {
    const o = {};
    for (const f of ["topic", "decided", "why", "whyFrom", "whySource", "instead", "source"]) if (x[f] != null && x[f] !== "") o[f] = String(x[f]).slice(0, 2000);
    if (!["code", "docs", "commit"].includes(o.whyFrom)) delete o.whyFrom;
    if (!o.why) { delete o.whyFrom; delete o.whySource; }
    return o;
  });
  return out;
}

/** A link for a reason's source: a line of code (like sourceLinks) or a commit. */
export function whyLinks(flow, src) {
  const s = String(src || "").trim();
  const m = /^commit:([0-9a-f]{7,40})$/i.exec(s);
  if (m) return [{ text: `commit ${m[1].slice(0, 7)}`, href: flow.repo && /github\.com|gitlab\.com/.test(flow.repo) ? `${flow.repo}/commit/${m[1]}` : null }];
  return sourceLinks(flow, s);
}
