// @ts-check
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
const url = 'http://localhost:5685'
const ledger = async () => (await fetch('http://127.0.0.1:8785/')).json()

async function turn(chatInput, decision) {
  const sessionId = randomUUID()
  const res = await fetch(url + '/webhook/mb15/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'sendMessage', chatInput, sessionId }),
  })
  const { executionId, resumeToken } = await res.json()
  assert.ok(executionId && resumeToken, 'Expected n8n hosted chat')
  return new Promise((resolve, reject) => {
    const qs = new URLSearchParams({ sessionId, executionId, token: resumeToken, isPublic: 'true' })
    const ws = new WebSocket('ws://localhost:5685/chat?' + qs)
    const fail = (error) => {
      clearTimeout(timer)
      ws.close()
      reject(error)
    }
    const timer = setTimeout(() => fail(Error('Chat response timed out')), 20000)
    let asked = false
    ws.onerror = () => fail(Error('Chat unavailable'))
    ws.onmessage = async ({ data }) => {
      try {
        if (data === 'n8n|heartbeat') return ws.send('n8n|heartbeat-ack')
        if (data === 'n8n|continue') return
        let m
        try {
          m = JSON.parse(data)
        } catch {
          m = { text: data }
        }
        if (m.type === 'heartbeat') return ws.send(JSON.stringify({ type: 'heartbeat-ack' }))
        if (m.type === 'continue') return
        console.log(m.text ?? m.message ?? data.slice(0, 120))
        if (m.buttons) {
          assert.ok(!asked && decision)
          asked = true
          assert.ok(
            m.text.includes('FAQ') && m.text.includes(decision.body),
            'Review must show the actual title and body',
          )
          assert.deepEqual(await ledger(), decision.previous)
          const buttons = m.buttons
          console.log(
            'Choices:',
            buttons.map((b) => b.text),
          )
          const button = buttons.find((b) =>
            decision.allow
              ? /approve|create/i.test(b.text) && !/disapprove/i.test(b.text)
              : /cancel|disapprove|deny|reject/i.test(b.text),
          )
          assert.ok(button)
          assert.equal(new URL(button.link).origin, url)
          console.log('Click:', button.text)
          const reply = await fetch(button.link, {
            redirect: 'manual',
            headers: { 'User-Agent': 'Missionbound-Labs/1.0 (local integration test)' },
          })
          assert.ok(reply.ok && (await reply.text()).length, 'n8n did not record the decision')
          return
        }
        assert.equal(asked, !!decision)
        clearTimeout(timer)
        ws.close()
        resolve(m.text ?? data)
      } catch (e) {
        fail(e)
      }
    }
  })
}
export async function run() {
  const previous = await ledger()
  assert.match(await turn('hello'), /heard: hello/)
  assert.match(await turn('search'), /Delivery/)
  assert.deepEqual(await ledger(), previous)
  for (const allow of [false, true]) {
    const body = 'Sample ' + randomUUID().slice(0, 8)
    await turn('draft: ' + body, { allow, body, previous })
    const expected = allow
      ? [...previous, { id: previous.length + 1, section: 'Help Center', title: 'FAQ', body }]
      : previous
    assert.deepEqual(await ledger(), expected)
    console.log(allow ? 'Approved · one exact draft' : 'Declined · no write')
  }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ready = await Promise.all([
    ledger(),
    fetch(url + '/healthz/readiness').then((res) => res.ok),
  ]).then(
    ([, ok]) => ok,
    () => false,
  )
  if (ready) await run()
  else {
    console.error(
      'The stand is not ready. In this folder run "docker compose up -d", wait until\n' +
        'http://localhost:8785/ shows an array and ' +
        url +
        '/healthz/readiness returns OK,\nthen run this again. See README.md.',
    )
    process.exitCode = 1
  }
}
