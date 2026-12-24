import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { ceilingProblems } from '../scripts/checks/ceiling'
import { run } from '../scripts/lib/run'
import { affectedTests, readsTheRepository } from '../scripts/verify/affected'
import { bunTest, readOutput, shortfalls, testsPerFile, type Failure, type TestRun } from '../scripts/verify/bunTest'
import { testLimit } from '../scripts/verify/limits'
import { OPTIONAL_CEILING, OPTIONAL_TESTS } from '../scripts/verify/optional'
import { excused, onceOrTwice } from '../scripts/verify/rerun'
import { split } from '../scripts/verify/shards'
import { LONG_GOLDEN_TESTS, TIMING, UNTIMED } from '../scripts/verify/timing'

const root = resolve(import.meta.dir, '..')
const temp = mkdtempSync(join(tmpdir(), 'verify-test-'))
afterAll(() => rmSync(temp, { recursive: true, force: true }))
setDefaultTimeout(60_000)

function tree(name: string, files: Record<string, string>): string {
  const at = join(temp, name)
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(at, file)), { recursive: true })
    writeFileSync(join(at, file), text)
  }
  return at
}

const PASSES = "import { expect, test } from 'bun:test'\ntest('adds', () => expect(1 + 1).toBe(2))\n"
const failure = (name: string, more: Partial<Failure> = {}): Failure => ({ file: 'tests/a.test.ts', name, isTest: true, timedOut: false, ...more })
const result = (failures: Failure[]): TestRun => ({ pass: 1, fail: failures.length, skip: 0, failures, seconds: 1, ok: failures.length === 0 })

describe('verify', () => {
  test('shares are even by recorded time, and every file is in one', () => {
    const shares = split(['a', 'b', 'c', 'd', 'e'], { a: 8, b: 4, c: 3, d: 1 }, 2)
    expect(shares).toEqual([['a', 'c'], ['b', 'e', 'd']])
    expect(split(['a'], {}, 4)).toEqual([['a']])
  })

  test('counts and failures are read from the runner output, each named once', () => {
    const output = [
      'tests/a.test.ts:',
      '(fail) grp > beta [1.20ms]',
      'tests/b.test.ts:',
      '# Unhandled error between tests',
      '-------------------------------',
      "error: Cannot find module './nope'",
      'tests/c.test.ts:',
      '(fail) slow [51.27ms]',
      '  ^ this test timed out after 50ms.',
      '(fail) slow [51.27ms]',
      ' 7 pass',
      ' 3 fail',
      ' 2 skip',
      '2 tests failed:',
      '(fail) grp > beta [0.28ms]',
      '(fail) slow [5000.00ms]',
      '  ^ this test timed out after 5000ms.',
      'Ran 12 tests across 3 files. [1.00s]',
    ].join('\n')
    expect(readOutput(output)).toEqual({
      pass: 7,
      fail: 3,
      skip: 2,
      failures: [
        failure('grp > beta'),
        failure("error: Cannot find module './nope'", { file: 'tests/b.test.ts', isTest: false }),
        failure('slow', { file: 'tests/c.test.ts', timedOut: true }),
      ],
      ran: { tests: 12, files: 3 },
      last: 'tests/c.test.ts',
    })
  })

  test('a run counts only when it closed and every file it was given ran a test', () => {
    const report = '<testsuite name="tests/a.test.ts" file="tests/a.test.ts" tests="2" x="" skipped="1" time="0">\n<testsuite name="grp" file="tests/a.test.ts" line="1" tests="9">'
    expect(testsPerFile(report)).toEqual(new Map([['tests/a.test.ts', { tests: 2, skipped: 1 }]]))
    const held = (...each: [string, number, number?][]): ReturnType<typeof testsPerFile> => new Map(each.map(([file, tests, skipped]) => [file, { tests, skipped: skipped ?? 0 }]))
    const files = ['tests/a.test.ts', 'tests/b.test.ts']
    const closed = readOutput(' 2 pass\nRan 2 tests across 2 files. [1.00s]')
    const names = (found: Failure[]): string[] => found.map((f) => `${f.file}: ${f.name.split('\n')[0]}`)
    const both = held(['tests/a.test.ts', 1], ['tests/b.test.ts', 1])
    expect(shortfalls(files, 0, closed, both, '')).toEqual([])
    expect(names(shortfalls(files, 0, closed, held(['tests/a.test.ts', 2]), ''))).toEqual(['tests/b.test.ts: no test in this file'])
    const skipped = held(['tests/a.test.ts', 2, 1], ['tests/b.test.ts', 3, 3])
    expect(names(shortfalls(files, 0, closed, skipped, '', {}))).toEqual(['tests/b.test.ts: no test ran in this file (3 skipped)'])
    expect(shortfalls(files, 0, closed, skipped, '', { 'tests/b.test.ts': 'why' })).toEqual([])
    expect(names(shortfalls(files, 0, closed, held(['tests/a.test.ts', 1]), '', { 'tests/b.test.ts': 'why' }))).toEqual(['tests/b.test.ts: no test in this file'])
    expect(names(shortfalls(files, 0, readOutput(''), new Map(), ''))).toEqual(['tests/a.test.ts tests/b.test.ts: did not finish: exit 0 and no closing line'])
    expect(names(shortfalls(['tests/a.test.ts'], 0, closed, held(['tests/a.test.ts', 2]), ''))).toEqual(['tests/a.test.ts: ran 2 of the 1 files it was given'])
    expect(names(shortfalls(files, 1, closed, both, ''))).toEqual(['tests/a.test.ts tests/b.test.ts: exit 1'])
  })

  test('real runs: a passing file is trusted, an empty one and one that quits are not', async () => {
    const at = tree('runs', { 'tests/pass.test.ts': PASSES, 'tests/empty.test.ts': 'export {}\n', 'tests/quits.test.ts': "import { test } from 'bun:test'\ntest('quits', () => process.exit(0))\n" })
    expect(await bunTest(at, ['tests/pass.test.ts'])).toMatchObject({ ok: true, pass: 1, failures: [] })
    const empty = await bunTest(at, ['tests/pass.test.ts', 'tests/empty.test.ts'])
    expect(empty.ok).toBe(false)
    expect(empty.failures.map((f) => `${f.file}: ${f.name}`)).toEqual(['tests/empty.test.ts: no test in this file'])
    const quits = await bunTest(at, ['tests/quits.test.ts'])
    expect(quits.ok).toBe(false)
    expect(quits.failures[0].name).toStartWith('did not finish')
  })

  test('real runs: a file whose tests are all skipped fails unless it is a listed long one', async () => {
    const skips = "import { test } from 'bun:test'\ntest.skip('later', () => {})\ntest.todo('one day')\n"
    const at = tree('skips', { 'tests/skips.test.ts': skips, 'tests/galaxy-a-resume.test.ts': skips })
    const own = await bunTest(at, ['tests/skips.test.ts'])
    expect(own.failures.map((f) => f.name)).toEqual(['no test ran in this file (2 skipped)'])
    expect(await bunTest(at, ['tests/galaxy-a-resume.test.ts'])).toMatchObject({ ok: true, pass: 0, skip: 1 })
    expect((await bunTest(at, ['tests/galaxy-a-resume.test.ts'], { LONG_GOLDEN: '1' })).ok).toBe(false)
  })

  test('a hung run names the file it was in, also when an agent runs it', async () => {
    const loops = "import { test } from 'bun:test'\ntest('quick', () => {})\ntest('loops', () => {\n  for (;;) {}\n})\n"
    const at = tree('loops', { 'tests/a.test.ts': PASSES, 'tests/loops.test.ts': loops })
    const was = process.env.CLAUDECODE
    process.env.CLAUDECODE = '1'
    try {
      const ran = await bunTest(at, ['tests/a.test.ts', 'tests/loops.test.ts'], {}, 10)
      expect(ran.failures.map((f) => f.file)).toEqual(['tests/loops.test.ts'])
      expect(ran.failures[0].name).toStartWith('did not finish within 10.0 s and was killed, 2 files in the run')
    } finally {
      if (was === undefined) delete process.env.CLAUDECODE
      else process.env.CLAUDECODE = was
    }
  })

  test('the optional tests are few, have a reason, and are there', () => {
    expect(ceilingProblems('optional', OPTIONAL_TESTS, OPTIONAL_CEILING)).toEqual([])
    expect(Object.keys(OPTIONAL_TESTS).filter((f) => !existsSync(join(root, f)))).toEqual([])
  })

  test('a run past its time is killed with what it started, and fails naming its files', async () => {
    const hangs = "import { test } from 'bun:test'\nimport { writeFileSync } from 'node:fs'\ntest('hangs', async () => {\n  writeFileSync('child.pid', String(Bun.spawn(['sleep', '40']).pid))\n  await Bun.sleep(40_000)\n}, 50_000)\n"
    const at = tree('hangs', { 'tests/hangs.test.ts': hangs })
    const ran = await bunTest(at, ['tests/hangs.test.ts'], {}, 3)
    expect(ran.ok).toBe(false)
    expect(ran.failures.map((f) => f.file)).toEqual(['tests/hangs.test.ts'])
    expect(ran.failures[0].name).toStartWith('did not finish within 3.0 s')
    expect(ran.seconds).toBeLessThan(30)
    const child = Number(readFileSync(join(at, 'child.pid'), 'utf8'))
    await Bun.sleep(200)
    expect((await run(['ps', '-p', String(child)])).code).toBe(1)
  })

  test('a signal to the runner leaves no grandchild behind', async () => {
    const runner = `import { run } from '${join(root, 'scripts/lib/run')}'\nawait run(['sh', '-c', 'sleep 40 & echo $! > pid; wait'])\n`
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
      const at = tree(`signal-${signal}`, { 'runner.ts': runner })
      const proc = Bun.spawn([process.execPath, 'runner.ts'], { cwd: at })
      const pidFile = join(at, 'pid')
      for (let i = 0; i < 200 && !(existsSync(pidFile) && readFileSync(pidFile, 'utf8').endsWith('\n')); i++) await Bun.sleep(25)
      const grandchild = Number(readFileSync(pidFile, 'utf8'))
      proc.kill(signal)
      expect(await proc.exited).toBe(130)
      await Bun.sleep(100)
      expect((await run(['ps', '-p', String(grandchild)])).code).toBe(1)
    }
  })

  test('time limits grow with the recorded times and never go under the floor', () => {
    expect(testLimit(['a'], { a: 1 })).toBe(300)
    expect(testLimit(['a', 'b'], { a: 100, b: 50 })).toBe(900)
  })

  test('only what the list names may fail once', async () => {
    const entry = { wallClock: ['grp > quick'], slow: ['grp > long'] }
    expect(excused(entry, [failure('grp > quick')])).toBe(true)
    expect(excused(entry, [failure('grp > long', { timedOut: true })])).toBe(true)
    expect(excused(entry, [failure('grp > long')])).toBe(false)
    expect(excused(entry, [failure('grp > quick'), failure('grp > determinism')])).toBe(false)
    expect(excused({ wallClock: 'all' }, [failure('any')])).toBe(true)
    expect(excused({ wallClock: 'all' }, [failure('exit 1', { isTest: false })])).toBe(false)
    expect(excused({}, [failure('any', { timedOut: true })])).toBe(false)

    const inTurn = (runs: TestRun[]): (() => Promise<TestRun>) => async () => runs.shift() as TestRun
    const flaky = await onceOrTwice('tests/a.test.ts', entry, inTurn([result([failure('grp > quick')]), result([])]))
    expect(flaky.final.ok).toBe(true)
    expect(flaky.flaky).toEqual(['FLAKY tests/a.test.ts: grp > quick: failed, then passed alone'])
    const other = await onceOrTwice('tests/a.test.ts', entry, inTurn([result([failure('grp > determinism')]), result([])]))
    expect(other.final.ok).toBe(false)
    expect(other.flaky).toEqual([])
  })

  test('verify --changed says plainly that nothing ran, runs what a change picks, and fails a file with no test', async () => {
    const at = tree('whole', {
      'scripts/check.ts': 'export {}\n',
      'src/a.ts': 'export const a = 1\n',
      'tests/a.test.ts': "import { expect, test } from 'bun:test'\nimport { a } from '../src/a'\ntest('a', () => expect(a).toBeGreaterThan(0))\n",
    })
    /* Its own temp folder: the runs see no other run of verify, and what they leave there can be counted. */
    const TMPDIR = join(temp, 'whole-tmp')
    mkdirSync(TMPDIR)
    const env = { TMPDIR, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined }
    for (const args of [['init', '-q'], ['add', 'scripts/check.ts', 'src/a.ts', 'tests/a.test.ts'], ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'start']]) {
      expect((await run(['git', ...args], { cwd: at, env })).code).toBe(0)
    }
    const verify = (): ReturnType<typeof run> => run([process.execPath, join(root, 'scripts/verify.ts'), '--changed', '--nice', '0'], { cwd: at, env })

    const nothing = await verify()
    expect(nothing.output).toContain('tests   none  0 of 1 files selected')
    expect(nothing.output).toContain('NO TESTS RAN')
    expect(nothing.code).toBe(0)

    writeFileSync(join(at, 'src/a.ts'), 'export const a = 2\n')
    const changed = await verify()
    expect(changed.output).toContain('tests   ok    1 of 1 files')
    expect(changed.output).toContain('verify ok')

    writeFileSync(join(at, 'tests/empty.test.ts'), "import { a } from '../src/a'\na\n")
    const empty = await verify()
    expect(empty.output).toContain('FAIL tests/empty.test.ts: no test in this file')
    expect(empty.code).toBe(1)
    expect(readdirSync(join(TMPDIR, 'lifeborn-verify-runs'))).toEqual([])
  })

  test('the listed timing and long golden files are there', () => {
    expect([...Object.keys(TIMING), ...LONG_GOLDEN_TESTS].filter((f) => !existsSync(join(root, f)))).toEqual([])
  })

  test('a test file that reads the real clock is listed, as timed or as asserting no speed', () => {
    const clock = /performance\.now\(\)|Bun\.nanoseconds\(\)|Date\.now\(\)|\.cost\.ms\b|\)\.ms\b/
    const readers = readdirSync(join(root, 'tests'), { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.test.ts'))
      .map((f) => `tests/${f}`)
      .filter((f) => clock.test(readFileSync(join(root, f), 'utf8')))
    expect(readers.filter((f) => !(f in TIMING) && !(f in UNTIMED))).toEqual([])
    expect(Object.keys(UNTIMED).filter((f) => !readers.includes(f) || f in TIMING)).toEqual([])
  })

  test('every test the timing list names is written in its file', () => {
    const missing = Object.entries(TIMING).flatMap(([file, entry]) => {
      const text = readFileSync(join(root, file), 'utf8')
      const named = [...(entry.wallClock === 'all' ? [] : (entry.wallClock ?? [])), ...(entry.slow ?? [])]
      return named.filter((name) => name.split(' > ').some((title) => !text.includes(title))).map((name) => `${file}: ${name}`)
    })
    expect(missing).toEqual([])
  })

  test('a change picks the tests that import it, or name a changed file that is not code', () => {
    const tests = ['tests/a.test.ts', 'tests/b.test.ts', 'tests/data.test.ts']
    const at = tree('changed', {
      'src/a.ts': 'export const a = 1\n',
      'src/b.ts': 'export const b = 1\n',
      'tests/a.test.ts': "import { a } from '../src/a'\na\n",
      'tests/b.test.ts': "import { b } from '../src/b'\nb\n",
      'tests/data.test.ts': "const fixture = 'table.csv'\nfixture\n",
    })
    expect(affectedTests(at, tests, ['src/a.ts'])).toEqual(['tests/a.test.ts'])
    expect(affectedTests(at, tests, ['data/table.csv'])).toEqual(['tests/data.test.ts'])
    expect(affectedTests(at, tests, [])).toEqual([])
  })

  test('tests that walk the tree or read its files as text are picked by any change', () => {
    expect(readsTheRepository("readdirSync(join(root, 'tests'))")).toBe(true)
    expect(readsTheRepository("new Glob('**/*.ts')")).toBe(true)
    expect(readsTheRepository("readFileSync(new URL('../src/main.ts', import.meta.url))")).toBe(true)
    expect(readsTheRepository("readFileSync(new URL('./fixtures/save.gz', import.meta.url))")).toBe(false)
    expect(readsTheRepository("import { readdirSync } from 'node:fs'\nimport { a } from '../src/a'\n")).toBe(false)
    const all = readdirSync(join(root, 'tests')).filter((f) => f.endsWith('.test.ts')).map((f) => `tests/${f}`)
    const picked = affectedTests(root, all, ['src/app/notThereYet.ts'])
    const readers = ['one-writer', 'card-unit', 'shield-one', 'planet-slots', 'clouds', 'guides', 'claude-docs', 'file-size', 'bang-wiring', 'guide-zone']
    expect(readers.filter((name) => !picked.includes(`tests/${name}.test.ts`))).toEqual([])
    expect(picked.length).toBeLessThan(all.length / 8)
  })
})
