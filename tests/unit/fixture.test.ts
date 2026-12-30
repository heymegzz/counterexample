import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exactJSON } from '../../packages/browser-engine/exact.ts'
import { compare } from '../../packages/browser-engine/compare.ts'
import type { Config } from '../../packages/browser-engine/types.ts'

test('read legacy unquoted decimals and keys without changing SQL strings', () => {
  const text =
    '{"lines":[9007199254740993,1.200000000000000001,1e-8,-4,true,"0.234",null],"sql":"SELECT 9007199254740993 FROM lines"}'
  assert.deepEqual(exactJSON(text), {
    lines: ['9007199254740993', '1.200000000000000001', '1e-8', -4, true, '0.234', null],
    sql: 'SELECT 9007199254740993 FROM lines',
  })
})
test('precision on a tolerance boundary spans both parts of DECIMAL(38,18)', () => {
  const r = (v: string) => ({ columns: ['charge'], types: ['DECIMAL(38,18)'], rows: [[v]] })
  const a = r('10000000000000000000.000000000000000001')
  const b = r('0')
  assert.equal(compare(a, b, { tolerance: '10000000000000000000' } as Config).signature, 'decrease')
})
test('malformed numeric data stays invalid', () => {
  for (const json of ['[01]', '[1e+]', '[--3]', '[1.1.2]']) assert.throws(() => exactJSON(json))
})
