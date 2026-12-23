/* Where the rail's plate stands (LB-135): beside its row, moved up clear of every window it would cover, never above the floor (the rail's news) nor off the screen; and whether a pointer that crosses another row is on its way to the plate. */

export interface RailBox {
  left: number
  top: number
  right: number
  bottom: number
}

export interface PlateAsk {
  row: RailBox
  left: number
  width: number
  height: number
  view: { width: number; height: number }
  floor: number
  gap: number
  blocks: readonly RailBox[]
}

export function placePlate(ask: PlateAsk): { left: number; top: number } {
  const { row, width, height, view, floor, gap, blocks } = ask
  const left = Math.max(0, Math.min(ask.left, view.width - width - gap))
  let top = Math.min((row.top + row.bottom - height) / 2, view.height - height - gap)
  for (let k = 0; k <= blocks.length; k++) {
    const hit = blocks.find((b) => left < b.right + gap && left + width > b.left - gap && top < b.bottom + gap && top + height > b.top - gap)
    if (hit === undefined) {
      break
    }
    top = hit.top - gap - height
  }
  return { left, top: Math.max(floor, top) }
}

/* The way ahead crosses the plate somewhere along its width: a plate moved up clear of the card is met from below. */
const AIM_SLACK = 10

export function aimsAtPlate(from: { x: number; y: number }, to: { x: number; y: number }, plate: RailBox): boolean {
  const dx = to.x - from.x
  if (dx <= 0) {
    return false
  }
  const yAt = (x: number): number => to.y + ((to.y - from.y) / dx) * Math.max(0, x - to.x)
  const [near, far] = [yAt(plate.left), yAt(plate.right)]
  return Math.max(near, far) >= plate.top - AIM_SLACK && Math.min(near, far) <= plate.bottom + AIM_SLACK
}
