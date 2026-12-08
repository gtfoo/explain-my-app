// View 2, story mode: a journey told one step at a time in plain sentences.
// buildStory() is pure: the page draws the diagram with renderSequence() and the current step from here.
import { isMsg, pathOf } from "./model.js";

/** What kind of moment a step is, in words, given who is involved. */
function storySentence(m, P, sides) {
  const from = P[m.from] ? P[m.from].name : "?", to = P[m.to] ? P[m.to].name : "?";
  const person = id => sides[id] && sides[id].side === "people";
  if (m.kind === "response") return `${to} gets its answer back from ${from}.`;
  if (m.webhook) return `${from} contacts ${to} on its own. ${to} didn't ask at this moment: ${from} calls in when something happens on its side.`;
  if (m.ui && person(m.from)) return `${from} does this, using ${to}.`;
  if (m.ui && person(m.to)) return `${to} sees this on screen.`;
  if (m.ui) return `This shows up on screen in ${to}.`;
  if (m.kind === "async") return `${from} sends this to ${to} and carries on without waiting for a reply.`;
  return `${from} asks ${to}, and waits for the answer.`;
}

/**
 * flow: a journey's map (journeyFlow()); choice: {decisionId: optionId}; sides: classify() of the whole map.
 * Returns the steps the story walks through, in order, for the branches chosen.
 */
export function buildStory(flow, choice, sides = {}) {
  const P = Object.fromEntries(flow.participants.map(p => [p.id, p]));
  const shown = m => pathOf(flow, m.alt).every(p => choice[p.d] === p.o);
  const steps = [];
  let prevPath = "", n = 0;
  for (const m of flow.messages) {
    if (m.kind === "divider" || !shown(m)) continue;
    if (!isMsg(m) && m.kind !== "end") continue;
    if (isMsg(m) && !(P[m.from] && P[m.to])) continue;
    const path = pathOf(flow, m.alt), key = JSON.stringify(path);
    // entering a branch: say what it depends on and which way this telling goes
    let branch = null;
    if (key !== prevPath && path.length) {
      const prev = prevPath ? JSON.parse(prevPath) : [];
      const fresh = path.find((p, i) => !prev[i] || prev[i].d !== p.d || prev[i].o !== p.o);
      if (fresh) {
        const d = flow.decisions.find(x => x.id === fresh.d), o = d && d.options.find(x => x.id === fresh.o);
        if (d && o) branch = { d: d.id, question: d.question, chosen: o.label, desc: o.desc || "", others: d.options.filter(x => x.id !== o.id).map(x => ({ id: x.id, label: x.label })) };
      }
    }
    prevPath = key;
    if (m.kind === "end") { steps.push({ m, n: null, headline: m.title, sentence: "The journey stops here.", branch, end: true }); continue; }
    steps.push({ m, n: ++n, headline: m.title, sentence: storySentence(m, P, sides), branch, from: m.from, to: m.to });
  }
  return steps;
}
