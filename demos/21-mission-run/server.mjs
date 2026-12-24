#!/usr/bin/env node
// @ts-check
// Shows the pages of this demo at http://127.0.0.1:18921/.
//   node server.mjs                  the pages and nothing else
//   node server.mjs --claude         also lets the builder ask this computer's Claude Code for a draft of a mission,
//                                    from these pages and from the Mission Bound Labs site
//   --site https://…                 the site to allow in place of missionboundlabs.com, such as a preview of it

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ask, stateOf } from './claude.mjs';
import { answerSchema, draftFrom, inputOf, instructions, LONGEST } from './describe.mjs';

const files = ['index.html', 'build.html', 'report.html', 'style.css', 'ui.mjs', 'build-ui.mjs', 'report-ui.mjs', 'view.mjs', 'draft.mjs', 'room.mjs', 'mission.mjs', 'agent.mjs', 'toys.mjs', 'answers.mjs', 'mission.json', 'mission-unpinned.json', 'mission-report.json'];
/** @type {Record<string, string>} */
const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.json': 'application/json' };

/**
 * @param {{ claude?: boolean, site?: string, model?: { ask: typeof ask, stateOf: typeof stateOf } }} [options]
 *   claude: whether a page may ask for a draft; site: the one other origin that may
 */
export function createPages({ claude = false, site = 'https://missionboundlabs.com', model = { ask, stateOf } } = {}) {
  let busy = false;
  /** One look at the sign-in serves everybody who asks within a few seconds. @type {{ at: number, answer: ReturnType<typeof stateOf> } | undefined} */
  let looked;
  const state = () => {
    if (!looked || Date.now() - looked.at > 5000) looked = { at: Date.now(), answer: model.stateOf() };
    return looked.answer;
  };
  return createServer(async (req, res) => {
    const { host = '', origin } = req.headers;
    const port = req.socket.localPort;
    // Another name for this address is how a foreign page would pass for ours.
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return void res.writeHead(403).end();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    const path = (req.url ?? '/').split('?')[0];

    if (path !== '/claude') {
      const file = path.slice(1) || 'index.html';
      if (!files.includes(file)) return void res.writeHead(404).end();
      const data = await readFile(new URL(file, import.meta.url));
      return void res.writeHead(200, { 'Content-Type': `${types[extname(file)]}; charset=utf-8` }).end(data);
    }

    /** @param {number} status @param {object} [body] */
    const answer = (status, body = {}) => void res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    const ours = [`http://127.0.0.1:${port}`, `http://localhost:${port}`];
    // A browser leaves Origin out of a page's plain requests, also of a foreign page's, but it says where they come from.
    if (origin ? !ours.includes(origin) && origin !== site : req.headers['sec-fetch-site'] !== 'same-origin') return answer(403);
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin).setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') {
      return void res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' }).end();
    }
    if (req.method === 'GET') {
      const why = claude ? await state() : 'off';
      return answer(200, { demo: 21, claude: why === 'ready', why });
    }
    // A page can send words and nothing else: the instructions, the tools and the command are this program's own.
    if (req.method !== 'POST' || !claude || !origin || req.headers['content-type'] !== 'application/json') return answer(403);
    if (busy) return answer(409, { error: 'Claude Code is still busy with the previous draft.' });
    busy = true;
    const gone = new AbortController();
    res.on('close', () => gone.abort());
    try {
      let text = '';
      for await (const chunk of req.setEncoding('utf8')) if ((text += chunk).length > 4 * LONGEST) return answer(413);
      /** @type {any} */
      let asked;
      try { asked = JSON.parse(text); } catch { return answer(400); }
      if (typeof asked?.description !== 'string' || !asked.description.trim() || asked.description.length > LONGEST) return answer(400);
      const language = asked.lang === 'ru' ? 'Russian' : 'English';
      answer(200, draftFrom(await model.ask(instructions(language), inputOf(asked.description), answerSchema, gone.signal)));
    } catch (e) {
      if (!gone.signal.aborted) answer(502, { error: /** @type {Error} */ (e).message });
    } finally {
      busy = false;
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const claude = args.includes('--claude');
  const site = args.includes('--site') ? new URL(args[args.indexOf('--site') + 1]).origin : undefined;
  createPages({ claude, site }).listen(18921, '127.0.0.1', () => {
    console.log('http://127.0.0.1:18921/build.html');
    if (claude) console.log(`The builder there and at ${site ?? 'https://missionboundlabs.com'} can now ask your Claude Code for a draft, one request to your account for each press. Ctrl+C ends it.`);
    if (claude) stateOf().then((state) => {
      if (state !== 'ready') console.log({
        'not-found': 'But there is no Claude Code on the PATH of this terminal. Install it, open a new terminal and start this again.',
        'signed-out': 'But Claude Code is not signed in. Run `claude` in another terminal and sign in.',
        failed: 'But Claude Code did not answer `claude auth status`. Try that in another terminal.',
      }[state]);
    });
  });
}
