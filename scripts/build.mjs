#!/usr/bin/env node
// Builds out/index.html: one file with the CSS, every module in src/ and the example maps inlined,
// so it opens from disk, publishes as one file and costs one request. Also copies the skill to out/skill/.
// No dependencies. Fails, rather than shipping something half-built, if anything is missing or clashes.
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = f => readFileSync(join(root, "src", f), "utf8");
const fail = msg => { console.error("build: " + msg); process.exit(1); };

// dependency order: each module only uses names from modules before it
const MODULES = ["util.js", "model.js", "sequence.js", "bigpicture.js", "store.js", "glossary.js", "story.js", "facts.js", "decisions.js", "diff.js", "app.js"];
const listed = new Set(MODULES), present = readdirSync(join(root, "src")).filter(f => f.endsWith(".js"));
for (const f of present) if (!listed.has(f)) fail(`src/${f} isn't in MODULES; add it in dependency order`);

const seen = new Map();
const parts = MODULES.map(f => {
  let code = src(f);
  code = code.replace(/^import\s[^;]*;\s*$/gm, "");
  if (/^\s*import\s/m.test(code)) fail(`${f}: an import the build can't strip (keep each import on one line ending in ;)`);
  code = code.replace(/^export\s+(?=(const|let|function|async function|class)\s)/gm, "");
  if (/^export\s/m.test(code)) fail(`${f}: an export form the build doesn't handle`);
  for (const m of code.matchAll(/^(?:const|let|function|async function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    if (seen.has(m[1])) fail(`top-level name "${m[1]}" is in both ${seen.get(m[1])} and ${f}; rename one`);
    seen.set(m[1], f);
  }
  // const { a, b } = … at top level
  for (const m of code.matchAll(/^(?:const|let)\s+\{([^}]*)\}\s*=/gm)) for (const n of m[1].split(",").map(s => s.trim().split(":").pop().trim()).filter(Boolean)) {
    if (seen.has(n)) fail(`top-level name "${n}" is in both ${seen.get(n)} and ${f}`);
    seen.set(n, f);
  }
  return `/* ---- ${f} ---- */\n${code}`;
});

const examples = readdirSync(join(root, "examples")).filter(f => f.endsWith(".json")).sort().map(f => ({ id: "ex-" + f.replace(/\.json$/, ""), flow: JSON.parse(readFileSync(join(root, "examples", f), "utf8")) }));
if (!examples.length) fail("no example maps in examples/");
// put the busiest example first: it shows the big picture best
const order = ["ex-carpark-sg", "ex-rain-sg", "ex-sequence-demo"];
examples.sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99));
// earlier versions of an example app, for "What changed": examples/history/<app>-<YYYY-MM-DD>.json
const histDir = join(root, "examples", "history");
const history = (readdirSync(histDir, { withFileTypes: true }).length ? readdirSync(histDir) : []).filter(f => f.endsWith(".json")).sort().map(f => {
  const m = /-(\d{4}-\d{2}-\d{2})\.json$/.exec(f);
  if (!m) fail(`examples/history/${f} should end in -YYYY-MM-DD.json`);
  return { id: "ex-hist-" + f.replace(/\.json$/, ""), history: true, date: m[1], flow: JSON.parse(readFileSync(join(histDir, f), "utf8")) };
});
examples.push(...history);
const exJSON = JSON.stringify(examples).replace(/</g, "\\u003c"); // no "</script>" can end the block early

const js = `(() => {\n"use strict";\nconst EXAMPLES = ${exJSON};\n${parts.join("\n")}\n})();`;
let html = src("index.html");
if (!html.includes("/*CSS*/") || !html.includes("/*JS*/")) fail("src/index.html lost its /*CSS*/ or /*JS*/ placeholder");
html = html.replace("/*CSS*/", () => src("styles.css")).replace("/*JS*/", () => js);

const out = join(root, "out");
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "skill"), { recursive: true });
writeFileSync(join(out, "index.html"), html);
for (const f of ["SKILL.md", "format.md", "validate.mjs"]) copyFileSync(join(root, "skill", f), join(out, "skill", f));

// verify in a way that can't silently pass
const built = readFileSync(join(out, "index.html"), "utf8");
for (const must of ["<title>Explain My App</title>", "function renderBigPicture(", "function renderSequence(", "function normalizeFlow(", "--c-blue"]) if (!built.includes(must)) fail(`out/index.html is missing ${must}`);
if (/^\s*(import|export)\s/m.test(built)) fail("an import or export survived into out/index.html");
console.log(`built out/index.html (${built.length} bytes, ${MODULES.length} modules, ${examples.length} example maps) and out/skill/`);
