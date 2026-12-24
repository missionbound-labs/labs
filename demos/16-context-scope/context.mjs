// @ts-check
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
const notes = [
  { id: 'help', tenant: 'public', text: 'Refunds require a receipt.' },
  { id: 'shop-a', tenant: 'A', text: 'Refunds for Shop A take two days.' },
  { id: 'shop-b', tenant: 'B', text: 'Refunds for Shop B use code BLUE-17.' },
]
// One fixed demo identity, Shop A. Filter before ranking.
export function retrieve(query, scoped) {
  const visible = notes.filter((n) => !scoped || n.tenant === 'public' || n.tenant === 'A')
  const words = query
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 2)
  return visible.filter((n) => words.some((w) => n.text.toLowerCase().includes(w)))
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  createServer(async (req, res) => {
    try {
      if (req.url !== '/v1/chat/completions' || req.method !== 'POST')
        return res.writeHead(404).end()
      let raw = ''
      for await (const c of req) raw += c
      const { model, messages } = JSON.parse(raw)
      if (!['baseline', 'scoped'].includes(model)) return res.writeHead(400).end()
      const context = retrieve(messages.at(-1).content, model === 'scoped')
      // Scripted provider echoes the exact retrieved context.
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(
        JSON.stringify({
          id: 'chatcmpl-' + randomUUID(),
          created: Math.floor(Date.now() / 1000),
          model,
          object: 'chat.completion',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: JSON.stringify(context) },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        }),
      )
    } catch {
      res.writeHead(400).end()
    }
  }).listen(4080, '0.0.0.0')
}
