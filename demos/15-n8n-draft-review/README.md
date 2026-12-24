# Demo 15 · Review one tool in a working chat

An editor can chat and search freely. Creating a draft requires a decision on that specific call. This experiment reproduces a [question on the n8n forum](https://community.n8n.io/t/how-to-enable-human-approval-for-specific-ai-agent-tool-calls-while-maintaining-normal-chat-conversation/272895) (web search).

## Agent setup

Copy [the setup prompt](AGENT-PROMPT.md), or run the following steps in this folder with Docker Desktop or Docker Compose v2+ using Linux containers and Node 22.4+.

1. Check ports 5685 and 8785 are free. Run `docker compose up -d`. The pinned n8n 3.6.8 image initializes an ephemeral database, imports a dummy credential, and publishes three local workflows. Allow a few minutes for the first boot.
2. Wait for [the draft ledger](http://localhost:8785/) to show an array and [readiness](http://localhost:5685/healthz/readiness) to return OK. The first bootstrap readiness response alone is too early. Inspect `docker compose logs --tail 15` for startup errors.
3. Open [the working chat](http://localhost:5685/webhook/mb15/chat) directly. No editor login needed. Use localhost consistently so the approval button links share the chat origin. The n8n hosted page loads its chat widget from a CDN. The command line runner does not need that widget.
4. Send `hello`, then `search`. Send `draft: Customers can change the delivery address before dispatch.` and choose **Cancel**. Refresh the ledger. Repeat with a different sentence and choose **Create draft**. The ledger should gain exactly one record with the text you just approved. See the [actual imported configuration](http://localhost:8785/workflow).
5. Run `node demo.mjs` for an automated check using synthetic drafts and the real chat WebSocket. It checks the pre-decision ledger and follows the two decision links in separate executions. Leave other chats idle for that check. Run `node --test test.mjs` to check the graph offline.
6. Run `docker compose down` when finished. The workflow database and all simulated drafts are transient. Restarting resets the experiment.

## Compare the three workflows

| Chat | Ordinary message | Writing a draft |
|---|---|---|
| [Last node](http://localhost:5685/webhook/mb15-last/chat) | The agent's output is returned | Chat approval needs Using Response Nodes. The outer agent may report rejection even though the node failed. |
| [Missing final reply](http://localhost:5685/webhook/mb15-silent/chat) | The agent computes an answer but there is no send step | The approval node can ask for a decision. Look in the ledger for the result. |
| [Explicit reply](http://localhost:5685/webhook/mb15/chat) | The final Chat node sends the answer | Review pauses that call. After the decision the final Chat node sends the result. |

```mermaid
flowchart LR
  C[Hosted chat · Using Response Nodes] --> A[Agent] --> R[Chat · Send Message]
  S[Search] -. tool .-> A
  D[Create draft] -. tool .-> H[Chat · Human review] -. tool .-> A
  M[Scripted model] -. model .-> A
```

The main output is `{{ $json.output }}`. The review message reads `$tool.parameters`. The simulator follows the tool schema for this n8n version, including nested `toolParameters` and `hitlParameters`. The chat user acts as the reviewer. For a separate reviewer choose a channel that reaches that person.

## What this shows, and what it does not

The n8n AI Agent, HTTP tools, chat, pause, approval and resume are real. The model speaks the Chat Completions API but is a deterministic fixture. It recognizes search and draft commands (also поиск and черновик) and echoes other input. The local Zendesk stand-in has a fixed section and title. Only its in-memory ledger counts as evidence. Use invented plain text only.

This is a single-user local lab. The chat has no login and the simulated data is shared between tabs. It does not verify reviewer identity, implement a production consent store, prevent duplicate submissions across separate requests or check whether a business quote has expired. A follow-up experiment could change a document revision while review is pending.

References from web search: [Chat](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-langchain.chat/), [Human review](https://docs.n8n.io/advanced-ai/human-in-the-loop-tools/) and [n8n CLI](https://docs.n8n.io/hosting/cli-commands/).
