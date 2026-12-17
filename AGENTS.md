# AGENTS.md

This repository is one numbered series of small demos. Terms: a **demo** is the scenario a
reader runs and sees; the **stand** (lab environment) is what it runs on. Each demo lives in
`demos/NN-name/` and has:

- `README.md`: the claim, what happens in words and Mermaid diagrams, an "Agent setup" section
  near the top that links to `AGENT-PROMPT.md`, how to run it, and "What this shows, and what it
  does not"
- `AGENT-PROMPT.md`: a prompt a reader gives to their own coding agent to set up and run the demo
- `demo.mjs` and `test.mjs`

Numbering:

- One series, `Demo 01`, `Demo 02`, ... Numbers follow the order in which demos build on each
  other and are planned; a later demo never gets a smaller number than one it depends on.
- Planned demos already have their numbers in the root `README.md`. Use that number for the
  folder; do not take the next free number at push time.
- Refer to other demos as "Demo NN" with a relative link to `../NN-name/`.

Rules:

- Node.js 20+, plain JavaScript ES modules with `// @ts-check` and JSDoc types (TypeScript is
  fine when a demo needs it). No Python. No build step and no runtime dependencies unless a demo
  cannot exist without one.
- No model on the decision path. Enforcement is deterministic code.
- A demo must run with `node demo.mjs` from its folder and pass `npm test` from the root.
- Every `AGENT-PROMPT.md` covers prerequisites, cloud resources and cost, install or deploy, run,
  verify (expected results) and teardown. It makes the agent show a plan first, ask before
  anything that costs money, needs a sign-in or changes settings outside the demo folder, and
  stop if something critical is missing.
- Shared code moves to `packages/` only after it repeats in two or three demos.
- `site/` is the one exception to "no build step": it is an Astro site with its own
  `package.json`, and it is not part of the root `npm test` workspaces. Demos never import from
  it. Links, posts and videos for each demo go in `site/src/data/media.json`.
- Do not link to other projects of the author from public files unless asked.
