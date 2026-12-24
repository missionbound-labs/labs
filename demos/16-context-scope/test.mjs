// @ts-check
import test from 'node:test'
import assert from 'node:assert/strict'
import { retrieve } from './context.mjs'

test('Same query, same public and tenant A notes, tenant B only in the baseline', () => {
  assert.deepEqual(
    retrieve('refunds', false).map((n) => n.tenant),
    ['public', 'A', 'B'],
  )
  assert.deepEqual(
    retrieve('refunds', true).map((n) => n.tenant),
    ['public', 'A'],
  )
})
test('Only a foreign note matches', () => {
  assert.deepEqual(retrieve('BLUE', true), [])
  assert.equal(retrieve('BLUE', false).length, 1)
})
