# Deploying the demo site

The site is a static Astro build. It reads every demo's `README.md` and `AGENT-PROMPT.md` from
`../demos/`, so it must be built from inside this repository.

## Local

```sh
cd site
npm install
npm run dev      # http://localhost:4321
npm run build    # writes site/dist/
npm test         # link-rewriting tests
```

Node 22.12 or newer (see `.nvmrc`).

## Recorded runs

`npm run record-runs` runs `node demo.mjs` in every local demo and saves what it prints to
`src/data/runs/<demo>.json`. The demo's page then shows it under "Recorded run" and replays it line
by line. Re-record after a demo's output changes. Demos with `provision.mjs` (AWS stands) are
skipped; save their output by hand after a run on a real stand. A demo whose dependencies are not
installed fails here, so run `npm install` for it first.

## Cloudflare Pages

Connect the `missionbound-labs/labs` repository in Cloudflare Pages with these settings:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Root directory | `site` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Environment variable | `NODE_VERSION` = `22.12.0` |

Every pull request then gets its own preview address.

## Domains

Both domains are registered at Namecheap. The plan: `missionbound.dev` is the site's address, and
`missionboundlabs.com` redirects to it.

1. In Cloudflare, add `missionbound.dev` and `missionboundlabs.com` as sites (free plan).
2. At Namecheap, for each domain, set Nameservers to "Custom DNS" with the two nameservers
   Cloudflare shows. The change can take a few hours.
3. In the Pages project, add the custom domain `missionbound.dev` (and `www.missionbound.dev` if
   wanted). Cloudflare creates the DNS records.
4. For `missionboundlabs.com`, add a Redirect Rule: every request to `missionboundlabs.com/*`
   and `www.missionboundlabs.com/*` goes with a 301 to `https://missionbound.dev/${1}`.
   The zone needs one proxied placeholder record (for example `A @ 192.0.2.1`, proxied) so the
   rule has traffic to act on.
5. If the address ever changes, update `site` in `astro.config.mjs`.

`.dev` domains are on the HSTS preload list, so the site only works over HTTPS. Cloudflare Pages
provides the certificate.
