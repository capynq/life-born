import type { KeptTool, MenuSpot, ToolSpot } from './menu.types'

export type MenuKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'

const STEPS: Record<MenuKey, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export const isMenuKey = (key: string): key is MenuKey => key in STEPS

export const toolSpot = (tool: KeptTool, place: number): ToolSpot => `${tool}:${place}`

/* The kept universe a spot belongs to, and which of its small keys it is. */
export function keptAt(spot: MenuSpot): { place: number; tool: KeptTool | null } | null {
  if (typeof spot === 'number') {
    return { place: spot, tool: null }
  }
  const [tool, place] = spot.split(':')
  return place === undefined ? null : { place: Number(place), tool: tool as KeptTool }
}

/* Where an arrow leads from `spot` over rows of spots, stopping at the edges. */
export function stepOver(rows: readonly (readonly MenuSpot[])[], spot: MenuSpot, key: MenuKey): MenuSpot {
  const [dx, dy] = STEPS[key]
  const row = Math.max(0, rows.findIndex((spots) => spots.includes(spot)))
  const at = Math.max(0, rows[row].indexOf(spot))
  if (dx !== 0) {
    return rows[row][Math.max(0, Math.min(rows[row].length - 1, at + dx))]
  }
  const next = rows[row + dy]
  if (next === undefined) {
    return spot
  }
  const share = rows[row].length > 1 ? at / (rows[row].length - 1) : next.includes('explore') ? 1 : 0
  return next[Math.round(share * (next.length - 1))]
}
