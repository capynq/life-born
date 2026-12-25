import { clamp } from '../base/math'
import type { Part } from '../flight/needs'
import { PARTS } from '../flight/ship.constants'
import { FORE } from '../land/ground/ground.constants'
import type { Cell } from '../land/here'
import { SHIP } from '../land/land.constants'
import { BENT } from '../land/view/ship/lander.constants'
import { footSpots } from '../land/view/ship/lander'
import { seenAt, type Bench } from './bench'
import { ANCHOR } from './hands.constants'
import type { Load } from './things/load'
import type { Seam, Spot } from './weld/seam'

/* Where a thing can be put into her or on her. */
export type Goal = 'hatch' | Part

const HALF = SHIP.len / 2
/* A part drawn so far up in the picture lies behind her middle: one stands at her side then. */
const BEHIND = 4
const STAND = { hatch: 15, front: 16, back: 4, side: 32, wide: 34 } as const
/* What is not iron goes to the hatch rather, and iron to what is broken. */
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

  wants(part: Part): boolean {
    return this.bench.needs.hurt(part) && !this.seams.some((k) => k.part === part)
  }

  get wanting(): Part[] {
    return PARTS.filter((k) => this.wants(k))
  }

  /* What would take a thing held or falling at a place of the picture. */
  takes(kind: Load, x: number, y: number, within: number): Goal | null {
    const far = (g: Goal): number => {
      const h = this.at(g)
      return Math.hypot(h.x - x, h.y - y)
    }
    let best = far('hatch') - (kind === 'iron' ? 0 : LIKES.hatch)
    let out: Goal = 'hatch'
    for (const k of kind === 'iron' ? this.wanting : []) {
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
