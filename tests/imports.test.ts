import { describe, expect, test } from 'bun:test'
import { resolve } from 'node:path'
import { loadGraph, type Edge, type Graph } from '../scripts/checks/graph'
import { checkImports, listProblems, problemsOf } from '../scripts/checks/imports'
import { IMPORTS, IMPORTS_CEILING } from '../scripts/checks/imports.list'

const edge = (to: string, typeOnly = false, kind: Edge['kind'] = 'import'): Edge => ({ to, typeOnly, kind, names: [] })
const graph = (files: Record<string, Edge[]>): Graph => ({ entries: [], modules: new Map(Object.entries(files).map(([file, edges]) => [file, { edges, exports: [] }])) })

describe('import direction and loops', () => {
  const tree = graph({
    'src/sim/a.ts': [edge('src/render/b.ts'), edge('src/ui/c.ts', true), edge('src/worker/w.ts', false, 'url')],
    'src/render/b.ts': [edge('src/sim/a.ts')],
    'src/ui/c.ts': [edge('src/render/b.ts')],
    'src/worker/w.ts': [edge('src/sim/a.ts')],
  })

  test('a wrong-way import and a loop are named; types and worker URLs load nothing', () => {
    const { unlisted } = checkImports(tree, { edges: {}, loops: {} })
    expect(unlisted.edges).toEqual(['src/sim/a.ts -> src/render/b.ts'])
    expect(unlisted.loops).toEqual(['src/render/b.ts -> src/sim/a.ts', 'src/sim/a.ts -> src/render/b.ts'])
  })

  test('a frozen entry passes, and one that is no longer true fails', () => {
    const frozen = {
      edges: { 'src/sim/a.ts -> src/render/b.ts': 'known', 'src/sim/a.ts -> src/ui/c.ts': 'known' },
      loops: { 'src/render/b.ts -> src/sim/a.ts': 'known', 'src/sim/a.ts -> src/render/b.ts': 'known', 'src/ui/c.ts -> src/render/b.ts': 'known' },
    }
    const { unlisted, stale } = checkImports(tree, frozen)
    expect(unlisted).toEqual({ edges: [], loops: [] })
    expect(stale).toEqual({ edges: ['src/sim/a.ts -> src/ui/c.ts'], loops: ['src/ui/c.ts -> src/render/b.ts'] })
  })

  test('a new import among files already in a loop is named', () => {
    const ring = { 'src/sim/a.ts': [edge('src/sim/b.ts')], 'src/sim/b.ts': [edge('src/sim/c.ts')], 'src/sim/c.ts': [edge('src/sim/a.ts')] }
    const loops = { 'src/sim/a.ts -> src/sim/b.ts': 'known', 'src/sim/b.ts -> src/sim/c.ts': 'known', 'src/sim/c.ts -> src/sim/a.ts': 'known' }
    expect(problemsOf(checkImports(graph(ring), { edges: {}, loops }))).toEqual([])
    const more = { ...ring, 'src/sim/a.ts': [edge('src/sim/b.ts'), edge('src/sim/c.ts')] }
    expect(checkImports(graph(more), { edges: {}, loops }).unlisted.loops).toEqual(['src/sim/a.ts -> src/sim/c.ts'])
  })

  test('two loops joined one way only do not share their edges', () => {
    const pairs = graph({ 'src/sim/a.ts': [edge('src/sim/b.ts'), edge('src/sim/c.ts')], 'src/sim/b.ts': [edge('src/sim/a.ts')], 'src/sim/c.ts': [edge('src/sim/d.ts')], 'src/sim/d.ts': [edge('src/sim/c.ts')] })
    expect(checkImports(pairs, { edges: {}, loops: {} }).unlisted.loops).not.toContain('src/sim/a.ts -> src/sim/c.ts')
  })

  test('a folder of src that no rule names fails', () => {
    const report = checkImports(graph({ 'src/audio/a.ts': [], 'src/audio/deep/b.ts': [], 'src/config.ts': [], 'src/main.ts': [] }), { edges: {}, loops: {} })
    expect(problemsOf(report)).toEqual(['src/audio: no import rule names this folder, add it to BASE, TOP, STORY or HARNESS in imports.ts'])
  })

  test('the lists may only shrink: an added entry, a dropped one and a missing reason all fail', () => {
    const two = { edges: { 'a -> b': 'known', 'c -> d': ' ' }, loops: {} }
    expect(listProblems(two, { edges: 1, loops: 1 })).toEqual([
      'c -> d: imports.list.ts edges gives no reason for it',
      'imports.list.ts edges: 2 entries over a ceiling of 1: an added one needs a reason and the ceiling raised on purpose',
      'imports.list.ts loops: 0 entries under a ceiling of 1: lower the ceiling to 0',
    ])
  })

  test('the tree has nothing beyond the frozen lists', () => {
    expect(listProblems(IMPORTS, IMPORTS_CEILING)).toEqual([])
    expect(problemsOf(checkImports(loadGraph(resolve(import.meta.dir, '..')), IMPORTS))).toEqual([])
  })
})
