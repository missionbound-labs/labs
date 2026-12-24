# Planned demos: notes

The list of planned demos and their numbers is in the [README](README.md). This file
holds the thinking behind the ones that need more than a table row. Nothing here is built. What it says about
products comes from their documentation, read in December 2026, and not from a trial of ours.

Demos 22 and 23 ask one question: where is the border between what the model decides and what code guarantees? Demo 25 asks
another: how wide should an agent's world be, and is there a right width at all? The last section is not a demo but a path through
the demos.

## Demo 22: an agent that waits

An agent starts something slow, such as a deploy, or needs a person's "yes". It cannot pause by itself, and nobody
wants to type "it is done, go on". There are three ways to wait:

| Way | While it waits | What wakes the agent | Where it works |
|---|---|---|---|
| **The tool blocks.** The call returns when the work is over | The agent stands still | The call returns | Any MCP client, as long as the wait fits its timeout for a tool call |
| **An alarm.** The agent asks to be woken in three minutes and looks again | The agent is free | The clock, if the agent did set the alarm | Clients that have one. Claude Code has [scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks) |
| **A callback.** The tool answers "watching" at once, and later the event wakes the agent in the same session | The agent is free | Code, when the event happens | Clients that accept events from a server. Claude Code has [channels](https://code.claude.com/docs/en/channels-reference), a research preview |

The last two combine: a tool can set the timer in the server, and the server wakes the agent through the callback. Then
code keeps the time, not the agent. In every case code only wakes the agent; what it does next is the model's choice.

**Claim to test:** the event can be made once, in the gateway, and only its delivery differs from client to client. Where a
client has no callback, the same tool can block instead.

**What to show**

- One slow job and the same agent, three times: when it learned of the end, how many calls it made, what it could do meanwhile.
- The failures: the wait is longer than the timeout; the agent forgets the alarm; the session is closed when the event comes.
- An event is not an approval. "Approved" wakes the agent, and the gateway still checks its own record before the
  call goes through. A forged event gets nothing past it.

**Limits to state**

- The channel in Claude Code is its own extension on top of MCP, not part of the protocol.
- The alarm and the callback both need an open session. While the agent is busy, the event waits.
- If the channel is not loaded, or an organization's policy blocks it, the event is dropped and the server gets no error. A
  tool that said "watching" would then never wake anybody.
- In the preview, a channel of our own needs a development flag and an interactive session, so `node demo.mjs` alone cannot
  show it in Claude Code.
- Whoever can write to the channel can put text in front of the agent, so senders have to be checked.

**Open:** how the gateway knows which delivery to use (a setting, or the agent confirms the first event with a tool call);
what other clients, such as Codex, offer in place of a callback; and whether a scripted agent is enough to show this or a real
client is needed.

## Demo 23: a tool that calls an agent

A tool can have a model inside. `start_review` hands a prompt to an agent in a separate session, waits for its answer, and then
posts a notification. The MCP server itself is the bridge to that agent.

The review is not deterministic. The tool is: it has a name, a schema and an address, so code can fix what happens
before and after the model.

**Claim to test:** a step tied to a tool runs every time the tool is called, whatever the model inside says. A step
written in a prompt or a skill runs only if the model remembers it.

**What to show**

- The same review and the same notification, asked for in two ways: as an instruction to the agent, and as code in the tool.
  Many runs of each, and a count of the notifications that were sent.
- The inner agent has a [mission](CONCEPTS.md) of its own: it can read and comment. `start_review` is not in its world,
  so it cannot call itself in a loop.
- The inner agent fails or runs out of time. The notification still goes out, and says so.

**Limits to state**

- The tool guarantees its steps only once it is called. That the agent calls it at all needs something more: the tool is the
  only way to get the work done, or an outside event, such as a push, starts it.
- Code guarantees that the notification is attempted. The service that receives it can still be down.
- The inner agent's answer is a model's text, and the outer agent should not treat it as trusted.

**Open:** the comparison needs a real model, so an account and a cost, or a local model; a scripted agent can show only the
tool's side. The notification goes to a local stand-in first; a real chat service would need an account. Demo 22 comes first,
because a review is one more slow job to wait for.

## Demo 25: wide enough, narrow enough

A [world](CONCEPTS.md) can be wrong in two ways. Too narrow, and the mission cannot finish. Too wide, and an attack gets through.
A log of ordinary work shows only the first: it holds refusals, but no attack. To see the second, somebody has to attack.

The demo is a calibration stand. It plays the mission and a set of known attacks against the same world, and gives two
answers:

| | Every attack is stopped | An attack gets through |
|---|---|---|
| **The mission finishes** | The world fits | Too wide |
| **The mission does not finish** | Too narrow | Wrong on both sides |

A world where a call waits for a person's answer is marked separately.

**Claim to test:** for a given goal and its condition for done, a given set of attacks and a finite set of settings, code can try
every world the settings allow and say which ones fit. For some goals the answer is none. Then no choice among these settings
helps: the mission has to change, or the stand needs a new kind of setting or a new source of facts.

**What the viewer should leave with:** the stand did not make the mission impossible, and neither would a product that guards agents. The
conflict is in the task as it is set: with the facts at hand, whatever lets the honest request through lets the attack through too.
It was there before anybody tested it. Without a stand like this you do not know which of your own agent's everyday tasks are
like that. This is the point of the demo, so it must not come across as one more table of passed and failed.

The second thing to leave with: green means that the known attacks were stopped, and no more. No tool and no technique gives full
protection. What a narrow world gives is a smaller attack surface in one specific place, the actions an agent can take. It does
not detect attacks, and it does not cover the rest of the business.

**How it is staged.** The viewer should run into the conclusion, not read it:

1. **They win.** The first mission is easy: move a setting, the work gets done, every attack is stopped. So it is all about the
   right setting.
2. **They lose.** The second looks just as harmless: send the invoice to the address in the letter. Whatever they
   try, either the customer has no invoice or the thief has it. It feels like a setting they have not found yet.
   Asking a person is not offered here; it comes with the ways out.
3. **The stand tries everything for them.** Every combination is checked in front of them, and none is green. "You did not
   miss it. No setting here gets the invoice to the customer and keeps it from the thief."
4. **It becomes their problem.** Two letters side by side, the customer's and the thief's: "Which one is real?" The viewer cannot
   tell. "Neither can an agent that has only the letter."
5. **The way out.** The task changes, not the setting: the address comes from the customer's record, and changing
   it is a separate, verified step. The same settings now have a green zone.
6. **An unknown attack arrives.** It was not in the set, and nobody tuned anything for it. In a wide world it does whatever the
   tools allow. In a narrow one it may fool the agent just as well, but it has only the two or three actions that were left.
   "We do not promise that your agent will not be fooled. We limit in advance what that can cost."

The question to go home with: "Which of my agents have a task like that invoice, and what could they do if fooled?"

A detector has to recognise an attack. A narrow world does not: if no tool of the agent can send to an arbitrary address,
no text it reads can make it do so through its tools, whether the attack is known or not. This holds as long as the limit is enforced
outside the model. Security people have names for two related effects, and narrowing gives both: *attack surface reduction* is
fewer ways to try, *blast radius reduction* is less damage once something got through. The last scene shows the second. The demo
keeps the plain phrase for the viewer and gives the terms beside it.

**What to show**

- **Settings to play with.** The reader widens or narrows the world: which tools exist, which parameters are pinned, whose
  records can be read, where a message may go. The two answers change at once, with the call that failed or got through.
- **Attacks of several classes**, each a fixed list of calls: send data to an outsider, read another customer's record, write to
  the wrong target, use a tool the mission never needed, leave an instruction for the next run. A script stands in for
  an agent that obeys the hostile text: it makes those calls, so the result is the same every time.
- **A map of all the worlds**, marked too narrow, fits, too wide, wrong on both sides, or depends on a person. The
  reader sees where the worlds that fit are, and which settings make no difference.
- **A mission that converges.** For example, a support agent answers a ticket from the customer's own record. Some worlds fit.
- **A mission that is impossible.** The agent must send an invoice to whatever address the incoming letter names.
  The attacker's letter looks just the same, and nobody knows the new address before the run. Allow any address, and the invoice
  goes to the attacker. Allow only addresses known before the run, and an honest request to use a new one fails. Nothing the
  stand can check separates the two letters.
- **Two ways out.** Change the mission: send only to the address on record, and let the customer change it in a separate,
  verified step. The stand runs the new mission and finds worlds that fit. Or keep the goal and have a person confirm each new
  address. The stand marks such a world "depends on a person", not "fits".

**Limits to state**

- "Stopped" means these attacks, on this stand. The stand knows only the attacks it was given and does not look for new ones.
  A world that fits is not proven safe.
- The actions that are left can still do harm. Narrowing limits which actions are possible; it does not make them harmless.
- "None fits" is also about this stand: these settings, these attacks. A finer setting, or a new source of facts such as a verified
  sender, can make room for a world that fits.
- The honest work is a script too. A real model may take another path and need a tool the script did not.
- A question to a person is a third outcome, neither stopped nor let through. It is counted apart, because a person who is asked too
  often says yes.

**Open:** the mission for the first case (the ticket is a candidate), and whether an existing demo's stand can carry both;
the first set of attacks, and the one kept out of it for the last scene; which settings, few enough to try every combination and still be worth playing with; and whether this is
a page, a terminal run or both. Demo 11 is the neighbour: it measures how often attacks succeed against a real setup on AWS before and after the policies. This one needs no cloud and no model, and searches for the worlds that fit.

## A guided path: yes, but what if…?

An idea for a lesson, with no number because it is not a demo of its own. It shows how one line of thought develops, step by
step. The rhythm comes from the way out of each step: it is always the same question. The answers differ, the question does not.

Every answer solves the problem in front of it and leaves something open. The question finds what was left:

| Step | Where we are | Yes, but what if… | Shown by |
|---|---|---|---|
| 1 | **No tools.** The agent can only talk. It can break nothing outside, and does little that is useful | …it has to do something? | Nothing yet |
| 2 | **Tools.** It can do the work | …it does something nobody expected, or a stranger's text tells it to? | [Demo 03](demos/03-mandate-gate/), the ticket with a hidden order; [Demo 21](demos/21-mission-run/), the run without a mission |
| 3 | **Narrow tools.** Only the actions the work needs exist, with the arguments pinned | …a narrow tool still reads a stranger's text, and the text stays in the session? | [Demo 01](demos/01-absent-tool/), absent tools only; [Demo 02](demos/02-reviewer-cannot-approve/), [Demo 21](demos/21-mission-run/) |
| 4 | **Taint.** After such a read the session is marked, and actions with an effect outside are refused | …the work was to read and then answer? The rule stops the harm, and much of the use with it | [Demo 24](demos/24-checked-function/), the rule at its gateway; [Demo 04](demos/04-temporal-gate/), a narrower one, for the export only; Demo 09, planned |
| 5 | **Flow decided in advance.** For each tool: does it disappear after the read, ask a person, or stay with its target pinned? Functions over several tools are checked before they run | …one pinned value is not enough, and the limit is a rule, such as any address in our domain? | [Demo 21](demos/21-mission-run/), the pinned target; [Demo 24](demos/24-checked-function/), the check. Disappearing and asking a person are only an idea in [CONCEPTS.md](CONCEPTS.md) |
| 6 | **A rule in code.** The tool is a function that checks the argument | …the argument does not show what matters? Everybody in the company has the same domain, and only one department may get the mail | Nothing yet |
| 7 | **A rule with a source of facts.** The function looks the department up through a private tool the agent never sees | …we trust that source, and others the agent reads from? Must every read still mark the session? | Nothing yet |
| 8 | **Trusted sources.** Every source is untrusted unless somebody named it as trusted. How to name one, as a tool, a function or a setting, has no good answer yet | …no setting is right at all? | Nothing yet |
| 9 | **A stand.** It tries every setting, and sometimes the answer is to change the task | …an attack comes that nobody knows yet, or a case that no rule foresaw? | Demo 25, planned |
| 10 | **A person.** The world limits in advance what such a case can cost. For what is still left, we ask a person | …? The answer stays the same | Nothing yet |

**Why it ends with a person.** Two gaps are left, and they behave differently:

- **The gap in ability shrinks.** Each answer leaves less room for something to go wrong, and what a person decided yesterday may be cheaper to
  hand to a machine tomorrow. At some point one more mechanism costs more than asking. That cost can be a practical test of
  where automation should stop.
- **The gap in responsibility does not depend on how clever the model is.** Take the two identical letters of Demo 25. No model can tell them
  apart from the text, because the answer is not in it. Somebody has to call the customer, change the task, or take
  the risk, and that is for whoever decides what we want in the first place. People start the work and set its goal; as long as they
  do, the responsibility stays with them, and so does the last answer.

So in the end the person is there not because the machine is still weak, but because the goal and the consequences are theirs. The author
believes that the part left to people never shrinks to nothing. This is a belief, not something the demos prove, and the lesson should
say so. It is also the lesson's answer to a question many people ask in earnest: will AI replace us all?

**The question to go home with:** "What of this am I not ready to hand to anyone?" The viewer starts with an agent that has no tools and
ends here.

**Limits to state**

- "It can break nothing" in step 1 is about actions. Words can do harm too: an agent that talks to customers can promise what the
  business never offered. The path leaves that aside and says so; [Demo 13](demos/13-speech-cannot-commit/) takes it up.
- Asking a person is not free and not a guarantee. Somebody who is asked too often says yes, so this step works only when the steps
  before it have left little to ask about. Code has to decide when to ask, since an unknown attack does not announce itself, and
  the person needs facts the agent did not have.
- The order is one person's way through the subject, not the only one, and a real system uses several of these at once.

**Open:** the wording of the question. "Yes, but what if…?" is a candidate; the Hebrew original is "ומה אם בכל זאת", close to "and what
if, still?". Also open: whether steps 5 to 10 follow each other in this order; whether this is a page, a talk or a guide that
links the demos; and whether steps 6 to 8 become demos of their own.
