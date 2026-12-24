// @ts-check
import {trainPolicy} from './learn.mjs';
const result=trainPolicy(point=>postMessage({point}));
postMessage({result});
