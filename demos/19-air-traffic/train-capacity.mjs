// @ts-check
import {writeFile} from 'node:fs/promises';
import {trainPolicy} from './learn.mjs';
const result=trainPolicy(({epoch,value})=>console.log(epoch,value));
console.log('selected',result.chosen,'oldest',result.oldest,'lookahead',result.lookahead);
await writeFile(new URL('policy.json',import.meta.url),JSON.stringify(result)+'\n');
