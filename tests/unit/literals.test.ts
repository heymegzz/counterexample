import test from 'node:test'
import assert from 'node:assert/strict'
import { inspect } from '../../packages/browser-engine/ast.ts'
import { tables } from '../../packages/browser-engine/schema.ts'
for (const literal of [
  '9007199254740991',
  '9007199254740992',
  '9007199254740993',
  '9223372036854775807',
  '-9223372036854775808',
  '-9007199254740993',
  '0.000000000000000001',
  '-0.123456789012345678',
  '99999999999999999999.123456789012345678',
  '1.000000',
  '1e-7',
]) {
  test('lossless projection, filter and aggregate ' + literal, () => {
    const q = inspect('SELECT SUM(' + literal + ') AS fee FROM items WHERE quantity >= ' + literal)
    assert.equal(q.sql.split(literal).length, 3)
    assert.deepEqual(q.hints, [literal, literal])
  })
}
test('ddl preserves large numeric defaults and checks', () => {
  const [t] = tables(
    'create table tariffs(unit decimal(38,18) default 987654321098765432.123456789001234500 check(unit>=0.000000000000000001))',
  )
  assert.ok(t.sql.includes('987654321098765432.123456789001234500'))
  assert.ok(t.sql.includes('0.000000000000000001'))
})
test('literal handling keeps identifiers and strings separate', () => {
  const s = inspect(
    "SELECT '1e4' AS rate2 FROM charges WHERE f = '3.000001' AND a=9007199254740993",
  )
  assert.deepEqual(s.hints, ['1e4', '3.000001', '9007199254740993'])
})
test('lossless literals cannot introduce another statement or a file reader', () => {
  for (const sql of [
    'select 1e5;delete from payments',
    "select 12e3 from read_csv('x')",
    'select 1e400',
    'select 1.001E-10; SELECT 2',
  ])
    assert.throws(() => inspect(sql))
})
