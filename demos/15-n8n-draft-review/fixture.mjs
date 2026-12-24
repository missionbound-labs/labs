// @ts-check
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
const rows = []
function modelReply({ messages, tools }) {
  const last = messages.at(-1)
  const input = String(last.content)
  const draft = input.match(/^(?:draft|черновик)\s*:?\s*(.*)/is)
  const search = /^(search|поиск)/i.test(input)
  const id = randomUUID()
  let message = { role: 'assistant', content: 'Local simulator heard: ' + input }
  if (last.role === 'tool') {
    message.content = 'Tool result: ' + input
  } else if (draft || search) {
    const tool = tools?.find((t) =>
      t.function.name.toLowerCase().includes(search ? 'search' : 'draft'),
    )
    if (!tool) throw Error('Missing tool. Available: ' + tools?.map((t) => t.function.name))
    const args = draft
      ? {
          toolParameters: { title: 'FAQ', body: draft[1] || 'Example article' },
          hitlParameters: {},
        }
      : {}
    message = {
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id: 'call_' + id,
          type: 'function',
          function: { name: tool.function.name, arguments: JSON.stringify(args) },
        },
      ],
    }
  }
  return message
}
function send(res, value, code = 200) {
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(value))
}
createServer(async (req, res) => {
  try {
    let raw = ''
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 100000) return send(res, {}, 413)
    }
    const data = raw ? JSON.parse(raw) : {}
    if (req.url === '/v1/chat/completions') {
      const message = modelReply(data)
      const head = {
        id: 'chatcmpl-' + randomUUID(),
        model: data.model,
        created: Math.floor(Date.now() / 1000),
      }
      const reason = message.tool_calls ? 'tool_calls' : 'stop'
      if (!data.stream)
        return send(res, {
          ...head,
          object: 'chat.completion',
          choices: [{ message, index: 0, finish_reason: reason }],
        })
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      const chunk = (delta, finish_reason = null) =>
        res.write(
          'data: ' +
            JSON.stringify({
              ...head,
              object: 'chat.completion.chunk',
              choices: [{ index: 0, delta, finish_reason }],
            }) +
            '\n\n',
        )
      if (message.tool_calls) message.tool_calls[0].index = 0
      chunk(message)
      chunk({}, reason)
      return res.end('data: [DONE]\n\n')
    }
    if (req.url === '/search' && req.method === 'GET')
      return send(res, { articles: ['FAQ', 'Delivery'] })
    if (req.url === '/draft' && req.method === 'POST') {
      if (typeof data.body !== 'string' || data.title !== 'FAQ')
        return send(res, { error: 'Invalid draft' }, 400)
      const record = {
        id: rows.length + 1,
        section: 'Help Center',
        title: data.title,
        body: data.body,
      }
      rows.push(record)
      return send(res, { saved: record.id })
    }
    console.log('Unknown simulator request', req.method, req.url)
    send(res, {}, 404)
  } catch (error) {
    console.error(error.message)
    send(res, { error: 'Simulator request failed' }, 400)
  }
}).listen(8786, '127.0.0.1')
createServer((req, res) => {
  if (req.url === '/workflow')
    return import('node:fs').then((fs) =>
      send(res, JSON.parse(fs.readFileSync('/tmp/flows.json', 'utf8'))[0]),
    )
  send(res, rows)
}).listen(8785, '0.0.0.0')
