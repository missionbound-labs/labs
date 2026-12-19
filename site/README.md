# Mission Bound Labs site

The lab is the source of truth. Edit `demos/18-coffee-machine` here. No game files go
into the personal site. In a clean checkout with Node 22 or later, run

```sh
npm ci --ignore-scripts
npm ci --ignore-scripts --prefix demos/03-mandate-gate
npm test
npm run build
npx wrangler dev
```

Check the homepage, `/crema/`, `/crema/?lang=ru` and `/crema/?lang=he` at the printed address.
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
Once production is live, check both routes on the custom domain before linking to the lab.
No Codex credentials or API keys are needed. Avoid exposing the local Node server.

Reference from web search: [Cloudflare Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).
