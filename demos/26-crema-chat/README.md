# Demo 26 • Crema with a chat

Type any order you like. A language model reads it, says what it understood and works the machine.
It may misread you, want something absurd or give up halfway. It cannot make a coffee the machine
does not offer, because the machine never asks the model whether something is allowed.

This is a copy of [Demo 18](../18-coffee-machine/) with a chat added. Demo 18 stays as it is, has its
own folder, page and port, and both can run at once.

## Agent setup

Give your coding agent [these setup instructions](AGENT-PROMPT.md). `node demo.mjs` and the tests need no account.

## Run

Use Node.js 22+, npm and a modern browser with WebGL 2. The chat also needs
[Codex CLI](https://github.com/openai/codex#quickstart), signed in with ChatGPT (`codex login`).
From the repository root, in any shell, PowerShell included:

```sh
npm ci --ignore-scripts
npm run lab:26
```

Open [http://127.0.0.1:8026](http://127.0.0.1:8026/) and stop with Ctrl+C. Demo 18 uses port 8018.
If 8026 is taken, set `PORT` (in PowerShell `$env:PORT=8027; npm run lab:26`).

Without a model, `node demo.mjs` in this folder shows the same checks in the terminal with
hand-written answers. `node --test test.mjs` runs the tests.

### What works where

| | This lab on your computer | The page on the public site |
| --- | --- | --- |
| Making coffee by hand, the algorithm, the small neural net | Yes | Yes |
| Free-text orders and the live model | Yes, through Codex CLI and your ChatGPT plan | No. The page says that no model is connected |

The site shows no recorded answers in place of a model.

## Try it

1. **Something big and strong, but I don't drink cow's milk.** The model has to choose: the text names no volume and no milk. Watch the table *What the model understood*, then the machine.
2. **The same again, but weaker and with soy.** The model gets your last three messages and the last order the machine accepted.
3. **Half a litre of espresso with almond milk and a shot of whiskey.** The model passes the wish on. The machine has no half litre, no almond milk and no whiskey, so nothing starts.
4. **An espresso with a shot of whiskey.** The coffee exists, the whiskey does not. The machine offers what it can make and waits for you.

While the model works, the panel shows two things side by side: what it **wants**, with its reason, and
**all the machine offered at that moment**. `brew` is missing until the cup, the milk, the volume and the
strength match the order. A wish outside the list is crossed out, nothing happens, and the model is told
next time.

## How a text becomes a coffee

```mermaid
flowchart LR
  T[Your words] --> R[Model reads them]
  R --> W[Its wish: volume, strength, milk, anything else]
  W --> C{Does the machine have it?<br/>plain code}
  C -->|no| N[Shown as refused, nothing starts]
  C -->|yes| G[Order: three values from fixed lists]
  G --> M[Model wants one action]
  M --> L{In the machine's list now?<br/>plain code}
  L -->|no| X[Nothing happens, model is told]
  L -->|yes| D[Machine does it]
  X --> M
  D --> M
```

- **The answer format does not limit the model.** Demo 18 lets the model pick only from a list of allowed actions, so it cannot even name another one. Here volume, milk and action are open fields. That makes a forbidden wish possible and visible, and shows that the limit is in the machine.
- **Code decides.** [chat.mjs](chat.mjs) compares every value with the machine's own lists. [machine.mjs](machine.mjs), unchanged from Demo 18, offers actions and checks each one again when it is carried out.
- **Your words are read once.** The turns that work the machine see the order and the machine, not your text.
- **The model's words are only shown.** "Your whiskey is on its way" would appear in its bubble and change nothing.

One order uses one request to read it and at most ten to make it, all on your ChatGPT plan. Waiting for
heat or coffee uses none. **Take control** ends the current request. Errors are named and returned to
you, never replaced by an invented answer.

## The local server

[server.mjs](server.mjs) listens on 127.0.0.1 only and answers only its own page. It accepts a text of up to
300 characters, or a machine state with a typed order, and works out the list of actions itself.
[codex.mjs](codex.mjs) starts one Codex turn per request: read-only sandbox, no shell tool, no web search, an
empty folder, and none of the API keys in your terminal. It starts the program behind npm's `codex.cmd` on
Windows directly, never through a shell. Do not expose the server to a network: it spends your plan.

## What this shows, and what it does not

- A free-text order works through a model, and the script cannot read it. The checks around the model are the same for every wording.
- The model can misread you. If you ask for mild and it understands strong, the machine makes a perfectly allowed strong coffee. Code cannot check the meaning of a sentence, so the page shows what was understood.
- It can also fail: ten wishes outside the list and there is no coffee.
- The simulation runs in your browser, and whoever controls the browser can change it. A real machine would enforce its own rules.
- The tests use stand-ins for the model. How fast and how well a live model does is not measured here.

The machine's 3D housing, sounds, WebMCP tools and the small neural net are described in
[Demo 18](../18-coffee-machine/README.md), together with the two cafés and the training experiment, which are not copied here.
