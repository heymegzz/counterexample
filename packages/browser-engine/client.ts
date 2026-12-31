import type { Config, Report } from './types'

export function start(config: Config, replay = false, progress?: (s: string) => void) {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  let cancel = () => {}
  const promise = new Promise<Report>((resolve, reject) => {
    const fail = (error: string) => {
      worker.terminate()
      reject(Error(error))
    }
    cancel = () => fail('Cancelled')
    if (JSON.stringify(config).length > 75000) return fail('Input exceeds 75 KB')
    worker.onerror = (e) => fail(e.message || 'Worker initialization failed')
    worker.onmessage = ({ data }) =>
      data.progress
        ? progress?.(data.progress)
        : data.error
          ? fail(data.error)
          : resolve(data.report)
    worker.postMessage({ config, replay })
  })
  const timeout = setTimeout(() => {
    worker.terminate()
    rejectTimeout?.(Error('Worker deadline exceeded'))
  }, 25000)
  let rejectTimeout: ((e: Error) => void) | undefined
  const deadline = new Promise<never>((_, reject) => (rejectTimeout = reject))
  return {
    cancel,
    promise: Promise.race([promise, deadline]).finally(() => {
      clearTimeout(timeout)
      worker.terminate()
    }),
  }
}
