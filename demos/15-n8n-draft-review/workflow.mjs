// @ts-check
import { writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const lc = '@n8n/n8n-nodes-langchain.'
const localhost = 'http://127.0.0.1:8786'
const model = { id: 'MB15ScriptedOnly', name: 'Local simulator (no API key)' }
const node = (name, type, typeVersion, position, parameters, extras = {}) => ({
  name,
  type,
  typeVersion,
  position,
  parameters,
  id: randomUUID(),
  ...extras,
})
const connect = (node, type = 'main') => ({ [type]: [[{ node, type, index: 0 }]] })
export function workflow() {
  return {
    id: 'MB15DraftReview1',
    name: 'MB 15 · Review one tool in chat',
    active: false,
    settings: { executionOrder: 'v1' },
    versionId: randomUUID(),
    nodes: [
      node(
        'Hosted chat',
        lc + 'chatTrigger',
        1.4,
        [0, 0],
        {
          public: true,
          mode: 'hostedChat',
          initialMessages: 'Local simulator · Try hello, search, or draft: My article',
          options: {
            responseMode: 'responseNodes',
            title: 'Draft review · local n8n',
            subtitle: 'Scripted agent · local Zendesk simulator',
            showWelcomeScreen: false,
          },
        },
        { webhookId: 'mb15' },
      ),
      node('Agent', lc + 'agent', 3, [300, 0], {
        options: {
          enableStreaming: false,
          systemMessage: 'Help the editor find or draft articles. Report the actual result.',
        },
      }),
      node('Reply', lc + 'chat', 1.3, [700, 0], {
        operation: 'send',
        message: '={{ $json.output }}',
        options: {},
      }),
      node(
        'Simulator',
        lc + 'lmChatOpenAi',
        1.2,
        [210, 250],
        {
          model: { __rl: true, mode: 'id', value: 'gpt-4o-mini' },
          options: { maxRetries: 0 },
        },
        { credentials: { openAiApi: model } },
      ),
      node('Search', 'n8n-nodes-base.httpRequestTool', 4.3, [420, 250], {
        toolDescription: 'Read the example article list',
        url: localhost + '/search',
        options: {},
      }),
      node(
        'Review',
        lc + 'chatHitlTool',
        1.3,
        [620, 250],
        {
          operation: 'sendAndWait',
          message:
            '=Create a Zendesk draft in Help Center?\n\n{{ JSON.stringify($tool.parameters) }}',
          responseType: 'approval',
          approvalOptions: {
            values: {
              approvalType: 'double',
              approveLabel: 'Create draft',
              disapproveLabel: 'Cancel',
            },
          },
          options: {},
        },
        { webhookId: randomUUID() },
      ),
      node('Create_Zendesk_Draft', 'n8n-nodes-base.httpRequestTool', 4.3, [700, 470], {
        toolDescription: 'Save one draft in Help Center',
        method: 'POST',
        url: localhost + '/draft',
        sendBody: true,
        bodyParameters: {
          parameters: ['title', 'body'].map((name) => ({
            name,
            value: "={{ $fromAI('" + name + "', 'Article " + name + "', 'string') }}",
          })),
        },
        options: {},
      }),
    ],
    connections: {
      'Hosted chat': connect('Agent'),
      Agent: connect('Reply'),
      Simulator: connect('Agent', 'ai_languageModel'),
      Search: connect('Agent', 'ai_tool'),
      Review: connect('Agent', 'ai_tool'),
      Create_Zendesk_Draft: connect('Review', 'ai_tool'),
    },
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const silent = workflow()
  silent.id = 'MB15SilentReply1'
  silent.name = 'MB 15 · Missing reply node'
  silent.nodes[0].webhookId = 'mb15-silent'
  silent.nodes = silent.nodes.filter((n) => n.name !== 'Reply')
  delete silent.connections.Agent
  const last = workflow()
  last.id = 'MB15LastNodeTest'
  last.name = 'MB 15 · Last node mode'
  last.nodes[0].webhookId = 'mb15-last'
  last.nodes[0].parameters.options.responseMode = 'lastNode'
  last.nodes = last.nodes.filter((n) => n.name !== 'Reply')
  delete last.connections.Agent
  writeFileSync('/tmp/flows.json', JSON.stringify([workflow(), silent, last]))
  writeFileSync(
    '/tmp/mock-key.json',
    JSON.stringify([
      { ...model, type: 'openAiApi', data: { apiKey: 'simulator', url: localhost + '/v1' } },
    ]),
  )
}
