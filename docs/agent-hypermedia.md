# Agent Hypermedia

[עברית](agent-hypermedia-he.md)

Imagine you’re building a refund desk for an airline. A customer asks, “How much would I get back if I cancelled my ticket?” A human operator would open the booking, check the fare rules and quote a price. You can give an AI agent the same job and the same set of screens.

**The application defines the available actions. The agent chooses the route.**

For the agent, a screen can be a small document containing facts, actions and any fields those actions require. Each action returns the next screen. The agent discovers its next moves from the document itself. That’s what makes this a hypermedia interface.

## When does the refund button appear?

The ticket cost $850. The airline charges a $50 cancellation fee. The customer wants a quote and has yet to authorize a payment.

| Screen | What the agent sees | What the agent can do |
| --- | --- | --- |
| **Booking** | Ticket AC-1001, fare $850 | Open refund options or contact support. |
| **Refund options** | A form asking why the customer is cancelling | Select a reason and calculate the refund, or go back. |
| **Quote** | Refund of $800 awaiting customer approval | Go back. The agent can also explain the quote in chat. |
| **Approved quote** | The customer approved $800 for AC-1001 | Issue that exact refund or go back and discard approval. |

Only the customer can click **Approve $800** in the chat. That click changes a single line in the agent’s view of the quote.

**Before approval**

```json
{"actions": ["back"]}
```

**After approval**

```json
{"actions": ["back", "issue_refund"]}
```

No money has moved yet. Approval gives the agent one new option. The airline records a refund only when the agent selects that option and the service accepts the request.

## A different route through the same application

If the customer disputes the fee, the agent can go back and contact support. A designer could add a “Dispute fee” button directly to the quote screen. The agent would discover the shorter route the next time it saw that screen, with the same model and the same instructions.

## How to build it with two MCP tools

A small server can act as the agent’s browser. It tracks the current screen and returns each new page as a JSON document. We can implement this with the Model Context Protocol (MCP).

### Two different lists

The MCP client asks `tools/list` which tools the server provides. In this design the answer stays the same throughout the task. The client uses `tools/call` to invoke either of them.

| Tool | What it does |
| --- | --- |
| `list_actions(session)` | Returns the current screen, including its data, available actions and required inputs. |
| `execute(session, action, fields)` | Checks the requested action, runs it if allowed and returns the resulting screen. |

The second list contains the actions on the current screen. The agent passes the same session ID on each call. When the customer approves the quote, the next `list_actions` call returns the updated screen. The agent can now call `execute` with `issue_refund`.

### One action can call several services

Think of a script that combines several operating system commands. In the same way, `calculate_refund` can look up the booking, retrieve fare rules and compute the amount. The application combines those steps into a single action. The `back` action can simply change screens without calling any service.

The application acts as an MCP server for the agent and an MCP client when it calls other servers. It can also call ordinary APIs or local functions. The agent sees only the application’s two tools.

### What if the agent asks for a refund too soon?

Suppose the agent already knows the name `issue_refund` and requests it before approval. **The server must reject the request**, even if the agent supplies the correct amount.

For every call, the server checks who is acting, which session they may use and what the current screen permits. For payment, it verifies customer approval against the exact booking, quote and amount, then prevents a second payout. A revised quote requires fresh approval.

These checks cover actions that pass through the application. They cannot stop an agent with independent access to the payment service or prevent a misleading promise in chat.

**Protocol reference** — [MCP Tools specification, 28 July 2026](https://modelcontextprotocol.io/specification/2026-07-28/server/tools "Official MCP specification, located via web search")
