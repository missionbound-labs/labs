// @ts-check
import test from 'node:test'
import assert from 'node:assert/strict'
import { workflow } from './workflow.mjs'

test('Only the write passes through review and the main chain has a reply', () => {
  const { nodes, connections } = workflow()
  const target = (name, type = 'ai_tool') => connections[name][type].flat().map((link) => link.node)
  assert.deepEqual(target('Hosted chat', 'main'), ['Agent'])
  assert.deepEqual(target('Agent', 'main'), ['Reply'])
  assert.deepEqual(target('Search'), ['Agent'])
  assert.deepEqual(target('Create_Zendesk_Draft'), ['Review'])
  assert.deepEqual(target('Review'), ['Agent'])
  assert.equal(nodes[0].parameters.options.responseMode, 'responseNodes')
  assert.ok(nodes.find((n) => n.name === 'Review').parameters.message.includes('$tool.parameters'))
})
test('Only local HTTP tools with a fixed destination', () => {
  const tools = workflow().nodes.filter((n) => n.type.endsWith('httpRequestTool'))
  assert.deepEqual(
    tools.map((n) => n.parameters.url),
    ['http://127.0.0.1:8786/search', 'http://127.0.0.1:8786/draft'],
  )
})
