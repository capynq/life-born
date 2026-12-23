import { ceilingProblems } from './ceiling'
import { loadGraph, reachFrom, type Graph } from './graph'
import { UNUSED, UNUSED_CEILING } from './unused.list'

export interface Unused {
  files: string[]
  exports: string[]
}

export interface Exceptions {
  files: Record<string, string>
  exports: Record<string, string>
}

export interface Report {
  unlisted: Unused
  stale: Unused
}

const isTest = (file: string): boolean => file.endsWith('.test.ts')
const isTestSupport = (file: string): boolean => file.startsWith('tests/') && !isTest(file)
const isProduct = (file: string): boolean => (file.startsWith('src/') || file.startsWith('scripts/')) && !file.endsWith('.d.ts')

/* Product files must be reached from the game, a lab page or a command; tests reaching one does not count. A listed file is a root of its own. */
function unusedFiles(graph: Graph, listed: string[]): string[] {
  const reached = reachFrom(graph, graph.entries)
  for (const file of listed) {
    for (const edge of graph.modules.get(file)?.edges ?? []) for (const to of reachFrom(graph, [edge.to])) reached.add(to)
  }
  const tested = reachFrom(graph, [...graph.modules.keys()].filter(isTest))
  return [...graph.modules.keys()].filter((file) => (isProduct(file) && !reached.has(file)) || (isTestSupport(file) && !tested.has(file)))
}

/* Every "file#name" somebody imports, followed through re-exports. The default export of a file that is run by hand or by vite counts as imported. */
function importedNames(graph: Graph, run: string[]): Set<string> {
  const used = new Set<string>()
  const mark = (file: string, name: string): void => {
    const key = `${file}#${name}`
    const module = graph.modules.get(file)
    if (used.has(key) || !module) return
    used.add(key)
    for (const edge of module.edges) {
      if (edge.kind !== 'reexport') continue
      if (edge.names[0] === '*') mark(edge.to, name)
      else {
        const [local, exported] = edge.names[0].split(' ')
        if (exported === name) mark(edge.to, local)
      }
    }
  }
  const markAll = (file: string, seen: Set<string>): void => {
    if (seen.has(file)) return
    seen.add(file)
    const module = graph.modules.get(file)
    for (const e of module?.exports ?? []) mark(file, e.name)
    for (const edge of module?.edges ?? []) if (edge.kind === 'reexport') markAll(edge.to, seen)
  }
  for (const module of graph.modules.values()) {
    for (const edge of module.edges) {
      if (edge.kind === 'reexport' || edge.kind === 'url') continue
      for (const name of edge.names) {
        if (name === '*') markAll(edge.to, new Set())
        else mark(edge.to, name)
      }
    }
  }
  for (const file of graph.entries) for (const e of graph.modules.get(file)?.exports ?? []) mark(file, e.name)
  for (const file of run) mark(file, 'default')
  return used
}

/* An export nobody imports and its own file never uses: dead code. One used at home is only over-exported, and a barrel's forwarded name is not code of its own; neither is counted. */
function unusedExports(graph: Graph, run: string[]): string[] {
  const used = importedNames(graph, run)
  return [...graph.modules].flatMap(([file, module]) =>
    isProduct(file) || isTestSupport(file) ? module.exports.filter((e) => !e.usedAtHome && !e.forwarded && !used.has(`${file}#${e.name}`)).map((e) => `${file}#${e.name}`) : [],
  )
}

export function problemsOf(report: Report): string[] {
  return [
    ...report.unlisted.files.map((f) => `${f}: no page, command or listed tool reaches it`),
    ...report.unlisted.exports.map((e) => `${e}: exported and never used`),
    ...report.stale.files.map((f) => `${f}: reached or gone, take it out of unused.list.ts`),
    ...report.stale.exports.map((e) => `${e}: used or gone, take it out of unused.list.ts`),
  ]
}

export function checkUnused(graph: Graph, exceptions: Exceptions): Report {
  const listedFiles = Object.keys(exceptions.files)
  const orphans = unusedFiles(graph, listedFiles)
  const reachedAnyway = (file: string): boolean => !graph.modules.has(file) || unusedFiles(graph, listedFiles.filter((f) => f !== file)).indexOf(file) < 0
  const dead = unusedExports(graph, listedFiles)
  return {
    unlisted: {
      files: orphans.filter((f) => !(f in exceptions.files)).sort(),
      exports: dead.filter((e) => !(e in exceptions.exports)).sort(),
    },
    stale: {
      files: listedFiles.filter(reachedAnyway),
      exports: Object.keys(exceptions.exports).filter((e) => !dead.includes(e)),
    },
  }
}

export function listProblems(exceptions: Exceptions, ceiling: Record<keyof Exceptions, number>): string[] {
  return (['files', 'exports'] as const).flatMap((part) => ceilingProblems(`unused.list.ts ${part}`, exceptions[part], ceiling[part]))
}

if (import.meta.main) {
  const problems = [...listProblems(UNUSED, UNUSED_CEILING), ...problemsOf(checkUnused(loadGraph(process.cwd()), UNUSED))]
  if (problems.length > 0) {
    console.log(problems.join('\n'))
    process.exit(1)
  }
}
