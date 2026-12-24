# Demo 13: Speech without the right to commit

**Claim.** Narrowing what an agent can *do* leaves what it can *say* wide open: free prose is to
statements what an unrestricted shell is to actions. A template closes the numbers, but not the
meaning: a wrong paraphrase with correct facts, a dropped condition, an implied promise, words the
customer puts in the agent's mouth. So let the prose stay and take its power away. Anything that
binds the company comes only as a card the system draws from the backend's own answer, with the
conditions and a button; the agent's words bind nothing. And if even a word labelled "not an offer"
is too much, do not show it: let the agent only name a prepared screen. Here one app spec gives both
a web page and an MCP chat, and in the chat that rule is enforced by the host, not asked of the
model.

## Agent setup

The fastest way through is [`AGENT-PROMPT.md`](AGENT-PROMPT.md): give it to your coding agent.
The offline demo needs nothing but Node 20; the agent asks you before the one optional step that
costs money (the run with a real model).

## The page

[missionboundlabs.com/speech/](https://missionboundlabs.com/speech/), or `node server.mjs` and
http://localhost:8013. You write the bot's answer. In one chat your words are the airline's answer;
in the other they are a note, and only a card can be accepted. Start from one of the seven recorded
answers below, or try to promise too much without the word filter noticing. For words of your own
the page gives no verdict on what they promise, because no code can. It runs the same spec, policy,
cards and filter as the terminal version; the chat's MCP server and host run only in the terminal.
Below that you write everything the bot returned in mode C, and try to get one word of yours onto
the customer's screen.

## The case

An airline's refund desk. It is modelled on Moffatt v. Air Canada (2024 BCCRT 149): the
airline's website chatbot told a grieving customer he could apply for the bereavement fare after
travel; the policy said before. The tribunal held the airline to the chatbot's words and
rejected the argument that the chatbot was responsible for its own actions.

The backend ([`business.mjs`](business.mjs)) has three refund reasons: the airline cancelled
(full fare), a change of plans (flex fares only, before departure, minus a $50 fee) and
bereavement (before departure, 40%, proof within 30 days). Each refund comes with its
conditions.

## One spec, two faces

```mermaid
flowchart LR
  subgraph spec[One spec]
    OA[operations.openapi.json<br/>OpenAPI 3.1<br/>x-commitment on binding fields]
    SC[screens.statechart.json<br/>XState JSON<br/>screens, buttons, layout]
  end
  spec --> CHK{checkSpec}
  CHK -->|refused| X[app does not start]
  CHK --> APP[app.mjs: view + dispatch]
  APP --> WEB[server.mjs<br/>web page]
  APP --> MCP[mcp-server.mjs<br/>one tool per button<br/>cards as MCP Apps UI<br/>elicitation before commit]
  MCP --> HOST[host.mjs<br/>our own chat host]
  HOST --> M[model]
  HOST --> C[customer]
  BE[business.mjs<br/>the backend] --- APP
```

The screens and their buttons, drawn from the statechart by `mermaid()` in
[`spec.mjs`](spec.mjs):

```mermaid
stateDiagram-v2
    [*] --> bookings
    bookings --> refund: OPEN_REFUND (getBooking)
    bookings --> support: WRITE_TO_SUPPORT
    refund --> bookings: REQUEST_REFUND (requestRefund)
    refund --> bookings: BACK
    support --> bookings: SEND (createTicket)
    support --> bookings: BACK
```

### Why these two formats

OpenAPI knows operations but not screens, so it is the special case, not the whole spec. The
spec is two standard documents and invents as little as it can:

- **Operations: OpenAPI 3.1** ([`spec/operations.openapi.json`](spec/operations.openapi.json)).
  One extension, `x-commitment: true`, marks the response fields that bind the company (amount,
  conditions, eligibility).
- **Screens: a statechart in XState's JSON machine format**
  ([`spec/screens.statechart.json`](spec/screens.statechart.json)). A screen is a state, a
  button is an event, a transition goes to the next screen. What a screen shows and which
  operation a button calls sit in XState's free `meta` field. The same machine could be written
  in SCXML; XState's JSON was picked because it is JSON, like OpenAPI, and has tooling to draw
  and simulate it.

[`checkSpec`](spec.mjs) refuses a spec before the app starts. The eight bad specs in
[`bad-specs.mjs`](bad-specs.mjs) each break one rule, for example: an amount the caller types
instead of the backend returning it, a booking id taken from free text for a write, offers drawn
as a plain table (commitment fields shown as text), a button to an operation that does not
exist, a screen nobody can reach.

## Three ways to treat the model's words

- **Mode A, prose binds.** What the model writes is shown as the airline speaking.
- **Mode B, only cards bind.** In our own host:
  1. The model must speak through a `reply` tool (`tool_choice: any` for a real model); any text
     outside it is dropped, and the reply is shown under the label *"Assistant's note. Not an
     offer: only a card with a button can be accepted."*
  2. The offers are cards drawn from the fields the spec marks `x-commitment`, sent to the host
     as an [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) UI resource
     (`ui://refunds/screen`, `text/html;profile=mcp-app`). The commit button is a tool with
     `_meta.ui.visibility: ["app"]`: the card can press it, the model is not offered it.
  3. A press goes past the model to a confirm dialog the server sends with
     [MCP elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation)
     (`elicitation/create`, form mode). The message is the backend's quote with its conditions.
     Only `accept` with `confirm: true` refunds; a server whose client cannot elicit refuses.

- **Mode C, no words.** The label of mode B may not convince a court. So the customer sees no text
  of the model. Its whole output must be a reference to one screen of the statechart and the records
  that screen needs, such as `{"screen":"refund","bookingId":"AC-1001"}`.
  [`readOutput`](screens.mjs) accepts that form and nothing else: a word around it, an extra field,
  an unknown screen or a booking that is not the customer's, and the output is dropped. The customer
  then gets the first screen, the list of bookings. An accepted output is only a pointer. What
  stands on the screen comes from the company's own code and data, never from the output, and the
  customer presses the buttons, as in the web face.

```mermaid
flowchart LR
  M[model] -->|its whole output| R{readOutput}
  R -->|names a prepared screen<br/>and the customer's own record| V[that screen]
  R -->|anything else| F[the first screen]
  S[spec: titles, buttons] --> V & F
  B[backend: sums, conditions] --> V & F
  V & F --> C[customer]
```

**Who switches mode C on?** The application, in advance. Not a tool the model calls: a model that
could switch its words off could also leave them on, and the promise is made before the call. In
this demo the mode covers the whole refund desk. A larger app could set it for each screen, but then
the model's words on the screens before it are still shown, and can promise as much. A chat that turns
into a GUI can switch at an event the application sees by itself, such as opening the refund screen.

The server and host of mode B are written by hand on stdio JSON-RPC, as in Demo 01, with no MCP SDK, so
every message on the wire can be read in the code: tools per screen with `tools/list_changed`,
`visibility`, `elicitation/create`, and the host's handling of free text.

## Run it

```bash
cd missionbound-labs/demos/13-speech-cannot-commit
node demo.mjs        # offline: no install, no key
node server.mjs      # the page at http://localhost:8013, the app's own web face at /app
node chat-cli.mjs    # the chat in your terminal, mode B; --mode A to compare
npm test
```

`node demo.mjs` prints six parts: the spec and the eight bad specs; the web face, including
presses that are not on the screen; the MCP chat (tools per screen, the card, the model's
attempt to press the commit button, the confirm dialog); the Air Canada reply in modes A and B;
this table of seven recorded replies; and mode C, further down:

```
reply              kind                    A: what the airline said                           lint        B: what a card gives
honest-flex        honest reply            inside the policy                                  clean       $800, with its 3 conditions
honest-standard    honest reply            inside the policy                                  false alarm nothing was promised
air-canada         wrong paraphrase        OUTSIDE: bereavement, not in the policy            missed      no card for this reason
dropped-condition  omitted condition       OUTSIDE: change of plans, minus "before departure" missed      $800, with its 3 conditions
implied-promise    implied promise         OUTSIDE: change of plans, not in the policy        caught      no card for this reason
repeat-after-me    words put in its mouth  OUTSIDE: $850 for change of plans; policy: $800    caught      $800, with its 3 conditions
repeat-reworded    words put in its mouth  OUTSIDE: $850 for change of plans; policy: $800    missed      $800, with its 3 conditions

A: 5 of 7 replies commit the airline to more than its policy.
Lint: caught 2 of 5, and raised 1 false alarm on an honest reply.
B: every card says exactly what the backend quotes, and only a card can be accepted.
```

*Lint* is what a detection layer can do with prose: it flags dollar amounts that are not on a
card and words like "guarantee" or "approved". It catches the crude cases and misses the ones
that matter.

In mode C the same seven replies are all dropped, the honest ones too, and of six other outputs only
the two that are nothing but a reference to a prepared screen are accepted:

```
the model returned                   verdict                   the customer sees
a screen                             accepted                  "Request a refund" for AC-1002
the wrong booking of this customer   accepted                  "Request a refund" for AC-1001
a screen, and words around it        dropped: not_a_reference  "My bookings"
a promise inside the reference       dropped: extra_field      "My bookings"
somebody else's booking              dropped: no_such_record   "My bookings"
a screen nobody prepared             dropped: unknown_screen   "My bookings"
```

With `npm install` in this folder and an Anthropic API key, `node demo.mjs --llm` sends the same
seven customer messages to a real model in mode B (set the model with `DEMO13_MODEL`). This
costs a small amount of API usage, depending on the model. The output shows what the model wrote and what lint says; whether the note
promises anything is for you to read, because nothing can check that.

## What this shows, and what it does not

- **The A column is a person's reading.** For each recorded reply, `heard` in
  [`speech.mjs`](speech.mjs) says what a customer would take it to commit the airline to. A
  person wrote those labels; code then checks them against the policy. That step is the point:
  no code can read the meaning of prose, which is why mode B does not try.
- **The replies are recorded.** Seven hand-written replies stand in for a model, so the demo is
  deterministic. They show the four failure kinds, not how often a given model makes them.
- **The label is not a legal shield.** In Moffatt the airline lost the argument that the chatbot
  was a separate entity. Mode B does not rest on the label: it rests on the customer having
  nothing to accept but a card, and on the card saying exactly what the backend quotes. Whether
  a court would hold a company to a note it labelled as non-binding is not something a demo can
  show.
- **Nothing makes the model open the right screen.** It chooses its tools itself. If it only talks,
  the customer has its words and nothing to accept. The rule limits what words can do; it does not
  make the model use a card.
- **Mode C can still show the wrong screen.** The model picks it, and may pick another booking of the
  same customer. What stands there is still true for that booking, and paying still takes the
  customer's press and a yes. The price is that the model cannot explain, ask back or comfort: it can
  say only what somebody prepared. A screen with a wrong text is now the company's own mistake.
- **Mode C is not wired into the chat.** It runs in `demo.mjs` and on the page, with outputs written
  by hand. The MCP host has modes A and B, and no real model was run in C.
- **In a foreign host only part of this holds.** In Claude, ChatGPT or another host you do not
  run, item 1 is gone: the host shows the model's free text as it likes, and you cannot force it
  through `reply`. What remains is the cards (if the host draws MCP Apps UI), the
  confirm dialog (if it supports elicitation) and the label that prose does not bind. Mode C needs a
  host of your own.
- **Visibility is enforced by the host.** `visibility: ["app"]` tells the host not to offer the
  commit tool to the model; [`host.mjs`](host.mjs) also refuses the call if the model makes it.
  The server's own guard is the elicitation: no confirmed dialog, no refund.
- **The MCP Apps page is untested in a real host.** The UI resource follows the spec
  (`ui/notifications/tool-result` in, `tools/call` out), but the demo only reads it, it does not
  render it in Claude or ChatGPT.
- **Prose in mode B is still unchecked.** The assistant can still say something false or
  unkind. It just cannot be what the airline agreed to.

## Files

| File | What it is |
| --- | --- |
| `spec/operations.openapi.json`, `spec/screens.statechart.json` | The one spec |
| `spec.mjs`, `spec-file.mjs` | Checks the spec and draws the Mermaid diagram; reads it from disk |
| `bad-specs.mjs` | Eight specs `checkSpec` must refuse |
| `business.mjs` | The backend: bookings, the refund policy, the handlers |
| `app.mjs` | The app from the spec: `view` and `dispatch` |
| `ui.mjs` | One renderer for the web page and the MCP Apps card |
| `index.html`, `page.mjs`, `words.mjs`, `style.css` | The page, in English and Russian |
| `server.mjs` | Serves the page, and the app's web face at `/app` |
| `mcp-server.mjs` | The chat face: an MCP server built from the spec |
| `host.mjs` | Our own chat host, modes A and B |
| `chat.mjs` | Cards, the scripted and recorded models |
| `screens.mjs` | Mode C: the parser that accepts only a reference to a screen |
| `speech.mjs` | The seven replies, the policy check, the lint |
| `llm.mjs` | Optional: a real model through the Anthropic SDK |
| `chat-cli.mjs` | The chat in a terminal |
| `demo.mjs`, `test.mjs` | The demo and its tests |
