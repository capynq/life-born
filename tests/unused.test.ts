import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { loadGraph } from '../scripts/checks/graph'
import { checkUnused, listProblems, problemsOf } from '../scripts/checks/unused'
import { UNUSED, UNUSED_CEILING } from '../scripts/checks/unused.list'

const temp = mkdtempSync(join(tmpdir(), 'unused-'))
afterAll(() => rmSync(temp, { recursive: true, force: true }))

const tree: Record<string, string> = {
  'index.html': '<script type="module" src="/src/main.ts"></script>',
  'package.json': '{ "scripts": { "tool": "bun scripts/tool.ts" } }',
  'src/main.ts': "import { used } from './barrel'\nused()\n",
  'src/barrel.ts': "export { used, spare } from './lib'\n",
  'src/lib.ts': 'export const used = (): number => 1\nexport const spare = 2\nexport const home = 3\nconsole.log(home)\n',
  'src/planned.ts': "import './deep'\n",
  'src/deep.ts': 'export {}\n',
  'src/tested.ts': 'export const only = 1\n',
  'scripts/tool.ts': 'export {}\n',
  'tests/tested.test.ts': "import { only } from '../src/tested'\nonly\n",
  'tests/helpers/idle.ts': 'export {}\n',
}

function write(root: string, files: Record<string, string>): void {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
}

write(temp, tree)

function deadIn(name: string, files: Record<string, string>): { files: string[]; exports: string[] } {
  const root = join(temp, 'more', name)
  write(root, { 'index.html': tree['index.html'], ...files })
  return checkUnused(loadGraph(root), { files: {}, exports: {} }).unlisted
}

describe('unused code', () => {
  test('unreached files and dead exports are named, tests reaching a file does not count', () => {
    const { unlisted, stale } = checkUnused(loadGraph(temp), { files: {}, exports: {} })
    expect(unlisted.files).toEqual(['src/deep.ts', 'src/planned.ts', 'src/tested.ts', 'tests/helpers/idle.ts'])
    expect(unlisted.exports).toEqual(['src/lib.ts#spare'])
    expect(stale).toEqual({ files: [], exports: [] })
  })

  test('a listed file passes with what it imports, and an entry no longer needed fails', () => {
    const list = { files: { 'src/planned.ts': 'planned', 'src/tested.ts': 'planned', 'tests/helpers/idle.ts': 'kept', 'src/lib.ts': 'reached', 'src/gone.ts': 'gone' }, exports: { 'src/lib.ts#spare': 'kept', 'src/lib.ts#used': 'used' } }
    const { unlisted, stale } = checkUnused(loadGraph(temp), list)
    expect(unlisted).toEqual({ files: [], exports: [] })
    expect(stale).toEqual({ files: ['src/lib.ts', 'src/gone.ts'], exports: ['src/lib.ts#used'] })
  })

  test('an export that only names itself, or shares its name with a property, is dead', () => {
    const lib = [
      'export function loop(n: number): number { return n > 0 ? loop(n - 1) : 0 }',
      'export interface Node { next: Node | null }',
      'export const width = 1',
      'export const held = 2',
      'export const short = 3',
      'const box = { width: 3, held }',
      'console.log(box.width, { short })',
    ]
    const { exports } = deadIn('self', { 'src/main.ts': "import './lib'\n", 'src/lib.ts': lib.join('\n') })
    expect(exports).toEqual(['src/lib.ts#Node', 'src/lib.ts#loop', 'src/lib.ts#width'])
  })

  test('a path in a string marks what it can: a file only read is not reached, a spawned one keeps its dead exports, a computed import uses them', () => {
    const tool = 'export const extra = 1\n'
    const unlisted = deadIn('paths', {
      'package.json': '{ "scripts": { "a": "bun scripts/read.ts", "b": "bun scripts/spawns.ts", "c": "bun scripts/loads.ts" } }',
      'src/main.ts': 'export {}\n',
      'scripts/read.ts': "import { readFileSync } from 'node:fs'\nreadFileSync('scripts/seen.ts')\n",
      'scripts/spawns.ts': "Bun.spawn(['bun', 'scripts/spawned.ts'])\n",
      'scripts/loads.ts': "const which: string = 'scripts/loaded.ts'\nawait import(which)\n",
      'scripts/seen.ts': tool,
      'scripts/spawned.ts': tool,
      'scripts/loaded.ts': tool,
    })
    expect(unlisted).toEqual({ files: ['scripts/seen.ts'], exports: ['scripts/seen.ts#extra', 'scripts/spawned.ts#extra'] })
  })

  test('the list may only shrink', () => {
    const list = { files: { 'a.ts': 'kept' }, exports: {} }
    expect(listProblems(list, { files: 1, exports: 0 })).toEqual([])
    expect(listProblems(list, { files: 0, exports: 1 })).toEqual([
      'unused.list.ts files: 1 entries over a ceiling of 0: an added one needs a reason and the ceiling raised on purpose',
      'unused.list.ts exports: 0 entries under a ceiling of 1: lower the ceiling to 0',
    ])
  })

  test('the tree has nothing beyond the list', () => {
    expect(listProblems(UNUSED, UNUSED_CEILING)).toEqual([])
    expect(problemsOf(checkUnused(loadGraph(resolve(import.meta.dir, '..')), UNUSED))).toEqual([])
  })
})
