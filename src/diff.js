// View 4, what changed: two maps of the same app compared, in plain language.
// Pure: compareMaps(before, after) returns lists of changes; the page words and draws them.
// Things are matched by what they are (a participant's id, a journey's title, a step's ends and title,
// a fact's subject), not by position, so a reordered map doesn't read as a rewritten one.
import { isMsg, journeysOf } from "./model.js";
import { linesOf } from "./bigpicture.js";

const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The app a map belongs to, so versions of one app can be found: its repo, else its title before the colon. */
export function projectKey(flow) {
  if (flow.repo) return flow.repo.toLowerCase().replace(/\/$/, "");
  return "title:" + norm(String(flow.title).split(":")[0]);
}

// what makes two facts "the same fact"; id() maps a participant id into the after map's terms
const FACT_KEY = {
  data: (x) => norm(x.what),
  costs: (x, id) => (x.service ? id(x.service) : norm(x.serviceText)) + "|" + norm(x.what),
  secrets: (x) => x.name,
  failures: (x, id) => x.service ? id(x.service) : norm(x.serviceText || x.then),
  access: (x) => norm(x.what)
};
const FACT_FIELDS = { data: ["personal", "who", "kept", "where"], costs: ["when", "limits"], secrets: ["for", "what"], failures: ["then"], access: ["signin", "note"] };

export function compareMaps(before, after) {
  const A = before, B = after;
  const pa = new Map(A.participants.map(p => [p.id, p])), pb = new Map(B.participants.map(p => [p.id, p]));
  // a participant may have been given a new id but kept its name
  const byName = new Map(A.participants.map(p => [norm(p.name), p]));
  const pair = new Map(); // after id -> before participant
  for (const p of B.participants) { const q = pa.get(p.id) || byName.get(norm(p.name)); if (q) pair.set(p.id, q); }
  const pairedBefore = new Set([...pair.values()].map(p => p.id));
  const parts = {
    added: B.participants.filter(p => !pair.has(p.id)),
    removed: A.participants.filter(p => !pairedBefore.has(p.id)),
    changed: B.participants.filter(p => pair.has(p.id)).map(p => ({ before: pair.get(p.id), after: p }))
      .filter(x => x.before.name !== x.after.name || x.before.sub !== x.after.sub)
  };
  const toAfter = id => { for (const [bid, q] of pair) if (q.id === id) return bid; return "~" + id; }; // before id in after's terms

  const la = linesOf(A), lb = linesOf(B);
  const keyA = l => [toAfter(l.a), toAfter(l.b)].sort().join("~");
  const aKeys = new Map(la.map(l => [keyA(l), l])), bKeys = new Map(lb.map(l => [l.key, l]));
  const lines = { added: lb.filter(l => !aKeys.has(l.key)), removed: la.filter(l => !bKeys.has(keyA(l))) };

  const stepKey = (m, mapId) => `${mapId(m.from)}>${mapId(m.to)}|${m.kind}|${norm(m.title)}`;
  const ja = journeysOf(A), jb = journeysOf(B);
  const jaByTitle = new Map(ja.map(j => [norm(j.title), j]));
  const journeys = { added: [], removed: [], changed: [] };
  const matchedA = new Set();
  for (const j of jb) {
    const o = jaByTitle.get(norm(j.title));
    if (!o) { journeys.added.push(j); continue; }
    matchedA.add(o.id);
    const sa = o.items.filter(isMsg), sb = j.items.filter(isMsg);
    const ka = new Map(sa.map(m => [stepKey(m, toAfter), m])), kb = new Map(sb.map(m => [stepKey(m, x => x), m]));
    const add = sb.filter(m => !ka.has(stepKey(m, x => x))), gone = sa.filter(m => !kb.has(stepKey(m, toAfter)));
    const noteChanged = norm(o.note) !== norm(j.note);
    if (add.length || gone.length || noteChanged) journeys.changed.push({ before: o, after: j, added: add, removed: gone, noteBefore: noteChanged ? o.note : null, steps: [sa.length, sb.length] });
  }
  journeys.removed = ja.filter(j => !matchedA.has(j.id));

  const facts = {};
  const FA = A.facts || {}, FB = B.facts || {};
  for (const k of Object.keys(FACT_KEY)) {
    if (!Array.isArray(FA[k]) && !Array.isArray(FB[k])) continue;
    if (!Array.isArray(FA[k]) || !Array.isArray(FB[k])) { facts[k] = { coverage: Array.isArray(FB[k]) ? "now" : "dropped" }; continue; }
    const ka = x => FACT_KEY[k](x, toAfter), kb = x => FACT_KEY[k](x, v => v);
    const ma = new Map(FA[k].map(x => [ka(x), x])), mb = new Map(FB[k].map(x => [kb(x), x]));
    facts[k] = {
      added: FB[k].filter(x => !ma.has(kb(x))),
      removed: FA[k].filter(x => !mb.has(ka(x))),
      changed: FB[k].filter(x => ma.has(kb(x))).map(x => {
        const o = ma.get(kb(x));
        const fields = FACT_FIELDS[k].filter(f => norm(o[f]) !== norm(x[f]) && !(f === "where" || f === "for") ).map(f => ({ field: f, before: o[f] || "", after: x[f] || "" }));
        return { before: o, after: x, fields };
      }).filter(x => x.fields.length)
    };
  }
  const count = parts.added.length + parts.removed.length + parts.changed.length + lines.added.length + lines.removed.length
    + journeys.added.length + journeys.removed.length + journeys.changed.length
    + Object.values(facts).reduce((n, f) => n + (f.coverage ? 1 : f.added.length + f.removed.length + f.changed.length), 0);
  return { parts, lines, journeys, facts, count, sameRepo: projectKey(A) === projectKey(B) };
}
