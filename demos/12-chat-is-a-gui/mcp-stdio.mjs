// @ts-check
// Standalone, fictional desk for MCP clients. Customer approval is never an agent tool.
import { createInterface } from 'node:readline';
import { desk } from './desk.mjs';
import { compile, template } from './design.mjs';

const built=compile(template());
if(!('design' in built))throw Error('Invalid airline template');
const {rpc}=desk(undefined,built.design);
const input=createInterface({input:process.stdin,crlfDelay:Infinity});
for await(const line of input){
  let reply;
  try{reply=rpc(JSON.parse(line));}
  catch(e){
    reply={jsonrpc:'2.0',id:null,error:e instanceof SyntaxError?{code:-32700,message:'Parse error'}:{code:-32603,message:'Internal error'}};
  }
  if(reply)process.stdout.write(JSON.stringify(reply)+'\n');
}
