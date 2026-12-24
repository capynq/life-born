import { listAt, nameOf, nodeAt, type Node } from './ast'
import { SMALL_ERROR_LINES } from './limits.constants'
import type { Source } from './source'

/* What a module holds at its top level: its classes, exports and variables. */

const declarationOf = (statement: Node): Node => nodeAt(statement, 'declaration') ?? statement

/* The names a declared pattern binds: `const { a: b, ...c } = o` declares b and c. */
function patternNames(pattern: Node | null): string[] {
  if (!pattern) return []
  if (pattern.type === 'Identifier') return [nameOf(pattern)]
  if (pattern.type === 'ObjectPattern') return listAt(pattern, 'properties').flatMap((p) => patternNames(nodeAt(p, 'value') ?? nodeAt(p, 'argument')))
  if (pattern.type === 'ArrayPattern') return listAt(pattern, 'elements').flatMap(patternNames)
  return patternNames(nodeAt(pattern, pattern.type === 'AssignmentPattern' ? 'left' : 'argument'))
}

export function classCount(source: Source): number {
  const small = (node: Node): boolean =>
    nameOf(nodeAt(node, 'superClass')).endsWith('Error') && source.lineOf(node.end) - source.lineOf(node.start) < SMALL_ERROR_LINES
  const classes = listAt(source.program, 'body').flatMap((statement) => {
    const declaration = declarationOf(statement)
    if (declaration.type === 'ClassDeclaration') return [declaration]
    return listAt(declaration, 'declarations').flatMap((d) => (nodeAt(d, 'init')?.type === 'ClassExpression' ? [nodeAt(d, 'init') as Node] : []))
  })
  return classes.filter((node) => !small(node)).length
}

function exportedNames(statement: Node): string[] {
  if (statement.type === 'ExportDefaultDeclaration') return ['default']
  if (statement.type === 'ExportAllDeclaration') return [`* ${statement.start}`]
  if (statement.type !== 'ExportNamedDeclaration') return []
  const declaration = nodeAt(statement, 'declaration')
  if (!declaration) return listAt(statement, 'specifiers').map((s) => nameOf(nodeAt(s, 'exported')))
  if (declaration.type === 'VariableDeclaration') return listAt(declaration, 'declarations').flatMap((d) => patternNames(nodeAt(d, 'id')))
  return [nameOf(nodeAt(declaration, 'id'))]
}

/* Distinct names, so overloads of one function count once. */
export const exportCount = (program: Node): number => new Set(listAt(program, 'body').flatMap(exportedNames)).size

export interface Declared {
  name: string
  /* Where it stands, for the line in a finding. */
  at: number
}

/* The names declared with `let` or `var` at the top level. */
export function moduleLets(program: Node): Declared[] {
  return listAt(program, 'body').flatMap((statement) => {
    const declaration = declarationOf(statement)
    if (declaration.type !== 'VariableDeclaration' || declaration.kind === 'const') return []
    return listAt(declaration, 'declarations').flatMap((d) => patternNames(nodeAt(d, 'id')).map((name) => ({ name, at: d.start })))
  })
}

export function defaultExports(program: Node): number[] {
  return listAt(program, 'body').flatMap((statement) => (exportedNames(statement).includes('default') ? [statement.start] : []))
}

export function exportedLets(program: Node): number[] {
  const lets = new Set(moduleLets(program).map((l) => l.name))
  return listAt(program, 'body').flatMap((statement) => {
    if (statement.type !== 'ExportNamedDeclaration' || statement.source) return []
    const declaration = nodeAt(statement, 'declaration')
    if (declaration) return declaration.type === 'VariableDeclaration' && declaration.kind !== 'const' ? listAt(declaration, 'declarations').map((d) => d.start) : []
    return listAt(statement, 'specifiers').flatMap((s) => (lets.has(nameOf(nodeAt(s, 'local'))) ? [s.start] : []))
  })
}
