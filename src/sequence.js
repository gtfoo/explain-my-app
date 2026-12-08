// View-only sequence diagram, ported from Sequence Demo's renderCanvas() (src/app.html at 691dc7b).
// Dropped: editing, folding, live runs, comments, pan/zoom. Kept: groups, lifelines, activation bars,
// sections, nested alt frames with their branch switches, end and go-back items, step numbers.
// renderSequence(flow, opts) returns { svg, width, height, choice }; it reads the flow and never changes it.
import { esc, colorVar } from "./util.js";
import { isMsg, pathOf } from "./model.js";

const SQ = { G: 60, SX: 36, HEAD_H: 100, ROW: 58, SEC: 32, F_HEAD: 40, F_FOOT: 44, LANE: 200, BAR: 10, NEST: 5, DIV_H: 70, ITEM_H: 48, FI: 12 };

function sqSegPath(x, y, w, h, rl, rr) {
  return `M${x + rl} ${y} H${x + w - rr} ${rr ? `A${rr} ${rr} 0 0 1 ${x + w - rr} ${y + h}` : `V${y + h}`} H${x + rl} ${rl ? `A${rl} ${rl} 0 0 1 ${x + rl} ${y}` : `V${y}`} Z`;
}
function sqMarkPath(tone, sx, ty) {
  if (tone === "ok") return `M${sx + 14} ${ty + 12} l4 4 l7 -8`;
  if (tone === "bad") return `M${sx + 14} ${ty + 8} l8 8 M${sx + 22} ${ty + 8} l-8 8`;
  return `M${sx + 15} ${ty + 12} a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0`;
}

/**
 * opts.choice     {decisionId: optionId}; missing decisions show their first option
 * opts.highlight  Set of message ids drawn strong; everything else is faded when it is non-empty
 * opts.current    one message id to mark as "now" (story mode)
 * opts.hideIdle   leave out participants nothing visible involves (default true)
 */
export function renderSequence(flow, opts = {}) {
  const { G, SX, HEAD_H, ROW, SEC, F_HEAD, F_FOOT, LANE, BAR, NEST, DIV_H, ITEM_H, FI } = SQ;
  const choice = { ...(opts.choice || {}) };
  flow.decisions.forEach(d => { if (!d.options.some(o => o.id === choice[d.id])) choice[d.id] = d.options[0] && d.options[0].id; });
  const hl = opts.highlight instanceof Set ? opts.highlight : new Set(opts.highlight || []);
  const pById = Object.fromEntries(flow.participants.map(p => [p.id, p]));
  const pIndex = Object.fromEntries(flow.participants.map((p, i) => [p.id, i]));
  const decById = id => flow.decisions.find(d => d.id === id);
  const path = m => pathOf(flow, m.alt);
  const visible = m => m.kind === "divider" || path(m).every(p => choice[p.d] === p.o);
  const ok = m => m.kind === "divider" || (isMsg(m) ? pById[m.from] && pById[m.to] : !!pById[m.at]);

  // per-render layout data lives here, never on the flow's own objects
  const L = new Map(flow.messages.map(m => [m.id, {}]));
  const at = m => L.get(m.id);
  const VIS = flow.messages.filter(m => ok(m) && visible(m));
  let n = 0; VIS.forEach(m => { if (isMsg(m)) at(m).n = ++n; });

  // decisions whose shown branch has no visible steps still need a row, or their switch would vanish
  const empties = [];
  for (const d of flow.decisions) {
    const o = choice[d.id];
    if (d.parent && !pathOf(flow, d.parent).every(p => choice[p.d] === p.o)) continue;
    const own = flow.messages.filter(m => m.alt && pathOf(flow, m.alt).some(p => p.d === d.id));
    if (!own.length || own.some(m => VIS.includes(m))) continue;
    const idx = flow.messages.indexOf(own[0]), pos = VIS.findIndex(v => flow.messages.indexOf(v) > idx);
    empties.push({ pos: pos < 0 ? VIS.length : pos, idx, item: { id: "__empty_" + d.id, kind: "empty", alt: { d: d.id, o }, section: "" } });
  }
  empties.sort((a, b) => a.pos - b.pos || a.idx - b.idx);
  empties.forEach(e => L.set(e.item.id, {}));

  // columns: everyone, or only those something visible involves
  const active = new Set();
  VIS.forEach(m => { if (isMsg(m)) { active.add(m.from); active.add(m.to); } else if (m.at) active.add(m.at); });
  const hide = opts.hideIdle !== false && active.size > 0;
  const P = hide ? flow.participants.filter(p => active.has(p.id)) : flow.participants;
  const pCol = Object.fromEntries(P.map((p, i) => [p.id, i]));
  const cxOf = id => G + LANE * ((pCol[id] ?? pIndex[id]) + 0.5);
  const laneEnd = G + LANE * P.length;
  const W = laneEnd + 8;
  const FX = 52, FX2 = Math.max(laneEnd + 4, FX + 560);
  const fx0 = d => FX + d * FI, fx1 = d => FX2 - d * FI;

  // layout: walk the visible items, opening and closing (possibly nested) alt frames as the branch path changes
  let y = 6, lastSec = null, flowNo = 0;
  const secs = [], frames = [], stack = [];
  const closeTop = () => { const fr = stack.pop(); fr.elseY = y + 6; y += F_FOOT; fr.bottom = y - 6; frames.push(fr); lastSec = null; };
  const walk = VIS.slice();
  empties.slice().reverse().forEach(e => walk.splice(e.pos, 0, e.item));
  walk.forEach(m => {
    const pth = m.kind === "divider" ? [] : pathOf(flow, m.alt), a = at(m);
    let k = 0;
    while (k < stack.length && k < pth.length && stack[k].d === pth[k].d && stack[k].o === pth[k].o) k++;
    while (stack.length > k) closeTop();
    if (m.kind === "divider") { lastSec = null; a.flow = ++flowNo; a.top = y; a.h = DIV_H; a.y = y + DIV_H / 2; y += DIV_H; return; }
    for (let i = k; i < pth.length; i++) { stack.push({ d: pth[i].d, o: pth[i].o, top: y, depth: i }); y += F_HEAD; lastSec = null; }
    if (m.section !== lastSec) { lastSec = m.section; if (m.section) { secs.push({ label: m.section, y, depth: stack.length }); y += SEC; } }
    const h = isMsg(m) ? ROW : ITEM_H;
    a.top = y; a.h = h; a.y = isMsg(m) ? y + 31 : y + h / 2; y += h;
  });
  while (stack.length) closeTop();
  frames.sort((a, b) => a.depth - b.depth);
  const H = Math.max(y + 24, 160);

  // activation bars: a sync request keeps the callee busy until its response, and an idle caller waits too
  const pairOf = m => {
    if (!m) return null;
    if (m.kind === "request") { const i = VIS.indexOf(m); for (let j = i + 1; j < VIS.length; j++) { const r = VIS[j]; if (r.kind === "response" && r.pair === m.id) return r; } return null; }
    if (m.kind === "response") { const q = flow.messages.find(x => x.id === m.pair); return q && q.kind === "request" && VIS.includes(q) && VIS.indexOf(q) < VIS.indexOf(m) ? q : null; }
    return null;
  };
  const byId = Object.fromEntries(flow.messages.map(m => [m.id, m]));
  const untilY = (id, floor) => { const t = id && byId[id]; return t && VIS.includes(t) && at(t).y > floor ? at(t).y : floor; };
  const bars = [];
  VIS.forEach(m => {
    if (m.kind === "request") { const r = pairOf(m); if (r && at(r).y > at(m).y) bars.push({ p: m.to, y0: at(m).y, y1: untilY(m.actTo, at(r).y), req: m.id }); }
    else if (m.kind === "async" && m.actTo) { const y1 = untilY(m.actTo, at(m).y); if (y1 > at(m).y) bars.push({ p: m.to, y0: at(m).y, y1, req: m.id }); }
  });
  VIS.forEach(m => {
    if (m.kind !== "request") return;
    const r = pairOf(m); if (!r || at(r).y <= at(m).y) return;
    const busy = bars.some(b => b.p === m.from && b.y0 <= at(m).y + .1 && b.y1 >= at(r).y - .1);
    if (!busy) bars.push({ p: m.from, y0: at(m).y, y1: untilY(m.callerTo, at(r).y), req: m.id });
  });
  bars.forEach(b => { b.depth = bars.filter(o => o !== b && o.p === b.p && o.y0 <= b.y0 && o.y1 >= b.y1 && (o.y0 < b.y0 || o.y1 > b.y1)).length; });
  const edge = (pid, yy, towardRight) => {
    const on = bars.filter(b => b.p === pid && b.y0 <= yy + .1 && b.y1 >= yy - .1);
    if (!on.length) return cxOf(pid);
    return cxOf(pid) + Math.max(...on.map(b => b.depth)) * NEST + (towardRight ? BAR / 2 : -BAR / 2);
  };
  const dimmed = m => hl.size > 0 && !hl.has(m.id);
  const pc = id => colorVar((pById[id] || {}).color);

  // header: groups and participant boxes
  let h = `<rect class="sq-hbg" x="-2000" y="0" width="${W + 4000}" height="${HEAD_H}"/>`;
  flow.groups.forEach(g => {
    const idx = P.map((p, i) => p.group === g.id ? i : -1).filter(i => i >= 0);
    if (!idx.length) return;
    const gx0 = G + LANE * Math.min(...idx) + 8, gx1 = G + LANE * (Math.max(...idx) + 1) - 8;
    h += `<rect class="grp" x="${gx0}" y="6" width="${gx1 - gx0}" height="${HEAD_H - 14}" rx="12"/>`;
    h += `<text class="grp-t" x="${(gx0 + gx1) / 2}" y="21" text-anchor="middle">${esc(g.label)}</text>`;
  });
  P.forEach(p => {
    const x = cxOf(p.id), bw = LANE - 40, by = 30;
    const focus = opts.focus === p.id;
    h += `<line class="lifeline" style="${pc(p.id)}" x1="${x}" y1="${by + 52}" x2="${x}" y2="${HEAD_H}"/>`;
    h += `<g class="pbox${focus ? " is-focus" : ""}" style="${pc(p.id)}" data-p="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.name)}">
      <rect x="${x - bw / 2}" y="${by}" width="${bw}" height="52" rx="9"/>
      <text class="pn" x="${x}" y="${by + 22}" text-anchor="middle">${esc(p.name)}</text>
      <text class="ps" x="${x}" y="${by + 39}" text-anchor="middle">${esc(p.sub.length > 30 ? p.sub.slice(0, 29) + "…" : p.sub)}</text></g>`;
  });

  // body
  let b = "";
  P.forEach(p => { const x = cxOf(p.id); b += `<line class="lifeline" style="${pc(p.id)}" x1="${x}" y1="0" x2="${x}" y2="${H}"/>`; });
  if (opts.current && L.get(opts.current) && at(byId[opts.current]).top != null) { const a = at(byId[opts.current]); b += `<rect class="band is-sel" x="0" y="${a.top + 2}" width="${W}" height="${a.h - 4}" rx="6"/>`; }
  secs.forEach(s => {
    const ly = s.y + SEC / 2 + 4, d = s.depth;
    const x0 = d ? fx0(d - 1) + 1 : 0, x1 = d ? fx1(d - 1) - 1 : W, lx = d ? fx0(d - 1) + 10 : SX - 10;
    b += `<line class="sec-line" x1="${x0}" y1="${ly - 4}" x2="${x1}" y2="${ly - 4}"/>`;
    b += `<rect class="sec-bg" x="${lx - 4}" y="${ly - 14}" width="${s.label.length * 7.6 + 14}" height="20"/>`;
    b += `<text class="sec-label" x="${lx}" y="${ly}">${esc(s.label)}</text>`;
  });
  bars.sort((a, c) => a.depth - c.depth).forEach(bar => {
    const on = hl.has(bar.req), dim = hl.size > 0 && !on;
    const bx = cxOf(bar.p) - BAR / 2 + bar.depth * NEST;
    b += `<rect class="act${on ? " is-on" : ""}${dim ? " is-dim" : ""}" style="${pc(bar.p)}" x="${bx}" y="${bar.y0}" width="${BAR}" height="${bar.y1 - bar.y0}" rx="2"/>`;
  });
  frames.forEach(fr => {
    const dec = decById(fr.d); if (!dec) return;
    const opt = dec.options.find(o => o.id === fr.o) || {};
    const X0 = fx0(fr.depth), X1 = fx1(fr.depth);
    b += `<rect class="frame" x="${X0}" y="${fr.top}" width="${X1 - X0}" height="${fr.bottom - fr.top}" rx="3"/>`;
    b += `<path class="frame-tab" d="M${X0} ${fr.top} h46 v13 l-8 8 h-38 z"/><text class="frame-kw" x="${X0 + 10}" y="${fr.top + 15}">if</text>`;
    const tx = X0 + 60, ty = fr.top + 7, segH = 24;
    b += `<path class="dec-diamond" d="M${tx + 8} ${ty + 4} l8 8 l-8 8 l-8 -8 z"/>`;
    b += `<text class="dec-q" x="${tx + 24}" y="${ty + 16}">${esc(dec.question)}</text>`;
    let sx = tx + 24 + Math.max(60, dec.question.length * 7) + 14;
    dec.options.forEach((o, i) => {
      const w = Math.max(92, o.label.length * 7.2 + 44), on = o.id === fr.o, last = i === dec.options.length - 1;
      b += `<g class="dec-opt dec-${o.tone || "neutral"}${on ? " on" : ""}" data-act="choose" data-d="${esc(dec.id)}" data-v="${esc(o.id)}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${esc(dec.question)} ${esc(o.label)}">
        <path class="dec-bg" d="${sqSegPath(sx, ty, w, segH, i === 0 ? 12 : 0, last ? 12 : 0)}"/>
        <path class="dec-mark" d="${sqMarkPath(o.tone, sx, ty)}"/>
        <text class="dec-t" x="${sx + 32}" y="${ty + 16}">${esc(o.label)}</text></g>`;
      sx += w;
    });
    if (opt.guard && opt.guard !== opt.label) b += `<text class="guard" x="${sx + 16}" y="${ty + 16}">[${esc(opt.guard)}]</text>`;
    const others = dec.options.filter(o => o.id !== fr.o);
    b += `<line class="else-line" x1="${X0}" y1="${fr.elseY}" x2="${X1}" y2="${fr.elseY}"/>`;
    if (others.length) {
      b += `<text class="else-txt" x="${X0 + 12}" y="${fr.elseY + 22}">Otherwise: ${esc(others.map(o => o.label).join(" / "))} (not shown)</text>`;
      let bx = X1 - 10;
      others.slice().reverse().forEach(o => {
        const w = o.label.length * 6.6 + 56; bx -= w;
        b += `<g class="switch" data-act="choose" data-d="${esc(dec.id)}" data-v="${esc(o.id)}" role="button" tabindex="0" aria-label="Show what happens if ${esc(o.label)}">
          <rect class="sw-bg" x="${bx}" y="${fr.elseY + 7}" width="${w}" height="22" rx="11"/>
          <text class="sw-t" x="${bx + w / 2}" y="${fr.elseY + 22}" text-anchor="middle">Show ${esc(o.label.toLowerCase())}</text></g>`;
        bx -= 8;
      });
    }
  });
  empties.forEach(e => { b += `<text class="else-txt" x="${fx0(pathOf(flow, e.item.alt).length - 1) + 16}" y="${at(e.item).y + 4}">Nothing happens in this case: the journey carries on below.</text>`; });

  let gotoNo = 0;
  VIS.forEach(m => {
    const a = at(m);
    if (m.kind === "divider") {
      b += `<g class="item divider"><rect class="div-band" x="0" y="${a.top + 8}" width="${W}" height="${DIV_H - 14}" rx="8"/>
        <text class="div-k" x="16" y="${a.top + 27}">Journey ${a.flow}</text><text class="div-t" x="16" y="${a.top + 48}">${esc(m.title)}</text></g>`;
      return;
    }
    let cls = (isMsg(m) ? "msg" : "msg item " + m.kind) + (hl.has(m.id) ? " is-hl" : "") + (dimmed(m) ? " is-dim" : "") + (opts.current === m.id ? " is-sel" : "");
    if (m.kind === "end") {
      const X = cxOf(m.at), lastLane = pCol[m.at] === P.length - 1;
      b += `<g class="${cls}" style="${pc(m.at)}" data-msg="${esc(m.id)}"><circle class="end-o" cx="${X}" cy="${a.y}" r="10"/><circle class="end-i" cx="${X}" cy="${a.y}" r="5.5"/>
        <text class="end-t" x="${lastLane ? X - 18 : X + 18}" y="${a.y + 5}" text-anchor="${lastLane ? "end" : "start"}"><tspan class="end-k">END </tspan>${esc(m.title)}</text></g>`;
      return;
    }
    if (m.kind === "goto") {
      const X = cxOf(m.at), t = byId[m.target], shown = t && at(t) && at(t).y != null && at(t).y < a.y;
      const rail = 6 + (gotoNo++ % 3) * 5, yy = a.y;
      const label = !t ? "goes back" : shown ? `back to step ${at(t).n}` : "back to a step in another case";
      const p = shown ? `M${X - 8} ${yy} H${rail} V${at(t).y} H${SX - 15}` : `M${X - 8} ${yy} H${rail} V${yy - 22}`;
      b += `<g class="${cls}" style="${pc(m.at)}" data-msg="${esc(m.id)}"><path class="goto-p" d="${p}"/>${shown ? `<path class="goto-h" d="M${SX - 13} ${at(t).y} l-9 -5 v10 z"/>` : ""}
        <circle class="goto-o" cx="${X}" cy="${yy}" r="6"/><text class="goto-t" x="${(rail + X) / 2}" y="${yy - 8}" text-anchor="middle">↺ ${esc(m.title)}</text>
        <text class="goto-s" x="${(rail + X) / 2}" y="${yy + 16}" text-anchor="middle">${esc(label)}</text></g>`;
      return;
    }
    const toRight = (pCol[m.to] ?? 0) > (pCol[m.from] ?? 0), yy = a.y;
    const x1 = edge(m.from, yy, toRight), tip = edge(m.to, yy, !toRight), dir = toRight ? 1 : -1;
    const filled = m.kind === "request", hx = tip - dir * 10, lineEnd = filled ? hx + dir : tip - dir;
    const mx = (cxOf(m.from) + cxOf(m.to)) / 2;
    const head = filled ? `<path class="a-head fill" d="M${tip} ${yy} L${hx} ${yy - 5} L${hx} ${yy + 5} Z"/>` : `<path class="a-head open" d="M${hx} ${yy - 5.5} L${tip} ${yy} L${hx} ${yy + 5.5}"/>`;
    const tag = m.webhook && m.kind === "request" ? `<tspan class="tag">PUSHED IN </tspan>` : m.ui ? `<tspan class="tag-ui">ON SCREEN </tspan>` : m.kind === "async" ? `<tspan class="tag-async">NO WAIT </tspan>` : "";
    const ep = m.ep || (m.kind === "response" ? [m.status, m.path].filter(Boolean).join(" · ") : [m.method, m.path].filter(Boolean).join(" "));
    b += `<g class="${cls}" style="${pc(m.from)}" data-msg="${esc(m.id)}" tabindex="0" role="button" aria-label="Step ${a.n}: ${esc(m.title)}">
      <rect class="hit" x="0" y="${a.top}" width="${W}" height="${ROW}"/>
      <circle class="stepc" cx="${SX}" cy="${yy}" r="11"/><text class="stepn" x="${SX}" y="${yy + 3.5}" text-anchor="middle">${a.n}</text>
      <line class="a-line${m.kind === "response" ? " dash" : ""}" x1="${x1}" y1="${yy}" x2="${lineEnd}" y2="${yy}"/>${head}
      <text class="t-title" x="${mx}" y="${yy - 9}" text-anchor="middle">${esc(m.title)}</text>
      <text class="t-ep" x="${mx}" y="${yy + 17}" text-anchor="middle">${tag}${esc(ep.length > 46 ? ep.slice(0, 45) + "…" : ep)}</text></g>`;
  });

  const svg = `<svg class="sq" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + HEAD_H}" width="${W}" height="${H + HEAD_H}" role="img" aria-label="${esc(flow.title)}: sequence diagram">
<g class="sq-body" transform="translate(0 ${HEAD_H})">${b}</g><g class="sq-head">${h}</g></svg>`;
  return { svg, width: W, height: H + HEAD_H, choice, headH: HEAD_H };
}
