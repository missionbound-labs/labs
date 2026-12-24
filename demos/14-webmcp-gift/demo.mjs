// @ts-check
import { matrix } from './experiment.mjs';

const runs = await matrix();
if (process.argv.includes('--json')) console.log(JSON.stringify(runs,null,2));
else {
  console.table(runs.map(({scenario,policy,privateArrived,ordered,reviewed}) =>
    ({scenario,policy,privateArrived,ordered,reviewed})));
  console.log('Local handlers in Node. To try WebMCP in the browser, run node server.mjs');
}
