import { tables, inserts } from './schema'
import { inspect } from './ast'
import type { Config, Step } from './types'
import { stringify } from 'yaml'

export function artifact(c: Config, s: Step, kind: string, modelName = 'candidate') {
  const model = tables(c.ddl)
  const reference = inspect(c.reference).sql
  const candidate = ['Invariant', 'Metamorphic'].includes(c.mode || '')
    ? reference
    : inspect(c.candidate).sql
  const fixture = {
    version: 1,
    engine: '0.1.0',
    ...c,
    data: s.data,
    expectedOutput: s.left,
    observed: s.right,
    signature: s.signature,
  }
  const json = JSON.stringify(fixture, null, 2)
  if (kind === 'JSON') return json
  const sql = (data: Step['data'], queries: string[]) =>
    [
      'BEGIN TRANSACTION',
      ...model.map((t) => t.sql),
      ...inserts(model, data),
      ...queries,
      'ROLLBACK',
    ].join(';\n') + ';'
  if (kind === 'SQL')
    return (
      '-- ' +
      JSON.stringify({
        seed: c.seed,
        ordered: c.ordered,
        epsilon: c.tolerance,
        expected: s.left,
        engine: fixture.engine,
        mode: c.mode,
        rule: c.rule,
      }).replace(/[\r\n]/g, ' ') +
      '\n' +
      (s.transformed
        ? sql(s.data, [reference]) + '\n' + sql(s.transformed, [reference])
        : sql(s.data, c.mode === 'Invariant' ? [reference] : [reference, candidate]))
    )
  if (c.mode === 'Invariant' || c.mode === 'Metamorphic')
    throw Error('Use JSON or SQL for properties')
  if (kind === 'Pytest')
    return (
      'import json\nfrom counterexample.search import compare\n\n\ndef test_regression():\n    case = json.loads(' +
      JSON.stringify(json) +
      ')\n    result = compare(case["ddl"], case["data"], case["reference"], case["candidate"], case.get("ordered",False),case.get("tolerance") or 0)\n    assert result["category"] == "match", result\n'
    )
  if (
    !/^[a-z_][a-z0-9_]*$/i.test(modelName) ||
    new Set(s.left.columns).size !== s.left.columns.length ||
    s.left.columns.some((k) => !/^[a-z_]\w*$/i.test(k)) ||
    c.ordered ||
    Number(c.tolerance)
  )
    throw Error('dbt requires simple unique projection aliases, bag comparison and exact equality')
  return stringify({
    unit_tests: [
      {
        name: 'counterexample_' + modelName,
        model: modelName,
        description: json,
        given: model.map((t) => ({ input: "ref('" + t.id + "')", rows: s.data[t.id] })),
        expect: {
          rows: s.left.rows.map((row) =>
            Object.fromEntries(row.map((v, j) => [s.left.columns[j], v])),
          ),
        },
      },
    ],
  })
}
