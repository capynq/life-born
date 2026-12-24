/* The few things the rules need of an ESTree syntax tree. */

export interface Node {
  type: string
  start: number
  end: number
  [key: string]: unknown
}

export const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).type === 'string'

export const nodeAt = (node: Node, key: string): Node | null => {
  const value = node[key]
  return isNode(value) ? value : null
}

export const listAt = (node: Node, key: string): Node[] => {
  const value = node[key]
  return Array.isArray(value) ? value.filter(isNode) : []
}

export function eachChild(node: Node, visit: (child: Node) => void): void {
  for (const key in node) {
    const value = node[key]
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) visit(item)
    } else if (isNode(value)) visit(value)
  }
}

export function walk(node: Node, visit: (node: Node) => void): void {
  visit(node)
  eachChild(node, (child) => walk(child, visit))
}

/* The name of an identifier or a literal key, without blanks: a list line is split on them. */
export const nameOf = (node: Node | null): string => String(node?.name ?? node?.value ?? '?').replace(/\s+/g, '_')
