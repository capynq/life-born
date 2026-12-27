import { BLOWS } from '../../force/force.constants'
import type { Answerers } from '../../force/answerers'
import type { Blow, By, Target } from '../../force/force'
import { seenAt, type Bench } from '../../hands/bench'
import { WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { apart } from '../../village/lay/lie'
import { beyond } from '../moved'
import { BLOW, BOLT, FLOOD, LEAPS } from '../rod.constants'
import { Flood } from './flood'
import { litAt } from './lit'

export interface Spot {
  x: number
  y: number
}

/* A crack of light from one place of the ground's picture to another, seen for a moment. */
export interface Bolt {
  from: Spot
  to: Spot
  much: number
  t: number
  seed: number
}

/* Light on the land for a blink, about a place of the ground's picture. */
export interface Lit extends Spot {
  much: number
  r: number
  t: number
}

/* One stroke of the rod or of a storm, and all it has struck so far. */
interface Stroke {
  by: By
  ripe: boolean
  struck: Set<Cell>
}

/* Where it goes on from. */
interface Front {
  stroke: Stroke
  at: Cell
  from: Spot
  much: number
  hop: number
  wait: number
}

export interface Wave {
  stroke: Stroke
  flood: Flood
  hop: number
}

/* How high over its place a thing is struck. */
export const BREAST = 7

/* The crack of light: it strikes what answers a shock and leaps on to the nearest that does, weaker each time; metal and water carry it. He who holds the rod is not spared. */
export class Arcs {
  bolts: Bolt[] = []
  lights: Lit[] = []
  waves: Wave[] = []
  /* How often one has struck: every bolt looks another way. */
  n = 0
  private fronts: Front[] = []

  /* `fells`: it goes through him. `cracks`: it was heard. */
  constructor(private readonly bench: Bench, private readonly answerers: Answerers, private readonly fells: (much: number, from: Cell) => void) {}

  calm = false

  cracks: ((at: Cell) => void) | null = null

  clear(): void {
    this.bolts = []
    this.lights = []
    this.waves = []
    this.fronts = []
  }

  /* All a spark would go to from a place, the nearest first; what lives only where one was wound up for it. */
  near(at: Cell, reach: number, ripe: boolean): Target[] {
    return this.answerers.around('shock', at, reach).filter((k) => ripe || k.harms !== true)
  }

  /* From `from`, a place of the picture, to a thing, or where there is none into the ground; `up`: so high over it. `spared`: it has gone through him already and does him nothing. */
  cast(from: Spot, to: Target | (Cell & { up?: number }), much: number, by: By, spared?: Cell): void {
    const stroke: Stroke = { by, ripe: much >= BLOW.ripe, struck: new Set(spared === undefined ? [] : [spared]) }
    if ('hit' in to) {
      this.strike(stroke, to, from, much, undefined)
    } else {
      const { here } = this.bench
      this.flash(from, { x: to.col, y: seenAt(here, to) - (to.up ?? 0) }, much)
      this.goesOn(stroke, to, much, 0)
      this.cracks?.(to)
    }
  }

  /* Where of a thing the light strikes, in the ground's picture. */
  seen(k: Target): Spot {
    return k.seen?.() ?? { x: k.at.col, y: seenAt(this.bench.here, k.at) - BREAST }
  }

  flash(from: Spot, to: Spot, much: number): void {
    this.bolts.push({ from: { ...from }, to: { ...to }, much, t: 0, seed: this.n++ })
    this.lights.push({ ...to, much, r: BOLT.r * (0.5 + 0.5 * much), t: 0 })
  }

  private strike(stroke: Stroke, k: Target, from: Spot, much: number, hop: number | undefined): void {
    const at = { col: k.at.col, row: k.at.row }
    const to = this.seen(k)
    const d = Math.hypot(to.x - from.x, to.y - from.y) || 1
    const blow: Blow = { force: 'shock', at: { col: from.x, row: at.row + (from.y - to.y) }, dir: { x: (to.x - from.x) / d, y: (to.y - from.y) / d }, reach: 0, strength: much, by: stroke.by, hop }
    stroke.struck.add(k.at)
    this.flash(from, to, much)
    k.hit(blow, BLOWS.moment)
    if (hop === undefined) {
      this.cracks?.(at)
    }
    const { pilot } = this.bench
    if (k.metal === true && !stroke.struck.has(pilot) && apart(pilot, at) - (k.wide ?? 0) < LEAPS.back) {
      stroke.struck.add(pilot)
      this.flash(to, { x: pilot.col, y: seenAt(this.bench.here, pilot) - pilot.climb - BREAST }, much)
      this.fells(much, at)
    }
    this.goesOn(stroke, at, k.metal === true ? much : much * LEAPS.left, (hop ?? 0) + (k.metal === true ? 0 : 1), to)
  }

  private goesOn(stroke: Stroke, at: Cell, much: number, hop: number, from?: Spot): void {
    const { here } = this.bench
    if (here.wet(at.col, at.row) > WET.land) {
      this.waves.push({ stroke, flood: new Flood(here, at, FLOOD.far * (stroke.ripe ? 1 : FLOOD.tap), much), hop: hop + 1 })
      return
    }
    if (from !== undefined && hop <= LEAPS.most) {
      this.fronts.push({ stroke, at, from, much, hop, wait: LEAPS.s })
    }
  }

  step(dt: number): void {
    const now = this.fronts
    this.fronts = []
    for (const k of now) {
      k.wait -= dt
      if (k.wait > 0) {
        this.fronts.push(k)
      } else {
        this.leap(k)
      }
    }
    for (const w of this.waves) {
      w.flood.step(dt)
      this.runs(w)
    }
    this.waves = this.waves.filter((w) => w.flood.left > 0)
    const [bolt, light] = this.calm ? [BOLT.calm, BOLT.calmLight] : [BOLT.s, BOLT.light]
    this.bolts = this.bolts.filter((k) => (k.t += dt / bolt) < 1)
    this.lights = this.lights.filter((k) => (k.t += dt / light) < 1)
  }

  private leap({ stroke, at, from, much, hop }: Front): void {
    const offOf = (k: Target): number => apart(k.at, at) - (k.wide ?? 0)
    const worthOf = (k: Target): number => offOf(k) + (k.poor === true ? LEAPS.poor : 0)
    const next = this.near(at, LEAPS.far, stroke.ripe).filter((k) => !stroke.struck.has(k.at)).reduce<Target | null>((best, k) => (offOf(k) < LEAPS.far && (best === null || worthOf(k) < worthOf(best)) ? k : best), null)
    if (next !== null) {
      this.strike(stroke, next, from, much, hop)
    }
  }

  /* All that stands in the water as the light comes to it. */
  private runs({ stroke, flood, hop }: Wave): void {
    const { pilot, here } = this.bench
    for (const k of this.answerers.around('shock', flood.at, flood.far)) {
      const d = stroke.struck.has(k.at) || here.wet(k.at.col, k.at.row) <= WET.land ? null : flood.to(k.at)
      if (d !== null && d <= flood.r) {
        stroke.struck.add(k.at)
        k.hit({ force: 'shock', at: flood.at, dir: { x: 0, y: 0 }, reach: 0, strength: flood.much, by: stroke.by, hop }, BLOWS.moment)
        if (k.metal === true) {
          this.goesOn(stroke, { col: k.at.col, row: k.at.row }, flood.much, hop, this.seen(k))
        }
      }
    }
    const d = stroke.struck.has(pilot) || pilot.climb > 0 || here.wet(pilot.col, pilot.row) <= WET.land ? null : flood.to(pilot)
    if (d !== null && d <= flood.r) {
      stroke.struck.add(pilot)
      this.fells(flood.much, flood.at)
    }
  }

  /* She has flown on to the ground that lies `by` from this one: what still glows stays where it struck. */
  carry(by: Cell): void {
    const shifts = (k: Spot): void => {
      k.x -= by.col
      k.y -= by.row
    }
    this.bolts.forEach((k) => [k.from, k.to].forEach(shifts))
    this.lights.forEach(shifts)
    this.waves.forEach((k) => k.flood.carry(by))
    this.fronts = this.fronts.map((k) => ({ ...k, at: beyond(k.at, by), from: { x: k.from.x - by.col, y: k.from.y - by.row } }))
  }

  /* How bright it is just now, 0 to 1. */
  get light(): number {
    return this.lights.reduce((most, k) => Math.max(most, k.much * litAt(k.t, this.calm)), 0)
  }
}
