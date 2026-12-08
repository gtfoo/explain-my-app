// View 1, the big picture: the app's own parts in the middle, people on the left, outside services on
// the right, and one line for each pair of things that talk, labelled with what travels on it.
// Everything is derived from participants and messages; the skill needs nothing new for this view.
import { esc, colorVar, textW } from "./util.js";
import { isMsg, journeysOf } from "./model.js";

const PERSON_WORDS = /\b(you|user|users|person|people|customer|visitor|driver|candidate|operator|admin|teammate|member|presales|buyer|shopper|student|patient)\b/i;
const JARGON = /\b(csrf|jwt|token|webhook|oauth|cors|sql|api|json|http|cache[d]?|session|cookie|nonce|hash|ttl|\d{3})\b/i;
const STORE_WORDS = /\b(sqlite|postgres(ql)?|mysql|mongo(db)?|redis|database|db|disk|storage|bucket|s3|cache|kv|files?)\b/i;

/** Which side of the picture a participant belongs on, and what kind of thing it is. */
export function classify(flow) {
  const touchesUi = new Set();
  flow.messages.forEach(m => { if (isMsg(m) && m.ui) { touchesUi.add(m.from); touchesUi.add(m.to); } });
  const grouped = flow.participants.some(p => p.group);
  const out = {};
  for (const p of flow.participants) {
    const text = `${p.name} ${p.sub}`;
    const inApp = grouped ? !!p.group : ["blue", "teal", "amber", "green"].includes(p.color);
    if (inApp) out[p.id] = { side: "app", kind: p.color === "amber" || STORE_WORDS.test(text) ? "store" : "part" };
    else if (PERSON_WORDS.test(text) || (touchesUi.has(p.id) && p.color === "slate")) out[p.id] = { side: "people", kind: "person" };
    else out[p.id] = { side: "outside", kind: "service" };
  }
  return out;
}

export const lineKey = (a, b) => (a < b ? `${a}~${b}` : `${b}~${a}`);

/**
 * The lines: one per pair of participants that exchange anything.
 * Each has the messages on it (in map order), the journeys that use it, and a short plain label.
 */
export function linesOf(flow) {
  const journeys = journeysOf(flow), jOf = new Map();
  journeys.forEach(j => j.items.forEach(m => jOf.set(m.id, j)));
  const lines = new Map();
  for (const m of flow.messages) {
    if (!isMsg(m)) continue;
    const key = lineKey(m.from, m.to);
    if (!lines.has(key)) { const [a, b] = key.split("~"); lines.set(key, { key, a, b, msgs: [], journeys: [], says: [] }); }
    const L = lines.get(key);
    L.msgs.push(m);
    const j = jOf.get(m.id);
    if (j && !L.journeys.some(x => x.id === j.id)) L.journeys.push({ id: j.id, title: j.title });
    // what the line is *for*: the asks and the one-way sends, not the answers
    if (m.kind !== "response" && !L.says.includes(m.title)) L.says.push(m.title);
  }
  for (const L of lines.values()) {
    if (!L.says.length) L.says = [...new Set(L.msgs.map(m => m.title))];
    // lead with a plain phrase when there is one: "Send the email" before "Get a CSRF token"
    L.label = L.says.find(t => !JARGON.test(t)) || L.says[0];
    L.more = L.says.length - 1;
    // who starts the conversation on this line: the side that sends the first ask
    const first = L.msgs.find(m => m.kind !== "response") || L.msgs[0];
    L.starter = first.from;
  }
  return [...lines.values()];
}

/** Positions for every node, and the paths and label spots for every line. Pure numbers; renderBigPicture draws them. */
export function layoutBigPicture(flow) {
  const cls = classify(flow), lines = linesOf(flow);
  const talks = new Set(lines.flatMap(l => [l.a, l.b]));
  const by = side => flow.participants.filter(p => cls[p.id].side === side && talks.has(p.id));
  const people = by("people"), outside = by("outside");
  const app = by("app").sort((x, y) => (cls[x.id].kind === "store") - (cls[y.id].kind === "store")); // stores at the bottom
  const NW = 180, NH = 58, GAP = 46, TOP = 70;
  const COLX = { people: 120, app: 560, outside: 1000 };
  const W = 1120;
  const rowsH = list => list.length * NH + Math.max(0, list.length - 1) * GAP;
  const appGap = GAP + 40; // more room inside the app, where vertical lines carry labels
  const appH = app.length * NH + Math.max(0, app.length - 1) * appGap;
  const inner = Math.max(rowsH(people), rowsH(outside), appH + 40, 240);
  const H = TOP + inner + 70;
  const nodes = {};
  const place = (list, x, gap) => {
    const h = list.length * NH + Math.max(0, list.length - 1) * gap, y0 = TOP + (inner - h) / 2;
    list.forEach((p, i) => { nodes[p.id] = { id: p.id, p, x, y: y0 + i * (NH + gap) + NH / 2, w: NW, h: NH, ...cls[p.id] }; });
  };
  place(people, COLX.people, GAP); place(app, COLX.app, appGap); place(outside, COLX.outside, GAP);
  const appBox = app.length ? { x: COLX.app - NW / 2 - 50, y: TOP + (inner - appH) / 2 - 44, w: NW + 100, h: appH + 70 } : null;

  // order the lines leaving each node by where they go, so they fan out instead of crossing at the node
  const out = [];
  for (const L of lines) {
    const A = nodes[L.a], B = nodes[L.b];
    if (!A || !B) continue;
    // a line between two app parts that aren't neighbours goes round the side with fewer other lines on it
    let bulge = -1;
    if (A.side === "app" && B.side === "app") {
      const lo = Math.min(A.y, B.y), hi = Math.max(A.y, B.y);
      const between = new Set(Object.values(nodes).filter(n => n.side === "app" && n.y >= lo && n.y <= hi).map(n => n.id));
      const count = side => lines.filter(o => (between.has(o.a) && nodes[o.b] && nodes[o.b].side === side) || (between.has(o.b) && nodes[o.a] && nodes[o.a].side === side)).length;
      bulge = count("people") < count("outside") ? -1 : 1;
    }
    out.push({ ...L, ...route(A, B, appBox, bulge) });
  }
  spreadLabels(out);
  const groupLabel = (flow.groups[0] && flow.groups[0].label) || flow.title.replace(/:.*$/, "");
  return { W, H, nodes, lines: out, appBox, groupLabel, columns: { people: people.length, app: app.length, outside: outside.length }, COLX };
}

function bez(p0, c0, c1, p1, t) {
  const u = 1 - t;
  return { x: u * u * u * p0.x + 3 * u * u * t * c0.x + 3 * u * t * t * c1.x + t * t * t * p1.x, y: u * u * u * p0.y + 3 * u * u * t * c0.y + 3 * u * t * t * c1.y + t * t * t * p1.y };
}

/** A curve between two nodes that stays out of the boxes in between, and where its label sits. */
function route(A, B, box, bulge = -1) {
  const sideX = (n, towardRight) => n.x + (towardRight ? n.w / 2 : -n.w / 2);
  let p0, c0, c1, p1, t = 0.5;
  if (A.side === B.side && A.side === "app") {
    // inside the app: straight down to the neighbour, or around the side to one further away
    const [U, D] = A.y < B.y ? [A, B] : [B, A];
    const gap = D.y - U.y;
    p0 = { x: U.x, y: U.y + U.h / 2 }; p1 = { x: D.x, y: D.y - D.h / 2 };
    if (gap <= U.h + 100) { c0 = { x: p0.x, y: p0.y + 20 }; c1 = { x: p1.x, y: p1.y - 20 }; }
    else { p0 = { x: U.x + bulge * U.w / 2, y: U.y }; p1 = { x: D.x + bulge * D.w / 2, y: D.y }; c0 = { x: p0.x + bulge * 60, y: p0.y }; c1 = { x: p1.x + bulge * 60, y: p1.y }; }
  } else if (A.side === B.side) {
    // two people, or two outside services: bow outwards
    const right = A.side === "outside", dx = right ? 70 : -70;
    p0 = { x: sideX(A, right), y: A.y }; p1 = { x: sideX(B, right), y: B.y };
    c0 = { x: p0.x + dx, y: p0.y }; c1 = { x: p1.x + dx, y: p1.y };
  } else if ((A.side === "people" && B.side === "outside") || (A.side === "outside" && B.side === "people")) {
    // a person and an outside service talk directly: go under the app
    const [Lf, R] = A.side === "people" ? [A, B] : [B, A];
    const low = box ? box.y + box.h + 30 : Math.max(Lf.y, R.y) + 60;
    p0 = { x: Lf.x, y: Lf.y + Lf.h / 2 }; p1 = { x: R.x, y: R.y + R.h / 2 };
    c0 = { x: p0.x, y: low + 40 }; c1 = { x: p1.x, y: low + 40 };
  } else {
    // left or right column to the app in the middle
    const [Lf, R] = A.x < B.x ? [A, B] : [B, A];
    p0 = { x: sideX(Lf, true), y: Lf.y }; p1 = { x: sideX(R, false), y: R.y };
    const dx = (p1.x - p0.x) * 0.45;
    c0 = { x: p0.x + dx, y: p0.y }; c1 = { x: p1.x - dx, y: p1.y };
    t = R.side === "outside" ? 0.62 : 0.4; // label nearer the outer end, where the lines have spread apart
  }
  const mid = bez(p0, c0, c1, p1, t);
  return { d: `M${p0.x} ${p0.y} C${c0.x} ${c0.y} ${c1.x} ${c1.y} ${p1.x} ${p1.y}`, lx: mid.x, ly: mid.y };
}

/** Labels that would sit on top of each other are nudged apart vertically. */
function spreadLabels(lines) {
  const sorted = lines.slice().sort((a, b) => a.ly - b.ly);
  for (let i = 0; i < sorted.length; i++) for (let j = 0; j < i; j++) {
    const a = sorted[j], b = sorted[i];
    const w = (labelText(a).length + labelText(b).length) * 3.6 + 24;
    if (Math.abs(a.lx - b.lx) < w && Math.abs(a.ly - b.ly) < 24) b.ly = a.ly + 24;
  }
}

const LABEL_MAX = 30;
export function labelText(L) {
  const t = L.label.length > LABEL_MAX ? L.label.slice(0, LABEL_MAX - 1) + "…" : L.label;
  return t + (L.more ? `  +${L.more}` : "");
}

/** The SVG for view 1. opts.sel: a line key or participant id that is selected; everything unrelated fades. */
export function renderBigPicture(flow, opts = {}) {
  const Lay = layoutBigPicture(flow), sel = opts.sel || null;
  const selLine = sel && Lay.lines.find(l => l.key === sel);
  const selNode = sel && Lay.nodes[sel];
  const lineOn = L => !sel || (selLine ? L.key === sel : selNode ? L.a === sel || L.b === sel : true);
  const nodeOn = id => !sel || (selLine ? id === selLine.a || id === selLine.b : selNode ? id === sel || Lay.lines.some(L => lineOn(L) && (L.a === id || L.b === id)) : true);
  let s = "";
  // column headings
  const head = (x, t) => `<text class="bp-col" x="${x}" y="30" text-anchor="middle">${esc(t)}</text>`;
  if (Lay.columns.people) s += head(Lay.COLX.people, "People");
  if (Lay.columns.outside) s += head(Lay.COLX.outside, "Outside services");
  if (Lay.appBox) {
    const b = Lay.appBox;
    s += `<rect class="bp-app" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="18"/>`;
    s += `<text class="bp-app-t" x="${b.x + b.w / 2}" y="${b.y + 24}" text-anchor="middle">${esc(Lay.groupLabel)}: your app</text>`;
  }
  // lines under nodes
  for (const L of Lay.lines) {
    const on = lineOn(L), isSel = selLine && L.key === sel;
    const color = colorVar((Lay.nodes[L.starter] || Lay.nodes[L.a]).p.color);
    s += `<g class="bp-line${isSel ? " is-sel" : ""}${on ? "" : " is-dim"}" style="${color}" data-line="${esc(L.key)}" tabindex="0" role="button" aria-label="${esc(`${Lay.nodes[L.a].p.name} and ${Lay.nodes[L.b].p.name}: ${L.says.join("; ")}`)}">
      <path class="bp-hit" d="${L.d}"/><path class="bp-path" d="${L.d}"/></g>`;
  }
  // nodes
  for (const n of Object.values(Lay.nodes)) {
    const on = nodeOn(n.id), x0 = n.x - n.w / 2, y0 = n.y - n.h / 2;
    const sub = n.p.sub.length > 28 ? n.p.sub.slice(0, 27) + "…" : n.p.sub;
    s += `<g class="bp-node bp-${n.kind}${sel === n.id ? " is-sel" : ""}${on ? "" : " is-dim"}" style="${colorVar(n.p.color)}" data-p="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.p.name)}">
      ${n.kind === "store" ? `<path class="bp-box" d="M${x0} ${y0 + 8} a${n.w / 2} 8 0 0 1 ${n.w} 0 v${n.h - 16} a${n.w / 2} 8 0 0 1 ${-n.w} 0 z"/><path class="bp-rim" d="M${x0} ${y0 + 8} a${n.w / 2} 8 0 0 0 ${n.w} 0"/>`
        : n.kind === "person" ? `<rect class="bp-box" x="${x0}" y="${y0}" width="${n.w}" height="${n.h}" rx="${n.h / 2}"/>`
        : `<rect class="bp-box" x="${x0}" y="${y0}" width="${n.w}" height="${n.h}" rx="10"/>`}
      <text class="bp-name" x="${n.x}" y="${n.y - 2 + (sub ? 0 : 5)}" text-anchor="middle">${esc(n.p.name)}</text>
      ${sub ? `<text class="bp-sub" x="${n.x}" y="${n.y + 14}" text-anchor="middle">${esc(sub)}</text>` : ""}</g>`;
  }
  // labels last, so they sit over the lines
  for (const L of Lay.lines) {
    const on = lineOn(L), t = labelText(L), w = textW(t, 11.5) + 18;
    s += `<g class="bp-label${selLine && L.key === sel ? " is-sel" : ""}${on ? "" : " is-dim"}" data-line="${esc(L.key)}" style="${colorVar((Lay.nodes[L.starter] || Lay.nodes[L.a]).p.color)}">
      <rect x="${L.lx - w / 2}" y="${L.ly - 11}" width="${w}" height="22" rx="11"/><text x="${L.lx}" y="${L.ly + 4}" text-anchor="middle">${esc(t)}</text></g>`;
  }
  return { svg: `<svg class="bp" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Lay.W} ${Lay.H}" role="img" aria-label="${esc(flow.title)}: the big picture">${s}</svg>`, layout: Lay };
}
