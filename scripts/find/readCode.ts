import { posix } from 'node:path'
import { NAMES_ONLY, type Field, type Kind } from './find.constants'

/* One code file: the text of each searched place, what it exports, what it imports and one line saying what it is. Read with patterns, not a parser, to stay quick. */

export interface Import {
  to: string
  typeOnly: boolean
}

export interface CodeFile {
  path: string
  kind: Kind
  fields: Record<Field, string>
  names: string[]
  imports: Import[]
  what: string
}

/* A regex literal is matched only to be stepped over: a quote or backtick inside one would swallow the code after it. It starts where a value may, never after a name or a bracket, which would be a division. */
const COMMENT_OR_STRING = /\/\*[\s\S]*?\*\/|\/(?<=(?:^|[=(:,[!&|?{};+*%~^>-]|\breturn)[ \t]*\/)(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/gm
const IMPORT_LINE = /^[ \t]*(?:import|export)\b([^'"`;]*?)\bfrom\s*['"]([^'"\n]+)['"]|^[ \t]*import\s*['"]([^'"\n]+)['"]|\bimport\(\s*['"]([^'"\n]+)['"]\s*\)|\bnew URL\(\s*['"](\.[^'"\n]+)['"]/gm
const DECLARED = /^export\s+(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:abstract\s+)?(?:function\*?|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm
const LISTED = /^export\s*(?:type\s*)?\{([^}]*)\}/gm

export function cleanComment(comment: string): string {
  return comment.replace(/^\/\*+|\*+\/$/g, '').replace(/^\s*\*+/gm, ' ').replace(/\s+/g, ' ').trim()
}

export function kindOf(path: string): Kind {
  if (path.startsWith('tests/')) return 'test'
  return path.startsWith('scripts/') || /^src\/(bench|dev)\//.test(path) ? 'tool' : 'code'
}

export function resolveImport(from: string, spec: string, files: Set<string>): string | null {
  if (!spec.startsWith('.')) return null
  const base = posix.join(posix.dirname(from), spec.replace(/\?.*$/, ''))
  return [base, `${base}.ts`, `${base}/index.ts`, base.replace(/\.js$/, '.ts')].find((c) => files.has(c)) ?? null
}

function importsOf(path: string, text: string, files: Set<string>): Import[] {
  const found = new Map<string, boolean>()
  for (const m of text.matchAll(IMPORT_LINE)) {
    const to = resolveImport(path, m[2] ?? m[3] ?? m[4] ?? m[5], files)
    const typeOnly = m[1] !== undefined && /^\s*type\b/.test(m[1])
    if (to !== null && to !== path) found.set(to, typeOnly && (found.get(to) ?? true))
  }
  return [...found].map(([to, typeOnly]) => ({ to, typeOnly }))
}

function exportsOf(code: string): string[] {
  const names = new Set([...code.matchAll(DECLARED)].map((m) => m[1]))
  for (const m of code.matchAll(LISTED)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, '')
      if (name) names.add(name)
    }
  }
  return [...names]
}

function split(text: string): { code: string; comments: string[]; strings: string[] } {
  const comments: string[] = []
  const strings: string[] = []
  const code = text.replace(COMMENT_OR_STRING, (piece) => {
    if (piece.startsWith('/*')) comments.push(cleanComment(piece))
    else if (!piece.startsWith('/')) strings.push(piece.slice(1, -1))
    return ' '
  })
  return { code, comments, strings }
}

export function readCode(path: string, text: string, files: Set<string>): CodeFile {
  const { code, comments, strings } = split(text.replace(IMPORT_LINE, ' '))
  const names = exportsOf(code)
  const namesOnly = NAMES_ONLY.has(path)
  const header = comments[0] ?? ''
  const fields: Record<Field, string> = {
    name: posix.basename(path).replace(/\.(ts|mjs)$/, ''),
    folder: posix.dirname(path).replace(/^(src|scripts|tests)\/?/, ''),
    exports: names.join(' '),
    header,
    comments: namesOnly ? '' : comments.slice(1).join(' '),
    ids: namesOnly ? '' : [...new Set(code.match(/[A-Za-z_$][\w$]*/g) ?? [])].join(' '),
    strings: namesOnly ? '' : strings.join(' '),
    notes: '',
  }
  const what = header || (names.length > 0 ? `exports ${names.slice(0, 6).join(', ')}` : path.startsWith('tests/') ? 'test' : 'no exports')
  return { path, kind: kindOf(path), fields, names, imports: importsOf(path, text, files), what }
}
