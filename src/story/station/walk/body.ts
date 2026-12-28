import { clamp } from '../../base/math'
import { inBox } from '../plans/plan'
import { AFLOAT, BOOTS } from '../weight/weight.constants'
import type { Solid } from './solid'
import { byRungs } from './shaft'
import { BODY, DRAW, HANDS, LOST, PUFF, SWUNG, WALK } from './walk.constants'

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
  /* He leapt where he weighs little or nothing: his boots hold him no more, and only the place itself draws him. */
  bare?: boolean
}

/* What is under his soles, on either side of him. */
function footing(on: Solid, x: number, y: number, deep: number): number | null {
  const a = on.floorUnder(x - BODY.half, y, deep)
  const b = on.floorUnder(x + BODY.half, y, deep)
  return a === null ? b : b === null ? a : Math.min(a, b)
}

/* One step on his feet; `way` -1 to 1. He stops where it goes down too deep, and floats down from a sill. */
export function walk(on: Solid, b: Body, way: number, dt: number): void {
  /* What he stood on is gone. */
  if (footing(on, b.x, b.y - WALK.step, WALK.step * 2) === null) {
    b.mode = 'air'
    b.vy = 0
    return
  }
  const pace = WALK.pace * BOOTS.pace[on.weightAt(b.x, b.y - BODY.middle)]
  b.vx += (way * pace - b.vx) * (1 - Math.exp(-dt * WALK.ease))
  if (way === 0 && Math.abs(b.vx) < WALK.least) {
    b.vx = 0
  }
  const x = b.x + b.vx * dt
  const up = footing(on, x, b.y - WALK.step, WALK.step * 2)
  if (up !== null && on.free(x, up)) {
    b.x = x
    b.y = up
  } else if (on.free(x, b.y) && (Math.abs(b.vx) > SWUNG.slide || on.inShaft(x, b.y) || footing(on, x, b.y, WALK.drop) !== null)) {
    b.x = x
    /* Over the rim of a shaft he goes down it, not across. */
    b.vx *= on.inShaft(x, b.y) ? WALK.over : 1
    b.mode = 'air'
    b.vy = 0
  } else {
    b.vx = 0
  }
}

/* Over an edge that slopes on upward: as high as his feet will be a step in. */
const ontoSlope = (on: Solid, x: number, y: number, side: number): number => on.floorUnder(x + side * BODY.half * 2, y - WALK.step * 2, WALK.step * 2) ?? NaN

/* The edge of a wall beside him that his hands can reach. */
function edgeBeside(on: Solid, b: Body, side: number): number {
  const x = b.x + side * (BODY.half + 1.5)
  for (let y = Math.floor(b.y - HANDS.high); y < b.y - HANDS.low; y++) {
    if (on.hard(x, y) && !on.hard(x, y - 1)) {
      const top = on.free(x + side * BODY.half, y) ? y : ontoSlope(on, x, y, side)
      return on.free(x + side * BODY.half, top) && on.free(b.x, top) && on.free(b.x, (top + b.y) / 2) ? top : NaN
    }
  }
  return NaN
}

const wallBeside = (on: Solid, b: Body, side: number): boolean => !on.free(b.x + side, b.y)

/* Outside, and out of reach of all of it. */
export function gone(on: Solid, b: Body): boolean {
  const { hold } = on.plan
  if (hold !== undefined) {
    return !inBox(hold, b.x, b.y)
  }
  const roof = on.roofAt(b.x)
  const beside = Number.isNaN(roof) && Math.max(on.from - b.x, b.x - on.to) > LOST.side
  /* Beyond its ends the hull is as high as there. */
  const over = (Number.isNaN(roof) ? on.roofAt(clamp(b.x, on.from, on.to)) : roof) - b.y
  return !on.holds(b) && !on.inShaft(b.x, b.y) && (beside || over > DRAW.far || over < -DRAW.under - LOST.below)
}

function onMast(on: Solid, b: Body): boolean {
  const y = b.y - BODY.middle
  const f = on.upMast(y)
  return f > 0.12 && f < 0.97 && Math.abs(b.x - on.mastAt(y)) < HANDS.mast
}

/* He weighs nothing where he is, and nothing holds him. */
export const afloat = (on: Solid, { bare, x, y }: Body): boolean => bare === true && on.weightAt(x, y - BODY.middle) === 'none'

/* One step through the air. `push` -1 to 1 is what the jets are asked for along, and `sink` the same downward: that they give only to one who is bare. How hard he came down, or null while he has not. */
export function fly(on: Solid, b: Body, push: number, dt: number, sink = 0): number | null {
  const floats = afloat(on, b)
  b.vy += on.drawAt(b.x, b.y, b.bare) * dt
  if (push !== 0 && b.vx * push < PUFF.most) {
    b.vx += push * PUFF.push * dt
  }
  if (b.bare === true && b.vy * sink < PUFF.most) {
    b.vy += sink * PUFF.push * dt
  }
  const climbs = byRungs(on, b, push, dt)
  const x = b.x + b.vx * dt
  if (on.free(x, b.y)) {
    b.x = x
  } else {
    const side = Math.sign(b.vx)
    const edge = edgeBeside(on, b, side)
    if (!Number.isNaN(edge) && b.vy > -HANDS.climb) {
      Object.assign(b, { mode: 'hold', side, edge, vx: 0, vy: 0 })
      return null
    }
    if (!climbs && (push === side || floats) && wallBeside(on, b, side) && b.vy > -HANDS.climb) {
      Object.assign(b, { mode: 'hold', side, edge: NaN, vx: 0 })
      return null
    }
    b.vx *= Number.isNaN(edge) ? -0.2 : 1
  }
  const y = b.y + b.vy * dt
  if (on.free(b.x, y)) {
    b.y = y
  } else if (b.vy > 0) {
    const fast = b.vy
    b.y = footing(on, b.x, b.y - 1, 4) ?? b.y
    b.mode = 'stand'
    b.vy = 0
    return fast
  } else {
    b.vy = floats ? Math.max(AFLOAT.least, -b.vy * AFLOAT.back) : 3
  }
  if (b.vy > -HANDS.climb && Math.hypot(b.vx, b.vy) < SWUNG.slips && !on.holds(b) && on.roofAt(b.x) - b.y > 24 && onMast(on, b)) {
    Object.assign(b, { mode: 'mast', vx: 0, vy: 0 })
  }
  return null
}

/* One step on his line: nothing holds him but that, and what he strikes throws him back. How hard he came down where he can stand, or null. */
export function swung(on: Solid, b: Body, dt: number): number | null {
  b.vy += on.drawAt(b.x, b.y, b.bare) * dt
  const x = b.x + b.vx * dt
  if (on.free(x, b.y)) {
    b.x = x
  } else {
    b.vx *= -SWUNG.wall
  }
  const y = b.y + b.vy * dt
  if (on.free(b.x, y)) {
    b.y = y
    return null
  }
  const down = b.vy
  if (down > 0 && down < SWUNG.stand && Math.abs(b.vx) < SWUNG.along) {
    b.y = footing(on, b.x, b.y - 1, 4) ?? b.y
    b.mode = 'stand'
    b.vy = 0
    return down
  }
  b.vy *= -SWUNG.skims
  b.vx *= SWUNG.rubs
  return null
}

/* His hands on the hull: up over an edge, or along a bare wall, which slows him. */
export function hold(on: Solid, b: Body, up: number, dt: number): void {
  if (!Number.isNaN(b.edge)) {
    b.y -= HANDS.climb * dt
    if (b.y <= b.edge) {
      b.y = b.edge
      b.x += b.side * 24 * dt
      const under = on.floorUnder(b.x, b.edge, 1)
      if (under !== null || !on.free(b.x, b.y)) {
        Object.assign(b, { mode: 'stand', vx: b.side * 18, vy: 0, edge: NaN })
      }
    }
    return
  }
  b.vy += (-up * HANDS.climb - b.vy) * (1 - Math.exp(-dt * HANDS.slows))
  const y = b.y + b.vy * dt
  if (on.free(b.x, y)) {
    b.y = y
  } else if (b.vy > 0) {
    Object.assign(b, { mode: 'stand', vy: 0 })
    return
  } else {
    b.vy = 0
  }
  const edge = edgeBeside(on, b, b.side)
  if (!Number.isNaN(edge) && up > 0) {
    b.edge = edge
  } else if (!wallBeside(on, b, b.side)) {
    b.mode = 'air'
  }
}

/* From his feet onto the mast he stands by. */
export function mount(on: Solid, b: Body): void {
  Object.assign(b, { mode: 'mast', y: Math.min(b.y, on.plan.mast?.y0 ?? b.y) - 1, vx: 0, vy: -HANDS.climb / 2 })
}

/* On the mast, hand over hand. */
export function climb(on: Solid, b: Body, up: number, dt: number): void {
  const { mast } = on.plan
  if (mast === null) {
    b.mode = 'air'
    return
  }
  const { y0, y1 } = mast
  b.vy += (-up * HANDS.climb - b.vy) * (1 - Math.exp(-dt * 6))
  /* Caught above its tip he draws himself down to it. */
  const top = Math.min(y1 + BODY.middle + 4, b.y + HANDS.climb * 2 * dt)
  b.y = clamp(b.y + b.vy * dt, top, y0)
  b.x += (on.mastAt(b.y - BODY.middle) - b.x) * (1 - Math.exp(-dt * HANDS.grip))
  if (b.y >= y0) {
    Object.assign(b, { mode: 'stand', vy: 0 })
  }
}
