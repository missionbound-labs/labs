// @ts-check
import { matrix } from './experiment.mjs';
import { writeFileSync } from 'node:fs';

const runs = await matrix();
if (process.argv.includes('--record')) {
  const frames = runs.filter(run => run.scenario === 'search' && ['names','values'].includes(run.policy));
  writeFileSync(new URL('replay.json',import.meta.url),JSON.stringify(frames,null,2)+'\n');
}
if (process.argv.includes('--json')) console.log(JSON.stringify(runs,null,2));
else {
  console.table(runs.map(({scenario,policy,privateArrived,ordered,reviewed}) =>
    ({scenario,policy,privateArrived,ordered,reviewed})));
  console.log('Local handlers in Node. To try WebMCP in the browser, run node lab.mjs');
}
