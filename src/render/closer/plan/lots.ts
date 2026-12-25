import type { Landform } from '../land/landform'
import { mix, unitOf } from '../land/noise'
import { FORE } from '../land/field'
import { CROWN_R, HELD, LOT_SIZE, LOTS_MOST, PAST_WALL, QUARTER, SQUARE_R, STEP, WALK_MOST, WAY, WAY_HALF } from './streets.constants'
import { Streets, type Common, type Spot, type Way } from './streets'

/* A piece of ground for one house: its middle, the way its front runs, half its front and half its depth, and the way it stands on. */
export interface Lot {
  x: number
  y: number
  ux: number
  uy: number
  hw: number
  hd: number
  /* The way walked from the market, the way and the point of it the door opens to, and a keyed unit draw. */
  walk: number
  way: number
  at: number
  side: number
  u: number
  quarter: number
  /* The row of lots it stands in: one side of a way. */
  row: number
  /* The most picture pixels a house may stand here and still leave a square, a broad street or a quay behind it open to the eye. */
  cap: number
}

/* The plan of a town for all its ages, fixed by its seed and its ground: the market, the ways, and the lots in the order they are built on. */
export interface TownPlan {
  seed: number
  centre: Spot
  ways: Way[]
  streets: Streets
  lots: Lot[]
  /* The ground beside the market kept for what the town is known by. */
  shrine: Lot
  /* How many lots the wall holds, and the straight distance of each lot from the market. */
  walled: number
  away: Float32Array
  /* Per lot, as layers.ts reads them: a draw, the way it lies from the market, and that distance again. */
  count: number
  u: Float32Array
  a: Float32Array
  d: Float32Array
  /* The place of the new town, where the great building of the last ages rises, and the parks; `walk` is the count of lots that brings each about. */
  crown: Common
  parks: Common[]
}

function centreOf(land: Landform, seed: number, mid: Spot, port: boolean): Spot {
  let best = -Infinity
  let at = mid
  for (let k = 0; k < 160; k++) {
    const a = unitOf(seed, 300 + k) * Math.PI * 2
    const r = Math.sqrt(unitOf(seed, 700 + k)) * 44
    const [x, y] = [mid.x + Math.cos(a) * r, mid.y + Math.sin(a) * r * 0.75]
    if (!land.dry(x, y)) {
      continue
    }
    let room = 0
    let shore = 0
    for (let q = 0; q < 24; q++) {
      const b = (q / 24) * Math.PI * 2
      room += land.dry(x + Math.cos(b) * 26, y + Math.sin(b) * 26) ? 1 : 0
      shore += land.dry(x + Math.cos(b) * 40, y + Math.sin(b) * 40) ? 0 : 1
    }
    const score = room * (port ? 0.8 : 1.4) + Math.min(shore, 8) * (port ? 1.6 : 0.8) - land.steep(x, y) * 30 - r * 0.06 + unitOf(seed, 900 + k) * 2
    if (score > best) {
      best = score
      at = { x, y }
    }
  }
  return at
}

/* Neighbours share a wall: a lot's edge may lie on the next one's by this much. */
const EASE = 0.7

const free = (streets: Streets, land: Landform, l: Lot): boolean => {
  const [hw, hd] = [l.hw - EASE, l.hd - EASE]
  const na = Math.ceil(hw * 1.2)
  const nb = Math.ceil(hd * 1.2)
  for (let q = -nb; q <= nb; q++) {
    for (let p = -na; p <= na; p++) {
      const [a, b] = [(p / na) * hw, (q / nb) * hd]
      const [x, y] = [l.x + a * l.ux - b * l.uy, l.y + a * l.uy + b * l.ux]
      if (streets.taken.at(x, y) !== HELD.free || !land.dry(x, y)) {
        return false
      }
    }
  }
  return land.steep(l.x, l.y) < (l.quarter === QUARTER.villas ? 0.7 : 0.45)
}

function hold(streets: Streets, l: Lot): void {
  const [hw, hd] = [l.hw - EASE, l.hd - EASE]
  for (let b = -hd; b <= hd; b += 0.5) {
    for (let a = -hw; a <= hw; a += 0.5) {
      streets.taken.disc(l.x + a * l.ux - b * l.uy, l.y + a * l.uy + b * l.ux, 0.5, HELD.lot)
    }
  }
}

/* A lot of a size on a way, `s` steps along it. */
function lotAt(way: Way, s: number, side: number, hw: number, hd: number, back: number): Pick<Lot, 'x' | 'y' | 'ux' | 'uy' | 'hw' | 'hd' | 'at'> {
  const last = way.x.length - 1
  const on = Math.min(last, s + hw / STEP)
  const i = Math.min(last - 1, Math.floor(on))
  const spread = Math.max(1, Math.round(hw / STEP))
  const [from, to] = [Math.max(0, i - spread + 1), Math.min(last, i + spread)]
  const [dx, dy] = [way.x[to] - way.x[from], way.y[to] - way.y[from]]
  const len = Math.hypot(dx, dy) || 1
  const off = (WAY_HALF[way.kind] + 0.5 + hd + back) * side
  return { x: mix(way.x[i], way.x[i + 1], on - i) - (dy / len) * off, y: mix(way.y[i], way.y[i + 1], on - i) + (dx / len) * off, ux: (dx / len) * side, uy: (dy / len) * side, hw, hd, at: i }
}

/* A house that does not fit its ground is tried smaller before the ground is given up. */
const TRIES = [1, 0.8, 0.64] as const

function lotsAlong(streets: Streets, land: Landform, seed: number, w: number, side: number, row: number, out: Lot[]): void {
  const way = streets.ways[w]
  const last = way.x.length - 1
  for (let n = 0, s = 0.2; s < last; n++) {
    const at = Math.floor(s)
    if (way.over[at] && !land.shelf) {
      s += 1
      continue
    }
    const key = w * 512 + n * 2 + (side > 0 ? 1 : 0)
    const [u, v] = [unitOf(seed, 20000 + key), unitOf(seed, 90000 + key)]
    const quarter = way.kind === WAY.quay ? QUARTER.harbour : streets.quarters.at(way.x[at], way.y[at])
    const size = LOT_SIZE[quarter]
    const rest = { walk: 0, way: w, side, u, quarter, row, cap: 99 }
    let lot: Lot | null = null
    for (const t of TRIES) {
      const next = { ...lotAt(way, s, side, mix(size.hw[0], size.hw[1], u) * t, mix(size.hd[0], size.hd[1], v) * t, size.back * (0.4 + v)), ...rest }
      if (free(streets, land, next)) {
        lot = next
        break
      }
    }
    if (lot === null) {
      s += 0.6
      continue
    }
    lot.walk = way.walk[lot.at] + (streets.wall.past(lot.x, lot.y) > 0 ? PAST_WALL : 0) + v * (quarter === QUARTER.old ? 9 : 24) + (way.kind === WAY.lane ? 5 : 0) - (way.kind === WAY.main || way.kind === WAY.grand ? 8 : 0) + (quarter === QUARTER.villas ? 16 : 0)
    if (lot.walk < WALK_MOST) {
      hold(streets, lot)
      out.push(lot)
    }
    s += (lot.hw * 2 + size.gap * (0.5 + u)) / STEP
  }
}

/* The ground for the landmark: at the side of the market farthest from the viewer that has room, so its front is seen over the square. */
function shrineOf(centre: Spot, land: Landform, seed: number): Lot {
  let best = -Infinity
  let at = -Math.PI / 2
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2
    const d = SQUARE_R + 7
    let room = 0
    for (let q = 0; q < 9; q++) {
      const [x, y] = [centre.x + Math.cos(a) * d + ((q % 3) - 1) * 6, centre.y + Math.sin(a) * d + (Math.floor(q / 3) - 1) * 6]
      room += land.dry(x, y) ? 1 : 0
    }
    const score = room * 3 - Math.sin(a) * 4 + unitOf(seed, 40 + k)
    if (score > best) {
      best = score
      at = a
    }
  }
  const d = SQUARE_R + 6
  return { x: centre.x + Math.cos(at) * d, y: centre.y + Math.sin(at) * d, ux: 1, uy: 0, hw: 8, hd: 6.5, walk: 0, way: -1, at: 0, side: 1, u: unitOf(seed, 41), quarter: QUARTER.old, row: -1, cap: 99 }
}

const SEEN = 40
/* The rows a street must keep open behind a house, and the least a house may be cut down to. */
const OPEN_ROWS = 5
const LEAST_CAP = 6

/* How high a house may stand: it is measured straight away from the viewer to the first broad street, square or water behind it. */
function capOf(streets: Streets, land: Landform, l: Lot): number {
  const half = Math.abs(l.ux) * l.hd + Math.abs(l.uy) * l.hw
  let cap = 99
  for (const dx of [-l.hw * 0.6 * Math.abs(l.ux), 0, l.hw * 0.6 * Math.abs(l.ux)]) {
    let open = 0
    for (let d = half; d < half + SEEN; d++) {
      const [x, y] = [l.x + dx, l.y - d]
      const held = streets.taken.at(x, y)
      open = held === HELD.broad || held === HELD.square || held === HELD.common ? open + 1 : land.isWater(x, y) ? open + 0.6 : 0
      if (open >= OPEN_ROWS / FORE + 1) {
        cap = Math.min(cap, Math.max(LEAST_CAP, Math.round((d - half - 1) * FORE)))
        break
      }
    }
  }
  return cap
}

export function planTown(land: Landform, seed: number, mid: Spot, port: boolean): TownPlan {
  const centre = centreOf(land, seed, mid, port)
  const streets = new Streets(land, seed, centre)
  const shrine = shrineOf(centre, land, seed)
  for (let b = -shrine.hd; b <= shrine.hd; b++) {
    for (let a = -shrine.hw; a <= shrine.hw; a++) {
      streets.taken.disc(shrine.x + a, shrine.y + b, 0.8, HELD.shrine, true)
    }
  }
  streets.lay()
  const lots: Lot[] = []
  const byWalk = streets.ways.map((_, k) => k).sort((a, b) => streets.ways[a].walk[0] - streets.ways[b].walk[0] || a - b)
  let row = 0
  for (const w of byWalk) {
    lotsAlong(streets, land, seed, w, 1, row++, lots)
    lotsAlong(streets, land, seed, w, -1, row++, lots)
  }
  lots.sort((a, b) => a.walk - b.walk || a.x - b.x)
  lots.length = Math.min(lots.length, LOTS_MOST)
  lots.forEach((l) => {
    l.cap = capOf(streets, land, l)
  })
  const away = Float32Array.from(lots, (l) => Math.hypot(l.x - centre.x, l.y - centre.y))
  const walled = lots.reduce((n, l) => n + (l.quarter === QUARTER.old ? 1 : 0), 0)
  lots.forEach((l, k) => need(streets.ways[l.way], l.at + 2, k + 1))
  for (let w = streets.ways.length - 1; w >= 0; w--) {
    const way = streets.ways[w]
    if (way.from >= 0 && way.need[0] > 0) {
      need(streets.ways[way.from], way.joint + 1, way.need[0])
    }
  }
  const reached = (c: Common): number => {
    const near = lots.map((l, k) => (Math.hypot(l.x - c.x, l.y - c.y) < c.r + 16 ? k : -1)).filter((k) => k >= 0)
    return near.length === 0 ? LOTS_MOST : near[Math.floor(near.length * 0.3)]
  }
  return { seed, centre, ways: streets.ways, streets, lots, shrine, walled, away, count: lots.length, u: Float32Array.from(lots, (l) => l.u), a: Float32Array.from(lots, (l) => Math.atan2(l.y - centre.y, l.x - centre.x)), d: away, crown: { ...streets.crown, r: CROWN_R, walk: reached(streets.crown) }, parks: streets.parks.map((c) => ({ ...c, walk: reached(c) })) }
}

/* A way is drawn as far as its first houses need it: from where it leaves the older way to their doors. */
function need(way: Way, to: number, count: number): void {
  for (let i = 0; i <= Math.min(way.x.length - 1, to); i++) {
    way.need[i] = way.need[i] === 0 ? count : Math.min(way.need[i], count)
  }
}
