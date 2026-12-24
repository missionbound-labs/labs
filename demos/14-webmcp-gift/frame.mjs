// @ts-check
import { page } from './experiment.mjs';
import { context } from './browser.mjs';

const fixture = page(location.hash.slice(1));
const life = new AbortController();
window.addEventListener('pagehide',()=>life.abort(),{once:true});

export async function register() {
  const {register} = await context();
  for (const tool of fixture.registrations) await register(tool, {signal:life.signal});
}
export function receipts() { return structuredClone(fixture.received); }
export function reset() { fixture.received.length = 0; }
window.provider = {register,receipts,reset};
