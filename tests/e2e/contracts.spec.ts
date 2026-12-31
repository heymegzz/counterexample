import { test, expect } from '@playwright/test'
import { runner } from './worker'
const order = {
  ddl: 'create table sales(id int primary key,total decimal(10,2) not null);create table wire(id int primary key,sale int not null references sales(id),paid decimal(10,2) not null)',
  reference: 'select sum(total) from sales where id=1',
  candidate: 'select sum(total) from sales a join wire b on b.sale=a.id where a.id=1',
  domains: { 'sales.total': ['177.07'] },
  rules: [{ op: 'split', table: 'wire', field: 'paid', source: 'total', via: 'sale' }],
}
test('split transfers reconcile exactly and evidence points to the parent rows', async ({
  page,
}) => {
  const run = await runner(page)
  const r = await run(order, false)
  expect(r.outcome).toMatch(/Counterexample/)
  expect(r.steps.at(-1)?.data.wire).toHaveLength(2)
  expect(r.diagnosis?.observations).toContainEqual(
    expect.stringMatching(/sales #1 .*2 related wire/),
  )
  expect(r.trace?.length).toBeGreaterThan(0)
  const first = r.steps[0].data.wire
  expect(first.map((p) => Number(p.paid)).reduce((a, b) => a + b)).toBeCloseTo(177.07)
  expect(r.duplicates).toBeDefined()
  await expect(
    run(
      { ...order, rules: [{ op: 'split', table: 'wire', field: 'sale', source: 'total' }] },
      false,
    ),
  ).rejects.toThrow(/non-key/)
})
test('query conversion errors remain visible to the reviewer', async ({ page }) => {
  const run = await runner(page)
  await expect(
    run({
      ...order,
      data: { sales: [{ id: 1, total: '1.00' }], wire: [] },
      candidate: "SELECT CAST('bad' AS INTEGER) FROM sales",
    }),
  ).rejects.toThrow(/Conversion|convert/i)
})
