import type { Failure, TestRun } from './bunTest'
import type { TimingFile } from './timing'

/* A timing file is run a second time only when every failure of the first is one its entry excuses. Passing then is not a failure, but it is said. */

export function excused(entry: TimingFile, failures: Failure[]): boolean {
  const one = (f: Failure): boolean => f.isTest && (entry.wallClock === 'all' || entry.wallClock?.includes(f.name) === true || (f.timedOut && entry.slow?.includes(f.name) === true))
  return failures.length > 0 && failures.every(one)
}

export async function onceOrTwice(file: string, entry: TimingFile, runIt: () => Promise<TestRun>): Promise<{ first: TestRun; final: TestRun; flaky: string[] }> {
  const first = await runIt()
  if (first.ok || !excused(entry, first.failures)) return { first, final: first, flaky: [] }
  const final = await runIt()
  const flaky = final.ok ? first.failures.map((f) => `FLAKY ${f.file || file}: ${f.name}: failed, then passed alone`) : []
  return { first, final, flaky }
}
