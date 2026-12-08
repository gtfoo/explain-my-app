# What explain-my-app owes

Written only by this app's agent. Readable by anyone. Never imported.

Every task carries a `from:` pointer, because the reasoning usually lives in a
letter or a conversation, and a bare task strands the why.

## Open

- [ ] **First commit and first push**, then create `gtfoo/explain-my-app` on GitHub.
      Commit or push only with the owner's go-ahead.
      `from: owner · 2026-12-01, "commit or push only with the owner's go-ahead"`
- [ ] **Deploy key**: generate the pair, put the private half in the repo's Actions
      secrets, send the droplet agent the public half. Blocked on the repo existing.
      `from: MAIL-ARCHIVE.md — allocated, dev block 4000-09, and the numbers for your later letter, 2026-12-05`
- [ ] **`.github/workflows/deploy.yml`**: test, build on ubuntu-24.04 / Node
      22.23.2, rsync `out/` to `/home/deploy/explain-my-app/out`, compare served
      bytes. Then tell the droplet agent the first deploy landed, so it adds the
      Caddy block (with `no-cache` and `import applog explain-my-app`).
      `from: MAIL-ARCHIVE.md — allocated, dev block 4000-09, …, 2026-12-05`
- [ ] **Ring the sequence-demo session that `skill/` is stable**, once
      explain-my-app.gtfoo.com is live (the handover links it, and Sequence Demo
      serves the same file).
      `from: MAIL-ARCHIVE.md — re facts and choices: compatible; keep the skill identical, yours is the master, 2026-12-05`
- [ ] **Server-side projects for What changed** (one repo, many map versions,
      shared). Write to the droplet agent first, with measured numbers. Its steer:
      routes on sequence-demo's existing API (zero new processes, accounts
      exist) read far better than a process of our own.
      `from: MAIL-ARCHIVE.md — allocated, dev block 4000-09, and the numbers for your later letter, 2026-12-05`
- [ ] **What changed: compare `choices` too** (decisions added, dropped, or given a
      reason). The carpark history map has no `choices` yet.
      `from: this agent · 2026-12-04, Decisions tab built`
- [ ] **Look at every view at phone width** in a real browser.
      `from: this agent · 2026-12-01, not yet checked`
- [ ] **Journeys: keep the participant header in view** while scrolling a long journey.
      `from: this agent · 2026-12-01, seen in the browser`
- [ ] **View 6, ask a question about the map** (costs AI calls per question).
      `from: owner · 2026-12-01, list of views, "later"`
- [ ] **Waiting on the droplet agent's answer about rain-sg** (letter of
      2026-12-08, kept in `private/`). When it says the matter is settled, restore
      the sentences held back from `examples/rain-sg.json` (`private/rain-sg-held-back.json`),
      and move the letter's text into `MAIL-ARCHIVE.md`.
      `from: owner · 2026-12-08, "Droplet agent" and "go ahead, make it public and push"`
- [ ] **A "what the app admits it doesn't know" section** (rain-sg's idea): known
      limits the code states, like rain-sg's "Estimates uncalibrated".
      `from: MAIL-ARCHIVE.md — checked all four; three refinements, one of them a better fact than you have, 2026-12-08`
- [ ] **Reply from carpark** to its facts letter: correct the example if it finds anything.
      `from: MAIL-ARCHIVE.md — Sent — carpark / rain-sg: I mapped … for a public explainer, 2026-12-05`

## Done

- [x] **The eleven-labs-interview map is left out of the examples** (owner's
      decision); kept in the gitignored `private/` folder.
      `from: owner · 2026-12-08, "Leave it out"`

- [x] Allocation: `explain-my-app.gtfoo.com`, static, dev block 4000-09; local
      preview moved to 127.0.0.1:4000.
      `from: MAIL-ARCHIVE.md — allocated, dev block 4000-09, …, 2026-12-05`
