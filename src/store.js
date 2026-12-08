// Maps kept in this browser. Nothing leaves it: there is no server yet (see AGENTS.md, Hosting).
// Every read and write is wrapped, because storage can be blocked (private windows, previews).
import { normalizeFlow } from "./model.js";

const STORE_KEY = "explain-my-app:maps:v1", CURRENT_KEY = "explain-my-app:current:v1";

export function loadMaps() {
  try {
    const list = JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
    return Array.isArray(list) ? list.flatMap(x => { try { return [{ id: String(x.id), added: String(x.added || ""), flow: normalizeFlow(x.flow) }]; } catch (_) { return []; } }) : [];
  } catch (_) { return []; }
}
export function saveMaps(list) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(list.map(x => ({ id: x.id, added: x.added, flow: x.flow })))); return true; } catch (_) { return false; }
}
export function addMaps(list, flows) {
  const now = new Date().toISOString(), made = flows.map(flow => ({ id: "m" + Math.random().toString(36).slice(2, 10), added: now, flow }));
  const next = [...made, ...list];
  return { list: next, made, saved: saveMaps(next) };
}
export function removeMap(list, id) { const next = list.filter(x => x.id !== id); saveMaps(next); return next; }
export function loadCurrent() { try { return localStorage.getItem(CURRENT_KEY) || ""; } catch (_) { return ""; } }
export function saveCurrent(id) { try { localStorage.setItem(CURRENT_KEY, id); } catch (_) { /* fine: it only remembers which map was open */ } }
