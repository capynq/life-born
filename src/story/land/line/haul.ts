import type { Hands } from '../../hands/hands'
import { isBall, type Thing } from '../../hands/things/load'
import { inHomes } from '../../village/homes'
import type { Boat } from '../../village/folk/boats'
import type { Person } from '../../village/folk/person'
import { isGarb } from '../../suit/suit.constants'
import { FORE, WET } from '../ground/ground.constants'
import type { Cell, Here } from '../here'
import type { Drift } from './heavy/drift'
import { HAUL, MASS } from './line.constants'
import type { Souls } from './souls'

/* Something the rope draws to him, whatever it is: how heavy, how wide, how high the hook sits on it, and where it may go. */
export interface Haul {
  /* The thing itself: the same thing is the same haul. */
  readonly what: Cell
  readonly mass: number
  readonly r: number
  readonly up: number
  /* So hard the ground or the water holds it back. */
  holds(): number
  may(col: number, row: number): boolean
  /* It has a will of its own: so fast it runs from him now, `leans` as he pushes against it. */
  strives?(dt: number, from: Cell, leans: boolean): { vx: number; vy: number } | null
  /* It is there now, on its way with such a speed. */
  goes(col: number, row: number, vx: number, vy: number, dt: number): void
  /* Whether it is still there to be held. */
  lasts(): boolean
  /* It has torn itself loose: the rope snaps back. */
  readonly broke?: boolean
  begins(): void
  /* He has it near him: true when that is all there was to do. */
  comes(): boolean
  /* The rope is off it while it goes on so fast. */
  ends(vx: number, vy: number): void
}

const inside = (here: Here, col: number, row: number): boolean => here.at(col, row) >= 0 && col > 10 && row > 26 && col < (here.ground?.w ?? 0) - 10 && row < (here.ground?.h ?? 0) - 10

/* No step so high, and none so deep that it would not come up again. */
const even = (here: Here, from: Cell, col: number, row: number): boolean => inside(here, col, row) && Math.abs(here.height(col, row) - here.height(from.col, from.row)) <= HAUL.step

export function loadHaul(hands: Hands, k: Thing): Haul {
  const { bench } = hands
  const { here } = bench
  const small = k.kind === 'glove' || k.kind === 'rod' || k.kind === 'hoops' || k.kind === 'line' || isGarb(k.kind)
  return {
    what: k,
    mass: k.kind === 'iron' ? MASS.iron : isBall(k.kind) ? MASS.ball : MASS.small,
    r: 9,
    up: 5,
    holds: () => (here.wet(k.col, k.row) > WET.land ? HAUL.floats * 2 : HAUL.holds),
    may: (col, row) => inside(here, col, row) && here.height(col, row) - here.height(k.col, k.row) <= HAUL.step * 2,
    goes(col, row) {
      k.col = col
      k.row = row
    },
    lasts: () => k.air === null && bench.yard.things.includes(k),
    begins: () => undefined,
    comes() {
      if (hands.held.item !== null && !small) {
        return false
      }
      hands.lift(k)
      return true
    },
    ends(vx, vy) {
      k.air = { z: 0.5, vz: 26, vc: vx * 0.7, vr: vy * FORE * 0.7 }
      hands.loose.judge(k, k.air)
    },
  }
}

export function boatHaul(here: Here, boat: Boat): Haul {
  return {
    what: boat,
    mass: MASS.boat,
    r: 15,
    up: 3,
    holds: () => HAUL.floats,
    may: (col, row) => inside(here, col, row) && here.wet(col, row) >= WET.shallow,
    goes(col, row, vx, vy, dt) {
      boat.col = col
      boat.row = row
      boat.drawn(vx, vy, dt)
    },
    lasts: () => here.wet(boat.col, boat.row) > WET.land,
    begins() {
      boat.towed = true
    },
    comes: () => false,
    ends() {
      boat.towed = false
    },
  }
}

export function driftHaul(here: Here, k: Drift): Haul {
  return {
    what: k,
    mass: MASS[k.is],
    r: k.r + 4,
    up: k.is === 'log' ? 4 : k.r,
    holds: () => (k.is === 'log' && here.wet(k.col, k.row) > WET.shallow ? HAUL.floats : HAUL.holds * 1.2),
    may: (col, row) => even(here, k, col, row) && !here.lost(col, row) && (k.is === 'log' || here.wet(col, row) < WET.deep) && !inHomes(here.ground?.hamlets ?? [], { col, row }),
    goes(col, row, vx, vy, dt) {
      k.col = col
      k.row = row
      k.goes(vx, vy, dt)
    },
    lasts: () => true,
    begins: () => undefined,
    comes: () => false,
    ends: () => undefined,
  }
}

/* One who treads water, and is let go of where he can stand. */
export function soulHaul(here: Here, who: Person, souls: Pick<Souls, 'tows' | 'rescued'>): Haul {
  return {
    what: who,
    mass: MASS.soul,
    r: 11,
    up: 9,
    holds: () => HAUL.floats * 1.5,
    may: (col, row) => inside(here, col, row) && here.height(col, row) - here.height(who.col, who.row) <= HAUL.step * 2,
    goes(col, row, vx, vy) {
      who.put({ col, row })
      if (Math.hypot(vx, vy) > 8) {
        who.turn(vx, vy)
      }
    },
    lasts: () => who.swims,
    begins: () => souls.tows(who),
    comes() {
      souls.rescued(who)
      return true
    },
    ends: () => undefined,
  }
}
