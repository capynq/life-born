import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { loadGraph, reachFrom } from '../checks/graph'
import { run } from '../lib/run'

/* The test files a change can move: those that import a changed file, however far down, or name a changed non-code file. Those that walk the tree or read the repository's files as text depend on files no import shows, so any change picks them. */

const CODE = /\.(ts|mjs)$/
const IMPORT_LINE = /^.*\bfrom ['"][^'"\n]+['"];?$|^import ['"][^'"\n]+['"];?$/gm
const WALKS = /\b(readdirSync|readdir|scanSync)\b|\bGlob\b/
const READS = /\b(readFileSync|readFile|Bun\.file)\b/
const REPO_PATH = /['"`](?:\.\.\/)*(?:src|scripts|docs|public)\/|['"`]\.\.\/(?:src|scripts)['"`]|\bROOT\b/

export function readsTheRepository(text: string): boolean {
  const body = text.replace(IMPORT_LINE, '')
  return WALKS.test(body) || (READS.test(body) && REPO_PATH.test(body))
}

export async function changedFiles(root: string): Promise<string[]> {
  const ran = await run(['git', 'status', '--porcelain', '-z', '-uall', '--no-renames'], { cwd: root })
  if (ran.code !== 0) throw new Error(`git status failed: ${ran.output.trim()}`)
  return ran.stdout
    .split('\0')
    .filter((entry) => entry !== '')
    .map((entry) => entry.slice(3))
}

export function affectedTests(root: string, tests: string[], changed: string[]): string[] {
  if (changed.length === 0) return []
  const graph = loadGraph(root)
  const names = changed.filter((f) => !CODE.test(f)).map((f) => basename(f))
  const moved = new Set(changed)
  const texts = new Map<string, string>()
  const textOf = (file: string): string => {
    const cached = texts.get(file) ?? (existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : '')
    texts.set(file, cached)
    return cached
  }
  const namesChanged = (file: string): boolean => file.startsWith('tests/') && names.some((name) => textOf(file).includes(name))
  const readsFiles = (file: string): boolean => !file.startsWith('src/') && readsTheRepository(textOf(file))
  return tests.filter((test) => [...reachFrom(graph, [test])].some((file) => moved.has(file) || namesChanged(file) || readsFiles(file)))
}
