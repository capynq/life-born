import { clamp, smooth } from '../../base/math'
import type { Solid } from './solid'
import { BODY, DRAW, HANDS, LOST, PUFF, WALK } from './walk.constants'

export type Mode = 'stand' | 'air' | 'hold' | 'mast' | 'lost'

/* Where he is and how he moves: his soles, in cells of the station. */
export interface Body {
  mode: Mode
  x: number
  y: number
  vx: number
  vy: number
  /* Holding: how high the edge is that he draws himself up on, or NaN for a bare wall; and on which side it is. */
  edge: number
  side: number
}

export const free = (g: Solid, x: number, y: number): boolean => {
  for (let j = 1; j <= BODY.high; j += 4) {
    if (g.hard(x - BODY.half, y - j) || g.hard(x + BODY.half, y - j)) {
      return false
    }
  }
  return true
}

/* The nearest place with room for him, or null within `far` cells. */
export function roomBy(g: Solid, x: number, y: number, far: number): { x: number; y: number } | null {
  for (let r = 0; r <= far; r++) {
    for (let k = -r; k <= r; k++) {
      for (const [dx, dy] of [[k, -r], [-r, k], [r, k], [k, r]]) {
        if (free(g, x + dx, y + dy)) {
          return { x: x + dx, y: y + dy }
        }
      }
    }
  }
  return null
}

/* Whether he is inside: there the hull is all round him. */
export const inside = (g: Solid, { x, y }: { x: number; y: number }): boolean => g.within(x, y - BODY.middle)

/* How the hull draws him where he is. */
export function drawAt(g: Solid, x: number, y: number): number {
  if (g.within(x, y - BODY.middle)) {
    return DRAW.pull
  }
  const roof = g.roofAt(x)
  const over = roof - y
  if (Number.isNaN(roof) || over < -DRAW.under) {
    return 0
  }
  return DRAW.pull * (1 - smooth(DRAW.near, DRAW.far, over))
}

/* What is under his soles, on either side of him. */
function footing(g: Solid, x: number, y: number, deep: number): number | null {
  const a = g.floorUnder(x - BODY.half, y, deep)
  const b = g.floorUnder(x + BODY.half, y, deep)
  return a === null ? b : b === null ? a : Math.min(a, b)
}

/* One step on his feet; `way` -1 to 1. He stops where it goes down too deep, and floats down from a sill. */
export function walk(g: Solid, b: Body, way: number, dt: number): void {
  b.vx += (way * WALK.pace - b.vx) * (1 - Math.exp(-dt * WALK.ease))
  if (way === 0 && Math.abs(b.vx) < WALK.least) {
    b.vx = 0
  }
  const x = b.x + b.vx * dt
  const up = footing(g, x, b.y - WALK.step, WALK.step * 2)
  if (up !== null && free(g, x, up)) {
    b.x = x
    b.y = up
  } else if (free(g, x, b.y) && footing(g, x, b.y, WALK.drop) !== null) {
    b.x = x
    b.mode = 'air'
    b.vy = 0
  } else {
    b.vx = 0
  }
}

/* The edge of a wall beside him that his hands can reach. */
function edgeBeside(g: Solid, b: Body, side: number): number {
  const x = b.x + side * (BODY.half + 1.5)
  for (let y = Math.floor(b.y - HANDS.high); y < b.y - HANDS.low; y++) {
    if (g.hard(x, y) && !g.hard(x, y - 1)) {
      return free(g, x + side * BODY.half, y) && free(g, b.x, y) && free(g, b.x, (y + b.y) / 2) ? y : NaN
    }
  }
  return NaN
}

const wallBeside = (g: Solid, b: Body, side: number): boolean => !free(g, b.x + side, b.y)

/* Outside, and out of reach of all of it. */
export function gone(g: Solid, b: Body): boolean {
  const roof = g.roofAt(b.x)
  const beside = Number.isNaN(roof) && (b.x < 0 ? g.plan.ends[0] - b.x : b.x - g.plan.ends[1]) > LOST.side
  const over = roof - b.y
  return !inside(g, b) && (beside || over > DRAW.far || over < -DRAW.under - LOST.below)
}

function onMast(g: Solid, b: Body): boolean {
  const { mast } = g.plan
  if (mast === null) {
    return false
  }
  const f = (b.y - BODY.middle - mast.y0) / (mast.y1 - mast.y0)
  return f > 0.12 && f < 0.97 && Math.abs(b.x - (mast.x0 + (mast.x1 - mast.x0) * f)) < HANDS.mast
}

/* One step through the air. `push` -1 to 1 is what the jets are asked for. How hard he came down, or null while he has not. */
export function fly(g: Solid, b: Body, push: number, dt: number): number | null {
  b.vy += drawAt(g, b.x, b.y) * dt
  if (push !== 0 && b.vx * push < PUFF.most) {
    b.vx += push * PUFF.push * dt
  }
  const x = b.x + b.vx * dt
  if (free(g, x, b.y)) {
    b.x = x
  } else {
    const side = Math.sign(b.vx)
    const edge = edgeBeside(g, b, side)
    if (!Number.isNaN(edge) && b.vy > -HANDS.climb) {
      Object.assign(b, { mode: 'hold', side, edge, vx: 0, vy: 0 })
      return null
    }
    if (push === side && wallBeside(g, b, side) && b.vy > -HANDS.climb) {
      Object.assign(b, { mode: 'hold', side, edge: NaN, vx: 0 })
      return null
    }
    b.vx *= Number.isNaN(edge) ? -0.2 : 1
  }
  const y = b.y + b.vy * dt
  if (free(g, b.x, y)) {
    b.y = y
  } else if (b.vy > 0) {
    const fast = b.vy
    b.y = footing(g, b.x, b.y - 1, 4) ?? b.y
    b.mode = 'stand'
    b.vy = 0
    return fast
  } else {
    b.vy = 3
  }
  if (b.vy > -HANDS.climb && !inside(g, b) && g.roofAt(b.x) - b.y > 24 && onMast(g, b)) {
    Object.assign(b, { mode: 'mast', vx: 0, vy: 0 })
  }
  return null
}

/* His hands on the hull: up over an edge, or along a bare wall, which slows him. */
export function hold(g: Solid, b: Body, up: number, dt: number): void {
  if (!Number.isNaN(b.edge)) {
    b.y -= HANDS.climb * dt
    if (b.y <= b.edge) {
      b.y = b.edge
      b.x += b.side * 24 * dt
      const under = g.floorUnder(b.x, b.edge, 1)
      if (under !== null || !free(g, b.x, b.y)) {
        Object.assign(b, { mode: 'stand', vx: b.side * 18, vy: 0, edge: NaN })
      }
    }
    return
  }
  b.vy += (-up * HANDS.climb - b.vy) * (1 - Math.exp(-dt * HANDS.slows))
  const y = b.y + b.vy * dt
  if (free(g, b.x, y)) {
    b.y = y
  } else if (b.vy > 0) {
    Object.assign(b, { mode: 'stand', vy: 0 })
    return
  } else {
    b.vy = 0
  }
  const edge = edgeBeside(g, b, b.side)
  if (!Number.isNaN(edge) && up > 0) {
    b.edge = edge
  } else if (!wallBeside(g, b, b.side)) {
    b.mode = 'air'
  }
}

/* On the mast, hand over hand. */
export function climb(g: Solid, b: Body, up: number, dt: number): void {
  const { mast } = g.plan
  if (mast === null) {
    b.mode = 'air'
    return
  }
  b.vy += (-up * HANDS.climb - b.vy) * (1 - Math.exp(-dt * 6))
  b.y = clamp(b.y + b.vy * dt, mast.y1 + BODY.middle + 4, mast.y0)
  b.x = mast.x0 + ((mast.x1 - mast.x0) * (b.y - BODY.middle - mast.y0)) / (mast.y1 - mast.y0)
  if (b.y >= mast.y0) {
    Object.assign(b, { mode: 'stand', vy: 0 })
  }
}
