import { hash, TAU } from '../../base/math'
import type { Ground } from '../../land/ground/ground'
import type { Cell } from '../../land/here'
import { apart, isEven, offBy } from '../../village/lay/lie'
import type { Kind, PlanName } from '../body/kind'
import { COATS, GRAZERS } from '../body/kinds.constants'
import { kindOf } from '../body/kinds'
import { isPasture, type Land } from './footing'
import { HABITS, HOME, KINDS } from './herd.constants'
import { Herd } from './herd'

/* The beasts of a world, one to three kinds, each of another build and another colour. */
export function kindsOf(world: number): Kind[] {
  const n = hash(world, 231) < KINDS.two ? 1 : hash(world, 231) < KINDS.three ? 2 : 3
  const plans = [...GRAZERS].map((plan, k): [PlanName, number] => [plan, hash(world + k, 232)]).sort((a, b) => a[1] - b[1])
  const first = Math.floor(hash(world, 233) * COATS.length)
  return plans.slice(0, n).map(([plan], k) => kindOf(Math.floor(hash(world + k, 234) * 1e9), plan, ((first + k * 3) % COATS.length) / COATS.length + 1e-6))
}

const SIDES = 10

const whole = ([a, b]: readonly [number, number], at: number): number => a + Math.floor(at * (b - a + 1))

/* How much of the ground round about lies under leaves. */
function leafyAbout({ here }: Land, at: Cell): number {
  let under = 0
  HOME.open.forEach((r, ring) => {
    for (let k = 0; k < SIDES; k++) {
      const a = ((k + ring / 3) / SIDES) * TAU
      const p = offBy(at, Math.cos(a) * r, Math.sin(a) * r)
      under += here.crown(p.col, p.row) - here.height(p.col, p.row) > 1 ? 1 : 0
    }
  })
  return under / SIDES / HOME.open.length
}

/* Open ground for a herd, of all there is about a place from `near` to `far` that which the seed likes best; the wider and evener, the better. It stops after each round of places. */
function* pasture(land: Land, g: Ground, about: Cell, [near, far]: readonly [number, number], seed: number, taken: readonly Cell[], free: (at: Cell) => boolean): Generator<undefined, Cell | null> {
  const lie = { w: g.w, h: g.rows, top: g.floor, wet: g.wet }
  let best: Cell | null = null
  let most = 0
  for (let d = near; d <= far; d += HOME.step) {
    for (let k = 0; k < HOME.ways; k++) {
      const a = (k / HOME.ways) * TAU + d
      const at = offBy(about, Math.cos(a) * d, Math.sin(a) * d)
      if (!isPasture(land, at) || !free(at) || g.hamlets.some((h) => apart(h.hearth, at) < HOME.hearth) || taken.some((q) => apart(q, at) < HOME.apart)) {
        continue
      }
      const room = HOME.round.findIndex((r, i) => isEven(lie, at, r, HOME.even[i]))
      if (room < 0 || g.trees.filter((q) => apart(q, at) < HOME.tree).length > HOME.trees) {
        continue
      }
      const leafy = leafyAbout(land, at)
      const worth = 3 - room + HOME.clear * (1 - leafy) + (leafy < HOME.leafy ? HOME.clear : 0) + hash(seed + Math.round(d) * 64 + k, 235)
      if (worth > most) {
        most = worth
        best = at
      }
    }
    yield
  }
  return best
}

/* She only flies on to a ground: herds live there where it is `free`, apart from those that are there. */
interface Onward {
  readonly free: (at: Cell) => boolean
  readonly others: readonly Herd[]
}

/* The herds of a piece of ground, one within sight of where he comes down, and on some a second farther off; looked for a little at a time. */
export function* seekHerds(land: Land, about: Cell, world: number, spot: number, onward?: Onward): Generator<undefined, Herd[]> {
  const g = land.here.ground
  if (g === null || g.bears !== true || g.airless || g.molten) {
    return []
  }
  const kinds = kindsOf(world)
  const out: Herd[] = []
  const add = function* (range: readonly [number, number], which: number): Generator<undefined, void> {
    const seed = spot * 7 + which
    const home = yield* pasture(land, g, about, range, seed, [...(onward?.others ?? []), ...out].map((k) => k.home), onward?.free ?? (() => true))
    if (home !== null) {
      const kind = kinds[(Math.floor(hash(spot, 236) * kinds.length) + which) % kinds.length]
      const { many, young } = HABITS[kind.plan]
      out.push(new Herd(kind, home, seed, whole(many, hash(seed, 237)), whole(young, hash(seed, 238)), land, { spot, which }))
    }
  }
  const near = onward === undefined ? HOME.near : 0
  yield* add([near, onward === undefined ? HOME.far : HOME.farther], 0)
  if (kinds.length > 1 || hash(spot, 239) < HOME.second) {
    yield* add([near, HOME.farther], 1)
  }
  return out
}

/* All of them at once. */
export function herdsOn(land: Land, about: Cell, world: number, spot: number): Herd[] {
  const seek = seekHerds(land, about, world, spot)
  for (;;) {
    const { done, value } = seek.next()
    if (done === true) {
      return value
    }
  }
}
