export type Cell = string | number | null | boolean
export type Row = Record<string, Cell>
export type Data = Record<string, Row[]>
export type Result = { columns: string[]; types: string[]; rows: Cell[][] }
export const modes = ['Differential', 'Invariant', 'Metamorphic', 'AI evaluation'] as const
export type Config = {
  id: string
  title: string
  ddl: string
  reference: string
  candidate: string
  profile?: 'realistic' | 'edge'
  domains?: Record<string, Cell[]>
  probes?: number
  rules?: import('./contracts').Relation[]
  seed: number
  budget: number
  rows: number
  mode?: string
  question?: string
  data?: Data
  simplify?: boolean
  ordered?: boolean
  tolerance?: string
  rule?: string
  column?: number
  expected?: string
  table?: string
  field?: string
  record?: string
  why?: string
}
export type Step = {
  data: Data
  left: Result
  right: Result
  missing: Cell[][]
  extra: Cell[][]
  signature: string
  change?: string
  transformed?: Data
}
export type Report = {
  proposed?: number
  duplicates?: number
  startupMs?: number
  trace?: string[]
  reductionMs?: number
  status?: string
  diagnosis?: ReturnType<typeof import('./diagnosis').diagnose>
  tested: number
  skipped: number
  iterations: number
  ms: number
  steps: Step[]
  analysis: string[]
  hints: string[]
  outcome: string
  reason: string
}
