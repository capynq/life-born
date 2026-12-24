import { eachChild, listAt, nameOf, nodeAt, type Node } from './ast'

/* The functions of a module and their size. A unit is a function with a name of its own, or one that sits in no other unit; a callback without a name is part of the unit around it. */

export interface Unit {
  name: string
  node: Node
  /* Counts towards the functions of a file: a declaration, a class member, a method written in an object or a function held by a variable. An arrow in a table does not. */
  counted: boolean
}

interface Scope {
  owner: string
  inside: boolean
}

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'])
const MEMBERS = new Set(['MethodDefinition', 'PropertyDefinition'])
const CONTROLS = new Set(['IfStatement', 'ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement', 'SwitchStatement', 'TryStatement'])
const BRANCHES = new Set(['IfStatement', 'ConditionalExpression', 'ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement', 'CatchClause'])

function unitName(node: Node, parent: Node, scope: Scope): Omit<Unit, 'node'> | null {
  const declared = nodeAt(node, 'id')
  if (node.type === 'FunctionDeclaration' && declared) return { name: nameOf(declared), counted: true }
  const holder = parent.type === 'VariableDeclarator' ? nodeAt(parent, 'id') : null
  if (holder?.type === 'Identifier') return { name: nameOf(holder), counted: true }
  const prefix = scope.owner === '' ? '' : `${scope.owner}.`
  if (MEMBERS.has(parent.type)) return { name: prefix + nameOf(nodeAt(parent, 'key')), counted: true }
  if (parent.type === 'Property') return { name: prefix + nameOf(nodeAt(parent, 'key')), counted: parent.method === true || parent.kind !== 'init' }
  return scope.inside ? null : { name: '(anonymous)', counted: false }
}

/* Classes and named variables give the functions below them a longer name, which tells two `draw` apart. */
function ownerOf(node: Node, scope: Scope): string {
  const named = node.type === 'ClassDeclaration' || node.type === 'ClassExpression' || node.type === 'VariableDeclarator'
  const id = named ? nodeAt(node, 'id') : null
  return id?.type === 'Identifier' ? nameOf(id) : scope.owner
}

export function unitsOf(program: Node): Unit[] {
  const found: Unit[] = []
  const seen = new Map<string, number>()
  const visit = (node: Node, parent: Node, scope: Scope): void => {
    let next: Scope = { owner: ownerOf(node, scope), inside: scope.inside }
    const named = FUNCTIONS.has(node.type) && nodeAt(node, 'body') ? unitName(node, parent, scope) : null
    if (named) {
      const count = (seen.get(named.name) ?? 0) + 1
      seen.set(named.name, count)
      found.push({ name: count === 1 ? named.name : `${named.name}#${count}`, node, counted: named.counted })
      next = { owner: next.owner, inside: true }
    }
    eachChild(node, (child) => visit(child, node, next))
  }
  visit(program, program, { owner: '', inside: false })
  return found
}

const isBranch = (node: Node): boolean => BRANCHES.has(node.type) || node.type === 'LogicalExpression' || (node.type === 'SwitchCase' && node.test !== null)

/* Deepest nesting and cyclomatic complexity of one unit; units inside it are measured on their own, and `else if` goes no deeper. */
export function shapeOf(unit: Node, units: Set<Node>): { nesting: number; complexity: number } {
  let nesting = 0
  let complexity = 1
  const visit = (node: Node, depth: number): void => {
    eachChild(node, (child) => {
      if (units.has(child)) return
      const chained = node.type === 'IfStatement' && child === node.alternate && child.type === 'IfStatement'
      const deeper = CONTROLS.has(child.type) && !chained ? depth + 1 : depth
      nesting = Math.max(nesting, deeper)
      if (isBranch(child)) complexity++
      visit(child, deeper)
    })
  }
  visit(unit, 0)
  return { nesting, complexity }
}

export const parameterCount = (node: Node): number => listAt(node, 'params').filter((p) => !(p.type === 'Identifier' && p.name === 'this')).length
