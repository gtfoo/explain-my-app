// View 3, fact sheets: what the app keeps, what costs money, where keys live, what happens when a
// service is down, and who can use what. Plain facts from the map's `facts`, each with its source.
// Never a verdict: the page says what the code does, not whether that is good enough.
import { esc, colorVar } from "./util.js";
import { sourceLinks } from "./model.js";
import { jargonHTML } from "./glossary.js";

const SHEETS = [
  { key: "data", title: "What it keeps", intro: "Every place the app stores something, whether it could identify a person, and who can see it." },
  { key: "costs", title: "What can cost money", intro: "Calls to paid services, when they happen, and what the code does to cap them." },
  { key: "secrets", title: "Keys and passwords", intro: "The keys the app needs, by name. The values are never in the map." },
  { key: "failures", title: "If a service is down", intro: "What people see when an outside service fails or is slow." },
  { key: "access", title: "Who can use what", intro: "Each way into the app, and what it asks of whoever uses it." }
];
const PERSONAL = { yes: ["Personal", "fs-yes"], maybe: ["Could be personal", "fs-maybe"], no: ["Not personal", "fs-no"] };
const SIGNIN = { none: ["No sign-in", "fs-maybe"], required: ["Sign-in needed", "fs-no"], secret: ["Needs a shared secret", "fs-no"], local: ["Meant for the server itself", "fs-no"], unknown: ["Not stated", "fs-no"] };

/** Counts for a summary line, and which sheets the map covers. */
export function factSummary(flow) {
  const F = flow.facts || {};
  const n = k => (Array.isArray(F[k]) ? F[k].length : null);
  return {
    covered: SHEETS.filter(s => Array.isArray(F[s.key])).map(s => s.key),
    data: n("data"), personal: (F.data || []).filter(x => x.personal === "yes" || x.personal === "maybe").length,
    costs: n("costs"), secrets: n("secrets"), failures: n("failures"), access: n("access"),
    open: (F.access || []).filter(x => x.signin === "none").length
  };
}

/** Outside services the map draws that the failures sheet says nothing about. */
export function servicesWithoutFailureFacts(flow, sides) {
  const F = flow.facts || {};
  if (!Array.isArray(F.failures)) return [];
  const said = new Set(F.failures.map(x => x.service).filter(Boolean));
  return flow.participants.filter(p => sides[p.id] && sides[p.id].side === "outside" && !said.has(p.id));
}

export function factsStageHTML(flow) {
  const F = flow.facts || {}, P = Object.fromEntries(flow.participants.map(p => [p.id, p]));
  const who = (id, text) => id && P[id] ? `<button class="chip" type="button" data-p-goto="${esc(id)}" style="${colorVar(P[id].color)}"><span class="dot"></span>${esc(P[id].name)}</button>` : text ? esc(text) : "";
  const src = s => s ? `<div class="src fs-src">${sourceLinks(flow, s).map(l => l.href ? `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.text)}</a>` : esc(l.text)).join(", ")}</div>` : "";
  const badge = ([t, c]) => `<span class="fs-badge ${c}">${esc(t)}</span>`;
  const row = (head, body) => `<li class="fs-row"><div class="fs-head">${head}</div><div class="fs-body">${body}</div></li>`;
  const render = {
    data: x => row(`${who(x.where, x.whereText)}${x.personal ? badge(PERSONAL[x.personal]) : ""}`,
      `<b>${jargonHTML(x.what)}</b>${x.personalWhat ? `<p>${jargonHTML(x.personalWhat)}</p>` : ""}${x.who ? `<p><span class="fs-k">Who can see or change it:</span> ${jargonHTML(x.who)}</p>` : ""}${x.kept ? `<p><span class="fs-k">Kept:</span> ${jargonHTML(x.kept)}</p>` : ""}${src(x.source)}`),
    costs: x => row(who(x.service, x.serviceText), `<b>${jargonHTML(x.what)}</b>${x.when ? `<p><span class="fs-k">When:</span> ${jargonHTML(x.when)}</p>` : ""}<p><span class="fs-k">Cap in the code:</span> ${x.limits ? jargonHTML(x.limits) : "none stated"}</p>${src(x.source)}`),
    secrets: x => row(`<code class="fs-name">${esc(x.name)}</code>`, `${x.for || x.forText ? `<p><span class="fs-k">For:</span> ${who(x.for, x.forText)}</p>` : ""}${x.what ? `<p>${jargonHTML(x.what)}</p>` : ""}${x.where ? `<p><span class="fs-k">Kept in:</span> ${jargonHTML(x.where)}</p>` : ""}${src(x.source)}`),
    failures: x => row(who(x.service, x.serviceText), `<p>${jargonHTML(x.then)}</p>${src(x.source)}`),
    access: x => row(badge(SIGNIN[x.signin] || SIGNIN.unknown), `<b>${jargonHTML(x.what)}</b>${x.note ? `<p>${jargonHTML(x.note)}</p>` : ""}${src(x.source)}`)
  };
  const sheets = SHEETS.map(s => {
    const list = F[s.key];
    const body = !Array.isArray(list) ? `<p class="fs-missing">This map doesn't cover this yet. Ask your agent to map the app again with the current skill to fill it in.</p>`
      : !list.length ? `<p class="fs-none">${s.key === "costs" ? "No call to a paid service and no payment code found. Whether a free service stays free is up to that service." : "None found."}</p>`
      : `<ul class="fs-list">${list.map(render[s.key]).join("")}</ul>`;
    return `<section class="fs-sheet" id="fs-${s.key}"><h2>${esc(s.title)}</h2><p class="fs-intro">${esc(s.intro)}</p>${body}</section>`;
  }).join("");
  return `<div class="fs-wrap"><p class="notice fs-top">These are facts about what the code does, found by an AI agent reading it, with the line each one came from. They are not a security or privacy review, and something the agent didn't find isn't shown.</p>${sheets}</div>`;
}
