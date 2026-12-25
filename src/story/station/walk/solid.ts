import { SHEET } from '../look/look.constants'
import { DOORS, ROOMS } from '../look/rooms'

const { left: LEFT, top: TOP, w: W, h: H } = SHEET
const CONE = { x0: 240, x1: 268, from: 58, to: 24 } as const

/* What is hard, as boxes: the beam with its clamp, the mouth, the node, the drums. */
const BLOCKS: readonly (readonly [number, number, number, number])[] = [
  [-312, -12, -192, 14], [-302, -17, -222, -12], [-138, -12, -60, 14],
  [-76, -41, -56, -7], [-60, -34, 0, 34], [0, -58, 240, 58],
]

const inBlock = (x: number, y: number): boolean => BLOCKS.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1)
const inCone = (x: number, y: number): boolean => x >= CONE.x0 && x < CONE.x1 && Math.abs(y) < CONE.from + ((CONE.to - CONE.from) * (x - CONE.x0)) / (CONE.x1 - CONE.x0)

/* The hull is hollow where the rooms are. */
export const within = (x: number, y: number): boolean => ROOMS.some((r) => x >= r.x0 && x < r.x1 && Math.abs(y + 0.5) < r.r) || DOORS.some((d) => x >= d.x0 && x < d.x1 && y >= d.y0 && y < d.y1)

const HARD = new Uint8Array(W * H)
/* The highest hard cell of each column, and over a gap a line from edge to edge. */
const ROOF = new Float32Array(W).fill(NaN)

for (let j = 0; j < H; j++) {
  for (let i = 0; i < W; i++) {
    const x = i + LEFT
    const y = j + TOP
    if ((inBlock(x, y) || inCone(x, y)) && !within(x, y)) {
      HARD[j * W + i] = 1
      ROOF[i] = Number.isNaN(ROOF[i]) ? y : ROOF[i]
    }
  }
}

function bridge(): void {
  let last = -1
  for (let i = 0; i < W; i++) {
    if (Number.isNaN(ROOF[i])) {
      continue
    }
    for (let k = last + 1; last >= 0 && k < i; k++) {
      ROOF[k] = ROOF[last] + ((ROOF[i] - ROOF[last]) * (k - last)) / (i - last)
    }
    last = i
  }
}
bridge()

export function hard(x: number, y: number): boolean {
  const i = Math.floor(x) - LEFT
  const j = Math.floor(y) - TOP
  return i >= 0 && j >= 0 && i < W && j < H && HARD[j * W + i] === 1
}

/* Where the hull's upper side is in a column; NaN beyond its ends. */
export const roofAt = (x: number): number => ROOF[Math.floor(x) - LEFT] ?? NaN

/* The first hard cell from `y` down, or null within `deep` cells. */
export function floorUnder(x: number, y: number, deep: number): number | null {
  for (let j = Math.floor(y); j <= y + deep; j++) {
    if (hard(x, j)) {
      return j
    }
  }
  return null
}
