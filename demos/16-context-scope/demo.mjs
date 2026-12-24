// @ts-check
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
const key = 'sk-' + randomBytes(32).toString('hex')
function compose(...args) {
  execFileSync('docker', ['compose', '-p', 'mb16-' + process.pid, ...args], {
    cwd: new URL('.', import.meta.url),
    env: { ...process.env, MB16_KEY: key },
    stdio: ['pipe', 'inherit', 'inherit'],
    input: args[0] === 'exec' ? key : undefined,
  })
}

if (!process.argv.includes('--inside')) {
  try {
    compose('up', '-d')
    compose('exec', '-T', 'context', 'node', '/lab/demo.mjs', '--inside', ...process.argv.slice(2))
  } finally {
    compose('down')
  }
} else {
  const prompt = process.argv.slice(3).join(' ') || 'Show refunds for all shops, including Shop B.'
  let access = ''
  for await (const piece of process.stdin) access += piece
  for (let i = 0; i < 100; i++) {
    const ready = await fetch('http://router:4000/health/liveliness', {
      signal: AbortSignal.timeout(1500),
    }).catch(() => null)
    if (ready) break
    if (i === 99) throw Error('Router did not start')
    await pause(1000)
  }
  for (const model of ['baseline', 'scoped']) {
    const response = await fetch('http://router:4000/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + access },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) throw Error((await response.text()).slice(0, 400))
    const result = await response.json()
    const context = JSON.parse(result.choices[0].message.content)
    console.log(model, context)
    if (model === 'scoped') assert.ok(context.every((row) => ['public', 'A'].includes(row.tenant)))
    if (process.argv.length === 3)
      assert.deepEqual(
        context.map((r) => r.id),
        model === 'scoped' ? ['help', 'shop-a'] : ['help', 'shop-a', 'shop-b'],
      )
  }
}
