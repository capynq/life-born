/* Which top-level names a module uses itself. A property of the same name is not a use, and neither is a declaration naming itself or an export list. */

type Node = any

type Range = [number, number]

export class References {
  private readonly uses: { name: string; at: number }[] = []
  private readonly notNames = new Set<number>()
  private readonly lists: Range[] = []
  private readonly own = new Map<string, Range[]>()

  declare(names: string[], node: Node): void {
    for (const name of names) this.own.set(name, [...(this.own.get(name) ?? []), [node.start, node.end]])
  }

  list(node: Node): void {
    this.lists.push([node.start, node.end])
  }

  /* The handlers that feed this, for the module's visitor. */
  handlers(): Record<string, (node: Node) => void> {
    const key = (node: Node): void => {
      if (!node.computed) this.notNames.add(node.key.start)
    }
    return {
      Identifier: (node) => void this.uses.push({ name: node.name, at: node.start }),
      MemberExpression: (node) => {
        if (!node.computed) this.notNames.add(node.property.start)
      },
      Property: (node) => {
        if (!node.shorthand) key(node)
      },
      PropertyDefinition: key,
      MethodDefinition: key,
      AccessorProperty: key,
      TSPropertySignature: key,
      TSMethodSignature: key,
      TSQualifiedName: (node) => void this.notNames.add(node.right.start),
      ImportSpecifier: (node) => {
        if (node.imported.start !== node.local.start) this.notNames.add(node.imported.start)
      },
    }
  }

  /* Every name the module mentions at all, properties among them. */
  mentions(): Set<string> {
    return new Set(this.uses.map((u) => u.name))
  }

  used(): Set<string> {
    const within = (ranges: Range[], at: number): boolean => ranges.some(([from, to]) => at >= from && at < to)
    return new Set(this.uses.filter((u) => !this.notNames.has(u.at) && !within(this.lists, u.at) && !within(this.own.get(u.name) ?? [], u.at)).map((u) => u.name))
  }
}
