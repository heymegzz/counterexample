import type { Config, Step } from './types'
export function reason(c: Config, s: Step) {
  const pair = (c.reference + ' ' + c.candidate).toUpperCase()
  const patterns: [boolean, string][] = [
    [
      c.mode === 'Invariant',
      'A row or aggregate violates the selected property. Check the output column and its contract.',
    ],
    [
      c.mode === 'Metamorphic',
      'The declared input change altered the expected output relation. Check its preconditions.',
    ],
    [
      !Object.values(s.data).flat().length,
      'Check what the aggregate returns on empty input and whether a default is required.',
    ],
    [/\bNOT\s+IN/.test(pair), 'A NULL can make NOT IN unknown. Check the subquery for a null key.'],
    [
      /COUNT\s*\(/.test(pair) && pair.includes('*') && !pair.includes('JOIN'),
      'COUNT(expression) skips NULL. Inspect nullable rows.',
    ],
    [
      /DISTINCT/.test(pair),
      'DISTINCT may collapse legitimate repeated values. Compare entity keys.',
    ],
    [
      /LEFT JOIN/.test(pair),
      'A WHERE predicate may reject a missing child. Inspect the condition in ON.',
    ],
    [
      /JOIN/.test(pair),
      'Check join cardinality. Multiple children repeat a parent, while unmatched parents can disappear.',
    ],
    [/ORDER BY/.test(pair) && !!c.ordered, 'Check sort direction and tie breakers.'],
    [/GROUP BY/.test(pair), 'Check whether the grouping columns uniquely identify the entity.'],
    [/\bAND\b/.test(pair) && /\bOR\b/.test(pair), 'AND binds before OR. Inspect parentheses.'],
    [/(>=|<=|>|<)/.test(pair), 'Check the boundary and whether equality should be included.'],
    [/WHERE/.test(pair), 'Check omitted filters and three-valued predicates.'],
    [/SUM|AVG/.test(pair), 'Inspect signs, units, rounding and the input grain of the aggregate.'],
  ]
  return (
    'Hypothesis · ' +
    (patterns.find(([ok]) => ok)?.[1] ?? 'Inspect projections and input multiplicity.') +
    ' Save these rows and assert the intended behavior on every change.'
  )
}
