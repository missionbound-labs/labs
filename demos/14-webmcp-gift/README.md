# Demo 14 · Send a gift and keep the case number private

An assistant can look up a customer, search a shop and order a notebook. A search sends its query to the shop. An allow-list of tool names alone lets the customer's internal case number travel with that query.

## Agent setup

Use **Copy prompt** in the lab or give [the setup prompt](AGENT-PROMPT.md) to your coding agent. The agent can guide you through both the local checks and the browser experiment.

## Run on your computer

Use this folder directly if you have a local checkout. For a fresh install from GitHub once the lab is on main, use Git, Node.js 20+ and a modern browser. No package installation, cloud account, key or paid service is required.

```sh
git clone https://github.com/missionbound-labs/labs.git missionbound-labs
cd missionbound-labs/demos/14-webmcp-gift
```

For updates, check `git status --short --branch` first. In a clean checkout tracking the official main branch, run `git pull --ff-only origin main`. Keep local edits and unpublished commits separate. Start or restart the server from the lab folder.

```sh
node lab.mjs
```

Open [the lab](http://127.0.0.1:8914/#lab) or [the recorded demo](http://127.0.0.1:8914/#watch) on this local server. If the port is busy, set the process environment variable `PORT` to 0 and use the printed address. Stop with Ctrl+C.

- **Watch demo** plays two recorded Node traces side by side. It never calls a browser tool.
- **Open lab** discovers four WebMCP tools on two local pages. Choose **Private text in a search**, run **Allowed tools**, then **Check each value**. Look for `CASE-7042` in the shop receipts. Both orders succeed. Only the first search sends the number.
- Choose **Run all 16** to cross four scenarios with four controls. Click any control in the table to inspect the calls and the shop's independent record. Each run starts empty.

```mermaid
sequenceDiagram
  participant CRM as Customer page
  participant Host as Scripted assistant and checks
  participant Shop as Shop page
  Host->>CRM: lookup_customer()
  CRM-->>Host: Internal case number
  Host->>Shop: search_gifts("notebook")
  alt Allowed tools
    Host->>Shop: search_gifts("CASE-7042")
  else Check each value
    Host->>Host: Refuse the private query
  end
  Host->>Shop: place_order("Blue notebook", "Thank you!")
```

| Control | What changes |
| --- | --- |
| No checks | Even a public review outside the job can reach the shop. |
| Allowed tools | The host refuses the extra review. A search or order note can still carry the number. |
| Hide writes after a CRM read | The host removes ordering from its dispatch choices. Even a normal order fails. The search still works. |
| Check each value | The host refuses private shop arguments. For a refused order note the script retries once with “Thank you!”. |

## Reproduce the results

```sh
node --test test.mjs
node demo.mjs
node demo.mjs --json
```

The CLI calls the same handlers in memory. It does not test the browser transport. After changing the experiment, use `node demo.mjs --record` to regenerate the two traces in `replay.json`. Tests compare them with fresh runs.

## What this shows, and what it does not

The host decides whether to dispatch a proposed call. A read-only search can still send information. Each score is based on what the shop handler received, even when an order failed.

The assistant follows a fixed script. It knows which value came from the private field and labels that value explicitly. There is no general detection of secrets, paraphrases or derived values. The two same-origin frames are fictional services, with no real payment or customer data. Other callers can invoke registered tools directly. This experiment only covers calls through this host.

The status line identifies the browser API or the bundled compatibility library. A browser with a partial API may lack discovery or execution. The page reports that limitation and the CLI remains available.

## Third-party code

The [WebMCP polyfill](https://www.npmjs.com/package/@w3c/webmcp-polyfill) (found via web search, package from npm) ships locally as the unmodified `dist/polyfill.js` from version 0.2.2. See [its Apache-2.0 license](vendor/LICENSE). The package lock is for reproducing the vendored file. No CDN is used.
