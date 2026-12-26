import { readdirSync } from 'node:fs'
import { getPriority, setPriority } from 'node:os'
import { GB_ENV, SMALL_VERIFY_GB, VERIFY_LIMITS } from './guard/guard.constants'
import { underGuard } from './guard/under'
import { Refusal } from './land/git'
import { elapsed, lastLines, onExit, run, type Ran } from './lib/run'
import { changedFiles } from './verify/affected'
import { bunTest, perTestMs, type TestRun } from './verify/bunTest'
import { verifyHead } from './verify/head'
import { company, jobCount, readMachine } from './verify/jobs'
import { batches, BUILD_LIMIT, CHECK_LIMIT, heldOver, LIGHT_GB, LONG_LIMIT, shareCount, testLimit, unrecorded, WEIGHTS_FILE, type Weights } from './verify/limits'
import { parseOptions, USAGE } from './verify/options'
import { writeReport } from './verify/report'
import { afterSecondLook, onceOrTwice, starved } from './verify/rerun'
import { listIn, selection } from './verify/selection'
import { DURATIONS_FILE, loadDurations, saveDurations, split, type Durations } from './verify/shards'
import { TIMING } from './verify/timing'

/* bun run verify: check; the test suite over several processes with the long goldens beside it; the timing tests one at a time; the build.
   --changed   only the test files a change can move; no long goldens, no build
   --quick     those files and the build; a sim change keeps its goldens (--files <list> in place of git, --beside <list> takes only the tests both lists move)
   --head      the full run over HEAD in a clean copy, then settles the list of commits landed without one
   --record    one process a file, and write how long each took to scripts/verify/durations.json and how much it held to memory.json
   --nice <n>  priority (default 19; 0 keeps the shell's) */

const RECORD_SHARES = 4
const root = process.cwd()
const bun = process.execPath
const options = parseOptions(process.argv.slice(2))
if (!options) {
  console.log(USAGE)
  process.exit(2)
}
const { mode, record, nice, report } = options
const limits = mode === 'quick' || mode === 'changed' ? { ...VERIFY_LIMITS, gb: SMALL_VERIFY_GB } : VERIFY_LIMITS
await underGuard(limits, nice)
/* Only ever nicer: a shell may have started this above 19 already, and going back down is refused. */
if (nice > getPriority()) setPriority(0, nice)

const started = performance.now()
const failedParts: string[] = []
const failures: TestRun['failures'] = []
const since = (from: number): string => elapsed((performance.now() - from) / 1000)

/* `ok` null: the part had nothing to run, which is not a pass. */
function part(name: string, ok: boolean | null, detail: string, notes: string[] = []): void {
  if (ok === false) failedParts.push(name)
  console.log(`${name.padEnd(8)}${ok === null ? 'none' : ok ? 'ok  ' : 'FAIL'}  ${detail}`)
  for (const note of notes) console.log(`  ${note.split('\n').join('\n    ')}`)
}

function failureNotes(runs: Pick<TestRun, 'failures'>[]): string[] {
  const found = runs.flatMap((r) => r.failures)
  failures.push(...found)
  return found.map((f) => `FAIL ${f.file}: ${f.name}${f.timedOut ? ' (timed out)' : ''}`)
}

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
  if (report) writeReport(report, { failed: failedParts, failures })
  process.exit(failedParts.length === 0 ? 0 : 1)
}

interface Sharded {
  runs: TestRun[]
  /* A line for each process that held more than was planned for it. */
  over: string[]
}

/* `shares` processes at a time, each on the next list until none is left. */
async function shardedTests(lists: string[][], durations: Durations, shares: number): Promise<Sharded> {
  const queue = [...lists]
  const runs: TestRun[] = []
  const over: string[] = []
  const worker = async (): Promise<void> => {
    for (let list = queue.shift(); list !== undefined; list = queue.shift()) {
      const result = await bunTest(root, list, {}, testLimit(list, durations))
      const heavy = heldOver(list, result.gb ?? 0, weights)
      if (heavy) over.push(heavy)
      if (record && result.ok) keep(list[0], result, durations)
      runs.push(result)
    }
  }
  await Promise.all(Array.from({ length: shares }, worker))
  return { runs, over }
}

function keep(file: string, result: TestRun, durations: Durations): void {
  durations[file] = result.seconds
  if ((result.gb ?? 0) > LIGHT_GB) weights[file] = result.gb ?? 0
  else delete weights[file]
}

async function timingTests(files: string[], durations: Durations): Promise<{ runs: TestRun[]; passedAlone: string[] }> {
  const runs: TestRun[] = []
  const passedAlone: string[] = []
  for (const file of files) {
    const beside = machine.others()
    const alone = async (): Promise<boolean> => (await machine.untilAlone()) || beside
    const { first, final, flaky } = await onceOrTwice(file, TIMING[file], () => bunTest(root, [file], {}, testLimit([file], durations), perTestMs()), alone)
    if (record && first.ok) durations[file] = first.seconds
    runs.push(final)
    passedAlone.push(...flaky)
  }
  return { runs, passedAlone }
}

if (mode === 'head') {
  try {
    process.exit(await verifyHead(root, ['--nice', String(nice)]))
  } catch (error) {
    if (!(error instanceof Refusal)) throw error
    console.log(error.message)
    process.exit(error.code)
  }
}

const checked = await run([bun, 'scripts/check.ts'], { cwd: root, timeout: CHECK_LIMIT })
part('check', passed(checked), elapsed(checked.seconds), commandNotes(checked, CHECK_LIMIT, 40))
if (!passed(checked)) {
  console.log('tests, timing, long, build: not run')
  finish()
}

const machine = company()
/* A signal ends through onExit, finish() through process.exit. */
onExit(machine.leave)
process.on('exit', machine.leave)

const all = readdirSync(`${root}/tests`, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => `tests/${f}`)
  .sort()
const changed = mode === 'full' ? [] : options.files ? listIn(options.files) : await changedFiles(root)
const beside = options.beside ? listIn(options.beside) : undefined
const { tests: chosen, long } = selection(root, all, mode, { files: changed, beside })
const durations = loadDurations(root)
const weights: Weights = loadDurations(root, WEIGHTS_FILE)
const timed = chosen.filter((f) => f in TIMING)
/* A long file holds its short cases too. A recording times every file, so there it stays. */
const rest = chosen.filter((f) => !(f in TIMING) && (record || !long.includes(f)))
const unsaid = record ? null : unrecorded(rest, durations)

/* The long goldens take one of the places beside the shards, and of the booked memory. */
const longBeside = long.length > 0 && !record
const booked = Number(process.env[GB_ENV]) || limits.gb
const shares = record ? RECORD_SHARES : shareCount(booked, jobCount(readMachine(), machine.taken()), longBeside)
machine.hold(shares + (longBeside ? 1 : 0))
const lists = record ? (split(rest, durations, 1)[0] ?? []).map((file) => [file]) : batches(rest, durations, weights)

async function shardPart(): Promise<Sharded & { took: string }> {
  const from = performance.now()
  const sharded = await shardedTests(lists, durations, shares)
  return { ...sharded, took: since(from) }
}

/* Said after the long goldens have ended, so that a file tried again has the machine to itself. */
async function reportShards({ runs, over, took }: Sharded & { took: string }): Promise<void> {
  if (rest.length === 0) return part('tests', null, `0 of ${all.length} files selected, nothing run`)
  const most = Math.max(...runs.map((r) => r.gb ?? 0))
  const detail = `${rest.length} of ${all.length} files in ${lists.length} processes, ${Math.min(shares, lists.length)} at once, at most ${most.toFixed(1)} GB in one, ${counts(runs)} (${took})`
  const said = [...over, ...(unsaid ? [unsaid] : [])]
  const again = starved(runs)
  if (again.length === 0) return part('tests', runs.every((r) => r.ok), detail, [...failureNotes(runs), ...said])
  await machine.untilAlone()
  const reruns: TestRun[] = []
  for (const file of again) reruns.push(await bunTest(root, [file], {}, testLimit([file], durations)))
  const { failures: left, flaky } = afterSecondLook(runs, again, reruns)
  part('tests', left.length === 0, detail, [...failureNotes([{ failures: left }]), ...flaky.map((f) => `FLAKY ${f.file}: ${f.name}: timed out, then passed alone`), ...said])
}

async function longPart(): Promise<void> {
  if (long.length === 0) return
  const ran = await bunTest(root, long, { LONG_GOLDEN: '1' }, LONG_LIMIT)
  part('long', ran.ok, `${counts([ran])} (${elapsed(ran.seconds)})`, failureNotes([ran]))
}

async function shardAndLong(): Promise<Sharded & { took: string }> {
  if (!record) return (await Promise.all([shardPart(), longPart()]))[0]
  const sharded = await shardPart()
  await longPart()
  return sharded
}

const sharded = await shardAndLong()
/* What is left runs one process at a time. */
machine.hold(1)
await reportShards(sharded)

let at = performance.now()
if (timed.length === 0) {
  part('timing', null, 'no timing file selected, nothing run')
} else {
  const { runs, passedAlone } = await timingTests(timed, durations)
  part('timing', runs.every((r) => r.ok), `${timed.length} files one at a time, ${counts(runs)} (${since(at)})`, [...failureNotes(runs), ...passedAlone])
}

if (record) {
  saveDurations(root, durations)
  saveDurations(root, weights, WEIGHTS_FILE, 2)
  console.log(`durations written to ${DURATIONS_FILE}, memory to ${WEIGHTS_FILE}`)
}

if (mode === 'changed') {
  console.log('long, build: skipped with --changed')
} else {
  if (long.length === 0) console.log('long: not run, no sim file changed')
  const built = await run([bun, 'run', 'build'], { cwd: root, timeout: BUILD_LIMIT })
  part('build', passed(built), elapsed(built.seconds), commandNotes(built, BUILD_LIMIT, 25))
}

finish(chosen.length === 0 && long.length === 0)
