import { ceilingProblems } from './ceiling'
import { loadGraph, type Edge, type Graph } from './graph'
import { IMPORTS, IMPORTS_CEILING } from './imports.list'

/* Which folder of src may import which, and no import loops. Type-only imports, worker URLs and path strings load nothing, so they are left out. `loops` holds each import that lies inside a loop, so a new one among files already tangled is seen too. */

/* Each entry with the reason it is let by. */
export interface Frozen {
  edges: Record<string, string>
  loops: Record<string, string>
}

export interface Found {
  edges: string[]
  loops: string[]
}

export interface Report {
  unlisted: Found
  stale: Found
  /* Folders of src that no rule names. */
  folders: string[]
}

const BASE = ['sim', 'engine', 'features', 'systems', 'worker', 'save', 'galaxies', 'surface', 'names', 'root']
const TOP = ['app', 'ui', 'render']
/* The game one plays: it may use everything of the page, and only main.ts opens it. */
const STORY = ['story']
const HARNESS = ['bench', 'dev']
const NAMED = [...BASE, ...TOP, ...STORY, ...HARNESS]

const FORBIDDEN: { from: string[]; to: string[] }[] = [
  { from: BASE, to: TOP },
  { from: ['render'], to: ['app', 'ui'] },
  { from: ['ui'], to: ['app'] },
  { from: ['sim', 'engine'], to: ['features', 'systems', 'worker'] },
  { from: ['systems'], to: ['features', 'worker'] },
  { from: ['features'], to: ['worker'] },
  { from: [...BASE, 'render', 'ui'], to: HARNESS },
  { from: [...BASE, ...TOP, ...HARNESS], to: STORY },
  { from: STORY, to: HARNESS },
]

function folderOf(file: string): string | null {
  if (!file.startsWith('src/') || file === 'src/main.ts') return null
  const parts = file.split('/')
  return parts.length > 2 ? parts[1] : 'root'
}

const loads = (edge: Edge): boolean => !edge.typeOnly && (edge.kind === 'import' || edge.kind === 'reexport' || edge.kind === 'dynamic')

function runtimeImports(graph: Graph): Map<string, string[]> {
  return new Map(
    [...graph.modules]
      .filter(([file]) => file.startsWith('src/'))
      .map(([file, module]) => [file, [...new Set(module.edges.filter((e) => loads(e) && e.to.startsWith('src/')).map((e) => e.to))]]),
  )
}

function wrongEdges(imports: Map<string, string[]>): string[] {
  return [...imports].flatMap(([from, targets]) => {
    const a = folderOf(from)
    return targets
      .filter((to) => {
        const b = folderOf(to)
        return a !== null && b !== null && FORBIDDEN.some((rule) => rule.from.includes(a) && rule.to.includes(b))
      })
      .map((to) => `${from} -> ${to}`)
  })
}

/* Tarjan's strongly connected components give the files that can reach each other; an import between two of them is inside a loop. */
function loopEdges(imports: Map<string, string[]>): string[] {
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const stack: string[] = []
  const stacked = new Set<string>()
  const looped = new Map<string, number>()
  const visit = (file: string): void => {
    index.set(file, index.size)
    low.set(file, index.get(file) as number)
    stack.push(file)
    stacked.add(file)
    for (const to of imports.get(file) ?? []) {
      if (!index.has(to)) {
        visit(to)
        low.set(file, Math.min(low.get(file) as number, low.get(to) as number))
      } else if (stacked.has(to)) low.set(file, Math.min(low.get(file) as number, index.get(to) as number))
    }
    if (low.get(file) !== index.get(file)) return
    const component = stack.splice(stack.lastIndexOf(file))
    for (const member of component) stacked.delete(member)
    if (component.length > 1) for (const member of component) looped.set(member, index.get(file) as number)
  }
  for (const file of imports.keys()) if (!index.has(file)) visit(file)
  return [...imports].flatMap(([from, targets]) => targets.filter((to) => looped.has(from) && looped.get(from) === looped.get(to)).map((to) => `${from} -> ${to}`))
}

function unnamedFolders(graph: Graph): string[] {
  const folders = [...graph.modules.keys()].map(folderOf).filter((folder): folder is string => folder !== null && !NAMED.includes(folder))
  return [...new Set(folders)].sort()
}

export function checkImports(graph: Graph, frozen: Frozen): Report {
  const imports = runtimeImports(graph)
  const edges = wrongEdges(imports)
  const loops = loopEdges(imports)
  return {
    unlisted: { edges: edges.filter((e) => !(e in frozen.edges)).sort(), loops: loops.filter((e) => !(e in frozen.loops)).sort() },
    stale: { edges: Object.keys(frozen.edges).filter((e) => !edges.includes(e)), loops: Object.keys(frozen.loops).filter((e) => !loops.includes(e)) },
    folders: unnamedFolders(graph),
  }
}

export function problemsOf(report: Report): string[] {
  return [
    ...report.folders.map((f) => `src/${f}: no import rule names this folder, add it to BASE, TOP, STORY or HARNESS in imports.ts`),
    ...report.unlisted.edges.map((e) => `${e}: imports the wrong way up`),
    ...report.unlisted.loops.map((e) => `${e}: a new import inside a loop`),
    ...report.stale.edges.map((e) => `${e}: gone, take it out of imports.list.ts`),
    ...report.stale.loops.map((e) => `${e}: no longer inside a loop, take it out of imports.list.ts`),
  ]
}

export function listProblems(frozen: Frozen, ceiling: Record<keyof Frozen, number>): string[] {
  return (['edges', 'loops'] as const).flatMap((part) => ceilingProblems(`imports.list.ts ${part}`, frozen[part], ceiling[part]))
}

if (import.meta.main) {
  const problems = [...listProblems(IMPORTS, IMPORTS_CEILING), ...problemsOf(checkImports(loadGraph(process.cwd()), IMPORTS))]
  if (problems.length > 0) {
    console.log(problems.join('\n'))
    process.exit(1)
  }
}
