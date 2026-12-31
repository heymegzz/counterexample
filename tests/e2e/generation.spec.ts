import { test, expect } from '@playwright/test'
import { runner } from './worker'

const cases = [
  [
    'inventory',
    'create table inventory(sku int primary key,units int not null)',
    'select sku from inventory where sku>=73',
    'select sku from inventory where sku>73',
  ],
  [
    'boundary alias',
    'create table parcel(tracking bigint primary key)',
    'select p.tracking from parcel p where p.tracking<=9007199254740993',
    'select p.tracking from parcel p where p.tracking<9007199254740993',
  ],
  [
    'primary pair',
    'create table enrollment(student_id int,course_id int,primary key(student_id,course_id))',
    'select count(distinct student_id) from enrollment',
    'select count(*) from enrollment',
  ],
  [
    'other direction',
    'create table enrollment(student_id int,course_id int,unique(student_id,course_id))',
    'select count(distinct course_id) from enrollment',
    'select count(*) from enrollment',
  ],
  [
    'leap',
    'create table lab(slot date primary key)',
    "select slot from lab where slot>='2024-02-29'",
    "select slot from lab where slot>'2024-02-29'",
  ],
  [
    'child first',
    'create table placements(id int primary key,board int,seat int,foreign key(board,seat) references hall(board,seat));create table hall(board int,seat int,primary key(board,seat))',
    'select count(distinct board) from placements',
    'select count(*) from placements',
  ],
  [
    'overlap',
    'create table meter(id int primary key,customer_name varchar not null,status varchar,amount decimal(12,2) check(amount>0),unique(id,status))',
    "select id from meter where status='cleared' AND amount>=231.30",
    "select id from meter where status='cleared' AND amount>231.30",
  ],
  [
    'many-to-many',
    'create table kids(k int primary key);create table sports(s int primary key);create table teams(k int references kids(k),s int references sports(s),primary key(k,s))',
    'select count(distinct k) from teams',
    'select count(*) from teams',
  ],
  [
    'empty parent',
    'create table agents(id int primary key);create table cases(id int primary key,owner int references agents(id))',
    'SELECT COUNT(*) FROM cases',
    'SELECT COUNT(owner) FROM cases',
  ],
  [
    'bounded',
    'create table tax(id int primary key,price decimal(8,2) check(price>=1000.00))',
    'select sum(price) from tax',
    'select sum(distinct price) from tax',
  ],
]
test('blind targeted generation discovers unseen discrepancies and replays smaller inputs', async ({
  page,
}) => {
  test.setTimeout(175000)
  const run = await runner(page)
  for (const [id, ddl, reference, candidate] of cases) {
    const cfg = { id, ddl, reference, candidate, budget: 9, rows: id === 'inventory' ? 1 : 4 }
    const report = await run(cfg, false)
    expect(report.outcome, id).toMatch(/Counterexample/)
    const witness = report.steps.at(-1)!
    if (id === 'inventory') expect(witness.data.inventory).toEqual([{ sku: 73, units: 1 }])
    if (id === 'primary pair') {
      expect(witness.data.enrollment).toHaveLength(2)
      expect(witness.left.rows).toEqual([['1']])
      expect(witness.right.rows).toEqual([['2']])
    }
    if (id === 'overlap') expect(witness.data.meter[0].customer_name).not.toBe('cleared')
    const step = (await run({ ...cfg, data: witness.data })).steps[0]
    expect(step.signature, id).toEqual(witness.signature)
  }
})
