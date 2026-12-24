import { afterAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { CLOCK_ALLOWED, type RuleId } from '../../scripts/checks/rules/limits.constants'
import { measure } from '../../scripts/checks/rules/measure'

const temp = mkdtempSync(join(tmpdir(), 'rules-'))
afterAll(() => rmSync(temp, { recursive: true, force: true }))

let trees = 0
function tree(files: Record<string, string>): string {
  const root = join(temp, `${trees++}`)
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
  return root
}

/* The number `rule` reports for one file, or null when the file is within the limit. */
function over(rule: RuleId, text: string, file = 'src/a.ts'): number | null {
  return measure(tree({ [file]: text })).breaks.find((b) => b.rule === rule && b.file === file)?.value ?? null
}

const times = (n: number, line: (i: number) => string): string => Array.from({ length: n }, (_, i) => line(i)).join('\n')
const body = (lines: number): string => `export function f(): void {\n${times(lines - 2, () => 'f()')}\n}\n`
const params = (n: number): string => `export function f(${times(n, (i) => `p${i}: number,`)}): void {}\n`
const nest = (n: number): string => `export function f(a: boolean): void {\n${'if (a) {\n'.repeat(n)}${'}\n'.repeat(n)}}\n`
const branches = (n: number): string => `export function f(a: boolean): void {\n${times(n, () => 'if (a) f(a)')}\n}\n`
const functions = (n: number): string => times(n, (i) => `function f${i}(): void {}`)
const exported = (n: number): string => times(n, (i) => `export const c${i} = ${i}`)

describe('sizes', () => {
  test('a function of 80 lines passes, 81 does not, whatever holds it', () => {
    expect(over('function-lines', body(80))).toBeNull()
    expect(over('function-lines', body(81))).toBe(81)
    expect(over('function-lines', `export const o = {\n  run() {\n${times(79, () => 'o.run()')}\n  },\n}\n`)).toBe(81)
    expect(over('function-lines', `export class C {\n  run = (): void => {\n${times(79, () => 'this.run()')}\n  }\n}\n`)).toBe(81)
  })

  test('7 parameters pass, 8 do not; a constructor and this are counted right', () => {
    expect(over('parameters', params(7))).toBeNull()
    expect(over('parameters', params(8))).toBe(8)
    expect(over('parameters', `export class C {\n  constructor(${times(8, (i) => `readonly p${i}: number,`)}) {}\n}\n`)).toBe(8)
    expect(over('parameters', `export function f(this: Window, ${times(7, (i) => `p${i}: number,`)}): void {}\n`)).toBeNull()
  })

  test('4 levels pass, 5 do not; else if goes no deeper and a callback carries on', () => {
    expect(over('nesting', nest(4))).toBeNull()
    expect(over('nesting', nest(5))).toBe(5)
    expect(over('nesting', `export function f(a: number): void {\n${times(8, (i) => `if (a === ${i}) f(1)\nelse `)}f(2)\n}\n`)).toBeNull()
    expect(over('nesting', `export function f(a: number[]): void {\nif (a) { for (const x of a) { a.forEach(() => { if (x) { while (x) { if (x) f(a) } } }) } }\n}\n`)).toBe(5)
  })

  test('complexity 25 passes, 26 does not, and a named function inside counts for itself', () => {
    expect(over('complexity', branches(24))).toBeNull()
    expect(over('complexity', branches(25))).toBe(26)
    expect(over('complexity', `export function f(a: boolean): void {\n  function g(): void {\n${times(24, () => 'if (a) g()')}\n  }\n  if (a) g()\n}\n`)).toBeNull()
  })

  test('25 functions pass, 26 do not; a table of small functions is no function count', () => {
    expect(over('file-functions', functions(25))).toBeNull()
    expect(over('file-functions', functions(26))).toBe(26)
    expect(over('file-functions', `export const table = {\n${times(30, (i) => `k${i}: () => ${i},`)}\n}\n`)).toBeNull()
    expect(over('file-functions', `export const make = () => {\n  return {\n${times(24, (i) => `m${i}() {},`)}\n    get size() {\n      return 0\n    },\n  }\n}\n`)).toBe(26)
  })

  test('one class a file, with small error classes beside it', () => {
    const error = 'export class BadError extends Error {}\n'
    expect(over('file-classes', `export class A {}\n${error}`)).toBeNull()
    expect(over('file-classes', 'export class A {}\nclass B {}\n')).toBe(2)
    expect(over('file-classes', `export class A {}\nexport class BigError extends Error {\n${times(20, (i) => `p${i} = 0`)}\n}\n`)).toBe(2)
  })

  test('20 exports pass, 21 do not, and a constants file may hold any number', () => {
    expect(over('file-exports', exported(20))).toBeNull()
    expect(over('file-exports', exported(21))).toBe(21)
    expect(over('file-exports', exported(21), 'src/a.constants.ts')).toBeNull()
    expect(over('file-exports', times(21, () => 'export function f(a: number): void') + '\nexport function f(): void {}\n')).toBeNull()
  })

  test('12 files a folder pass, 13 do not, styles and tests counted', () => {
    const files = (dir: string, n: number): Record<string, string> => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${dir}/f${i}.${i === 0 ? 'css' : 'ts'}`, '']))
    const found = measure(tree({ ...files('src/a', 12), ...files('src/b', 13), ...files('tests', 13), 'src/a/notes.md': '' })).breaks
    expect(found.map((b) => [b.rule, b.file, b.value])).toEqual([
      ['folder-files', 'src/b', 13],
      ['folder-files', 'tests', 13],
    ])
  })

  test('tests are exempt from the code rules', () => {
    expect(measure(tree({ 'tests/a.test.ts': `${body(100)}export const x: any = 1\n` })).breaks).toEqual([])
  })
})

describe('bad practices', () => {
  test.each<[RuleId, string, string]>([
    ['any', 'export const a = (x: any): number => x', 'export const a = (x: unknown): unknown => x'],
    ['double-cast', 'export const a = 1 as unknown as string', 'export const a = 1 as unknown'],
    ['double-cast', 'export const a = (1 as unknown) as string', 'export const a = [] as const'],
    ['ts-directive', '/* @ts-expect-error */\nexport const a = 1', '/* @ts-expect-error: the types lag */\nexport const a = 1'],
    ['ts-directive', '/* @ts-ignore it */\nexport const a = 1', "/* A note on @ts-ignore. */\nexport const a = '@ts-nocheck'"],
    ['default-export', 'export default 1', 'export const a = 1'],
    ['default-export', 'const a = 1\nexport { a as default }', 'const a = 1\nexport { a }'],
    ['export-let', 'export let a = 1', 'export const a = 1'],
    ['export-let', 'let a = 1\nexport { a }', 'let a = 1\nexport const read = (): number => a'],
    ['empty-catch', 'try { f() } catch {}', 'try { f() } catch {\n  /* it is gone already */\n}'],
    ['empty-catch', 'try { f() } catch (e) {}', 'try { f() } catch (e) { f(e) }'],
    ['empty-catch', 'p.catch(() => {})', 'p.catch(() => {\n  /* it is gone already */\n})'],
    ['empty-catch', 'p.then(f).catch(function () {})', 'p.catch((e) => f(e))'],
    ['empty-catch', 'export const a = (p: Promise<void>) => p.catch(() => undefined)', 'export const a = (p: Promise<void>) => p.catch(() => /* absent is fine */ undefined)'],
    ['console', "console.log('a')", "export const console2 = 'console.log'"],
    ['module-let', 'let a = 0', 'const a = (): void => {\n  let b = 0\n  b++\n}'],
  ])('%s: %j is found, %j is not', (rule, bad, good) => {
    expect(over(rule, bad)).toBe(1)
    expect(over(rule, good)).toBeNull()
  })

  test('console is allowed in bench, dev and scripts, default exports in scripts', () => {
    for (const file of ['src/bench/a.ts', 'src/dev/a.ts', 'scripts/a.ts']) expect(over('console', "console.log('a')", file)).toBeNull()
    expect(over('default-export', 'export default 1', 'scripts/a.ts')).toBeNull()
  })

  test('the wall clock and Math.random are found in sim folders only', () => {
    const calls = 'export const a = (): number[] => [Math.random(), Date.now(), performance.now(), +new Date(), +Date(), globalThis.Math.random()]\n'
    for (const folder of ['sim', 'engine', 'features', 'systems', 'surface']) expect(over('clock', calls, `src/${folder}/a.ts`)).toBe(6)
    expect(over('clock', calls, 'src/app/a.ts')).toBeNull()
    expect(over('clock', 'export const a = (): Date => new Date(0)', 'src/sim/a.ts')).toBeNull()
  })

  test('a clock taken out of its object is found', () => {
    expect(over('clock', 'const { random } = Math\nexport const a = (): number => random()', 'src/sim/a.ts')).toBe(1)
    expect(over('clock', 'const { floor, PI } = Math\nexport const a = floor(PI)', 'src/sim/a.ts')).toBeNull()
  })

  test.each<[RuleId, string]>([
    ['module-let', 'const a = 1\n\n\nlet b = a'],
    ['default-export', 'const a = 1\n\n\nexport default a'],
    ['export-let', 'const a = 1\n\n\nexport let b = a'],
    ['export-let', 'let b = 1\n\n\nexport { b }'],
  ])('%s is told at its own line', (rule, text) => {
    expect(measure(tree({ 'src/a.ts': text })).breaks.find((found) => found.rule === rule)?.line).toBe(4)
  })

  test('a named file may time itself exactly as often as named', () => {
    const file = 'src/engine/systems.ts'
    const timed = (n: number): string => times(n, (i) => `export const t${i} = performance.now()`)
    expect(over('clock', timed(2), file)).toBeNull()
    expect(over('clock', timed(3), file)).toBe(1)
    expect(measure(tree({ [file]: timed(1) })).problems).toEqual([`${file}: 1 clock calls, CLOCK_ALLOWED in limits.constants.ts names 2: lower it`])
  })

  test('every file named for the clock exists', () => {
    expect(Object.keys(CLOCK_ALLOWED).filter((file) => !existsSync(join(import.meta.dir, '../..', file)))).toEqual([])
  })

  test('a file that does not parse is named and not measured', () => {
    const found = measure(tree({ 'src/a.ts': 'const = (' }))
    expect(found.unread).toEqual(['src/a.ts'])
    expect(found.problems).toContain('src/a.ts: does not parse, the rules could not read it')
  })
})
