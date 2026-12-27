import { clamp } from '../base/math'
import type { Part } from '../flight/needs'
import { PARTS } from '../flight/ship.constants'
import { isLimb, isPiece, limbOf, type Limb } from '../grow/grown'
import { FORE } from '../land/ground/ground.constants'
import type { Cell } from '../land/here'
import { SHIP } from '../land/land.constants'
import { BENT } from '../land/view/ship/lander.constants'
import { footSpots } from '../land/view/ship/lander'
import { seenAt, type Bench } from './bench'
import { ANCHOR, HERS } from './hands.constants'
import type { Load } from './things/load'
import type { Seam, Spot } from './weld/seam'
import { apart } from '../village/lay/lie'

/* Where a thing can be put into her or on her. */
export type Place = Part | Limb
export type Goal = 'hatch' | Place

const HALF = SHIP.len / 2
/* A part drawn so far up in the picture lies behind her middle: one stands at her side then. */
const BEHIND = 4
const STAND = { hatch: 15, front: 16, back: 4, side: 32, wide: 34 } as const
/* What fits nowhere on her goes to the hatch from further off, and all else to its place rather. */
const LIKES = { hatch: 8, part: 3 } as const

/* The places on her hull that the hands can reach, in the picture of the ground. */
export class HullSpots {
  readonly seams: Seam[] = []

  constructor(private readonly bench: Bench) {}

  at(goal: Goal): Spot {
    const { ship, here, needs } = this.bench
    const y0 = seenAt(here, ship) - ship.z.x - SHIP.leg
    if (goal === 'hatch') {
      return { x: ship.col, y: y0 + 9 }
    }
    const c = Math.cos(ship.heading)
    const n = Math.sin(ship.heading)
    const [u, across, up] = ANCHOR[goal]
    const v = goal === 'fins' ? across * needs.side : across
    const x = (u * c - v * n) * HALF
    /* She leans over her bent leg, and her hull with her. */
    const down = footSpots(ship.heading, SHIP.len)[BENT].x < 0 ? -1 : 1
    const slip = x * down * ship.tip + Math.abs(ship.tip) * HALF * 0.35
    return { x: ship.col + x, y: y0 + (u * n + v * c) * HALF * FORE - up + slip }
  }

  /* He is by her: near enough to work at her. */
  get by(): boolean {
    return apart(this.bench.pilot, this.bench.ship) < HERS.by
  }

  /* Her middle as it is seen. */
  get middle(): Spot {
    const { ship, here } = this.bench
    return { x: ship.col, y: seenAt(here, ship) - ship.z.x - SHIP.leg }
  }

  /* Where one stands to reach a part, always where he can be seen. */
  stand(goal: Goal): Cell {
    const { ship, here } = this.bench
    if (goal === 'hatch') {
      return { col: ship.col, row: ship.row + STAND.hatch }
    }
    const h = this.at(goal)
    const x = h.x - ship.col
    const back = h.y - (seenAt(here, ship) - SHIP.leg) < BEHIND
    return { col: ship.col + (back ? (x < 0 ? -STAND.side : STAND.side) : clamp(x, -STAND.wide, STAND.wide)), row: ship.row + (back ? STAND.back : STAND.front) }
  }

  /* A broken part wants iron, and one that is ripe to grow its piece. */
  wants(place: Place): boolean {
    const { needs, finds } = this.bench
    return !this.seams.some((k) => k.part === place) && (isLimb(place) ? needs.grown.ripe(place, finds.lore.finds) : needs.hurt(place))
  }

  get wanting(): Part[] {
    return PARTS.filter((k) => this.wants(k))
  }

  /* The places on her that would take such a thing now. */
  open(kind: Load): Place[] {
    if (kind === 'iron') {
      return this.wanting
    }
    return isPiece(kind) ? [limbOf(kind)].filter((k) => this.wants(k)) : []
  }

  /* The nearest of them to where he stands. */
  nearest(kind: Load, pilot: Cell): Place | null {
    const off = (k: Place): number => apart(this.stand(k), pilot)
    return this.open(kind).sort((a, b) => off(a) - off(b)).at(0) ?? null
  }

  /* What would take a thing held or falling at a place of the picture. While a part of her waits for it her hatch does not: in there he could not get it back by hand. */
  takes(kind: Load, x: number, y: number, within: number): Goal | null {
    const far = (g: Goal): number => {
      const h = this.at(g)
      return Math.hypot(h.x - x, h.y - y)
    }
    const open = this.open(kind)
    let best = open.length > 0 ? Infinity : far('hatch') - (kind === 'iron' ? 0 : LIKES.hatch)
    let out: Goal = 'hatch'
    for (const k of open) {
      const d = far(k) - LIKES.part
      if (d < best) {
        best = d
        out = k
      }
    }
    return best < within ? out : null
  }

  seamAt(x: number, y: number, r: number): Seam | null {
    return this.seams.find((k) => {
      const h = this.at(k.part)
      return k.left > 0 && Math.hypot(h.x - x, h.y - y) < r
    }) ?? null
  }

  step(dt: number): void {
    for (const k of [...this.seams]) {
      if (k.step(dt)) {
        this.seams.splice(this.seams.indexOf(k), 1)
      }
    }
  }
}
