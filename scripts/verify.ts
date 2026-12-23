import { readdirSync } from 'node:fs'
import { setPriority } from 'node:os'
import { elapsed, lastLines, run, type Ran } from './lib/run'
import { affectedTests, changedFiles } from './verify/affected'
import { bunTest, type TestRun } from './verify/bunTest'
import { BUILD_LIMIT, CHECK_LIMIT, LONG_LIMIT, testLimit } from './verify/limits'
import { onceOrTwice } from './verify/rerun'
import { DURATIONS_FILE, loadDurations, saveDurations, split, type Durations } from './verify/shards'
import { LONG_GOLDEN_TESTS, TIMING } from './verify/timing'

/* bun run verify: check, the test suite over 4 processes, the timing tests one at a time, the long goldens, the build.
   --changed   only the test files a change can move; no long goldens, no build
   --record    one process a file, and write how long each took to scripts/verify/durations.json
   --nice <n>  priority (default 19; 0 keeps the shell's) */

const SHARES = 4
const root = process.cwd()
const bun = process.execPath
const args = process.argv.slice(2)
const changedOnly = args.includes('--changed')
const record = args.includes('--record')
const niceAt = args.indexOf('--nice')
const nice = niceAt < 0 ? 19 : Number(args[niceAt + 1])
const unknown = args.filter((a, i) => !['--changed', '--record', '--nice'].includes(a) && !(niceAt >= 0 && i === niceAt + 1))
if (unknown.length > 0 || !Number.isInteger(nice) || nice < 0 || nice > 19) {
  console.log('usage: bun run verify [--changed] [--record] [--nice <0..19>]')
  process.exit(2)
}
if (nice > 0) setPriority(0, nice)

const started = performance.now()
const failedParts: string[] = []
const since = (from: number): string => elapsed((performance.now() - from) / 1000)

/* `ok` null: the part had nothing to run, which is not a pass. */
function part(name: string, ok: boolean | null, detail: string, notes: string[] = []): void {
  if (ok === false) failedParts.push(name)
  console.log(`${name.padEnd(8)}${ok === null ? 'none' : ok ? 'ok  ' : 'FAIL'}  ${detail}`)
  for (const note of notes) console.log(`  ${note.split('\n').join('\n    ')}`)
}

const failureNotes = (runs: TestRun[]): string[] => runs.flatMap((r) => r.failures.map((f) => `FAIL ${f.file}: ${f.name}${f.timedOut ? ' (timed out)' : ''}`))
const total = (runs: TestRun[], key: 'pass' | 'fail' | 'skip'): number => runs.reduce((sum, r) => sum + r[key], 0)
const counts = (runs: TestRun[]): string => `${total(runs, 'pass')} pass, ${total(runs, 'fail')} fail, ${total(runs, 'skip')} skip`

function commandNotes(ran: Ran, limit: number, lines: number): string[] {
  if (ran.timedOut) return [`did not finish within ${elapsed(limit)} and was killed`, ...lastLines(ran.output, lines)]
  return ran.code === 0 ? [] : lastLines(ran.output, lines)
}

const passed = (ran: Ran): boolean => ran.code === 0 && !ran.timedOut

function finish(noTests = false): never {
  const took = since(started)
  const good = noTests ? 'verify: check passed, NO TESTS RAN (0 test files selected)' : 'verify ok'
  console.log(failedParts.length === 0 ? `${good} (${took})` : `verify failed: ${failedParts.join(', ')} (${took})`)
  process.exit(failedParts.length === 0 ? 0 : 1)
}

async function shardedTests(files: string[], durations: Durations): Promise<TestRun[]> {
  if (!record) return Promise.all(split(files, durations, SHARES).map((list) => bunTest(root, list, {}, testLimit(list, durations))))
  const queue = split(files, durations, 1)[0] ?? []
  const runs: TestRun[] = []
  const worker = async (): Promise<void> => {
    for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
      const result = await bunTest(root, [file], {}, testLimit([file], durations))
      if (result.ok) durations[file] = result.seconds
      runs.push(result)
    }
  }
  await Promise.all(Array.from({ length: SHARES }, worker))
  return runs
}

async function timingTests(files: string[], durations: Durations): Promise<{ runs: TestRun[]; passedAlone: string[] }> {
  const runs: TestRun[] = []
  const passedAlone: string[] = []
  for (const file of files) {
    const { first, final, flaky } = await onceOrTwice(file, TIMING[file], () => bunTest(root, [file], {}, testLimit([file], durations)))
    if (record && first.ok) durations[file] = first.seconds
    runs.push(final)
    passedAlone.push(...flaky)
  }
  return { runs, passedAlone }
}

const checked = await run([bun, 'scripts/check.ts'], { cwd: root, timeout: CHECK_LIMIT })
part('check', passed(checked), elapsed(checked.seconds), commandNotes(checked, CHECK_LIMIT, 40))
if (!passed(checked)) {
  console.log('tests, timing, long, build: not run')
  finish()
}

const all = readdirSync(`${root}/tests`, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => `tests/${f}`)
  .sort()
const chosen = changedOnly ? affectedTests(root, all, await changedFiles(root)) : all
const durations = loadDurations(root)
const timed = chosen.filter((f) => f in TIMING)
const rest = chosen.filter((f) => !(f in TIMING))

let at = performance.now()
if (rest.length === 0) {
  part('tests', null, `0 of ${all.length} files selected, nothing run`)
} else {
  const sharded = await shardedTests(rest, durations)
  part('tests', sharded.every((r) => r.ok), `${rest.length} of ${all.length} files over ${Math.min(SHARES, rest.length)} processes, ${counts(sharded)} (${since(at)})`, failureNotes(sharded))
}

at = performance.now()
if (timed.length === 0) {
  part('timing', null, 'no timing file selected, nothing run')
} else {
  const { runs, passedAlone } = await timingTests(timed, durations)
  part('timing', runs.every((r) => r.ok), `${timed.length} files one at a time, ${counts(runs)} (${since(at)})`, [...failureNotes(runs), ...passedAlone])
}

if (record) {
  saveDurations(root, durations)
  console.log(`durations written to ${DURATIONS_FILE}`)
}

if (changedOnly) {
  console.log('long, build: skipped with --changed')
} else {
  const long = await bunTest(root, [...LONG_GOLDEN_TESTS], { LONG_GOLDEN: '1' }, LONG_LIMIT)
  part('long', long.ok, `${counts([long])} (${elapsed(long.seconds)})`, failureNotes([long]))
  const built = await run([bun, 'run', 'build'], { cwd: root, timeout: BUILD_LIMIT })
  part('build', passed(built), elapsed(built.seconds), commandNotes(built, BUILD_LIMIT, 25))
}

finish(chosen.length === 0)
