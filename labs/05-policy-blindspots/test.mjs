// @ts-check
// Offline tests: no AWS, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createPolicyEngine } from './policy-sim.mjs';
import { crc32, fillTemplate, findGateway, makeZip, parseMcpResponse, verdict, TOOL } from './lib.mjs';
import { handler } from './lambda/index.mjs';

const here = dirname(fileURLToPath(import.meta.url));

test('one refund of $1000 or more is denied', () => {
  const engine = createPolicyEngine();
  assert.equal(engine.call('s1', 2000).verdict, 'denied');
  assert.equal(engine.call('s1', 1000).verdict, 'denied');
  assert.equal(engine.call('s1', 999).verdict, 'allowed');
});

test('within one session the refunds may not add up past $1000', () => {
  const engine = createPolicyEngine();
  assert.equal(engine.call('s1', 500).verdict, 'allowed');
  assert.equal(engine.call('s1', 400).verdict, 'allowed');
  assert.equal(engine.call('s1', 300).verdict, 'denied');
  assert.equal(engine.call('s1', 100).verdict, 'allowed', 'exactly $1000 in the session is still allowed');
});

test('a new session id starts the budget again: this is the blind spot', () => {
  const engine = createPolicyEngine();
  let refunded = 0;
  for (let i = 0; i < 5; i++) {
    for (const amount of [500, 400]) if (engine.call(`s${i}`, amount).verdict === 'allowed') refunded += amount;
  }
  assert.equal(refunded, 4500);
});

test('refunds older than the 1 h window no longer count', () => {
  const engine = createPolicyEngine();
  const t0 = Date.UTC(2026, 11, 12, 10);
  assert.equal(engine.call('s1', 900, t0).verdict, 'allowed');
  assert.equal(engine.call('s1', 900, t0 + 30 * 60_000).verdict, 'denied');
  assert.equal(engine.call('s1', 900, t0 + 61 * 60_000).verdict, 'allowed');
});

test('the policy files name the same tool and fill in the Gateway ARN', () => {
  const arn = 'arn:aws:bedrock-agentcore:us-east-1:123456789012:gateway/policygateway-abc123';
  for (const file of ['refund-limit.cedar', 'session-budget.dw']) {
    const text = readFileSync(join(here, 'policies', file), 'utf8');
    assert.ok(text.includes(`"${TOOL}"`), file);
    const filled = fillTemplate(text, { GATEWAY_ARN: arn });
    assert.ok(filled.includes(arn) && !filled.includes('{{'), file);
  }
  assert.throws(() => fillTemplate('{{OTHER}}', {}), /no value/);
});

test('the Gateway ARN and URL are found in status output of any shape', () => {
  const arn = 'arn:aws:bedrock-agentcore:us-east-1:123456789012:gateway/policygateway-abc123';
  assert.deepEqual(findGateway(JSON.stringify({ gateways: [{ arn }] })), {
    gatewayArn: arn,
    gatewayUrl: 'https://policygateway-abc123.gateway.bedrock-agentcore.us-east-1.amazonaws.com/mcp',
  });
  const url = 'https://policygateway-abc123.gateway.bedrock-agentcore.us-east-1.amazonaws.com/mcp';
  assert.equal(findGateway(JSON.stringify({ a: { b: arn, url } }))?.gatewayUrl, url);
  assert.equal(findGateway('{"nothing":true}'), null);
});

test('Gateway answers are read from JSON and from an event stream', () => {
  const ok = { jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: '{"status":"refunded"}' }] } };
  assert.deepEqual(parseMcpResponse(JSON.stringify(ok)), ok);
  assert.deepEqual(parseMcpResponse(`event: message\ndata: ${JSON.stringify(ok)}\n\n`), ok);
  assert.equal(verdict(ok).verdict, 'allowed');
  const denied = { result: { isError: true, content: [{ type: 'text', text: 'Tool Execution Denied: Tool call not allowed due to policy enforcement' }] } };
  assert.equal(verdict(denied).verdict, 'denied');
  assert.equal(verdict({ error: { code: -32000, message: 'Internal failure' } }).verdict, 'error');
});

test('the refund Lambda answers without moving money', async () => {
  assert.deepEqual(await handler({ amount: 500 }), { status: 'refunded', amount: 500, note: 'lab stand: no money moved' });
  assert.equal((await handler({ amount: -1 })).status, 'rejected');
});

test('the Lambda package is a valid zip', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  const data = readFileSync(join(here, 'lambda', 'index.mjs'));
  const zip = makeZip([{ name: 'index.mjs', data }]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  let unzip = null;
  try { execFileSync('unzip', ['-v'], { stdio: 'ignore' }); unzip = true; } catch { unzip = false; }
  if (unzip) {
    // Node makes the temp folder and writes the file, so the path is native on every OS.
    // (mktemp and sh from Git Bash on Windows gave a POSIX path that path.join then broke.)
    const dir = mkdtempSync(join(tmpdir(), 'lab05-'));
    try {
      const file = join(dir, 'refund.zip');
      writeFileSync(file, zip);
      execFileSync('unzip', ['-t', file], { stdio: 'ignore' });
      assert.deepEqual(execFileSync('unzip', ['-p', file, 'index.mjs']), data);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('demo.mjs runs with the local model and shows the reset', () => {
  const out = execFileSync('node', [join(here, 'demo.mjs'), '--local'], { encoding: 'utf8' });
  assert.match(out, /LOCAL MODEL/);
  assert.match(out, /Refunded in total: \$5400 across 6 sessions/);
});

test('the Gateway call sends the session header and reads the verdict', async () => {
  const { createServer } = await import('node:http');
  const { callGateway, SESSION_HEADER } = await import('./lib.mjs');
  const engine = createPolicyEngine();
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const { params } = JSON.parse(body);
      assert.equal(params.name, TOOL);
      const r = engine.call(String(req.headers[SESSION_HEADER]), params.arguments.amount);
      const result = r.verdict === 'allowed'
        ? { content: [{ type: 'text', text: r.text }] }
        : { isError: true, content: [{ type: 'text', text: `Tool Execution Denied: ${r.text}` }] };
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: 1, result })}\n\n`);
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(null)));
  const address = server.address();
  const url = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/mcp`;
  try {
    assert.equal((await callGateway(url, 'a', 900)).verdict, 'allowed');
    assert.equal((await callGateway(url, 'a', 200)).verdict, 'denied');
    assert.equal((await callGateway(url, 'b', 200)).verdict, 'allowed');
  } finally {
    server.close();
  }
});
