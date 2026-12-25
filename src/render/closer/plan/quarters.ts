import type { Landform } from '../land/landform'
import { FORE } from '../land/field'
import { SHORE } from '../land/landform.constants'
import { clamp, unitOf } from '../land/noise'
import { VIEW_W } from '../types'
import { QUARTER } from './streets.constants'
import type { WallLine } from './wallLine'

export interface Spot {
  x: number
  y: number
}

const TAU = Math.PI * 2
const SIDES = 32
/* Rows of the picture the tall houses need over their foot. */
const HEADROOM = 92
const WORKS_R = 40
const TOWERS_R = 38
const VILLAS_R = 46
/* Past this far outside the wall only villas and gardens stand. */
const FRINGE = 74

const apart = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/* Which part of the town a spot belongs to once the town has outgrown its wall. The ground settles it: works on the flat by the water, the tall houses on the far side where they hide the least, villas up the hill or by the woods, and blocks of streets between. */
export class Quarters {
  readonly works: Spot
  readonly towers: Spot
  readonly villas: Spot

  constructor(private readonly land: Landform, seed: number, private readonly wall: WallLine) {
    const sides = Array.from({ length: SIDES }, (_, k) => this.look((k / SIDES) * TAU, unitOf(seed, 1400 + k)))
    const best = (score: (s: (typeof sides)[number]) => number): (typeof sides)[number] => sides.reduce((a, b) => (score(b) > score(a) ? b : a))
    const towers = best((s) => s.room * 1.5 - Math.sin(s.a) * 0.42 - s.high * 0.03 + s.u * 0.25 - s.clipped)
    const works = best((s) => s.room * 1.3 + s.wet * 0.5 - s.high * 0.04 + s.u * 0.2 + Math.min(1.5, apart(s.a, towers.a)) * 0.8)
    const villas = best((s) => s.room * 0.9 + s.high * 0.03 + s.wood * 0.5 + s.u * 0.2 + Math.min(1.6, apart(s.a, works.a)) * 0.7 + Math.min(1, apart(s.a, towers.a)) * 0.6)
    this.towers = this.spot(towers.a, 27)
    this.works = this.spot(works.a, 34)
    this.villas = this.spot(villas.a, 40)
  }

  private spot(a: number, out: number): Spot {
    const d = this.wall.reach(a) + out
    return { x: this.wall.x + Math.cos(a) * d, y: this.wall.y + Math.sin(a) * d }
  }

  private look(a: number, u: number): { a: number; u: number; room: number; wet: number; high: number; wood: number; clipped: number } {
    const { land } = this
    const at = this.spot(a, 30)
    let room = 0
    let wet = 0
    for (let k = 0; k < 24; k++) {
      const r = k < 12 ? 14 : 25
      const [x, y] = [at.x + Math.cos((k / 12) * TAU) * r, at.y + Math.sin((k / 12) * TAU) * r]
      room += land.dry(x, y) && land.steep(x, y) < 0.32 ? 1 / 24 : 0
      wet += land.water(x, y) > SHORE || land.river(x, y) < 3 ? 1 / 6 : 0
    }
    return { a, u, room, wet: Math.min(1, wet), high: clamp(land.height(at.x, at.y), 0, 40), wood: land.wood(at.x, at.y), clipped: Math.max(0, HEADROOM - at.y * FORE) * 0.03 + Math.max(0, 36 - at.x, at.x - VIEW_W + 36) * 0.05 }
  }

  at(x: number, y: number): number {
    const past = this.wall.past(x, y)
    if (past < 0) {
      return QUARTER.old
    }
    const ragged = 12 * (this.land.noise.at(x / 17 + 90, y / 17) - 0.5)
    const near = (s: Spot, r: number): boolean => Math.hypot(x - s.x, y - s.y) + ragged < r
    if (near(this.towers, TOWERS_R)) {
      return QUARTER.towers
    }
    if (near(this.works, WORKS_R)) {
      return QUARTER.works
    }
    return near(this.villas, VILLAS_R) || past + ragged > FRINGE || this.land.height(x, y) > 11 ? QUARTER.villas : QUARTER.blocks
  }
}
