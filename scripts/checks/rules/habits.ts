import { listAt, nameOf, nodeAt, walk, type Node } from './ast'
import type { RuleId } from './limits.constants'
import { defaultExports, exportedLets, moduleLets } from './module'
import type { Source } from './source'

/* Bad practices: the lines of each, by rule. */

const DIRECTIVE = /^[\s*/]*@ts-(expect-error|ignore|nocheck)(.*)/s
const CLOCKS = new Set(['Math.random', 'Date.now', 'performance.now', 'crypto.getRandomValues', 'crypto.randomUUID'])

/* `Math.random`, also as `globalThis.Math.random`. */
function memberName(node: Node): { object: string; full: string } {
  const object = nodeAt(node, 'object')
  const from = object?.type === 'MemberExpression' ? nameOf(nodeAt(object, 'property')) : object?.type === 'Identifier' ? nameOf(object) : ''
  return { object: from, full: `${from}.${nameOf(nodeAt(node, 'property'))}` }
}

/* `const { random } = Math` */
function takesClock(node: Node): boolean {
  const from = nodeAt(node, 'init')
  const pattern = nodeAt(node, 'id')
  if (from?.type !== 'Identifier' || pattern?.type !== 'ObjectPattern') return false
  return listAt(pattern, 'properties').some((property) => CLOCKS.has(`${nameOf(from)}.${nameOf(nodeAt(property, 'key'))}`))
}

const isNoted = (source: Source, within: Node): boolean => source.comments.some((c) => c.start >= within.start && c.end <= within.end)

/* `promise.catch(() => {})`, or one that only hands on `undefined`, with no note anywhere in the call. */
function swallows(call: Node, source: Source): boolean {
  const callee = nodeAt(call, 'callee')
  if (callee?.type !== 'MemberExpression' || nameOf(nodeAt(callee, 'property')) !== 'catch') return false
  const [handler] = listAt(call, 'arguments')
  const body = handler ? nodeAt(handler, 'body') : null
  if (!body) return false
  const empty = body.type === 'BlockStatement' ? listAt(body, 'body').length === 0 : body.type === 'Identifier' && body.name === 'undefined'
  return empty && !isNoted(source, { ...call, start: callee.end })
}

const readsDate = (node: Node): boolean => nameOf(nodeAt(node, 'callee')) === 'Date' && listAt(node, 'arguments').length === 0

function isDoubleCast(node: Node): boolean {
  let inner = nodeAt(node, 'expression')
  while (inner?.type === 'ParenthesizedExpression') inner = nodeAt(inner, 'expression')
  return inner?.type === 'TSAsExpression' && nodeAt(inner, 'typeAnnotation')?.type === 'TSUnknownKeyword'
}

function habitsAt(node: Node, source: Source): RuleId[] {
  switch (node.type) {
    case 'TSAnyKeyword':
      return ['any']
    case 'TSAsExpression':
      return isDoubleCast(node) ? ['double-cast'] : []
    case 'CatchClause': {
      const body = nodeAt(node, 'body') as Node
      return listAt(body, 'body').length === 0 && !isNoted(source, body) ? ['empty-catch'] : []
    }
    case 'MemberExpression': {
      const { object, full } = memberName(node)
      return object === 'console' ? ['console'] : CLOCKS.has(full) ? ['clock'] : []
    }
    case 'VariableDeclarator':
      return takesClock(node) ? ['clock'] : []
    case 'NewExpression':
      return readsDate(node) ? ['clock'] : []
    case 'CallExpression':
      return readsDate(node) ? ['clock'] : swallows(node, source) ? ['empty-catch'] : []
    default:
      return []
  }
}

/* Silencing a line or a file is never right; an expected error needs words after its directive. */
function bareDirectives(source: Source): number[] {
  return source.comments.flatMap((comment) => {
    const found = DIRECTIVE.exec(comment.value)
    if (!found) return []
    const reason = found[2].replace(/^[\s:*-]+|[\s*]+$/g, '')
    return found[1] === 'expect-error' && reason !== '' ? [] : [source.lineOf(comment.start)]
  })
}

export function habitsOf(source: Source): Map<RuleId, number[]> {
  const found = new Map<RuleId, number[]>()
  const add = (rule: RuleId, line: number): void => void found.set(rule, [...(found.get(rule) ?? []), line])
  walk(source.program, (node) => {
    for (const rule of habitsAt(node, source)) add(rule, source.lineOf(node.start))
  })
  for (const line of bareDirectives(source)) add('ts-directive', line)
  for (const at of defaultExports(source.program)) add('default-export', source.lineOf(at))
  for (const at of exportedLets(source.program)) add('export-let', source.lineOf(at))
  for (const { at } of moduleLets(source.program)) add('module-let', source.lineOf(at))
  return found
}
