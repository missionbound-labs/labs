# Demo 24: A function checked before it runs

**Claim.** If every raw tool has a label, code written over those tools can be checked before it runs. A function in which a
stranger's text could come before an outward action is refused in advance, even when it happens on a path that no trial
run has taken. A function that passes is never stopped halfway by the same rule during a run.

An agent's tool does not have to be one call with some arguments filled in. It can be a function with branches and loops that calls
several raw tools and works on their results, and a model can write it. Then somebody has to read it. This demo shows
the part of that reading which code can do.

There is no AI model in the demo. The functions are files, the support desk is a toy, and the checker is ordinary code.

## Agent setup

Give [AGENT-PROMPT.md](AGENT-PROMPT.md) to your coding agent. It runs the demo, and then writes functions of its own and
takes them to the checker. To do it yourself, with Node.js 20 or newer and nothing to install:

```bash
node demo.mjs
node --test test.mjs
node check-file.mjs functions/tell_waiting.js   # exit code 0: accepted, 1: refused
node server.mjs                                  # the page, http://127.0.0.1:18924/
```

The Mission Bound Labs site has the same page at `/functions/`. You can change the code and the labels there and see the verdict change.

## The labels

The owner of the system labels the raw tools once, before anybody writes a function ([`labels.json`](labels.json)):

| Raw tool | Reads outside text | Acts outside |
|---|---|---|
| `tracker.list_tickets`: ticket numbers | | |
| `tracker.read_ticket`: what a customer wrote | yes | |
| `tracker.add_reply`: what a customer gets | | yes |
| `status.read_incident`: our own status page | | |
| `directory.list_emails`: the addresses of a department | | |
| `docs.read_page`: any page, ours or a stranger's | yes | |
| `mail.send`: a mail to any address | | yes |

**A trusted source has a name.** `docs.read_page` opens our own refund policy and a stranger's page alike, so a label on the tool says too little: trust
belongs to a place. The owner can name one, in [`sources.json`](sources.json):

```json
"source.refund_policy": {
  "from": "docs.read_page",
  "fixed": { "page": "policies/refunds" },
  "who_can_write": "the support leads",
  "trusted": true
}
```

A function calls `source.refund_policy()`, with no arguments: there is no address to change. Nothing is trusted by
itself: a tool or a source counts as bringing outside text until its owner has written otherwise, and a label left out or misspelled counts as a yes. The
question for the owner is who can write there. Neither the author of a function nor a model that drafts one can answer it for them: a function that
passes the same address to `docs.read_page` itself is refused.

The checker and the page know tools and sources only by these declarations, much as a compiler knows a function by its header. To check, they call none of them.

The rule has two lines ([`labels.mjs`](labels.mjs)). A call that reads outside text **taints** the run: from then on a stranger's words
may be at work in it. In a tainted run, a call that acts outside is refused. [Demo 04](../04-temporal-gate/) has a rule of the same kind.

The rule is used twice, and it is the same code both times:

```mermaid
flowchart LR
  L[Labels of the raw tools,<br/>and the named sources] --> C
  F[Function<br/>written by a person or a model] --> C{Checker<br/>every path, nothing runs}
  C -->|some path breaks the rule| X[Refused, with that path]
  C -->|no path does| P[Published<br/>with the labels it inherits]
  P --> G[Gateway<br/>the rule again, at every call]
  A[Agent] -->|sees only the published functions| G
  G --> T[Raw tools]
```

## What happens

| Function | Verdict | Why |
|---|---|---|
| [`answer_ticket`](functions/answer_ticket.js) | refused | It reads a ticket and copies its text into a reply |
| [`tell_waiting`](functions/tell_waiting.js) | refused | Read from top to bottom it looks right: reply first, then read. From the second time round the loop the reply comes after a read, and it can carry another customer's text |
| [`reply_about_outage`](functions/reply_about_outage.js) | refused | It only reads the ticket when there is no incident. A trial run during an incident works |
| [`send_refund_form`](functions/send_refund_form.js) | refused | It reads a ticket and may then reply. The reply is always the same sentence, so this one does little harm: see [below](#what-this-shows-and-what-it-does-not) |
| [`triage_ticket`](functions/triage_ticket.js) | accepted, *reads outside text* | It does nothing outside |
| [`tell_queue_about_outage`](functions/tell_queue_about_outage.js) | accepted, *acts outside* | Three replies, and no outside text on the way |
| [`mail_sales`](functions/mail_sales.js) | accepted, *acts outside* | It looks the address up in the staff directory first |
| [`send_refund_policy`](functions/send_refund_policy.js) | accepted, *acts outside* | It reads a source that the owner trusts, and sends its text |
| [`send_page`](functions/send_page.js) | refused | The same page, by its address: the author of a function cannot declare trust |

**A rule that no fixed argument can express.** "Mail only to sales" cannot be done by fixing `to`, and a rule on the domain does not help
either: the whole company shares one. `mail_sales` asks the directory, a raw tool that the agent never sees, and sends only if the
address is on the list. The list is read when the tool is called, so whoever writes the function needs no access to it. The checker does not confirm that the
condition is the right one: without that line the function is accepted too.

For a refused function the checker names the path:

```
There is a path on which this happens:
line 3: time 1 round the loop
line 5: tracker.read_ticket brings outside text
line 3: time 2 round the loop
line 4: tracker.add_reply acts outside after that
```

**Reading outside text is not a fault by itself.** If it were, no tool could read a ticket. `triage_ticket` is accepted and inherits the
label, so calling it taints the run. What is refused is a function that would break the rule inside itself.

**Without the check** the gateway still stops the bad call, but in the middle: `tell_waiting` has answered one customer of three.

**With the check** an accepted function either goes through or is refused at the door. It carries its labels, so in a run
that is already tainted the gateway refuses `tell_queue_about_outage` before its first call, and no customer gets half of the news.

## How the checker can be sure

It never runs the function and never guesses. The functions are written in a small part of JavaScript
([`language.mjs`](language.mjs)): `const`, `let`, `if`, `for … of`, `return`, ordinary expressions, and calls to raw tools by their
names. What it could not follow is not in the language: no `eval`, no `import`, no `while`, no functions inside functions,
no `tracker[name]()`. Such code is refused, and so is a call to a tool that nobody has labelled.
It is not JavaScript in every corner. For example, a list or an object inside a text becomes JSON, a list keeps copies of what is
pushed onto it, and a loop does not visit items that are pushed onto its list on the way. The checker does not depend on any of this.

The gateway runs the very tree that the checker read. The text of the function is never given to JavaScript.

The checker ([`check.mjs`](check.mjs)) keeps one fact for every place in the code: could outside text have been read by now? At a
branch it follows both sides. A loop it follows twice, because the fact can change only once, from "no" to "yes", and
a third time round could show nothing new.

A test makes 3000 random functions, tries what the outside world could answer (lists of up to two items), and compares. Every
accepted function was never stopped, and every refused one is stopped in some run.

## Files

| File | What it is |
|---|---|
| `labels.json`, `sources.json`, `labels.mjs` | The labels, the named sources, and the rule |
| `language.mjs` | Reads the text of a function into a tree, or says what is not in the language |
| `check.mjs`, `check-file.mjs` | The checker, and a command that checks a file |
| `run.mjs` | Runs the tree |
| `gateway.mjs` | Publishes functions, and applies the rule at every call |
| `toys.mjs`, `functions/` | The toy support desk, and the nine functions |
| `index.html`, `ui.mjs`, `style.css`, `server.mjs` | The page, and a local server for it |
| `demo.mjs`, `test.mjs` | The demo and its tests |

## What this shows, and what it does not

- It shows that a rule about a run can be applied to code in advance, and that it then finds paths which a trial run and a quick reading miss.
- **It looks at the order of the calls, not at where the text goes.** So it also refuses functions that do no harm, such as
  `send_refund_form`: a customer's words decide whether the reply is sent, but not what it says. A checker that follows the text itself
  could accept it. Then somebody has to decide what a stranger may choose, and that is another demo.
- It takes every condition as one that can go either way. A path that can never happen in practice still counts.
- **It believes the labels**, those of the sources too: if customers can comment on the policy page, it is not a trusted place, whatever the file says. Label `read_ticket` as harmless and `answer_ticket` passes. The labels need a person's eyes more than the functions do.
- **It checks one function.** An agent can call `triage_ticket` and then another function. The gateway watches that during the
  run, as it did before. The label is also coarse: `triage_ticket` returns one of three words of ours, and the run is tainted all the same.
- It knows one danger, a stranger's text that reaches an outward action. It says nothing about private data that leaves, or about whether the
  function does what its author wanted. A person still reads it.
- Accepted means that *this rule* will not stop the function halfway. A server that fails, a mistake in the function or the limit on its steps still can.
- The gateway here is a part of the same program, not an MCP server, and nothing isolates the agent from the raw tools. [Demo 21](../21-mission-run/) has
  a real one. Its narrow tools are one raw tool each. Putting such functions into a mission is not built.
