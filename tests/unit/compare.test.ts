import assert from 'node:assert/strict'
import test from 'node:test'
import { compare } from '../../packages/browser-engine/compare.ts'
import type { Cell, Config, Result } from '../../packages/browser-engine/types.ts'

const config: Config = {
  id: 'comparison', title: 'Comparison', ddl: '', reference: '', candidate: '',
  seed: 42, budget: 1, rows: 2,
}

function column(values: Cell[], type = 'INTEGER'): Result {
  return { columns: ['x'], types: [type], rows: values.map(value => [value]) }
}

test('a duplicate consumes one matching occurrence', () => {
  const diff = compare(column([1, 1, 2]), column([2, 1, 2]), config)
  assert.deepEqual(diff, { missing: [[1]], extra: [[2]], signature: 'changed' })
})

test('order affects the answer only under an ordered contract', () => {
  const a = column([null, 2])
  const b = column([2, null])
  assert.equal(compare(a, b, config).signature, 'match')
  assert.equal(compare(a, b, { ...config, ordered: true }).signature, 'changed')
})

test('a flexible row can yield a match to a more constrained row', () => {
  const result = compare(column([1, 0]), column([0, 2]), { ...config, tolerance: '1' })
  assert.equal(result.signature, 'match')
})

test('large exact integers survive the JavaScript numeric boundary', () => {
  const a = column(['9007199254740992'], 'BIGINT')
  const b = column(['9007199254740993'], 'DECIMAL(20,0)')
  assert.equal(compare(a, b, config).signature, 'increase')
})

test('SQL NULL, zero and text require separate observations', () => {
  assert.equal(compare(column([null]), column([0]), config).signature, 'null-left')
  assert.equal(compare(column([0]), column(['0'], 'VARCHAR'), config).signature, 'incompatible')
})

test('invalid tolerances cannot mask discrepancies', () => {
  for (const tolerance of ['Infinity', '-0.01', 'NaN']) {
    assert.throws(() => compare(column([1]), column([2]), { ...config, tolerance }), /finite/)
  }
})
