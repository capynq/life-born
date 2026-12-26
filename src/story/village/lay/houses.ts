import { fashionOf, pick, shapeOf } from '../../../render/closer/build/style'
import { SHAPE } from '../../../render/closer/build/shapes.constants'
import type { Draws } from '../../../render/closer/draws'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Hut, Rooted, Village } from '../village'
import { BODIES, HOUSES, KEEPSAKES, STAND } from '../village.constants'
import { onKeepsakes } from './keepsakes'
import { apart, cellOf, isEven, offBy, type Lie } from './lie'

type Body = (typeof BODIES)[keyof typeof BODIES]

const BODY_OF: Partial<Record<number, Body>> = {
  [SHAPE.tent]: BODIES.tent, [SHAPE.roundHut]: BODIES.round, [SHAPE.cottage]: BODIES.cottage, [SHAPE.longhouse]: BODIES.longhouse, [SHAPE.turf]: BODIES.longhouse, [SHAPE.stave]: BODIES.cottage,
  [SHAPE.cube]: BODIES.cube, [SHAPE.stilt]: BODIES.stilt, [SHAPE.raft]: BODIES.stilt, [SHAPE.dome]: BODIES.round,
}

export const housesOf = (size: number): number => Math.round(Math.min(HOUSES.most, Math.max(HOUSES.least, HOUSES.least + HOUSES.more * Math.log2(Math.max(size, 1e-6) / HOUSES.unit))))

/* Nothing stands right before the fire, where it would hide those who sit there. */
const hidesHearth = (at: Cell, hearth: Cell): boolean => Math.abs(at.col - hearth.col) < STAND.from && at.row > hearth.row && at.row - hearth.row < STAND.before

/* A house of its people's make, its door turned to the fire and a little to the south. */
function houseAt(lie: Lie, at: Cell, hearth: Cell, body: Body, draws: Draws): Omit<Hut, 'walls' | 'roof' | 'seed'> {
  const all = apart(at, hearth) || 1
  const x = (hearth.col - at.col) / all + (draws.next() - 0.5) * STAND.turn
  const y = (hearth.row - at.row) / FORE / all + STAND.south + (draws.next() - 0.5) * STAND.turn
  const long = Math.hypot(x, y) || 1
  const way = { x: x / long, y: y / long }
  const grown = STAND.least + draws.next() * STAND.grown
  const hw = body.hw * grown
  const hd = body.hd * grown
  const deep = hd === 0 ? hw : hd
  return {
    col: at.col, row: at.row, hw, hd, ux: way.y, uy: -way.x, r: hd === 0 ? hw + 3 : (hw + hd) / 2 + 5, posts: body.posts, wall: body.wall, rise: body.rise, floor: lie.top[cellOf(lie, at.col, at.row)],
    way, door: offBy(at, way.x * deep, way.y * deep), out: offBy(at, way.x * (deep + STAND.step), way.y * (deep + STAND.step)),
  }
}

/* Houses about a fire as people put them: near each other, never in a ring or a row, and none before the fire. The first ones stand the nearest; one more leaves the others where they are. */
export function layHouses(lie: Lie, { hearth, keepsakes }: Omit<Rooted, 'id'>, village: Village, family: number, draws: Draws): Hut[] {
  const fashion = fashionOf(family, Math.min(village.era, HOUSES.era))
  const huts: Hut[] = []
  const wanted = housesOf(village.size)
  for (let k = 0; k < wanted; k++) {
    const seed = Math.floor(draws.next() * 0x7fffffff)
    const body = BODY_OF[shapeOf(fashion, seed, 0)] ?? BODIES.townhouse
    const wide = body.hd === 0 ? body.hw + 3 : (body.hw + body.hd) / 2 + 5
    let best: Cell | null = null
    let least = Infinity
    for (let q = 0; q < STAND.tries; q++) {
      const a = draws.next() * Math.PI * 2
      const d = STAND.from + draws.next() ** 0.8 * (STAND.spread * Math.sqrt(k + STAND.first) + STAND.from * 0.6)
      const at = offBy(hearth, Math.cos(a) * d, Math.sin(a) * d)
      const gap = huts.reduce((m, h) => Math.min(m, apart(h, at) - h.r - wide), Infinity)
      const off = d * 0.5 + (gap === Infinity ? 0 : Math.abs(gap - STAND.apart * (1 + draws.next() * 2))) + draws.next() * STAND.loose
      if (gap >= STAND.apart && off < least && !onKeepsakes(keepsakes, at, wide + KEEPSAKES.hut) && !hidesHearth(at, hearth) && isEven(lie, at, wide + STAND.shore, STAND.even)) {
        best = at
        least = off
      }
    }
    if (best !== null) {
      huts.push({ ...houseAt(lie, best, hearth, body, draws), walls: pick(fashion.walls, seed), roof: pick(fashion.roofs, seed >>> 5), seed })
    }
  }
  return huts
}
