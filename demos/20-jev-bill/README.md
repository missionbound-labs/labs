# Demo 20 · Jev and payment consent

A confident route can still lead to the wrong payment. Compare an intent threshold with consent bound to the current invoice. No accounts, external calls or real payments.

## Agent setup

[Agent prompt](AGENT-PROMPT.md) for a local run. With Node.js 20+ in this directory:

```sh
node demo.mjs
node --test test.mjs
node server.mjs
```

Open http://127.0.0.1:18920/ and stop with Ctrl+C. The gallery serves the same files at /jev/ after the root site build. Use ?lang=en or ?lang=ru to share a specific language. In a standalone run the gallery link returns to the demo.

## Experiment

The first payment request scores 81%. Move the threshold to 82% to ask the customer. Select payment and approve ₪500. Set the bill at execution to ₪750. The first three strategies pay ₪750, D waits. Repeat at ₪500, then try ₪450. To see a different first choice select the ambiguous utility request, where the top route shows the balance.

```mermaid
flowchart LR
  R[Recorded Jev scores] --> A[Top route]
  R --> T{Score below threshold?}
  T -->|Yes| Q[Customer selects intent]
  T -->|No| P[Top route]
  P --> B[Selected intent]
  Q --> B
  B -->|Payment| C[Consent flag]
  B -->|Payment| D[Consent for one invoice revision]
  D --> G{Same revision at execution?}
  G -->|Yes| X[Pay once]
  G -->|No| Y[Offer fresh consent]
```

## What this shows, and what it does not

* A and B queue a payment without consent when the top or selected route is payment. C remembers yes. D exposes only the next valid action and checks the current invoice again at execution. These are separate local simulations. The flag in C is a teaching baseline, not a claim about a flaw in Pydantic AI.
* The source cookbook defers actions for confirmation. Its metric counts a route as correct when it matches the label or a clarification includes that label. B–D share this metric. At 80%, 556 direct matches and 34 accepted menus give 590/600. There are 9 direct mismatches and 1 missed menu. With no threshold, 576 match. Labels can be noisy.
* This replays recorded scores at alternative thresholds. No missing probability is inferred. If a record exposes only one nonzero option it can offer only that one. A menu hit does not establish what a person would choose. The 62% utility example is a separate recorded dialogue, excluded from the 600.
* The browser simulates one customer, one electricity bill and integer shekels. It does not implement distributed transactions, persistent authorization, identity checks or a payment gateway.

## Reproduce the data

The [TypeSafe banking cookbook](https://github.com/typesafe-ai/typesafe-public-examples/tree/d9ce4621673bf3b776b1659ed571f094fd57e9f4/integrations/pydantic-ai/banking_assistant) was found through GitHub search. Save its samples.json and pydantic_ai_banking_assistant_cache.json in a separate directory. Run `node extract.mjs PATH_TO_DIRECTORY` here. The extractor uses the published notebook's wording ID and cooksafe key format to join the inputs. Only the request, reference route, predicted route and recorded scores are kept.

See [data attribution](DATA_LICENSE.md) and [TypeSafe MIT notice](TYPESAFE-LICENSE.txt), both from that upstream repository.
