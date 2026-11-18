export interface BoxRect {
  left: number
  top: number
  right: number
  bottom: number
}

export interface EdgePoint {
  x: number
  y: number
}

function insideBox(x: number, y: number, box: BoxRect, pad: number): boolean {
  return x >= box.left - pad && x <= box.right + pad && y >= box.top - pad && y <= box.bottom + pad
}

export function blockedAt(x: number, y: number, boxes: readonly BoxRect[], pad: number): boolean {
  for (const box of boxes) {
    if (insideBox(x, y, box, pad)) {
      return true
    }
  }
  return false
}

/* Walks the inset rectangle's perimeter from the point, both ways, and returns the nearest point that no box covers. */
export function clampToFree(x: number, y: number, inset: BoxRect, boxes: readonly BoxRect[], pad = 0, step = 1): EdgePoint | null {
  const w = inset.right - inset.left
  const h = inset.bottom - inset.top
  const perimeter = 2 * (w + h)
  if (perimeter <= 0) {
    return null
  }
  const dTop = Math.abs(y - inset.top)
  const dRight = Math.abs(x - inset.right)
  const dBottom = Math.abs(y - inset.bottom)
  const dLeft = Math.abs(x - inset.left)
  const nearest = Math.min(dTop, dRight, dBottom, dLeft)
  let s: number
  if (nearest === dTop) {
    s = x - inset.left
  } else if (nearest === dRight) {
    s = w + (y - inset.top)
  } else if (nearest === dBottom) {
    s = w + h + (inset.right - x)
  } else {
    s = 2 * w + h + (inset.bottom - y)
  }
  s = ((s % perimeter) + perimeter) % perimeter
  const at = (p: number): EdgePoint => {
    const q = ((p % perimeter) + perimeter) % perimeter
    if (q < w) {
      return { x: inset.left + q, y: inset.top }
    }
    if (q < w + h) {
      return { x: inset.right, y: inset.top + (q - w) }
    }
    if (q < 2 * w + h) {
      return { x: inset.right - (q - w - h), y: inset.bottom }
    }
    return { x: inset.left, y: inset.bottom - (q - 2 * w - h) }
  }
  if (!blockedAt(x, y, boxes, pad)) {
    return { x, y }
  }
  for (let k = step; k <= perimeter / 2; k += step) {
    for (const sign of [1, -1]) {
      const p = at(s + sign * k)
      if (!blockedAt(p.x, p.y, boxes, pad)) {
        return p
      }
    }
  }
  return null
}
