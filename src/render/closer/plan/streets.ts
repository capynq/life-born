import { SHORE } from '../land/landform.constants'
import type { Landform } from '../land/landform'
import { clamp, mix, smoothstep, unitOf } from '../land/noise'
import { CROWN_R, GRAND_WAYS, HELD, PARK_R, PAST_WALL, PLAN_X, PLAN_Y, QUARTER, SQUARE_R, STEP, WALK_MOST, WALL_BAND, WAY, WAY_HALF } from './streets.constants'
import { Quarters, type Spot } from './quarters'
import { Taken } from './taken'
import { WallLine } from './wallLine'
import { VIEW_H, VIEW_W } from '../types'
import { FORE } from '../land/field'

/* A way through the town: its points every STEP units, how far each lies from the market on foot, and the first lot that needs it (streets with no house on them are not drawn yet). */
export interface Way {
  kind: number
  x: number[]
  y: number[]
  walk: number[]
  need: number[]
  /* Points that lie over water: a bridge or a boardwalk. */
  over: boolean[]
  /* The older way it leaves, and where (-1 for one that starts at the market or the water). */
  from: number
  joint: number
}

export type { Spot }

/* Open ground the later town keeps free for all: the place its great building rises on, and the parks. */
export interface Common extends Spot {
  r: number
  /* Units on foot from the market, so a park is laid out once the town has reached it. */
  walk: number
}

const TAU = Math.PI * 2
/* Steps from one side street to the next, and how much more at most, by quarter. */
const BLOCK: Readonly<Record<number, readonly [number, number]>> = {
  [QUARTER.old]: [8, 4],
  [QUARTER.blocks]: [13, 4],
  [QUARTER.towers]: [14, 5],
  [QUARTER.works]: [18, 6],
  [QUARTER.harbour]: [15, 5],
  [QUARTER.villas]: [13, 8],
}
const CLOSE_OLD = [5, 8, 11] as const
const CLOSE_NEW = [5, 9, 13, 17, 20] as const

export class Streets {
  readonly ways: Way[] = []
  readonly taken = new Taken()
  readonly wall: WallLine
  readonly quarters: Quarters
  readonly parks: Common[] = []
  crown: Common

  constructor(private readonly land: Landform, private readonly seed: number, readonly centre: Spot) {
    this.wall = new WallLine(land, seed, centre.x, centre.y)
    this.quarters = new Quarters(land, seed, this.wall)
    this.crown = { ...this.quarters.towers, r: CROWN_R, walk: 0 }
  }

  lay(): void {
    const { taken, centre, crown } = this
    this.ringWall()
    taken.disc(centre.x, centre.y, SQUARE_R, HELD.square, true)
    taken.disc(crown.x, crown.y, crown.r, HELD.common)
    this.mains()
    this.ring()
    this.quay()
    this.layParks()
    this.branch()
  }

  private ringWall(): void {
    for (let k = 0; k < 900; k++) {
      const a = (k / 900) * TAU
      const r = this.wall.reach(a)
      this.taken.disc(this.centre.x + Math.cos(a) * r, this.centre.y + Math.sin(a) * r, WALL_BAND, HELD.wall)
    }
  }

  /* The great roads: out of the market toward the open land on every side, bending round hills and water, over a river where it is met square. Outside the wall a few of them are broad: first the one to the place of the new town, then those that show best. */
  private mains(): void {
    const n = 5
    const { crown, centre } = this
    const turn = Math.atan2(crown.y - centre.y, crown.x - centre.x)
    let broad = 0
    for (const k of [0, 2, 3, 1, 4]) {
      const a = turn + ((k + (k === 0 ? 0 : (unitOf(this.seed, 20 + k) - 0.5) * 0.5)) * TAU) / n
      const way = this.walkOut(a, k === 0 ? crown : null)
      if (way === null) {
        continue
      }
      const gate = way.x.findIndex((x, i) => this.wall.past(x, way.y[i]) > 0)
      if (broad >= GRAND_WAYS || gate < 4 || way.x.length - gate < 12) {
        this.keep(way)
        continue
      }
      broad++
      const [inner, outer] = this.split(way, gate)
      this.keep(inner)
      outer.from = this.ways.length - 1
      this.keep(outer)
    }
  }

  /* Cuts a great road in two at the gate. */
  private split(way: Way, gate: number): [Way, Way] {
    const part = (from: number, to: number, kind: number, joint: number): Way => ({
      kind, from: -1, joint, x: way.x.slice(from, to), y: way.y.slice(from, to), walk: way.walk.slice(from, to), need: way.need.slice(from, to), over: way.over.slice(from, to),
    })
    return [part(0, gate + 1, WAY.main, 0), part(gate, way.x.length, WAY.grand, gate)]
  }

  /* The road that runs where the wall stood, once the town has outgrown it. */
  private ring(): void {
    const { centre, wall } = this
    let way: Way | null = null
    const close = (): void => {
      if (way !== null && way.x.length > 6) {
        this.ways.push(way)
      }
      way = null
    }
    let last: Spot | null = null
    for (let k = 0; k <= 720; k++) {
      const a = (k / 720) * TAU
      const r = wall.reach(a)
      const [x, y] = [centre.x + Math.cos(a) * r, centre.y + Math.sin(a) * r]
      if (last !== null && Math.hypot(x - last.x, y - last.y) < STEP) {
        continue
      }
      last = { x, y }
      if (!this.land.dry(x, y) && this.land.water(x, y) > SHORE - 0.02) {
        close()
        continue
      }
      way ??= { kind: WAY.ring, x: [], y: [], walk: [], need: [], over: [], from: -1, joint: 0 }
      way.x.push(x)
      way.y.push(y)
      way.walk.push(r + PAST_WALL * 0.5)
      way.need.push(0)
      way.over.push(!this.land.dry(x, y))
    }
    close()
  }

  /* Two parks beside the new quarters, on ground no street has taken yet. */
  private layParks(): void {
    const { centre, wall, taken } = this
    for (let k = 0; k < 60 && this.parks.length < 2; k++) {
      const a = unitOf(this.seed, 1500 + k) * TAU
      const d = wall.reach(a) + 16 + unitOf(this.seed, 1580 + k) * 34
      const [x, y] = [centre.x + Math.cos(a) * d, centre.y + Math.sin(a) * d]
      const r = PARK_R * (0.75 + unitOf(this.seed, 1660 + k) * 0.5)
      const kind = this.quarters.at(x, y)
      const open = Array.from({ length: 16 }, (_, q) => [x + Math.cos((q / 16) * TAU) * r, y + Math.sin((q / 16) * TAU) * r] as const)
      const room = open.every(([px, py]) => this.land.dry(px, py) && (taken.at(px, py) === HELD.free || taken.at(px, py) === HELD.wall))
      if (room && taken.at(x, y) === HELD.free && kind === QUARTER.blocks) {
        taken.disc(x, y, r, HELD.common)
        this.parks.push({ x, y, r, walk: d * 1.12 + PAST_WALL })
      }
    }
  }

  private walkOut(out: number, aim: Common | null): Way | null {
    const { centre } = this
    const way: Way = { kind: WAY.main, x: [], y: [], walk: [], need: [], over: [], from: -1, joint: 0 }
    let x = centre.x + Math.cos(out) * 4
    let y = centre.y + Math.sin(out) * 4
    let bearing = out
    let head = out
    let ferry = 0
    let there = aim === null
    for (let k = 0; k < 260; k++) {
      way.x.push(x)
      way.y.push(y)
      way.walk.push(4 + k * STEP)
      way.need.push(0)
      way.over.push(!this.land.dry(x, y))
      if (aim !== null && !there) {
        /* Past the side of the place, not through its middle. */
        const d = Math.hypot(aim.x - x, aim.y - y)
        there = d < aim.r + 7
        bearing = there ? out + 0.5 : Math.atan2(aim.y - y, aim.x - x) - Math.asin(Math.min(1, (aim.r + 5) / Math.max(1, d)))
      }
      if (ferry > 0) {
        ferry--
      } else {
        const next = this.steer(x, y, head, bearing)
        if (next === null) {
          break
        }
        head = next.head
        ferry = next.ferry
      }
      x += Math.cos(head) * STEP
      y += Math.sin(head) * STEP
      if (x < -PLAN_X || y < -PLAN_Y || x > VIEW_W + PLAN_X || y > VIEW_H / FORE + PLAN_Y) {
        break
      }
    }
    while (way.over.length > 0 && way.over.at(-1) === true) {
      ;[way.x, way.y, way.walk, way.need, way.over].forEach((part) => part.pop())
    }
    return way.x.length > 14 ? way : null
  }

  private steer(x: number, y: number, head: number, bearing: number): { head: number; ferry: number } | null {
    const { land } = this
    const across = Math.cos(head - bearing) > 0.6 && !this.land.dry(x + Math.cos(bearing) * 6, y + Math.sin(bearing) * 6) ? this.farBank(x, y, bearing) : 0
    if (across > 0) {
      return { head: bearing, ferry: Math.ceil(across / STEP) + 1 }
    }
    let best = Infinity
    let to = 0
    for (let k = -4; k <= 4; k++) {
      const a = head + k * 0.13
      const [cx, sx] = [Math.cos(a), Math.sin(a)]
      let cost = Math.abs(k) * 0.05 + Math.abs(Math.atan2(Math.sin(a - bearing), Math.cos(a - bearing))) * 0.55 + 0.5 * land.noise.at((x + cx * 14) / 21, (y + sx * 14) / 21 + 80)
      for (const d of [5, 11, 20]) {
        const [px, py] = [x + cx * d, y + sx * d]
        cost += this.land.dry(px, py) ? 0 : 6 / d
        cost += clamp(land.steep(px, py) - 0.12, 0, 2) * 1.6 + land.height(px, py) * 0.012
      }
      if (cost < best) {
        best = cost
        to = a
      }
    }
    if (this.land.dry(x + Math.cos(to) * STEP * 1.5, y + Math.sin(to) * STEP * 1.5)) {
      return { head: to, ferry: 0 }
    }
    for (const a of [to, head, bearing, head + 0.4, head - 0.4]) {
      const far = this.farBank(x, y, a)
      if (far > 0) {
        return { head: a, ferry: Math.ceil(far / STEP) + 1 }
      }
    }
    return null
  }

  /* Units to the other bank of a river, or 0 when it is no river or too wide. */
  private farBank(x: number, y: number, a: number): number {
    for (let d = 3; d < 26; d++) {
      const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d]
      if (this.land.water(px, py) > SHORE) {
        return 0
      }
      if (d > 5 && this.land.dry(px, py)) {
        return d
      }
    }
    return 0
  }

  /* The way along the water, where there is any near: where the harbour grows. */
  private quay(): void {
    const { centre, land } = this
    if (land.shelf) {
      return
    }
    let near = Infinity
    let at: Spot | null = null
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * TAU
      for (let d = 10; d < Math.min(near, 112); d += 2) {
        const [px, py] = [centre.x + Math.cos(a) * d, centre.y + Math.sin(a) * d]
        if (land.water(px, py) > SHORE - 0.03) {
          near = d
          at = { x: px, y: py }
          break
        }
      }
    }
    if (at === null) {
      return
    }
    const level = SHORE - 0.05
    for (const side of [1, -1]) {
      const way: Way = { kind: WAY.quay, x: [], y: [], walk: [], need: [], over: [], from: -1, joint: 0 }
      let { x, y } = at
      for (let k = 0; k < 34; k++) {
        const gx = land.water(x + 4, y) - land.water(x - 4, y)
        const gy = land.water(x, y + 4) - land.water(x, y - 4)
        const g = Math.hypot(gx, gy) || 1
        const off = clamp((land.water(x, y) - level) * 60, -1.6, 1.6)
        x += (-gy / g) * side * STEP - (gx / g) * off
        y += (gx / g) * side * STEP - (gy / g) * off
        if (land.river(x, y) < 4 || (k > 3 && this.taken.at(x, y) === HELD.way)) {
          break
        }
        way.x.push(x)
        way.y.push(y)
        way.walk.push(near * 0.86 + k * STEP * 0.9)
        way.need.push(0)
        way.over.push(false)
      }
      if (way.x.length > 5) {
        this.keep(way)
      }
    }
  }

  private keep(way: Way): void {
    const half = WAY_HALF[way.kind]
    const great = way.kind === WAY.main || way.kind === WAY.grand
    way.x.forEach((x, k) => this.taken.disc(x, way.y[k], half, great && way.kind === WAY.grand ? HELD.broad : HELD.way, great))
    this.ways.push(way)
  }

  /* Side streets, each off an older one, nearest the market first: close and crooked in the old heart, wider and straighter outside. */
  private branch(): void {
    const ends: { way: Way; at: number; side: number; walk: number }[] = []
    const seedAlong = (way: Way): void => {
      for (const side of [1, -1]) {
        let s = 5 + Math.floor(unitOf(this.seed, way.walk[0] * 7 + this.ways.length * 31 + side) * 4)
        while (s < way.x.length - 1) {
          if (way.walk[s] < WALK_MOST) {
            ends.push({ way, at: s, side, walk: way.walk[s] })
          }
          const [gap, more] = BLOCK[this.quarters.at(way.x[s], way.y[s])]
          s += Math.round(gap + unitOf(this.seed, s * 13 + this.ways.length * 101 + side) * more)
        }
      }
    }
    this.ways.forEach(seedAlong)
    for (let n = 0; ends.length > 0 && n < 900; n++) {
      let next = 0
      ends.forEach((e, k) => {
        next = e.walk < ends[next].walk ? k : next
      })
      const [e] = ends.splice(next, 1)
      const way = this.sideStreet(e.way, e.at, e.side, n)
      if (way !== null) {
        this.keep(way)
        seedAlong(way)
      }
    }
  }

  /* 1 in the old heart, 0 outside it. */
  oldness(x: number, y: number): number {
    return 1 - smoothstep(-10, 8, this.wall.past(x, y))
  }

  private sideStreet(from: Way, at: number, side: number, n: number): Way | null {
    const { land, taken } = this
    const next = Math.min(from.x.length - 1, at + 1)
    const along = Math.atan2(from.y[next] - from.y[next - 1], from.x[next] - from.x[next - 1])
    const old = this.oldness(from.x[at], from.y[at])
    const u = unitOf(this.seed, 5000 + n)
    const crooked = Math.max(old, this.quarters.at(from.x[at], from.y[at]) === QUARTER.villas ? 0.8 : 0)
    const way: Way = { kind: old > 0.6 ? WAY.lane : WAY.street, x: [], y: [], walk: [], need: [], over: [], from: this.ways.indexOf(from), joint: at }
    let head = along + (side * Math.PI) / 2 + (u - 0.5) * mix(0.1, 0.8, crooked)
    const start = WAY_HALF[from.kind] + 1.6
    let x = from.x[at] + Math.cos(along + (side * Math.PI) / 2) * start
    let y = from.y[at] + Math.sin(along + (side * Math.PI) / 2) * start
    const most = Math.round(mix(26, 16, old) + unitOf(this.seed, 9000 + n) * mix(26, 14, old))
    for (let k = 0; k < most; k++) {
      const held = taken.at(x, y)
      if ((held !== HELD.free && k > 1) || held === HELD.square  || !this.land.dry(x, y) || land.steep(x, y) > 0.62) {
        break
      }
      if (k > 3 && (this.crowds(x, y, head, 1, old) || this.crowds(x, y, head, -1, old))) {
        break
      }
      way.x.push(x)
      way.y.push(y)
      way.walk.push(from.walk[at] + 3 + k * STEP * (way.kind === WAY.lane ? 1.25 : 1.12))
      way.need.push(0)
      way.over.push(land.shelf && land.water(x, y) > SHORE)
      head += (land.noise.at(x / 12 + n, y / 12) - 0.5) * mix(0.03, 0.42, crooked)
      x += Math.cos(head) * STEP
      y += Math.sin(head) * STEP
    }
    return way.x.length >= 5 ? way : null
  }

  /* Whether another way runs close alongside: nearer than a block of houses is deep. */
  private crowds(x: number, y: number, head: number, side: number, old: number): boolean {
    const a = head + (side * Math.PI) / 2
    for (const d of old > 0.5 ? CLOSE_OLD : CLOSE_NEW) {
      const held = this.taken.at(x + Math.cos(a) * d, y + Math.sin(a) * d)
      if (held === HELD.way || (held === HELD.broad && d < 15)) {
        return true
      }
    }
    return false
  }
}
