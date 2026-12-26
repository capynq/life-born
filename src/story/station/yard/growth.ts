import { clamp, hash } from '../../base/math'
import { HULL, SHIP_BOX, SLIP } from '../plans/yard.constants'
import { GROWS, ROWS, WITHIN, WORTH, YARD } from './growth.constants'

/* What a save keeps of a yard: whose it is, how many plates the pilot has set in all, and which of them are on the ship that lies there now. */
export interface YardKept {
  civ: number
  /* The year they reached the stars. */
  risen: number
  own: number
  ship: number
  set: number[]
}

/* A ship in the making: which one it is, how far it is, 0 to 1, and which plates are on. */
export interface Hull {
  ship: number
  grown: number
  bays: number
  on: ReadonlySet<number>
}

export const newYard = (civ: number, risen: number): YardKept => ({ civ, risen, own: 0, ship: 0, set: [] })

/* How thick the ship is, from her nose to her tail. */
export function girth(x: number): number {
  const t = (x - HULL.x0) / (HULL.x1 - HULL.x0)
  if (t < 0 || t > 1) {
    return 0
  }
  return HULL.r * (t < 0.42 ? Math.sqrt(1 - ((0.42 - t) / 0.42) ** 2) ** 0.9 : t > 0.8 ? 1 - 0.34 * ((t - 0.8) / 0.2) ** 1.6 : 1)
}

export const bayOf = (x: number): number => clamp(Math.floor((x - HULL.x0) / HULL.rib), 0, HULL.bays - 1)

/* How far round her a row of plates is, seen from the back; every other bay is half a plate further. */
export const roundOf = (angle: number, bay: number): number => (angle + 2) * ROWS.per + (bay % 2) * 0.5
export const seat = (bay: number, row: number): number => bay * 16 + Math.max(ROWS.back, row)
export const bayOfSeat = (s: number): number => s >> 4
/* A post of the slip stands before some of them. */
const isBack = (s: number): boolean => (s & 15) === ROWS.back && bayOfSeat(s) >= ROWS.from && bayOfSeat(s) <= ROWS.to && !SLIP.posts.some((x) => bayOf(x) === bayOfSeat(s))

/* The rows of a bay, from her back to her keel. */
function rowsOf(bay: number): number[] {
  const last = Math.floor(roundOf(1.55, bay))
  return Array.from({ length: last - ROWS.back + 1 }, (_, k) => ROWS.back + k)
}

/* In which order they put them on: from the nose on, not in rows; a few on her back are always the last. */
export const ORDER: readonly number[] = (() => {
  const key = (s: number): number => bayOfSeat(s) / HULL.bays - hash(bayOfSeat(s) * 31 + (s & 15), 8) / ROWS.per
  const all = Array.from({ length: HULL.bays }, (_, bay) => rowsOf(bay).map((row) => seat(bay, row))).flat().sort((a, b) => key(a) - key(b))
  const last = all.filter(isBack).slice(-ROWS.last)
  return [...all.filter((s) => !last.includes(s)), ...last]
})()

/* All a people has built in its yard, in ships. */
export function workOf({ civ, own, risen }: YardKept, year: number): number {
  const takes = YARD.ship * (1 + YARD.varies * (hash(civ, 61) * 2 - 1))
  return Math.max(0, year - risen - YARD.after) / takes + own * WORTH
}

/* The ship that lies there now. Whatever he set on one that has left went with her. */
export function hullOf(kept: YardKept, year: number): Hull {
  const work = workOf(kept, year)
  const ship = Math.floor(work)
  if (ship !== kept.ship) {
    kept.ship = ship
    kept.set = []
  }
  const grown = work - ship
  const bays = Math.min(HULL.bays, GROWS.ribs + Math.floor((HULL.bays - GROWS.ribs) * clamp(grown / GROWS.ribbed)))
  const count = Math.floor(ORDER.length * clamp((grown - GROWS.plates) / (1 - GROWS.plates)))
  return { ship, grown, bays, on: new Set([...ORDER.slice(0, count), ...kept.set]) }
}

/* Where a plate of his own can go: on her back, between ribs that stand, and first where the others are at work. */
export const openSeats = ({ bays, on }: Hull, most: number): number[] => ORDER.filter((s) => isBack(s) && bayOfSeat(s) < bays && !on.has(s)).slice(0, most)

/* A plate on her back as one sees it from the side: its two edges, where her back is there, and its foot. */
export function seatBox(s: number): { x0: number; x1: number; top(x: number): number; foot(x: number): number } {
  const bay = bayOfSeat(s)
  const x0 = HULL.x0 + bay * HULL.rib
  const down = Math.sin((ROWS.back + 1 - (bay % 2) * 0.5) / ROWS.per - 2)
  return { x0, x1: x0 + HULL.rib, top: (x) => HULL.y - girth(x), foot: (x) => HULL.y + down * girth(x) }
}

/* How far she is, from her nose on: there they are at work. */
export function edgeOf({ on, bays }: Hull): number {
  let sum = 0
  for (const s of on) {
    sum += bayOfSeat(s)
  }
  const clad = on.size === 0 ? 1.5 : (sum / on.size) * 2
  return HULL.x0 + HULL.rib * clamp(clad, 2.5, Math.min(bays, ROWS.to) - 0.5)
}

/* How high her back is there. */
export const ridgeAt = (x: number): number => HULL.y - girth(x)

/* Between which columns one ship is another than before, or null if she is the same. */
export function changed(a: Hull, b: Hull): { x0: number; x1: number } | null {
  if (a.ship !== b.ship) {
    return { x0: SHIP_BOX.left, x1: SHIP_BOX.left + SHIP_BOX.w }
  }
  const at: number[] = []
  for (const [p, q] of [[a, b], [b, a]]) {
    for (const s of p.on) {
      if (!q.on.has(s)) {
        at.push(HULL.x0 + bayOfSeat(s) * HULL.rib, HULL.x0 + (bayOfSeat(s) + 1) * HULL.rib)
      }
    }
  }
  const [least, most] = [Math.min(a.grown, b.grown), Math.max(a.grown, b.grown)]
  for (const { at: when, x0, x1 } of PARTS) {
    if (least <= when && most > when) {
      at.push(x0, x1)
    }
  }
  if (a.bays !== b.bays) {
    at.push(HULL.x0 + Math.min(a.bays, b.bays) * HULL.rib - 20, HULL.x0 + Math.max(a.bays, b.bays) * HULL.rib + 26)
  }
  return at.length === 0 ? null : { x0: Math.min(...at), x1: Math.max(...at) }
}

/* What stands within her, from where to where. */
const PARTS = [
  ...WITHIN.tanks.map((at, n) => ({ at, x0: 860 + n * 150, x1: 964 + n * 150 })),
  { at: WITHIN.engine, x0: 1330, x1: 1452 }, { at: WITHIN.bells, x0: HULL.x1 - 20, x1: SHIP_BOX.left + SHIP_BOX.w }, { at: WITHIN.eye, x0: HULL.x0 + 120, x1: HULL.x0 + 180 },
]
