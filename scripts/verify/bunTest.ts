import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { availableParallelism, loadavg, tmpdir } from 'node:os'
import { join } from 'node:path'
import { GIB, TEST_PROCESS_GB, gbText } from '../guard/guard.constants'
import { elapsed, lastLines, run, type Ran } from '../lib/run'
import { OPTIONAL_TESTS } from './optional'

/* One bun test process over named files, read back from its text output and its junit report. It is trusted only when both say every file ran a test. */

export interface Failure {
  file: string
  name: string
  /* A named test that failed, not a file that did not load, a hook or a process that stopped. */
  isTest: boolean
  timedOut: boolean
}

export interface TestRun {
  pass: number
  fail: number
  skip: number
  failures: Failure[]
  seconds: number
  ok: boolean
  /* The most the process was seen to hold. */
  gb?: number
}

export interface Output {
  pass: number
  fail: number
  skip: number
  failures: Failure[]
  /* The closing line of the runner, null when it never got there. */
  ran: { tests: number; files: number } | null
  /* The file whose header came last: the one a killed run was in. */
  last: string
}

const FILE_LINE = /^(\S+\.test\.ts):$/
const FAIL_LINE = /^\(fail\) (.+?)(?: \[[\d.]+m?s\])?$/
const COUNT_LINE = /^ *(\d+) (pass|fail|skip)$/
const RAN_LINE = /^Ran (\d+) tests? across (\d+) files?\./
/* bun names the failed tests once more under this line, with no file over them. */
const RECAP = /^\d+ tests? failed:$/
const UNHANDLED = /^# Unhandled error/
const TIMED_OUT = /this test timed out/
const SUITE = /<testsuite name="([^"]*)" file="([^"]*)"([^>]*)>/g

export function readOutput(output: string): Output {
  const found = new Map<string, Failure>()
  const counts = { pass: 0, fail: 0, skip: 0 }
  let ran: Output['ran'] = null
  let file = ''
  let last = ''
  let recapped = false
  const add = (name: string, isTest: boolean): void => {
    last = `${file} ${name}`
    if (!found.has(last)) found.set(last, { file, name, isTest, timedOut: false })
  }
  const lines = output.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const header = FILE_LINE.exec(line)
    const failed = FAIL_LINE.exec(line)
    const count = COUNT_LINE.exec(line)
    const closing = RAN_LINE.exec(line)
    if (header) file = header[1]
    else if (count) counts[count[2] as keyof typeof counts] = Number(count[1])
    else if (closing) ran = { tests: Number(closing[1]), files: Number(closing[2]) }
    else if (RECAP.test(line)) recapped = true
    else if (recapped) continue
    else if (failed) add(failed[1], !failed[1].endsWith('(unnamed)'))
    else if (UNHANDLED.test(line)) add(lines.slice(i + 1, i + 8).find((l) => l.startsWith('error:')) ?? 'unhandled error', false)
    else if (TIMED_OUT.test(line)) {
      const timed = found.get(last)
      if (timed) timed.timedOut = true
    }
  }
  return { ...counts, failures: [...found.values()], ran, last: file }
}

export interface FileTests {
  tests: number
  /* Skipped and todo ones among them. */
  skipped: number
}

/* Tests per file from a junit report: the outermost suite of a file carries its name. */
export function testsPerFile(report: string): Map<string, FileTests> {
  const count = (attributes: string, key: string): number => Number(new RegExp(`\\b${key}="(\\d+)"`).exec(attributes)?.[1] ?? 0)
  return new Map([...report.matchAll(SUITE)].filter(([, name, file]) => name === file).map(([, , file, rest]) => [file, { tests: count(rest, 'tests'), skipped: count(rest, 'skipped') }]))
}

const whole = (file: string, name: string): Failure => ({ file, name, isTest: false, timedOut: false })

/* What keeps a run from counting: it stopped early, or a file it was given ran no test and is not excused. */
export function shortfalls(files: string[], code: number, read: Output, perFile: Map<string, FileTests>, output: string, optional: Readonly<Record<string, string>> = OPTIONAL_TESTS): Failure[] {
  const all = files.join(' ')
  const tail = (): string => lastLines(output, 15).join('\n')
  if (!read.ran) return [whole(all, `did not finish: exit ${code} and no closing line\n${tail()}`)]
  const out: Failure[] = []
  if (read.ran.files !== files.length) out.push(whole(all, `ran ${read.ran.files} of the ${files.length} files it was given`))
  for (const file of files) {
    if (read.failures.some((f) => f.file === file)) continue
    const held = perFile.get(file)
    if (!held?.tests) out.push(whole(file, 'no test in this file'))
    else if (held.skipped >= held.tests && !(file in optional)) out.push(whole(file, `no test ran in this file (${held.skipped} skipped)`))
  }
  if (code !== 0 && out.length === 0 && read.failures.length === 0) out.push(whole(all, `exit ${code}\n${tail()}`))
  return out
}

/* A shard's tests share a busy machine, where bun's 5 s a test is mostly want of processor. A real hang still ends at the limit of the whole run, which names the file. */
export const SHARD_TEST_MS = 120_000

/* A timing file runs alone and keeps bun's 5 s, stretched by as much as there is more at work than there are processors. */
const PER_TEST_MS = 5000
const MOST_STRETCH = 6

export const perTestMs = (load = loadavg()[0], cores = availableParallelism()): number => Math.round(PER_TEST_MS * Math.min(MOST_STRETCH, Math.max(1, load / cores)))

/* Why a run was killed from outside, or null when it ended by itself. */
function cutShort(ran: Ran, timeout: number | undefined): string | null {
  if (ran.overMemory !== undefined) return `held ${gbText(ran.overMemory)}, over ${TEST_PROCESS_GB} GB, and was killed`
  return ran.timedOut ? `did not finish within ${elapsed(timeout ?? 0)} and was killed` : null
}

export async function bunTest(root: string, files: string[], env: Record<string, string> = {}, timeout?: number, testMs = SHARD_TEST_MS): Promise<TestRun> {
  const dir = mkdtempSync(join(tmpdir(), 'verify-'))
  const report = join(dir, 'junit.xml')
  try {
    /* Told that an agent is reading, bun names only what failed, and a killed run would not say which file it was in. */
    const plain = { CLAUDECODE: undefined, AGENT: undefined, ...env }
    const ran = await run([process.execPath, 'test', ...files.map((f) => `./${f}`), `--timeout=${testMs}`, '--reporter=junit', `--reporter-outfile=${report}`], { cwd: root, env: plain, timeout, maxBytes: TEST_PROCESS_GB * GIB })
    const read = readOutput(ran.output)
    let perFile = new Map<string, FileTests>()
    try {
      perFile = testsPerFile(readFileSync(report, 'utf8'))
    } catch {}
    const cut = cutShort(ran, timeout)
    const short = cut
      ? [whole(read.last || files.join(' '), `${cut}${read.last ? `, ${files.length} files in the run, this one last started` : ''}\n${lastLines(ran.output, 15).join('\n')}`)]
      : shortfalls(files, ran.code, read, perFile, ran.output, env.LONG_GOLDEN ? {} : OPTIONAL_TESTS)
    const failures = [...read.failures, ...short]
    return { pass: read.pass, fail: read.fail, skip: read.skip, failures, seconds: ran.seconds, ok: ran.code === 0 && failures.length === 0, gb: (ran.peakBytes ?? 0) / GIB }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
