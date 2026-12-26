import type { Answerer, Blow, Dir, Force, Target } from '../force/force'
import { GLOVE } from '../glove/glove.constants'
import { PIECES } from '../gear/pieces.constants'
import type { Bench } from '../hands/bench'
import type { Cell } from '../land/here'
import { apart, offBy } from '../village/lay/lie'
import { BLINK, FLUNG, HITS } from './danger.constants'
import type { Rock } from './rock'

type Struck = (rock: Rock, to: Cell, ripe: boolean, blow: Blow) => void

interface Spot {
  x: number
  y: number
}

/* How far a place is from the way between two others. */
function offLine(x: number, y: number, a: Spot, b: Spot): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const f = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x - a.x - dx * f, y - a.y - dy * f)
}

/* The falling rock, as it answers a push from beside the place it comes down at: there a press may be anywhere about it or on its way. */
export class RockAnswers implements Answerer {
  constructor(private readonly bench: Bench, private readonly rock: () => Rock | null, private readonly struck: Struck) {}

  aim(force: Force, x: number, y: number): Target | null {
    const rock = this.rock()
    if (force !== 'push' || rock === null) {
      return null
    }
    const { seen, spot, r } = rock
    const off = (this.isNear(rock, this.bench.pilot) ? offLine(x, y, seen, spot) : Math.hypot(x - seen.x, y - seen.y)) - r
    /* Whatever lies there too: the rock is meant. */
    return off < HITS.round ? this.target(rock, Math.max(0, off - HITS.round)) : null
  }

  ahead(force: Force, from: Cell): Target | null {
    const rock = this.rock()
    return force === 'push' && rock !== null && this.isNear(rock, from) ? this.target(rock, 0) : null
  }

  private isNear(rock: Rock, from: Cell): boolean {
    return apart(from, rock.to) < HITS.near
  }

  private target(rock: Rock, off: number): Target {
    const { pilot } = this.bench
    const d = apart(pilot, rock.to) || 1
    return {
      get at() {
        return rock.to
      },
      off,
      stand: offBy(rock.to, ((pilot.col - rock.to.col) / d) * HITS.stand, ((pilot.row - rock.to.row) / d) * HITS.stand),
      atOnce: true,
      seen: () => rock.seen,
      goes: (blow) => this.lands(rock, blow, rock.ripe(BLINK.ahead)),
      near: (from) => this.isNear(rock, from),
      hit: (blow) => {
        if (this.rock() !== rock) {
          return
        }
        const ripe = rock.ripe()
        this.struck(rock, this.lands(rock, blow, ripe), ripe, blow)
      },
      over: () => this.rock() !== rock,
    }
  }

  /* Flung off, it comes down clear of houses. */
  private lands(rock: Rock, { dir, strength }: Blow, ripe: boolean): Cell {
    const to = rock.bent(dir, ripe, Math.min(1, strength / PIECES[GLOVE].strength))
    let far = 0
    while (ripe && far < FLUNG.clear && this.roofed(this.keep(to, dir, far))) {
      far += 6
    }
    return this.keep(to, dir, far)
  }

  private roofed(at: Cell): boolean {
    return (this.bench.here.ground?.hamlets ?? []).some((h) => h.huts.some((k) => apart(k, at) < k.r + HITS.clear))
  }

  /* So much farther, on the made ground, a little within its edge. */
  private keep(to: Cell, dir: Dir, far: number): Cell {
    const g = this.bench.here.ground
    const { col, row } = offBy(to, dir.x * far, dir.y * far)
    return g === null ? to : { col: Math.max(20, Math.min(g.w - 20, col)), row: Math.max(30, Math.min(g.h - 16, row)) }
  }
}
