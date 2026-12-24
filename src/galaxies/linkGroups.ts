import { CELL_OF_LINK, CELLS_NEAR } from './linkGroups.constants'

interface Cell {
  x: number
  y: number
  points: number[]
}

/* The groups `friendsOfFriends` of the sim finds, in its order, for the page's galaxy pass. Two points of one cell are always friends, so whole cells are joined and a crowded core is not walked pair by pair. */
export function linkGroups(x: ArrayLike<number>, y: ArrayLike<number>, ids: ArrayLike<number>, linkingLength: number): number[][] {
  const n = x.length
  const cells: Cell[] = []
  const cellOf = new Int32Array(n)
  const columns = new Map<number, Map<number, number>>()
  const side = linkingLength * CELL_OF_LINK
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(x[i] / side)
    const cy = Math.floor(y[i] / side)
    /* With no linking length, or no place, a point is nobody's friend. */
    const alone = !(linkingLength > 0 && Number.isFinite(cx) && Number.isFinite(cy))
    let column = alone ? undefined : columns.get(cx)
    if (column === undefined && !alone) {
      columns.set(cx, (column = new Map()))
    }
    let c = column?.get(cy)
    if (c === undefined) {
      c = cells.length
      cells.push({ x: cx, y: cy, points: [] })
      column?.set(cy, c)
    }
    cells[c].points.push(i)
    cellOf[i] = c
  }

  const parent = new Int32Array(cells.length)
  for (let c = 0; c < cells.length; c++) {
    parent[c] = c
  }
  const find = (a: number): number => {
    let root = a
    while (parent[root] !== root) {
      parent[root] = parent[parent[root]]
      root = parent[root]
    }
    return root
  }
  const limit = linkingLength * linkingLength
  const touch = (a: readonly number[], b: readonly number[]): boolean => {
    for (const i of a) {
      for (const j of b) {
        const dx = x[j] - x[i]
        const dy = y[j] - y[i]
        if (dx * dx + dy * dy < limit) {
          return true
        }
      }
    }
    return false
  }
  for (let c = 0; c < cells.length; c++) {
    const cell = cells[c]
    for (let dx = 0; dx <= CELLS_NEAR; dx++) {
      const column = columns.get(cell.x + dx)
      if (column === undefined) {
        continue
      }
      for (let dy = dx === 0 ? 1 : -CELLS_NEAR; dy <= CELLS_NEAR; dy++) {
        const other = column.get(cell.y + dy)
        if (other === undefined) {
          continue
        }
        const a = find(c)
        const b = find(other)
        if (a !== b && touch(cell.points, cells[other].points)) {
          parent[b] = a
        }
      }
    }
  }

  const byRoot = new Map<number, number[]>()
  for (let i = 0; i < n; i++) {
    const root = find(cellOf[i])
    const members = byRoot.get(root)
    if (members) {
      members.push(i)
    } else {
      byRoot.set(root, [i])
    }
  }
  const groups = [...byRoot.values()]
  for (const members of groups) {
    members.sort((a, b) => ids[a] - ids[b])
  }
  return groups.sort((g, h) => h.length - g.length || ids[g[0]] - ids[h[0]])
}
