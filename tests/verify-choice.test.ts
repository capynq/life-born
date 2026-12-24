import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { affectedTests } from '../scripts/verify/affected'
import { company, idleSecondsOf, jobCount, readMachine, startedAt } from '../scripts/verify/jobs'
import { parseOptions } from '../scripts/verify/options'
import { perTestMs, type Failure, type TestRun } from '../scripts/verify/bunTest'
import { afterSecondLook, onceOrTwice, starved } from '../scripts/verify/rerun'
import { lazyGraph, selection, touchesSim } from '../scripts/verify/selection'
import { LONG_GOLDEN_TESTS } from '../scripts/verify/timing'

const root = resolve(import.meta.dir, '..')
const graph = lazyGraph(root)
setDefaultTimeout(60_000)

describe('what verify chooses', () => {
  test('four processes while the owner is at the computer, the free fast cores when it is idle', () => {
    const at = (idleSeconds: number, load: number, cores = 10, fast = 8): number => jobCount({ cores, fast, load, idleSeconds })
    expect([at(1, 0), at(1, 9), at(1, 14), at(600, 0)]).toEqual([4, 4, 3, 4])
    expect([at(601, 0), at(601, 3.5), at(601, 9), at(601, 0, 2, 2), at(1, 0, 2, 2)]).toEqual([8, 7, 4, 2, 2])
    expect(idleSecondsOf('  | |   "HIDIdleTime" = 272354083\n')).toBeCloseTo(0.272, 3)
    expect(idleSecondsOf('nothing')).toBe(0)
    expect(jobCount(readMachine())).toBeGreaterThan(0)
  })

  test('a timing test that fails beside another run is tried once more when it has gone', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'company-'))
    const runs = company(folder, 20)
    expect(runs.others()).toBe(false)
    runs.hold(4)
    writeFileSync(join(folder, '999999999'), '4 Thu Jan  1 00:00:00 1970')
    expect([runs.others(), runs.taken(), existsSync(join(folder, '999999999'))]).toEqual([false, 0, false])
    expect(await runs.untilAlone()).toBe(false)
    const other = Bun.spawn(['sleep', '2'])
    const claim = join(folder, String(other.pid))
    for (const stale of ['3 Thu Jan  1 00:00:00 1970', '3']) {
      writeFileSync(claim, stale)
      expect([runs.others(), existsSync(claim)]).toEqual([false, false])
    }
    writeFileSync(claim, `3 ${startedAt(other.pid)}`)
    expect([runs.others(), runs.taken()]).toEqual([true, 3])
    expect(await runs.untilAlone()).toBe(true)
    expect(other.exitCode).toBe(0)

    const failure: Failure = { file: 'tests/a.test.ts', name: 'grp > quick', isTest: true, timedOut: false }
    const result = (failures: Failure[]): TestRun => ({ pass: 1, fail: failures.length, skip: 0, failures, seconds: 1, ok: failures.length === 0 })
    const turns = [result([failure]), result([failure]), result([])]
    const third = await onceOrTwice('tests/a.test.ts', { wallClock: 'all' }, async () => turns.shift()!, async () => true)
    expect([third.final.ok, third.flaky.length, turns.length]).toEqual([true, 1, 0])
    rmSync(folder, { recursive: true, force: true })
  })

  test('a run that starts beside another takes what it left, two at the least', () => {
    const at = (idleSeconds: number, load: number, taken: number): number => jobCount({ cores: 10, fast: 8, load, idleSeconds }, taken)
    expect([at(1, 0, 1), at(1, 0, 2), at(1, 0, 4), at(1, 14, 8)]).toEqual([3, 2, 2, 2])
    expect([at(601, 0, 4), at(601, 0, 8), at(601, 7, 2)]).toEqual([4, 2, 4])
  })

  test('the hang guard is bun\'s own on a machine with processors to spare, and stretches as they are shared out', () => {
    expect([perTestMs(0, 10), perTestMs(10, 10), perTestMs(40, 10), perTestMs(1000, 10)]).toEqual([5000, 5000, 20000, 30000])
  })

  test('a cut off test gets its second run beside a real failure, which stands', () => {
    const fail = (file: string, timedOut: boolean): Failure => ({ file, name: 'x', isTest: true, timedOut })
    const run = (...failures: Failure[]): TestRun => ({ pass: 0, fail: failures.length, skip: 0, failures, seconds: 1, ok: failures.length === 0 })
    const first = [run(fail('a', true), fail('b', false)), run(fail('c', true))]
    expect(starved(first)).toEqual(['a', 'c'])
    expect(afterSecondLook(first, ['a', 'c'], [run(), run(fail('c', true))])).toEqual({ failures: [fail('b', false), fail('c', true)], flaky: [fail('a', true)] })
  })

  test('the options that cannot go together are refused', () => {
    expect(parseOptions([])).toEqual({ mode: 'full', record: false, nice: 19 })
    expect(parseOptions(['--', '--quick', '--files', 'f', '--beside', 'g', '--nice', '0'])).toEqual({ mode: 'quick', record: false, nice: 0, files: 'f', beside: 'g' })
    for (const bad of [['--quick', '--changed'], ['--files', 'f'], ['--head', '--record'], ['--quick', '--files'], ['--nice', '20'], ['--nope']]) expect(parseOptions(bad)).toBeNull()
  })

  test('the sim folders and the sim constants count as a sim change, their neighbours do not', () => {
    for (const file of ['src/sim/a.ts', 'src/engine/a.ts', 'src/features/a/b.ts', 'src/systems/a.ts', 'src/worker/a.ts', 'src/save/a.ts', 'src/config.ts']) expect(touchesSim(root, ['docs/x.md', file], graph)).toBe(true)
    expect(touchesSim(root, ['src/render/a.ts', 'src/simple.ts', 'src/ui/sim.ts', 'tests/sim/a.test.ts'], graph)).toBe(false)
  })

  test('what the golden files import counts as sim wherever it lies', () => {
    for (const file of ['src/speedLadder.ts', 'src/render/palette.ts', 'src/render/worldInk.ts', 'src/render/civInk.ts']) expect([file, touchesSim(root, [file], graph)]).toEqual([file, true])
  })

  test('a change to what the tools read runs every test and the goldens', () => {
    const all = ['tests/a.test.ts', 'tests/b.test.ts', ...LONG_GOLDEN_TESTS]
    for (const file of ['bun.lock', 'tsconfig.json', 'vite.config.ts']) {
      expect(selection(root, all, 'quick', { files: [file] })).toEqual({ tests: [...all].sort(), long: [...LONG_GOLDEN_TESTS] })
      expect(selection(root, all, 'changed', { files: [file] })).toEqual({ tests: all, long: [] })
    }
  })

  test('a type-only import moves no test, a value import does', () => {
    const tree = mkdtempSync(join(tmpdir(), 'choice-'))
    mkdirSync(join(tree, 'src'))
    mkdirSync(join(tree, 'tests'))
    writeFileSync(join(tree, 'src/shape.ts'), 'export interface Shape {\n  side: number\n}\nexport const SIDES = 4\n')
    writeFileSync(join(tree, 'tests/typed.test.ts'), "import type { Shape } from '../src/shape'\n")
    writeFileSync(join(tree, 'tests/valued.test.ts'), "import { SIDES, type Shape } from '../src/shape'\n")
    expect(affectedTests(tree, ['tests/typed.test.ts', 'tests/valued.test.ts'], ['src/shape.ts'])).toEqual(['tests/valued.test.ts'])
    rmSync(tree, { recursive: true, force: true })
  })

  test('LONG_GOLDEN only adds cases to the long golden files, so the shards of a full run may leave them out', () => {
    const dropping = LONG_GOLDEN_TESTS.filter((file) => /skipIf\(\s*LONG\b|\bLONG\s*\?/.test(readFileSync(resolve(root, file), 'utf8')))
    expect(dropping).toEqual([])
  })
})
