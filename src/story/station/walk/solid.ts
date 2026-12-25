import { SHEET } from '../look/look.constants'
import { DOORS, ROOMS } from '../look/rooms'
import { DOCK, MAST } from './walk.constants'

interface Spot { x: number; y: number }

/* What a ground is made of: the box it lies in, what of it is hard and what hollow, where it ends to the left and right, and where his ship lies on it. */
export interface Plan {
  box: { left: number; top: number; w: number; h: number }
  full(x: number, y: number): boolean
  hollow(x: number, y: number): boolean
  ends: readonly [number, number]
  mast: { x0: number; y0: number; x1: number; y1: number } | null
  /* Where his soles are when he has just stepped out, and where what he brings goes into her. */
  start: Spot
  hatch: Spot
}

/* Something hard in space that one walks on, leaps from and holds on to. */
export class Solid {
  private readonly cells: Uint8Array
  /* The highest hard cell of each column, and over a gap a line from edge to edge. */
  private readonly roof: Float32Array

  constructor(readonly plan: Plan) {
    const { left, w, h } = plan.box
    this.cells = new Uint8Array(w * h)
    this.roof = new Float32Array(w).fill(NaN)
    this.redo(left, left + w)
  }

  /* Reads its own plan again between two columns, where something has gone from it. */
  redo(from: number, to: number): void {
    const { plan, cells, roof } = this
    const { left, top, w, h } = plan.box
    for (let i = Math.max(0, Math.floor(from) - left); i < Math.min(w, Math.ceil(to) - left); i++) {
      roof[i] = NaN
      for (let j = 0; j < h; j++) {
        const [x, y] = [i + left, j + top]
        const is = plan.full(x, y) && !plan.hollow(x, y)
        cells[j * w + i] = is ? 1 : 0
        roof[i] = is && Number.isNaN(roof[i]) ? y : roof[i]
      }
    }
    this.bridge()
  }

  private bridge(): void {
    const { roof } = this
    let last = -1
    for (let i = 0; i < roof.length; i++) {
      if (Number.isNaN(roof[i])) {
        continue
      }
      for (let k = last + 1; last >= 0 && k < i; k++) {
        roof[k] = roof[last] + ((roof[i] - roof[last]) * (k - last)) / (i - last)
      }
      last = i
    }
  }

  hard(x: number, y: number): boolean {
    const { left, top, w, h } = this.plan.box
    const i = Math.floor(x) - left
    const j = Math.floor(y) - top
    return i >= 0 && j >= 0 && i < w && j < h && this.cells[j * w + i] === 1
  }

  /* Hollow, and he is inside when he is there. */
  within(x: number, y: number): boolean {
    return this.plan.hollow(x, y)
  }

  /* Where its upper side is in a column; NaN beyond its ends. */
  roofAt(x: number): number {
    return this.roof[Math.floor(x) - this.plan.box.left] ?? NaN
  }

  /* The first hard cell from `y` down, or null within `deep` cells. */
  floorUnder(x: number, y: number, deep: number): number | null {
    for (let j = Math.floor(y); j <= y + deep; j++) {
      if (this.hard(x, j)) {
        return j
      }
    }
    return null
  }
}

const CONE = { x0: 240, x1: 268, from: 58, to: 24 } as const

/* What is hard of the station, as boxes: the beam with its clamp, the mouth, the node, the drums. */
const BLOCKS: readonly (readonly [number, number, number, number])[] = [
  [-312, -12, -192, 14], [-302, -17, -222, -12], [-138, -12, -60, 14],
  [-76, -41, -56, -7], [-60, -34, 0, 34], [0, -58, 240, 58],
]

const inBlock = (x: number, y: number): boolean => BLOCKS.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1)
const inCone = (x: number, y: number): boolean => x >= CONE.x0 && x < CONE.x1 && Math.abs(y) < CONE.from + ((CONE.to - CONE.from) * (x - CONE.x0)) / (CONE.x1 - CONE.x0)

/* The station, hollow where its rooms are. */
export const HULL = new Solid({
  box: { left: SHEET.left, top: SHEET.top, w: SHEET.w, h: SHEET.h },
  full: (x, y) => inBlock(x, y) || inCone(x, y),
  hollow: (x, y) => ROOMS.some((r) => x >= r.x0 && x < r.x1 && Math.abs(y + 0.5) < r.r) || DOORS.some((d) => x >= d.x0 && x < d.x1 && y >= d.y0 && y < d.y1),
  ends: [-314, 268],
  mast: MAST,
  start: { x: DOCK.out, y: -17 },
  hatch: { x: DOCK.x, y: DOCK.y },
})
