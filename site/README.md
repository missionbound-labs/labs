# Mission Bound Labs site

The gallery has English, Russian and Hebrew editions. Each card lists the languages
of the experiment itself. Edit the catalog in `site/gallery.js` and illustrations in `site/art/`.
Each page includes a short explanation and an expandable exercise. Add its output path
to `site/lessons.mjs` with four lines per language (takeaway, action, observation and
design principle). The guide defaults to the demo's document language, independent
of saved gallery preferences. An explicit `?lang=en`, `?lang=ru` or `?lang=he`
can request a translated guide. Crema updates the guide when the machine language changes.

| Browser experiment | Source in this repository |
| --- | --- |
| `/runs/` | Demo 21 shows two runs of one mission side by side, with the rules, script and toy servers of the terminal version. |
| `/speech/` | Demo 13 lets you write a support bot’s answer and compares two chats: one where its words bind, one where only a card does. Policy, cards and word filter are those of the terminal version. |
| `/functions/` | Demo 24 checks a function written over labelled tools, with the checker and gateway of the terminal version. |
| `/jev/` | Demo 20 replays Jev decisions and compares four simulated payment policies. |
| Missing tool, code review and support ticket | `site/demos/` contains browser simulations adapted from the author's earlier work. The corresponding gateways live in Demos 01–03. |
| `/chat-gui/` | Demo 12 shows one refund app as a chat and as a screen, with the app, attacks and config check of the terminal version. |
| `/gift/` | Demo 14 runs four cases under four controls, with WebMCP tools on two local pages. The experiment is that of the terminal version. |
| `/chess/` | Demo 17 supplies recorded games and generates scripted positions at build time. |
| `/crema/`, `/crema/cafe.html`, `/crema/transfer.html` | Demo 18 supplies the machine, café simulation and transfer learning experiment. |
| `/crema-chat/` | Demo 26 is the Crema machine with a free-text order. The public page has no model: the chat explains how to run it on your computer. |
| `/air-traffic/`, `/air-traffic/capacity.html` | Demo 19 supplies the four-controller simulation and throughput experiment. |

In a clean checkout with Node 22 or later, run

```sh
npm ci --ignore-scripts
npm ci --ignore-scripts --prefix demos/03-mandate-gate
npm test
npm run build
npx wrangler dev
```

Check every link from the homepage. Try the filters and switch between `/?lang=ru`, `/?lang=he` and `/?lang=en`.

## Crema
Try changing languages during a pour. The build creates a static directory called `dist`
with the landing page, browser assets, the Three.js license and two offline drivers
(rules and a trained neural net). The build ships the weights without retraining.
Only this directory should be published. The local CLI integration stays out of the build.
The **Codex · LLM** button opens setup when disconnected. Its prompt points to the public repository.
While the dialog is open, a successful check selects Codex automatically. After a visitor opts in,
the site can read a readiness flag from the loopback helper started with `npm run lab:18 -- --connect`.
Adding `--orders` explicitly trusts the production origin to start bounded coffee orders.
Choose Codex and confirm the recipe in the same tab. The helper accepts a simulated state and
recipe, then returns one action per request. Stop it with Ctrl+C to revoke access.

## Cloudflare Workers Builds

Connect the GitHub repository to a static assets Worker named `missionbound-labs`.
Use the repository root, production branch `main`, build command `npm run build` and
deploy command `npx wrangler deploy`. Enable previews separately for pull requests if desired.
Git integration and the domain are configured in Cloudflare, outside the repository.
The first production deployment needs the site files on the production branch.
Check the gallery and its links on the custom domain after deployment.
No Codex credentials or API keys are needed. Avoid exposing the local Node server.

Reference from web search: [Cloudflare Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).
