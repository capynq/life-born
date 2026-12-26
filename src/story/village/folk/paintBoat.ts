import type { Screen } from '../../base/screen'
import { FORE } from '../../land/ground/ground.constants'
import type { Here } from '../../land/here'
import { NearScreen } from '../../land/near/nearScreen'
import type { Boat } from './boats'
import { BOAT, EDGE, HAFT, HULL, PADDLE, RIDE, ROD, ROWER, SHADE } from './folk.constants'
import { paintFineBoat } from './near/fineBoat'

/* Where a place `k` along the boat and `e` across it is seen from its middle. */
const spot = (way: number, k: number, e: number): { i: number; j: number } => ({ i: Math.cos(way) * k - Math.sin(way) * e, j: (Math.sin(way) * k + Math.cos(way) * e) * FORE })

function paintHull(p: Screen, x: number, y: number, way: number): void {
  for (let k = -BOAT.half; k <= BOAT.half; k += 0.5) {
    const wide = BOAT.wide * Math.sqrt(1 - (k / (BOAT.half + 0.6)) ** 2)
    const lift = Math.abs(k) > BOAT.half - RIDE.ends ? 1 : 0
    for (let e = -wide; e <= wide; e += 0.5) {
      const { i, j } = spot(way, k, e)
      const rim = Math.abs(e) > wide - RIDE.rim || Math.abs(k) > BOAT.half - RIDE.prow
      p.ink(x + i, y + j + 2, SHADE, 0.35)
      p.ink(x + i, y + j + 1, HULL[2])
      p.ink(x + i, y + j - lift, rim ? HULL[0] : HULL[1])
    }
  }
}

/* The one in it from his seat up, leaning into each stroke. */
function paintRower(p: Screen, { looks: { inks }, t, pace, way }: Boat, x: number, y: number): void {
  const beat = pace > RIDE.rows ? Math.sin(t * RIDE.beat) : 0
  const lean = Math.round(Math.cos(way) * beat * RIDE.lean)
  ROWER.forEach((row, j) => [...row].forEach((c, i) => {
    if (c !== '.') {
      p.ink(x + i - 2 + (j < 3 ? lean : 0), y + j - 6, inks[c])
    }
  }))
  p.ink(x - 2, y - 2, EDGE, 0.5)
}

/* A paddle that dips on the one side, or a rod held out with its line. */
function paintGear(p: Screen, { fishes, pace, t, way }: Boat, x: number, y: number): void {
  const side = Math.cos(way) >= 0 ? 1 : -1
  if (fishes) {
    for (let k = 0; k <= ROD.long; k++) {
      p.ink(x + side * (2 + k), y - 4 - k * ROD.rise, HAFT)
    }
    const dip = Math.round(Math.sin(t * ROD.dips) * ROD.dip)
    for (let k = 0; k < ROD.line + dip; k += 2) {
      p.ink(x + side * 11, y - 9 + k, ROD.ink, ROD.dense)
    }
    return
  }
  const swing = pace > RIDE.rows ? Math.sin(t * RIDE.beat) * PADDLE.swing : 0
  const { i, j } = spot(way, swing, PADDLE.off)
  for (let k = 0; k <= PADDLE.long; k++) {
    p.ink(x + (i * k) / PADDLE.long, y - 4 + ((j + 6) * k) / PADDLE.long, k > PADDLE.blade ? HULL[0] : HAFT)
  }
}

export function paintBoat(p: Screen, k: Boat, here: Here): void {
  const x = Math.round(here.x(k.col))
  const beached = here.wet(k.col, k.row) === 0
  const rides = here.y(k.row, k.col) + (beached ? 0 : Math.sin(k.t * RIDE.bobs) * RIDE.bob)
  const y = Math.round(rides)
  if (x < -20 || y < -10 || x > p.w + 20 || y > p.h + 20) {
    return
  }
  if (p instanceof NearScreen && p.fine > 1) {
    paintFineBoat(p, k, here.x(k.col), rides, beached)
    return
  }
  paintHull(p, x, y, k.way)
  if (beached) {
    return
  }
  const seat = spot(k.way, RIDE.seat, 0)
  const sx = Math.round(x + seat.i)
  const sy = Math.round(y + seat.j)
  paintRower(p, k, sx, sy)
  paintGear(p, k, sx, sy)
}
