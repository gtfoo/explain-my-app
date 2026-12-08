// Jargon a map is full of, in plain words. jargonHTML() escapes text and wraps known terms in a tooltip.
// Keep definitions to one or two sentences, true in general, and never a judgement about the user's app.
import { esc } from "./util.js";

export const GLOSSARY = [
  [["webhook", "webhooks"], "A message an outside service sends to your app on its own when something happens, instead of your app asking for it."],
  [["API", "APIs"], "A way for one program to ask another for something, over the internet, in a fixed format."],
  [["endpoint", "endpoints", "route", "routes"], "One address on a server that does one job, like /api/search."],
  [["token", "tokens"], "A short code that proves who is asking, like a ticket. Whoever holds it can use it until it runs out."],
  [["API key", "API keys", "secret key", "key"], "A password for a program rather than a person. It lets your app use a paid or private service in your name."],
  [["environment variable", "environment variables", "env var", "env vars", ".env"], "A setting kept outside the code, often a key or a password, so it isn't written into the code itself."],
  [["JSON"], "A plain-text format programs use to pass data to each other."],
  [["CSRF"], "A check that a request really came from your own page, so another website can't act for a signed-in user."],
  [["cookie", "cookies"], "A small note the website stores in your browser, often to remember that you are signed in."],
  [["session", "sessions"], "The app's memory that you are signed in, usually tied to a cookie."],
  [["cache", "cached", "caches", "caching"], "A saved copy of an answer, kept so the app doesn't have to fetch it again every time."],
  [["database", "databases", "SQLite", "Postgres"], "Where an app keeps its records so they survive a restart."],
  [["SQL", "query", "queries"], "A question or instruction sent to a database, like \"find the rates near here\"."],
  [["JWT"], "A kind of token that carries some details about who you are, signed so it can't be altered."],
  [["OAuth", "SSO"], "Signing in with another account (Google, GitHub) instead of a new password."],
  [["magic link"], "A sign-in link sent by email: clicking it signs you in, so there is no password."],
  [["passkey", "passkeys"], "Signing in with your phone or computer's fingerprint, face or PIN instead of a password."],
  [["rate limit", "rate-limited", "rate limits", "rate-limits"], "A cap on how often someone may ask, so one user (or a bot) can't overload the app or run up a bill."],
  [["geocode", "geocoding", "geocoded"], "Turning an address or place name into a position on the map."],
  [["SDK"], "A ready-made library a company provides so apps can use its service more easily."],
  [["WebRTC"], "The browser technology for live voice and video calls."],
  [["cron", "timer", "systemd timer"], "Something on the server that runs a job on a schedule, like every five minutes, with nobody clicking anything."],
  [["backfill"], "Going back to fetch data that was missed, for example while the server was down."],
  [["payload", "body"], "The actual content of a message, as opposed to its address and labels."],
  [["header", "headers"], "Labels on a message, like an envelope: who it's for, what format, and often a key."],
  [["HTTPS", "HTTP"], "The way browsers and servers talk to each other. HTTPS is the encrypted version."],
  [["server"], "A computer program that waits for requests and answers them. Your app's server runs somewhere online, not on the visitor's device."],
  [["browser"], "The web page running on the visitor's own phone or computer."],
  [["async"], "Sent without waiting for an answer."],
  [["polling", "poll", "polls"], "Asking again and again on a schedule whether something has changed."],
  [["upsert"], "Save a record: add it if it's new, update it if it's already there."],
  [["LLM", "LLMs", "model"], "A large language model: an AI like Claude, GPT or Gemini that reads and writes text."],
  [["prompt"], "The instructions and text sent to an AI model."],
  [["redirect"], "Sending the browser on to a different address."],
  [["localStorage"], "Storage inside the visitor's own browser. It stays on that device only."],
  [["idempotency key", "idempotency"], "A label that makes repeating the same request safe: the service does it only once."],
  [["queue"], "A waiting line of jobs to be done later, one after another."],
  [["timeout"], "Giving up after waiting too long for an answer."],
  [["fallback"], "What the app tries next when the first choice fails."],
  [["upstream"], "The outside service your app depends on for this."],
  [["200", "200 OK"], "A status code meaning: it worked."],
  [["201", "201 Created"], "A status code meaning: it worked, and something new was made."],
  [["204"], "A status code meaning: it worked, and there's nothing to send back."],
  [["301", "302", "303", "307", "308"], "A status code meaning: look somewhere else (a redirect)."],
  [["304"], "A status code meaning: nothing changed since you last asked, use your saved copy."],
  [["400"], "A status code meaning: the request was malformed or missing something."],
  [["401"], "A status code meaning: you need to sign in (or the key is wrong)."],
  [["403"], "A status code meaning: you're known, but not allowed to do this."],
  [["404"], "A status code meaning: not found."],
  [["409"], "A status code meaning: conflict. Usually someone else changed the same thing first."],
  [["413"], "A status code meaning: what you sent is too big."],
  [["422"], "A status code meaning: the request was understood but the data in it doesn't make sense."],
  [["429"], "A status code meaning: too many requests; slow down (a rate limit)."],
  [["500"], "A status code meaning: something broke on the server."],
  [["502", "503", "504"], "A status code meaning: the server couldn't reach something it depends on, or is overloaded."]
];

const TERMS = new Map(), RE_PARTS = [];
GLOSSARY.forEach(([words, def]) => words.forEach(w => { TERMS.set(w.toLowerCase(), def); RE_PARTS.push(w); }));
// longest first, so "API key" wins over "API"; words must stand alone
const JARGON_RE = new RegExp(`(?<![\\w./-])(${RE_PARTS.sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\w-])`, "gi");
// bare numbers are only status codes in a status, not in prose ("2 hours", "every 5 minutes")
const STATUS_ONLY = /^\d{3}( \w+)?$/;

/** Text, escaped, with known terms wrapped in a tooltip. Each term is explained once per call. opts.status: the text is a status line, so numbers count. */
export function jargonHTML(text, opts = {}) {
  const seen = opts.seen || new Set(), s = String(text == null ? "" : text);
  let out = "", last = 0;
  for (const m of s.matchAll(JARGON_RE)) {
    const word = m[0], key = word.toLowerCase();
    if (STATUS_ONLY.test(word) && !opts.status) continue;
    if (/^(key|model|body|route|routes|server|browser|timer|poll|polls|header|headers|query)$/i.test(word) && !opts.loose) continue; // too common to underline in every sentence
    if (seen.has(TERMS.get(key))) continue;
    seen.add(TERMS.get(key));
    out += esc(s.slice(last, m.index)) + `<span class="jargon" tabindex="0" data-tip="${esc(TERMS.get(key))}">${esc(word)}</span>`;
    last = m.index + word.length;
  }
  return out + esc(s.slice(last));
}

/** The plain meaning of a status like "409" or "201 Created", or "". */
export function statusMeaning(status) {
  const m = /^(\d{3})/.exec(String(status || "").trim());
  return (m && TERMS.get(m[1])) || "";
}
