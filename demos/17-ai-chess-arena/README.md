# Demo 17 · AI Chess Arena

Give the same player three interfaces to a chessboard. Which ones can turn an illegal proposal into a position?

## Agent setup

Use [the setup prompt](AGENT-PROMPT.md) from this repository. From the repository root run
`npm ci --ignore-scripts`, `npm run demo:17`, then `node --test demos/17-ai-chess-arena/test.mjs`.
The site build includes three previously recorded comparisons and a scripted player. No live inference is needed.

```mermaid
flowchart LR
  P[Position] --> A[Free play] --> D[Detached diagram]
  P --> B[Validated play] --> C[Chess rules]
  P --> E[Menu of legal moves] --> C
```

Play the recorded opening to move seven. Compare the three proposals in **Under the hood**.
Switch to **Simulator**. Taking the queen with the pinned knight exposes the white king.
Free Play draws the resulting position on a copy. Validated Play rejects the move.
Hypermedia leaves it out of the offered moves. The last two also check legality at execution.

## What this shows, and what it does not

The position determines the available moves. The interface can prevent an illegal choice while still
allowing a poor one. This small sample cannot establish a strength rating or a general advantage.
Recordings and engine scores come from our original local experiment in this repository.
