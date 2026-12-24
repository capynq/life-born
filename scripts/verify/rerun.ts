import type { Failure, TestRun } from './bunTest'
import type { TimingFile } from './timing'

/* A timing file is run a second time only when every failure of the first is one its entry excuses, and a third time, once alone, when another run of verify was beside it. Passing then is not a failure, but it is said. */

export function excused(entry: TimingFile, failures: Failure[]): boolean {
  const one = (f: Failure): boolean => f.isTest && (entry.wallClock === 'all' || entry.wallClock?.includes(f.name) === true || (f.timedOut && entry.slow?.includes(f.name) === true))
  return failures.length > 0 && failures.every(one)
}

export async function onceOrTwice(file: string, entry: TimingFile, runIt: () => Promise<TestRun>, alone: () => Promise<boolean> = async () => false): Promise<{ first: TestRun; final: TestRun; flaky: string[] }> {
  const first = await runIt()
  if (first.ok || !excused(entry, first.failures)) return { first, final: first, flaky: [] }
  let final = await runIt()
  if (!final.ok && excused(entry, final.failures) && (await alone())) final = await runIt()
  const flaky = final.ok ? first.failures.map((f) => `FLAKY ${f.file || file}: ${f.name}: failed, then passed alone`) : []
  return { first, final, flaky }
}

const cutOff = (f: Failure): boolean => f.isTest && f.timedOut

/* A test cut off at its time limit may only have been starved of the processor: its file gets one more run, alone, whatever else failed. */
export function starved(runs: TestRun[]): string[] {
  return [...new Set(runs.flatMap((run) => run.failures).filter(cutOff).map((f) => f.file))]
}

/* What the shards and the second runs say together. Only a cut off test whose file then passed is answered; every other failure stands. */
export function afterSecondLook(runs: TestRun[], again: string[], reruns: TestRun[]): { failures: Failure[]; flaky: Failure[] } {
  const first = runs.flatMap((run) => run.failures)
  const stand = first.filter((f) => !cutOff(f))
  const said = new Set(stand.map((f) => `${f.file} ${f.name}`))
  const more = reruns.flatMap((run) => run.failures).filter((f) => !said.has(`${f.file} ${f.name}`))
  const flaky = first.filter((f) => cutOff(f) && reruns[again.indexOf(f.file)]?.ok)
  return { failures: [...stand, ...more], flaky }
}
