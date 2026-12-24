import { readFileSync } from 'node:fs'
import { loadGraph, type Graph } from '../checks/graph'
import { affectedTests } from './affected'
import { LONG_GOLDEN_TESTS, SIM_ALWAYS_TESTS } from './timing'

/* Which test files a run of verify takes, and which it runs with LONG_GOLDEN. */

const SIM_PATHS = ['src/sim/', 'src/engine/', 'src/features/', 'src/systems/', 'src/worker/', 'src/save/', 'src/config.ts']

/* What the tools themselves read: a change to one can move any test. */
const MOVES_ALL = ['bun.lock', 'tsconfig.json', 'vite.config.ts']

const movesAll = (files: string[]): boolean => files.some((file) => MOVES_ALL.includes(file))
const inSim = (file: string): boolean => SIM_PATHS.some((path) => file === path || (path.endsWith('/') && file.startsWith(path)))

/* The graph costs seconds: loaded when first asked for, and once. */
export function lazyGraph(root: string): () => Graph {
  let graph: Graph | undefined
  return () => (graph ??= loadGraph(root))
}

/* A wrong sim is the dear mistake: a change here keeps the goldens however quick the run. So does a change to anything the golden files import, wherever it lies. */
export function touchesSim(root: string, files: string[], graph: () => Graph = lazyGraph(root)): boolean {
  return movesAll(files) || files.some(inSim) || affectedTests(root, [...LONG_GOLDEN_TESTS, ...SIM_ALWAYS_TESTS], files, graph(), false).length > 0
}

export const listIn = (file: string): string[] => readFileSync(file, 'utf8').split('\n').filter((line) => line !== '')

export interface Change {
  files: string[]
  beside?: string[]
}

export interface Selection {
  tests: string[]
  long: string[]
}

export function selection(root: string, all: string[], mode: 'full' | 'changed' | 'quick', change: Change): Selection {
  const here = (files: readonly string[]): string[] => files.filter((f) => all.includes(f))
  if (mode === 'full') return { tests: all, long: here(LONG_GOLDEN_TESTS) }
  const graph = lazyGraph(root)
  const picked = (files: string[]): string[] => (movesAll(files) ? all : affectedTests(root, all, files, graph()))
  let tests = picked(change.files)
  if (change.beside) {
    const theirs = new Set(picked(change.beside))
    tests = tests.filter((test) => theirs.has(test))
  }
  const sim = (files: string[]): boolean => touchesSim(root, files, graph)
  if (mode === 'changed' || !sim(change.files) || (change.beside && !sim(change.beside))) return { tests, long: [] }
  return { tests: [...new Set([...tests, ...here(SIM_ALWAYS_TESTS)])].sort(), long: here(LONG_GOLDEN_TESTS) }
}
