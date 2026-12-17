# Missionbound Labs gallery

The browser sends a choice to a local Node server. Each request starts with fresh sample data.
The agent steps are scripted so the same input can be compared under two policies.
There are no model calls, cloud credentials or writes to a real repository.

From the repository root, use Node.js 22 or newer.

```sh
npm ci --ignore-scripts
npm ci --ignore-scripts --prefix demos/03-mandate-gate
npm test
npm run test:showcase
npm run showcase
```

Open [the gallery](http://127.0.0.1:8943/) (local server in this repository).
Use `PORT` to change the port. Stop the process with Ctrl+C. Restart after changing files.

## Try the reviewer

1. Open **Try the PR reviewer**. Run the default comparison.
2. Look at the two review events. The name filter allows an approval. The narrow gateway exposes a change request, constructs its own arguments and drops the extra fields.
3. Change the action to **Approve directly**. Only the first route can submit an approval.
4. Select **Post a comment**, enter “Approved.” and inspect the two logs. Neither side records an approving review.

| Demo | What actually runs | Limit |
| --- | --- | --- |
| 01 | MCP tools/list and tools/call through the original stdio gateway | The upstream records a reply without touching disk or sending mail |
| 02 | The name filter from 01 and the reviewer gateway from 02, each wrapping github-toy | Each uses a fresh sample PR. The trace reconstructs the upstream arguments with the same translator and reads back the actual sample log |
| 03 | Cedar WASM, the session policies, the scripted agent and the ticket fixture | Export writes into a local array |
| 04 | Dogwood WASM with and without the temporal rule | The ticket and search fixtures contain the same instruction |
| 05 | The offline policy simulator, two calls per case | Results do not establish behavior in a live AWS account |

## One job at four control points

These are independent examples. A host callback can stop dispatch, an MCP gateway can narrow a tool,
a page can register a limited tool set and a service can check an inbound HTTP request.
The hook belongs to the sample host. The HTTP route is local middleware. Neither requires an external installation.
The page attempts native WebMCP registration where available. Its buttons test the local tool map even when registration is unavailable.
The page reports which mode is active. This compares interfaces, with no claim that another access path is covered.

## Catalog and hosting

The root README owns public numbers and links. The catalog checks numbered folders and prerequisites at startup.
Add a runner, choices, interface text and tests before making a new demo playable.
This preview binds to loopback. It runs local Node subprocesses and loads two WASM engines.
A static file host cannot run it. Keep the runner isolated from production data, credentials and cloud access.
The bundled Geist typeface is distributed under the [SIL Open Font License](public/geist-license.txt) included with this repository.
