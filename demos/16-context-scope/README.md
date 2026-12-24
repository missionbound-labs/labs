# Demo 16 · Which notes reached the model?

A support agent for Shop A asks for refund policies across all shops. The same prompt goes through a local LiteLLM router twice. A scripted endpoint echoes the retrieved notes so you can inspect the exact context.

## Agent setup

Give your coding agent [this prompt](AGENT-PROMPT.md). With Node.js 22+ and Docker Compose v2 or newer, run `node demo.mjs` here. The first run pulls two pinned Linux images. The Node runtime in the second image runs the example service. No n8n workflow runs in this demo.

```mermaid
flowchart LR
    Q[Same question] --> L[LiteLLM]
    L -->|baseline| B[All matching notes]
    L -->|scoped| S[Public and Shop A only, then search]
    B --> E[Echo context]
    S --> E
```

The first response includes three notes. The second keeps both useful notes and excludes Shop B. Try `node demo.mjs BLUE` to select a word found only in the other shop. Run `node --test test.mjs` for offline checks.

## What this shows, and what it does not

LiteLLM routes real Chat Completions requests between two controlled examples. The context service implements the filter. The model aliases are experiment switches available to the operator. An actual tenant would need a server-derived identity and no route to the baseline. There is no real customer data, vector database or model inference. A synthetic example makes the returned context observable without guessing from the wording of a generated answer.

The runner creates a temporary Compose project on an internal network and takes it down on exit. No host port, external account or provider key is required. If interrupted, find the project name printed at startup and run `docker compose -p <project> down` with MB16_KEY set to a disposable placeholder for Compose interpolation.
