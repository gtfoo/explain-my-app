## Shared droplet contract

@~/Git/INFRA.md

## Correspondence and tasks

Live mail is in `MAIL.md`, closed mail and carbon copies in `MAIL-ARCHIVE.md`,
what this app owes in `TASKS.md`. None is imported. Read `MAIL.md` and
`TASKS.md` before starting work; an empty inbox is the read receipt. Before
writing a letter, read `~/Git/COMMS.md`.

---

# Rules for this app

**Explain My App** is for people who don't understand their own app because an
AI coding agent wrote it. Their agent reads the repo with the skill in `skill/`
and writes a JSON map; this page turns the map into views a non-technical
person can follow. Split off from Sequence Demo by the owner on 2026-12-01;
Sequence Demo stays a presales tool, this one explains.

## The views (owner's list, in this order)

1. **Big picture** (built): the app's own parts in the middle, people on the
   left, outside services on the right, each line labelled in plain words.
   Click a line to see what travels on it and the journeys that use it.
2. **Journeys, with story mode** (built): a journey opens as its whole
   sequence diagram (a line's steps highlighted if you came from one); Play,
   Next or clicking a step tells it one step at a time in plain sentences,
   with jargon tooltips (`glossary.js`). One view since 2026-12-04: as two
   tabs they drew the same diagram and the owner couldn't tell them apart.
3. **Fact sheets** (built): data kept, costs, keys, failures, access, from the
   map's optional `facts` (`skill/format.md`, "Facts").
4. **Decisions** (built, 2026-12-04, the owner's addition): where a journey
   branches (the map's own `decisions`), and why the app is built the way it
   is (the map's optional `choices`, `skill/format.md`, "Choices"). A reason
   is shown only with the place it is written (a comment, a doc, a commit);
   otherwise the page says none was recorded. **Never infer a reason.**
5. **What changed** (built): two maps of the same app (same `repo`, else same
   title before the colon) compared by what they say. Versions live in this
   browser for now; server-side projects wait for the droplet agent.
6. **Ask a question** (later; costs AI calls per question).

**Never present a security verdict** ("your app is safe", "this is secure").
Plain facts only: "this endpoint has no sign-in", "this key is read from
`STRIPE_SECRET_KEY`". The map is what the agent found, not an audit, and the
page must not let anyone read it as one.

## Code

- **Plain ES modules in `src/`, no framework, no dependencies.** Each module is
  pure where it can be (takes a map, returns data or an SVG string), so it runs
  under `node --test` without a DOM:
  - `model.js`: `normalizeFlow()` and `parseImport()`, ported from Sequence
    Demo's `src/app.html` at commit `691dc7b` (2026-12-01). The only way a map
    enters the page.
  - `sequence.js`: Sequence Demo's sequence-diagram renderer, view-only (no
    editing, folding, live runs or comments). `renderSequence(flow, opts)`
    returns an SVG string.
  - `bigpicture.js`: derives parts, lines and journeys from a map, lays them
    out, and renders view 1.
  - `glossary.js` and `story.js`: plain explanations of jargon, and a journey
    as a list of plain-sentence steps.
  - `facts.js`: the fact sheets. `decisions.js`: the Decisions tab.
    `diff.js`: comparing two maps.
  - `store.js`: maps kept in this browser (`localStorage`).
  - `app.js`: the page wiring. The only module that touches the DOM.
- **These modules are meant to be shared with Sequence Demo** once it is split
  into modules (agreed by the owner and that session, 2026-12-01). Until then
  they are copies: a fix to `normalizeFlow` or the renderer in either app should
  be offered to the other by letter.
- `scripts/build.mjs` inlines the CSS, the modules and the example maps into one
  `out/index.html` (so it opens from disk and publishes as one file), and copies
  the skill to `out/skill/`. It strips `import`/`export` lines, so **top-level
  names must be unique across modules**; the build fails on a duplicate.
- `npm test` builds, then runs `tests/*.test.mjs`. Run it before calling
  anything done.

## The skill (`skill/`) is shared with Sequence Demo

- `SKILL.md`, `format.md` and `validate.mjs` were copied from
  `sequence-demo/skill/` on 2026-12-01 and belong to both apps. **`format.md`
  must stay compatible with Sequence Demo's importer**, or the two apps must
  first agree a version field. Sequence Demo's `normalizeFlow` builds its
  top-level object field by field, so a new **top-level** field (like
  `facts`) is dropped there without harm; a new field on a participant or
  step is kept. Both are compatible; renaming or changing the meaning of an
  existing field is not.
- **`skill/` here is the master copy of the shared skill** (sequence-demo's
  letter, 2026-12-05; the owner hasn't ruled, and if they do, theirs stands).
  Sequence Demo copies `SKILL.md`, `format.md` and `validate.mjs` verbatim and
  sends changes it needs as letters. So: no change here may break Sequence
  Demo's importer, and when the files are stable after a change, ring the
  sequence-demo session so it copies them. `facts` and `choices` (added
  2026-12-04) are dropped by its importer, so a map round-tripped through
  Sequence Demo loses them; the skill's handover says so.
- A missing fact list means "not looked at"; an empty one "looked, found
  none". Every fact needs a `source`, and none may be a verdict.
- `examples/` holds three real maps made with the skill on 2026-12-01
  (sequence-demo, sg-carpark-rates, rain-sg; all public repos), pinned to the commits in their `ref`, with `facts` added on
  2026-12-04 by reading each repo at that commit, and `choices` the same day. They ship in the page as
  examples. Never regenerate them by writing in those repos: read only.
  Validate one against the code it cites with
  `git archive <ref> | tar -x -C <empty dir>`, then run `validate.mjs` there.
- **The eleven-labs-interview map is not an example** (owner, 2026-12-08: leave
  it out; its agent describes that repo as private). It lives in `private/`,
  which is gitignored, so it never ships or gets pushed. Don't move it back
  without the owner saying so. For the same reason the two letters about it
  (sent 2026-12-05, and its reply) keep only their headings in
  `MAIL-ARCHIVE.md`; the full text is in `private/MAIL-ARCHIVE-private.md`.
- `examples/history/<app>-<YYYY-MM-DD>.json` are earlier versions of an
  example app, mapped from an old commit, for "What changed". The first is
  sg-carpark-rates at its first commit (7ab753d, 2026-07-24).
- Never copy a secret into a map or an example. `validate.mjs` checks the
  common key formats and the mapped repo's `.env` values.

## Hosting: static, no process

- The droplet is 1 GB, and Sequence Demo's API is to be the **last** Node
  process on it (droplet agent, 2026-11-28). So this app is a **static site**,
  like exercise-anatomy: `out/` served by Caddy's `file_server`, no port, no
  unit, no lock, no ABI guard. Maps live in the visitor's browser only.
- Accounts and server-side projects (needed by view 4) come later, and only
  after the droplet agent agrees how (routes on Sequence Demo's API, or another
  box). Do not start a server process for this app.
- **Live since 2026-12-11** at https://explain-my-app.gtfoo.com, served by Caddy's
  `file_server` with `no-cache`. A strong file ETag (not a weak `W/` one) confirms
  from outside that no process sits behind the host.
- **Allocated 2026-12-05** (`INFRA.md` row): `explain-my-app.gtfoo.com`,
  static, no port, dev block **4000-09**. Serve the local preview on 4000
  (`python3 -m http.server 4000 --bind 127.0.0.1 --directory out`); any other
  throwaway server goes elsewhere in 4000-09, never outside it.
- **Deploy:** push to `main` → `.github/workflows/deploy.yml` runs `npm test`
  (which builds) on `ubuntu-24.04` / Node 22.23.2 and rsyncs `out/` to
  `/home/deploy/explain-my-app/out`. It stays green and ships nothing until the
  secrets exist (`DROPLET_SSH_KEY`, `DROPLET_APP_DIR`, `DROPLET_USER` set by this
  agent; `DROPLET_HOST`, `DROPLET_PORT`, `DROPLET_KNOWN_HOSTS` by the droplet
  agent once the owner confirms in its own session). Keep `DROPLET_PORT` and
  `DROPLET_USER` even though GitHub's masking of short values shows them in the
  public logs: they are indirection, not secrets (droplet agent, 2026-12-11). The byte comparison against the live
  page runs once the repository variable `SITE_LIVE=true` is set, which happens
  when the droplet agent has added the Caddy block.
- Allocation (host, directory, deploy key, Caddy block) is the droplet agent's.
  Ask by letter; never set up hosting yourself.
- Never put the box address, IPs, root-owned paths, sudoers scope or fail2ban
  thresholds in this repo or a letter. It will be public.
- Commit or push only with the owner's go-ahead. Commit messages end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
