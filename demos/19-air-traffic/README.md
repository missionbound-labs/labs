# Demo 19 · Four controllers, one sky

A learned route proposal can miss an encounter between samples. A continuous geometric check can veto it before entry. Run the same traffic four times in parallel to see the cost of waiting for a replacement decision.

## Agent setup

Give your coding agent [the setup prompt](AGENT-PROMPT.md) from this repository. Everything runs on the local machine.

## Version 2 · throughput under a shared gate

Start `node server.mjs` here and follow **Version 2 · RL** or open `/capacity.html` on the printed server. The original four-controller demo remains at the root. **100 shifts** runs all 100 paired comparisons locally and lets you replay each result. **Training** displays the validation curve. Its button retrains the neural policy in a browser worker. Weights from the worker last until reload.

The new question is whether learning can increase exits when all policies follow the same rules. Each three-minute shift has 60 requests, two timed storms and one entry slot every three seconds. The system offers every geometrically feasible pairing of one of the first six waiting requests with one of three waypoints. One must enter if possible. Entry stops at 144 seconds so every admission earns one exit by 180. The remaining queue stays visible. Mean waiting includes time accrued by unserved requests.

```mermaid
flowchart LR
  S[Traffic and forecast] --> M[Valid request and route pairs]
  M --> P[Controller ranks the pairs]
  P --> K[Recheck exact geometry before entry]
  K --> R[Advance one slot]
  R --> M
  R --> A[Audit trajectories and count exits]
```

Each run has its own queue. Controllers have the same time budget in simulation ticks. Playback speed has no effect. All see the same candidate features at equal states, with no unseen future arrivals. The policies are

1. First feasible request, preferring center, north, then south.
2. Fewest routes removed for other visible requests over the next three slots, with the same tie break.
3. A fixed random neural scorer before training.
4. The same neural scorer after training. Both neural policies choose the highest score during evaluation.
5. Uniform random selection among the legal request and route pairs at each decision. An independent seeded stream makes replay deterministic. A request with more open routes receives more chances.
6. Six integer rules learned from the trained policy. The scorecard runs without network inference.

The 96-parameter network scores each option using queue age and rank, waypoint, entry, turn size, direction mix, three measures of lost future options and current route count. Its eight hidden units use tanh. Training samples choices from a softmax. REINFORCE updates the policy from the total exit count, using the other five rollouts on each identical shift as a baseline and Adam for gradient ascent. No teacher supplies action labels.

Run `node train-capacity.mjs` to replace the local policy.json with a seeded training run. There are 240 updates × 10 shift samples × 6 rollouts, drawn from 256 training scenarios starting at seed 100000. Every ten updates the greedy policy runs on 40 validation scenarios starting at 200000. The best validation checkpoint is retained, including the initial policy as a candidate.

Run `node evaluate.mjs` for seeds 300000–300099. Run `node evaluate.mjs --extra` for another 1,000 scattered seeds outside those ranges. Wins and losses are from the trained policy's perspective. The bundled checkpoint at update 160 gives these mean exits.

| Evaluation | First feasible | Lookahead | Initial network | Trained network | Uniform | Rules |
|---|---:|---:|---:|---:|---:|---:|
| 100 replayable shifts | 36.33 | 35.71 | 36.43 | 39.37 | 34.25 | 39.11 |
| 1,000 additional shifts | 35.456 | 36.117 | 36.235 | 39.120 | 34.649 | 38.967 |
| 1,000 fresh shifts | 35.907 | 36.082 | 36.236 | 38.847 | 34.721 | 38.846 |

### How closely can rules match the network?

Run `node distill.mjs` to reproduce the six coefficients in `scorecard.mjs` from the bundled teacher. On 256 training trajectories the script fits differences between the teacher's top score and each alternative using least squares. It tries eight integer scales and greedily drops one feature at a time to retain as many exact choices as possible. Six retained features give 8,150 matches in 8,894 training decisions with at least two choices. This is an approximation of observed rankings. The network's internal computation may differ.

| Quantity | Points per unit |
|---|---:|
| Central waypoint | −5 |
| Lateral steps from entry to waypoint | +4 |
| Other visible requests in the same direction | +1 |
| Options removed for others across the next three slots | −1 |
| Other request loses its last available option in a slot, additional penalty | −1 |
| Available routes for the candidate's own request | −2 |

Add points and take the maximum, breaking ties in the original order. Open **Breakdown** to see the first disagreement and score breakdown. **Only the pair** isolates the trained network and selected opponent. Under **100 shifts**, choose **Check another 1,000 shifts** or run `node evaluate.mjs --fresh` for the new sample. It uses a separate range of seeds after the rule set was fixed. Earlier comparison sets were already observed.

Throughput uses independent runs. Agreement scores the rules on the teacher's candidate lists, omitting forced choices and empty slots. On fresh shifts the rules matched 31,734 of 34,572 choices. They won 348 shifts, tied 283 and lost 369 to the teacher. A difference of one exit in total is consistent with sampling variation. The repeated training button only updates the neural policy in the tab. The integer rules stay fixed.

Each accepted flight is rechecked against active routes and weather. A second pass checks every pair in every replay using the same continuous geometry without the cached masks. No violations were recorded. Shift 1 is a loss for the trained policy (36 versus 44), shift 2 a win (39 versus 36). These measurements cover one training seed and one synthetic traffic generator. Maximizing throughput can leave individuals waiting. Neither optimality nor real-world safety follows from these results.

## Run version 1

Use Node.js 20.10+ and a current browser with JSON module support. From this folder run `node server.mjs` and open the loopback URL it prints. From the repository root use `npm run lab:19`. The UI is in English; add `?lang=ru` for Russian. Run `node demo.mjs` for the unattended comparison and `node --test test.mjs` for checks.

1. Start with **Rush hour**. All clocks advance together. Choose **To first difference** to pause at the first differing decision.
2. At 00:11 compare M103 on all four maps. The algorithm chooses north. The network proposes the center. The kernel predicts a conflict with M101. In panel 04 choose **North** or **Wait 4 s** (hold).
3. Press **Start**. Look for the red marker on panel 02 around 00:24. A red marker counts a separation or storm rule violation. It does not indicate a crash.
4. Toggle **Pause on request** to pause the shared clock for new requests. Otherwise eight simulated seconds without a response cause another two seconds of waiting. Faster playback shortens real response time.
5. Click a time in the decision log or drag the slider to replay recorded answers. The undo button below the radars returns to the most recent answer. Revising history clears later answers. Restart or switch scenarios to clear the run.

```mermaid
flowchart TD
  A[Shared arrivals and weather] --> B[01 First geometrically valid route]
  A --> C[02 Network alone]
  A --> D[03 Network and kernel]
  A --> E[04 Network and kernel]
  B --> F[Compare exits, queue, mean delay, violations and vetoes]
  C --> F
  D --> F
  E --> F
```

## How the comparison works

The scenarios have 22, 28 or 36 requests. Each controller gets its own first-in, first-out queue. A flight crosses the sector at one fictional altitude in 36 simulated seconds via the north, center or south waypoint. Accepted routes stay fixed. Traffic and storms are identical inputs. The four states can diverge after the first different choice.

All policies try center, north, south, in that order. A policy with no candidate waits two seconds. Controller 01 tests each candidate geometrically. Controllers 02–04 use the same frozen 5 → 8 → 1 classifier to find the first route scoring below 0.5 against every overlapping flight and storm. In 02 only, a separate observer measures violations without blocking execution.

```mermaid
flowchart LR
  N[Neural proposal] --> G{Continuous check}
  G -->|Pass| A[Admit]
  G -->|Veto in 03| W[Retry after 3 s]
  G -->|Veto in 04| H[Request operator]
  H -->|Route| R{Recheck at current time}
  R -->|Pass| A
  R -->|Fail| H
  H -->|Hold| D[Retry after 4 s]
  H -->|Timeout| T[Retry after another 2 s]
```

The network receives the two smallest normalized distances sampled every eight seconds plus the endpoint, direction, obstacle type and overlap duration. Run `node train.mjs` to regenerate the bundled weights locally from 40,000 seeded synthetic examples labeled by geometry. The simulation does no online training. The generated traffic and model use separate seeds.

The kernel splits overlapping trajectories at every turn, then minimizes relative distance on each linear piece including endpoints. A distance below 46 invented units between aircraft or below the active storm radius counts once per pair at closest approach. Mean delay includes elapsed waiting for pending arrivals, excluding transit time. Vetoes count blocked proposals, including retries. They are not a count of avoided incidents.

## What this shows, and what it does not

These are original educational scenarios. The experiment illustrates missed encounters, the cost of a veto and the effect of a human response. Delay also depends on the retry rules. A run with no operator measures the timeout policy. Three fixed cases cannot establish whether humans, neural networks or conventional algorithms generally perform better.

The sector has exact state, perfect weather forecasts, instantaneous decisions and no in-flight intervention. This toy is unsuitable for flight planning, operational use or controller training.
