// @ts-check
// Optional offline conversion. See README for input provenance.
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

/** @param {string} file */
const read = file => JSON.parse(readFileSync(join(process.argv[2], file), 'utf8'));
const cache = read('pydantic_ai_banking_assistant_cache.json');
const samples = read('samples.json').requests;
const rows = [];
for (const {text, gold} of samples) {
  // cooksafe 0.4: canonical JSON of bound arguments (keys already sorted).
  const args = {history:[],route_threshold:0.8,text,typesafe_model:'jev-1.14.0',wording:'b8eaec10'};
  const key = createHash('sha256').update(JSON.stringify({args,name:'route_request'})).digest('hex');
  const record = cache[key];
  assert(record, 'Missing Jev recording for '+text);
  const {route,route_probability:p,route_probabilities:probabilities} = record;
  assert.equal(p, probabilities[route]);
  rows.push({text,label:gold==='out_of_scope'?'decline':gold,route,probabilities});
}
assert.equal(rows.length,600);
writeFileSync(new URL('replay.json',import.meta.url), '[\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n');
