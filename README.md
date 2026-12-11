# Explain My App

**Live:** https://explain-my-app.gtfoo.com

See what your app does, in plain words, from a map your coding agent writes.

Your agent (Claude Code, Codex, …) reads your repo with the skill in [`skill/`](skill/SKILL.md) and writes a JSON map. Open the page, press **Add a map…**, and you get:

- **Big picture**: your app's parts in the middle, people on the left, outside services on the right, each line labelled with what travels along it. Click a line to see everything on it and the journeys that use it.
- **Journeys**: each journey as a sequence diagram, with the steps from the line you came from highlighted, and every step linked to the code it came from.

The map stays in your browser. The page never sees your code.

```bash
npm test      # builds out/index.html, then runs the tests
```

Plain ES modules in `src/`, no dependencies; `scripts/build.mjs` inlines them into one file.
