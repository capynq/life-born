import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkRules } from '../../scripts/checks/rules'
import { formatList, parseList } from '../../scripts/checks/rules/ledger'
import { LIST_FILE } from '../../scripts/checks/rules/limits.constants'
import { exported, lets, list, long, move, ruleTrees, times, write } from './ruleTrees'

const { listed } = ruleTrees('rules-list-')
const text = (root: string): string => readFileSync(join(root, LIST_FILE), 'utf8')
const loose = (lines: number, first: string): string => `warning: ${lines} lines of the list are looser than the code (first: ${first}): bun scripts/checks/rules.ts --write-limits`

describe('the list of breaks', () => {
  test('one sorted line each, read back as written, none twice', () => {
    const root = listed({ 'src/b.ts': long('two', 90), 'src/a.ts': long('one', 85) })
    expect(list(root)).toEqual(['function-lines src/a.ts one 85', 'function-lines src/b.ts two 90'])
    expect(formatList(parseList(text(root)))).toBe(text(root))
    expect(() => parseList('function-lines src/a.ts one 90')).toThrow('line 1')
    expect(() => parseList('no-such-rule src/a.ts one 90 x')).toThrow('line 1')
    expect(() => parseList('function-lines src/a.ts one 90 x\nfunction-lines src/a.ts one 900 y')).toThrow('line 2: there already')
    expect(checkRules(root)).toEqual({ lines: [], ok: true })
  })

  test('a new break and a larger one fail with what to do', () => {
    const root = listed({ 'src/a.ts': long('one', 90) })
    write(root, 'src/a.ts', long('one', 91))
    expect(checkRules(root).lines).toEqual(['src/a.ts:1 one: split it: 91 lines, the limit is 80, the list allows 90'])
    write(root, 'src/a.ts', long('one', 90) + long('two', 96))
    expect(checkRules(root)).toEqual({ lines: ['src/a.ts:91 two: split it: 96 lines, the limit is 80'], ok: false })
  })

  test('a number above the code and a line no longer needed are said, not failed, and writing tightens them', () => {
    const root = listed({ 'src/a.ts': long('one', 90), 'src/b.ts': long('two', 90) })
    write(root, 'src/a.ts', long('one', 85))
    write(root, 'src/b.ts', long('two', 80))
    expect(checkRules(root)).toEqual({ lines: [loose(2, 'function-lines src/b.ts two')], ok: true })
    expect(checkRules(root, { write: true }).ok).toBeTrue()
    expect(list(root)).toEqual(['function-lines src/a.ts one 85'])
    expect(checkRules(root)).toEqual({ lines: [], ok: true })
  })

  test('writing is all or nothing: one refused break and the list stays, with --moved named', () => {
    const root = listed({ 'src/a.ts': long('one', 90), 'src/b.ts': long('two', 90) })
    const before = text(root)
    write(root, 'src/a.ts', long('one', 85))
    write(root, 'src/b.ts', long('two', 95))
    const refused = checkRules(root, { write: true })
    expect(refused.ok).toBeFalse()
    expect(refused.lines.at(-1)).toContain('git diff HEAD --name-status -M')
    expect(refused.lines.join('\n')).not.toContain('--accept-new')
    expect(text(root)).toBe(before)
    const written = checkRules(root, { write: true, acceptNew: true })
    expect(written.lines.slice(0, -1)).toEqual(['wrote function-lines src/a.ts one 85', 'wrote function-lines src/b.ts two 95'])
    expect(list(root)).toEqual(['function-lines src/a.ts one 85', 'function-lines src/b.ts two 95'])
  })

  test('a freed function allowance is not taken by another of the same name while its file stands', () => {
    const root = listed({ 'src/a.ts': long('draw', 120) })
    write(root, 'src/a.ts', long('draw', 20))
    write(root, 'src/z.ts', long('draw', 120))
    expect(checkRules(root).ok).toBeFalse()
    expect(checkRules(root, { write: true }).ok).toBeFalse()
  })

  test('a freed file allowance is not taken by a copy while the old file stands', () => {
    const root = listed({ 'src/a.ts': exported(21) })
    write(root, 'src/a.ts', exported(3))
    write(root, 'src/b.ts', exported(21))
    expect(checkRules(root).ok).toBeFalse()
  })

  test('a deleted file leaves no allowance to other code of the same name', () => {
    const root = listed({ 'src/a.ts': long('draw', 120) })
    move(root, 'src/a.ts', 'src/z.ts')
    write(root, 'src/z.ts', long('draw', 119, 'g()'))
    expect(checkRules(root).ok).toBeFalse()
  })

  test('pooled numbers do not hide one function growing as another shrinks', () => {
    const root = listed({ 'src/a.ts': long('draw', 120), 'src/b.ts': long('draw', 90) })
    write(root, 'src/a.ts', long('draw', 85))
    write(root, 'src/b.ts', long('draw', 115))
    expect(checkRules(root).lines[0]).toBe('src/b.ts:1 draw: split it: 115 lines, the limit is 80, the list allows 90')
    expect(checkRules(root).ok).toBeFalse()
  })

  test('a moved and renamed file takes its allowance with it, known by its code', () => {
    const root = listed({ 'src/a.ts': long('one', 90) + lets(2) })
    move(root, 'src/a.ts', 'src/deep/er/renamed.ts')
    expect(checkRules(root)).toEqual({ lines: [loose(2, 'function-lines src/a.ts one')], ok: true })
    expect(checkRules(root, { write: true }).lines.at(-1)).toContain('2 followed their code')
    expect(list(root)).toEqual(['function-lines src/deep/er/renamed.ts one 90', 'module-let src/deep/er/renamed.ts - 2'])
  })

  test('one allowance covers one function', () => {
    const root = listed({ 'src/a.ts': long('one', 90) })
    move(root, 'src/a.ts', 'src/b.ts')
    write(root, 'src/c.ts', long('one', 90))
    expect(checkRules(root).lines.filter((line) => line.includes('split it'))).toHaveLength(1)
  })

  test('a file that changed its code as it moved is told with old and new paths', () => {
    const root = listed({ 'src/a.ts': long('one', 90) })
    move(root, 'src/a.ts', 'src/b.ts')
    write(root, 'src/b.ts', long('one', 90, 'g()'))
    expect(checkRules(root).lines).toEqual(['src/b.ts:1 one: split it: 90 lines, the limit is 80 (moved from src/a.ts? bun scripts/checks/rules.ts --write-limits --moved <file>)', loose(1, 'function-lines src/a.ts one')])
    expect(checkRules(root, { write: true }).ok).toBeFalse()
    expect(list(root)).toEqual(['function-lines src/a.ts one 90'])
    expect(() => checkRules(root, { write: true, moves: 'src/a.ts\n' })).toThrow('line 1')
    expect(checkRules(root, { write: true, moves: 'M\tsrc/b.ts\n' }).lines.slice(0, 2)).toEqual(['the moves file, passed over as no rename: M src/b.ts', 'the moves file names no move'])
    expect(checkRules(root, { write: true, moves: 'src/a.ts src/b.ts\n' }).ok).toBeTrue()
    expect(list(root)).toEqual(['function-lines src/b.ts one 90'])
  })

  test('a path with a space is held, read back and told as a move with a tab', () => {
    const root = listed({ 'src/a b.ts': long('one', 90) })
    expect(checkRules(root)).toEqual({ lines: [], ok: true })
    move(root, 'src/a b.ts', 'src/c d.ts')
    write(root, 'src/c d.ts', long('one', 90, 'g()'))
    expect(checkRules(root, { write: true, moves: 'src/a b.ts\tsrc/c d.ts\n' }).ok).toBeTrue()
    expect(checkRules(root)).toEqual({ lines: [], ok: true })
  })

  test('a counted practice may change files while its total does not grow', () => {
    const root = listed({ 'src/a.ts': lets(3) })
    write(root, 'src/a.ts', lets(1))
    write(root, 'src/b.ts', lets(2))
    expect(checkRules(root).lines[0]).toBe('src/b.ts:1: hold the state in a controller or class: 2 module-level let, the limit is 0')
    expect(checkRules(root, { write: true }).ok).toBeTrue()
    expect(list(root)).toEqual(['module-let src/a.ts - 1', 'module-let src/b.ts - 2'])
    write(root, 'src/b.ts', lets(3))
    expect(checkRules(root, { write: true }).ok).toBeFalse()
  })

  test('nothing is written while a file does not parse, so its total is not handed out', () => {
    const root = listed({ 'src/a.ts': lets(3) })
    write(root, 'src/a.ts', 'const = (')
    expect(checkRules(root).lines).toEqual(['src/a.ts: does not parse, the rules could not read it'])
    write(root, 'src/b.ts', lets(3))
    expect(checkRules(root, { write: true }).ok).toBeFalse()
    expect(list(root)).toEqual(['module-let src/a.ts - 3'])
  })

  test('a listed folder that grows is said while folders may, and fails once they may not; a new one always fails', () => {
    const files = (dir: string, n: number): Record<string, string> => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${dir}/f${i}.ts`, '']))
    const root = listed(files('tests', 13))
    write(root, 'tests/more.ts', '')
    expect(checkRules(root, { foldersMayGrow: true })).toEqual({ lines: ['warning: tests: move some into a subfolder by concern: 14 files in the folder, the limit is 12, the list allows 13 (let by until the folder move)'], ok: true })
    expect(checkRules(root, { foldersMayGrow: false }).ok).toBeFalse()
    expect(checkRules(root, { write: true, foldersMayGrow: true }).ok).toBeTrue()
    expect(list(root)).toEqual(['folder-files tests - 13'])
    for (const [file, content] of Object.entries(files('src/new', 13))) write(root, file, content)
    expect(checkRules(root, { foldersMayGrow: true }).ok).toBeFalse()
  })

  test('a folder allowance moves only when said', () => {
    const files = times(13, (i) => `f${i}`).split('\n')
    const root = listed(Object.fromEntries(files.map((name) => [`src/old/${name}.ts`, ''])))
    for (const name of files) move(root, `src/old/${name}.ts`, `src/new/${name}.ts`)
    expect(checkRules(root).ok).toBeFalse()
    expect(checkRules(root, { write: true, moves: 'src/old src/new\n' }).ok).toBeTrue()
    expect(list(root)).toEqual(['folder-files src/new - 13'])
  })
})
