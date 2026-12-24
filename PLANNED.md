# Planned demos: notes

The list of planned demos and their numbers is in the [README](README.md). This file
holds the thinking behind the ones that need more than a table row. Nothing here is built. What it says about
products comes from their documentation, read in December 2026, and not from a trial of ours.

Both demos below ask one question: where is the border between what the model decides and what code guarantees?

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
