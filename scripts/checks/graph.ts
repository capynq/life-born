import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { parseSync, Visitor } from 'rolldown/utils'
import { References } from './references'

/* The import graph of the repo, read with the parser vite already ships. Paths are repo relative with forward slashes. */

export type EdgeKind = 'import' | 'reexport' | 'dynamic' | 'url' | 'path'

export interface Edge {
  to: string
  kind: EdgeKind
  names: string[]
  typeOnly: boolean
}

export interface ExportInfo {
  name: string
  usedAtHome: boolean
  forwarded: boolean
}

export interface ModuleInfo {
  edges: Edge[]
  exports: ExportInfo[]
}

export interface Graph {
  modules: Map<string, ModuleInfo>
  entries: string[]
}

const SOURCE_DIRS = ['src', 'scripts', 'tests']
const SKIP_DIRS = new Set(['node_modules', 'fixtures'])
const SOURCE_FILE = /\.(ts|mjs)$/
const PATH_IN_TEXT = /(?:src|scripts)\/[\w./-]+?\.(?:ts|mjs)\b/g
const HTML_SCRIPT = /(?:src=|import\s*\(?\s*|from\s+)["']\.?(\/src\/[^"']+)["']/g
const PACKAGE_SCRIPT = /scripts\/[\w./-]+\.(?:ts|mjs)/g

export const isExceptionList = (file: string): boolean => /^scripts\/checks\/[\w.-]+\.list\.ts$/.test(file)

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return SKIP_DIRS.has(name) ? [] : walk(full)
    return SOURCE_FILE.test(name) ? [full] : []
  })
}

function repoPath(root: string, full: string): string {
  return relative(root, full).split(sep).join('/')
}

function resolveSpecifier(root: string, from: string, specifier: string): string | null {
  const bare = specifier.replace(/\?.*$/, '')
  let base: string
  if (bare.startsWith('.')) base = repoPath(root, resolve(root, dirname(from), bare))
  else if (bare.startsWith('/src/')) base = bare.slice(1)
  else return null
  const candidates = [base, `${base}.ts`, `${base}.d.ts`, `${base}/index.ts`, base.replace(/\.js$/, '.ts')]
  return candidates.find((c) => existsSync(join(root, c)) && statSync(join(root, c)).isFile()) ?? null
}

type Node = any

const nameOf = (node: Node): string => node.name ?? String(node.value)

function patternNames(pattern: Node): string[] {
  if (!pattern) return []
  if (pattern.type === 'Identifier') return [pattern.name]
  if (pattern.type === 'ObjectPattern') return pattern.properties.flatMap((p: Node) => patternNames(p.value ?? p.argument))
  if (pattern.type === 'ArrayPattern') return pattern.elements.flatMap(patternNames)
  if (pattern.type === 'AssignmentPattern') return patternNames(pattern.left)
  return patternNames(pattern.argument)
}

function declaredNames(declaration: Node): string[] {
  if (declaration.declarations) return declaration.declarations.flatMap((d: Node) => patternNames(d.id))
  return declaration.id?.name ? [declaration.id.name] : []
}

interface Declared {
  name: string
  local: string
  forwarded?: boolean
}

/* A path in a string counts only in a file that can do something with it: `import()` of a computed specifier loads the module and uses its exports, a spawn only runs it. Reading a file as text is neither. */
const SPAWNS = ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'execSync', 'fork', 'Worker']
const RUNNER = 'scripts/lib/run.ts'

function readModule(root: string, file: string, text: string): ModuleInfo {
  const program = parseSync(file, text).program as Node
  const edges: Edge[] = []
  const declared: Declared[] = []
  const references = new References()
  const strings: string[] = []
  let loads = false
  const addEdge = (specifier: string, kind: EdgeKind, names: string[], typeOnly: boolean): void => {
    const to = resolveSpecifier(root, file, specifier)
    if (to !== null) edges.push({ to, kind, names, typeOnly })
  }

  for (const node of program.body as Node[]) {
    const declaration = node.type === 'ExportNamedDeclaration' ? node.declaration : node
    for (const d of declaration?.declarations ?? []) references.declare(patternNames(d.id), d)
    if (declaration?.id?.name) references.declare([declaration.id.name], declaration)
    if (node.type === 'ImportDeclaration') {
      const names = node.specifiers.map((s: Node) => (s.type === 'ImportDefaultSpecifier' ? 'default' : s.type === 'ImportNamespaceSpecifier' ? '*' : nameOf(s.imported)))
      addEdge(node.source.value, 'import', names, node.importKind === 'type')
    } else if (node.type === 'ExportAllDeclaration') {
      addEdge(node.source.value, 'reexport', ['*'], node.exportKind === 'type')
      if (node.exported) declared.push({ name: nameOf(node.exported), local: '', forwarded: true })
    } else if (node.type === 'ExportNamedDeclaration' && node.source) {
      references.list(node)
      for (const s of node.specifiers) {
        addEdge(node.source.value, 'reexport', [`${nameOf(s.local)} ${nameOf(s.exported)}`], node.exportKind === 'type' || s.exportKind === 'type')
        declared.push({ name: nameOf(s.exported), local: '', forwarded: true })
      }
    } else if (node.type === 'ExportNamedDeclaration' && node.declaration) {
      for (const name of declaredNames(node.declaration)) declared.push({ name, local: name })
    } else if (node.type === 'ExportNamedDeclaration') {
      references.list(node)
      for (const s of node.specifiers) declared.push({ name: nameOf(s.exported), local: nameOf(s.local) })
    } else if (node.type === 'ExportDefaultDeclaration') {
      declared.push({ name: 'default', local: '' })
    }
  }

  new Visitor({
    ...references.handlers(),
    ImportExpression: (node: Node) => {
      if (typeof node.source.value === 'string') addEdge(node.source.value, 'dynamic', ['*'], false)
      else loads = true
    },
    TSImportType: (node: Node) => {
      const specifier = node.source?.value ?? node.argument?.literal?.value
      if (specifier) addEdge(specifier, 'import', [node.qualifier?.name ?? node.qualifier?.left?.name ?? '*'], true)
    },
    NewExpression: (node: Node) => {
      const first = node.arguments[0]
      if (node.callee.name === 'URL' && typeof first?.value === 'string') addEdge(first.value, 'url', [], false)
    },
    Literal: (node: Node) => {
      if (typeof node.value === 'string') strings.push(node.value)
    },
    TemplateElement: (node: Node) => void strings.push(node.value.raw),
  } as never).visit(program)

  const mentioned = references.mentions()
  const spawns = SPAWNS.some((name) => mentioned.has(name)) || edges.some((e) => e.to === RUNNER)
  if (!file.startsWith('src/') && !isExceptionList(file) && (loads || spawns)) {
    for (const value of strings) {
      for (const [path] of value.matchAll(PATH_IN_TEXT)) if (existsSync(join(root, path))) edges.push({ to: path, kind: 'path', names: loads ? ['*'] : [], typeOnly: false })
    }
  }

  const used = references.used()
  const exports = declared.map((d) => ({ name: d.name, usedAtHome: d.local !== '' && used.has(d.local), forwarded: d.forwarded === true }))
  return { edges, exports }
}

function entryFiles(root: string): string[] {
  const html = readdirSync(root)
    .filter((f) => f.endsWith('.html'))
    .flatMap((f) => [...readFileSync(join(root, f), 'utf8').matchAll(HTML_SCRIPT)].map((m) => m[1].slice(1)))
  const manifest = join(root, 'package.json')
  const scripts = existsSync(manifest) ? Object.values(JSON.parse(readFileSync(manifest, 'utf8')).scripts ?? {}).flatMap((s) => String(s).match(PACKAGE_SCRIPT) ?? []) : []
  return [...html, ...scripts, 'vite.config.ts'].filter((f) => existsSync(join(root, f)))
}

export function loadGraph(root: string): Graph {
  const files = SOURCE_DIRS.filter((d) => existsSync(join(root, d))).flatMap((d) => walk(join(root, d)))
  const config = join(root, 'vite.config.ts')
  if (existsSync(config)) files.push(config)
  const modules = new Map<string, ModuleInfo>()
  for (const full of files) {
    const file = repoPath(root, full)
    modules.set(file, readModule(root, file, readFileSync(full, 'utf8')))
  }
  return { modules, entries: entryFiles(root) }
}

export function reachFrom(graph: Graph, roots: Iterable<string>): Set<string> {
  const seen = new Set<string>()
  const queue = [...roots]
  while (queue.length > 0) {
    const file = queue.pop() as string
    if (seen.has(file)) continue
    seen.add(file)
    for (const edge of graph.modules.get(file)?.edges ?? []) queue.push(edge.to)
  }
  return seen
}
