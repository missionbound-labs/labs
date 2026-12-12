# AGENTS.md

This repository is a series of small labs. Each lab lives in `labs/NN-name/` (or, for the
AgentCore series, `agentcore/NN-name/`) and has:

- `README.md`: the claim, what happens in words and Mermaid diagrams, an "Agent setup" section
  near the top that links to `AGENT-PROMPT.md`, how to run it, and "What this shows, and what it
  does not"
- `AGENT-PROMPT.md`: a prompt a reader gives to their own coding agent to set up and run the lab
- `demo.mjs` and `test.mjs`

Rules:

- Node.js 20+, plain JavaScript ES modules with `// @ts-check` and JSDoc types (TypeScript is
  fine when a lab needs it). No Python. No build step and no runtime dependencies unless a lab
  cannot exist without one.
- No model on the decision path. Enforcement is deterministic code.
- A lab must run with `node demo.mjs` from its folder and pass `npm test` from the root.
- Every `AGENT-PROMPT.md` covers prerequisites, cloud resources and cost, install or deploy, run,
  verify (expected results) and teardown. It makes the agent show a plan first, ask before anything that costs
  money, needs a sign-in or changes settings outside the lab folder, and stop if something
  critical is missing.
- Shared code moves to `packages/` only after it repeats in two or three labs.
- Do not link to other projects of the author from public files unless asked.
