import { fashionOf, pick, shapeOf } from '../../../render/closer/build/style'
import { SHAPE } from '../../../render/closer/build/shapes.constants'
import type { Draws } from '../../../render/closer/draws'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Hut, Rooted, Village } from '../village'
import { BODIES, HOUSES, KEEPSAKES, STAND } from '../village.constants'
import { farFromBank } from './banks'
import { onKeepsakes } from './keepsakes'
import { apart, cellOf, isEven, offBy, type Lie } from './lie'
import { isUnwet, roomFor } from './stands'

type Body = (typeof BODIES)[keyof typeof BODIES]

/* What is by chance about one house: which way it looks, both ways, and how large it is. */
type Turned = [number, number, number]

const BODY_OF: Partial<Record<number, Body>> = {
  [SHAPE.tent]: BODIES.tent, [SHAPE.roundHut]: BODIES.round, [SHAPE.cottage]: BODIES.cottage, [SHAPE.longhouse]: BODIES.longhouse, [SHAPE.turf]: BODIES.longhouse, [SHAPE.stave]: BODIES.cottage,
  [SHAPE.cube]: BODIES.cube, [SHAPE.stilt]: BODIES.stilt, [SHAPE.raft]: BODIES.stilt, [SHAPE.dome]: BODIES.round,
}

export const housesOf = (size: number): number => Math.round(Math.min(HOUSES.most, Math.max(HOUSES.least, HOUSES.least + HOUSES.more * Math.log2(Math.max(size, 1e-6) / HOUSES.unit))))

/* Nothing stands right before the fire, where it would hide those who sit there. */
const hidesHearth = (at: Cell, hearth: Cell): boolean => Math.abs(at.col - hearth.col) < STAND.from && at.row > hearth.row && at.row - hearth.row < STAND.before

/* A house of its people's make, its door turned to the fire and a little to the south. */
function houseAt(lie: Lie, at: Cell, hearth: Cell, body: Body, [turnX, turnY, size]: Turned): Omit<Hut, 'walls' | 'roof' | 'seed'> {
  const all = apart(at, hearth) || 1
  const x = (hearth.col - at.col) / all + (turnX - 0.5) * STAND.turn
  const y = (hearth.row - at.row) / FORE / all + STAND.south + (turnY - 0.5) * STAND.turn
  const long = Math.hypot(x, y) || 1
  const way = { x: x / long, y: y / long }
  const grown = STAND.least + size * STAND.grown
  const hw = body.hw * grown
  const hd = body.hd * grown
  const deep = hd === 0 ? hw : hd
  return {
    col: at.col, row: at.row, hw, hd, ux: way.y, uy: -way.x, r: hd === 0 ? hw + 3 : (hw + hd) / 2 + 5, posts: body.posts, wall: body.wall, rise: body.rise, floor: lie.top[cellOf(lie, at.col, at.row)],
    way, door: offBy(at, way.x * deep, way.y * deep), out: offBy(at, way.x * (deep + STAND.step), way.y * (deep + STAND.step)),
  }
}

/* The houses that stand, and the place each was ever given. */
interface Built {
  huts: Hut[]
  stands: (Cell | null)[]
}

/* Houses about a fire as people put them: near each other, never in a ring or a row, and none before the fire. The first ones stand the nearest; one more leaves the others where they are. What stood here before stands where it was, whatever has come since, and as large as there is room for; but what lies in water by now or finds no room at all is gone, and they build another for it. */
export function layHouses(lie: Lie, { hearth, keepsakes, stands: kept = [] }: Omit<Rooted, 'id'>, village: Village, family: number, draws: Draws): Built {
  const eras = Array.from({ length: Math.min(village.era, HOUSES.era) + 1 }, (_, k) => fashionOf(family, Math.min(village.era, HOUSES.era) - k))
  const huts: Hut[] = []
  const stands: (Cell | null)[] = []
  /* Every place that is given away, also where the water has come. */
  const given: (Cell & { r: number })[] = []
  let gone = 0
  /* One that came before has a place: the chances are drawn by that. */
  let placed = false
  const wanted = housesOf(village.size)
  /* One house more: a place for it, and how it would be built there in the ways of this age and of those before. */
  const draw = (k: number): { at: Cell | null; forms: Hut[] } => {
    const seed = Math.floor(draws.next() * 0x7fffffff)
    const bodies = eras.map((fashion) => BODY_OF[shapeOf(fashion, seed, 0)] ?? BODIES.townhouse)
    const wide = bodies[0].hd === 0 ? bodies[0].hw + 3 : (bodies[0].hw + bodies[0].hd) / 2 + 5
    let best: Cell | null = null
    let least = Infinity
    for (let q = 0; q < STAND.tries; q++) {
      const a = draws.next() * Math.PI * 2
      const d = STAND.from + draws.next() ** 0.8 * (STAND.spread * Math.sqrt(k + STAND.first) + STAND.from * 0.6)
      const at = offBy(hearth, Math.cos(a) * d, Math.sin(a) * d)
      const gap = given.reduce((m, h) => Math.min(m, apart(h, at) - h.r - wide), Infinity)
      const off = d * 0.5 + (placed ? Math.abs(gap - STAND.apart * (1 + draws.next() * 2)) : 0) + draws.next() * STAND.loose + farFromBank(lie, at)
      if (gap >= STAND.apart && off < least && !onKeepsakes(keepsakes, at, wide + KEEPSAKES.hut) && !hidesHearth(at, hearth) && isEven(lie, at, wide + STAND.shore, STAND.even) && isUnwet(lie, at, wide)) {
        best = at
        least = off
      }
    }
    const at = k < kept.length ? kept[k] : best
    placed ||= at !== null
    if (at === null) {
      return { at, forms: [] }
    }
    const turned: Turned = [draws.next(), draws.next(), draws.next()]
    return { at, forms: bodies.map((body, e) => ({ ...houseAt(lie, at, hearth, body, turned), walls: pick(eras[e].walls, seed), roof: pick(eras[e].roofs, seed >>> 5), seed })) }
  }
  const old = kept.map((_, k) => draw(k))
  const roomed = roomFor(old.map((k) => k.forms))
  for (let k = 0; k < wanted + gone; k++) {
    const { at, forms } = old[k] ?? draw(k)
    stands.push(at)
    if (at === null) {
      continue
    }
    const hut = k < kept.length ? roomed[k] : forms[0]
    if (hut === null) {
      gone++
      continue
    }
    given.push(hut)
    if (k >= kept.length || isUnwet(lie, at, hut.r - STAND.lap)) {
      huts.push(hut)
    } else {
      gone++
    }
  }
  return { huts, stands }
}
