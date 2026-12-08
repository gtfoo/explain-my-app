// The Decisions tab: where the app decides at run time (the map's own branch points), and why it is
// built the way it is (the map's `choices`). A reason is shown only when the map says where it is
// written; otherwise the page says none was recorded, which is a question for the owner, not a gap to fill.
import { esc } from "./util.js";
import { isMsg, journeysOf, pathOf, sourceLinks, whyLinks } from "./model.js";
import { jargonHTML } from "./glossary.js";

/** Every branch point, with the journey it is in and how many steps each way takes. */
export function branchPoints(flow) {
  const out = [];
  for (const j of journeysOf(flow)) {
    const steps = j.items.filter(isMsg);
    const used = new Map();
    for (const m of j.items) for (const p of pathOf(flow, m.alt)) {
      if (!used.has(p.d)) used.set(p.d, new Map());
      if (isMsg(m)) used.get(p.d).set(p.o, (used.get(p.d).get(p.o) || 0) + 1);
    }
    for (const [did, counts] of used) {
      const d = flow.decisions.find(x => x.id === did);
      if (!d) continue;
      const first = steps.find(m => pathOf(flow, m.alt).some(p => p.d === did));
      out.push({ journey: j, decision: d, at: first, options: d.options.map(o => ({ ...o, steps: counts.get(o.id) || 0 })) });
    }
  }
  return out;
}

const FROM = { code: "a comment in the code", docs: "the project's docs", commit: "a commit message" };

export function decisionsStageHTML(flow) {
  const links = (list) => list.map(l => l.href ? `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.text)}</a>` : esc(l.text)).join(", ");
  const bps = branchPoints(flow);
  const branches = bps.length ? `<ul class="dc-list">${bps.map(b => `<li class="dc-item">
      <div class="dc-q"><span class="dc-diamond" aria-hidden="true"></span><b>${jargonHTML(b.decision.question)}</b> <span class="dc-where">in “${esc(b.journey.title)}”${b.at && b.at.section ? `, ${esc(b.at.section)}` : ""}</span></div>
      <ul class="dc-opts">${b.options.map(o => `<li class="dc-opt dc-${esc(o.tone)}"><span class="dc-label">${esc(o.label)}</span>${o.guard && o.guard !== o.label ? ` <span class="dc-guard">when ${esc(o.guard)}</span>` : ""}
        ${o.desc ? `<span class="dc-desc">${jargonHTML(o.desc)}</span>` : ""}
        <button class="linkish" type="button" data-journey="${esc(b.journey.id)}" data-branch="${esc(b.decision.id)}:${esc(o.id)}">${o.steps ? `Follow this way (${o.steps} step${o.steps === 1 ? "" : "s"})` : "Follow this way (the journey carries on)"}</button></li>`).join("")}</ul></li>`).join("")}</ul>`
    : `<p class="fs-none">The journeys in this map go one way only: no branch points.</p>`;
  const C = flow.choices;
  const choices = !Array.isArray(C) ? `<p class="fs-missing">This map doesn't record design decisions yet. Ask your agent to map the app again with the current skill to fill them in.</p>`
    : !C.length ? `<p class="fs-none">None recorded.</p>`
    : `<ul class="dc-list">${C.map(x => `<li class="dc-item">
        <div class="dc-topic">${esc(x.topic)}</div>
        <p class="dc-decided">${jargonHTML(x.decided)}</p>
        ${x.why ? `<p class="dc-why"><span class="fs-k">Why:</span> ${jargonHTML(x.why)}</p>
          <p class="src dc-from">Reason from ${x.whyFrom ? esc(FROM[x.whyFrom]) : "an unstated place"}${x.whySource ? `: ${links(whyLinks(flow, x.whySource))}` : ""}</p>`
          : `<p class="dc-nowhy">No reason recorded in the code, docs or commits. Worth asking whoever built it.</p>`}
        ${x.instead ? `<p class="dc-instead"><span class="fs-k">Instead of:</span> ${jargonHTML(x.instead)}</p>` : ""}
        ${x.source ? `<p class="src">Where it shows in the code: ${links(sourceLinks(flow, x.source))}</p>` : ""}</li>`).join("")}</ul>`;
  return `<div class="fs-wrap">
    <section class="fs-sheet"><h2>Where the app decides</h2><p class="fs-intro">Points in a journey where what happens next depends on something: a result, a check, a choice someone makes.</p>${branches}</section>
    <section class="fs-sheet"><h2>Why it's built this way</h2><p class="fs-intro">Design decisions, with the reason where the project wrote one down. A missing reason isn't a fault; it means nobody recorded it.</p>${choices}</section></div>`;
}

export function decisionsSummary(flow) {
  const C = Array.isArray(flow.choices) ? flow.choices : null;
  return { branches: branchPoints(flow).length, choices: C ? C.length : null, withWhy: C ? C.filter(x => x.why).length : 0 };
}
