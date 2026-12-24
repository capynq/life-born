import { describe, expect, test } from 'bun:test'
import { checkRules } from '../../scripts/checks/rules'
import { lets, list, long, move, ruleTrees, write } from './ruleTrees'

const { listed } = ruleTrees('rules-move-')
const SAMPLE = 50

/* Fifty files with a long function and a module let each, importing a neighbour, then sent to other folders, every other one under a new name. */
const oldPath = (i: number): string => `src/a/g${i % 5}/part${i}.ts`
const newPath = (i: number): string => `src/b/h${i % 10}/${i % 2 === 0 ? `part${i}` : `piece${i}`}.ts`
const code = (i: number, from: string): string => `import { x } from '${from}'\n\n${long(`run${i % 7}`, 81 + (i % 9), `x(${i})`)}${lets(1)}`
const indexes = Array.from({ length: SAMPLE }, (_, i) => i)

function sample(): string {
  return listed(Object.fromEntries(indexes.map((i) => [oldPath(i), code(i, './near')])))
}

function moveAll(root: string): void {
  for (const i of indexes) {
    move(root, oldPath(i), newPath(i))
    write(root, newPath(i), code(i, `../../a/g${i % 5}/near`))
  }
}

const expected = (): string[] => indexes.flatMap((i) => [`function-lines ${newPath(i)} run${i % 7} ${81 + (i % 9)}`, `module-let ${newPath(i)} - 1`]).sort()
const kept = (root: string): string[] => list(root).filter((line) => !line.startsWith('folder-files'))

describe(`a move of ${SAMPLE} files`, () => {
  test('moved and renamed files with their imports rewritten are followed by their code', () => {
    const root = sample()
    moveAll(root)
    expect(checkRules(root).ok).toBeTrue()
    const written = checkRules(root, { write: true })
    expect(written.lines.at(-1)).toContain('100 followed their code')
    expect(kept(root)).toEqual(expected())
    expect(checkRules(root)).toEqual({ lines: [], ok: true })
  })

  test('what also changed its code is followed by the renames git prints, and not before', () => {
    const root = sample()
    moveAll(root)
    for (const i of indexes.filter((n) => n % 5 === 0)) write(root, newPath(i), code(i, '../near').replaceAll(`x(${i})`, `x(${i} + 1)`))
    const before = list(root)
    expect(checkRules(root).ok).toBeFalse()
    expect(checkRules(root, { write: true }).ok).toBeFalse()
    expect(list(root)).toEqual(before)
    const moves = indexes.map((i) => `R${90 + (i % 10)}\t${oldPath(i)}\t${newPath(i)}`).join('\n')
    expect(checkRules(root, { write: true, moves: `M\tsrc/other.ts\n${moves}\n` }).ok).toBeTrue()
    expect(kept(root)).toEqual(expected())
  })
})
