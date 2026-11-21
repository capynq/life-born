export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export const EDGE_STEP_CSS = 12
export const EDGE_MARK_HALF_CSS = 12

export function overlapsAny(x: number, y: number, boxes: readonly Box[]): boolean {
  const h = EDGE_MARK_HALF_CSS
  return boxes.some((b) => x - h < b.right && x + h > b.left && y - h < b.bottom && y + h > b.top)
}

export function freeOnEdge(x: number, y: number, vertical: boolean, width: number, height: number, inset: number, boxes: readonly Box[]): { x: number; y: number } | null {
  const minX = inset
  const maxX = Math.max(inset, width - inset)
  const minY = inset
  const maxY = Math.max(inset, height - inset)
  const span = vertical ? maxY - minY : maxX - minX
  const steps = Math.ceil(span / 2 / EDGE_STEP_CSS)
  for (let k = 0; k <= steps; k++) {
    const offsets = k === 0 ? [0] : [k * EDGE_STEP_CSS, -k * EDGE_STEP_CSS]
    for (const off of offsets) {
      const cx = vertical ? x : Math.min(maxX, Math.max(minX, x + off))
      const cy = vertical ? Math.min(maxY, Math.max(minY, y + off)) : y
      if (!overlapsAny(cx, cy, boxes)) {
        return { x: cx, y: cy }
      }
    }
  }
  return null
}
