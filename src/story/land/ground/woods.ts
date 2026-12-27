import { cellAt, stampCrown, type Field } from '../../../render/closer/land/field'
import { M } from '../../../render/closer/mats.constants'
import { hash32 } from '../../../sim/rng'
import { BIOME } from '../../../surface/biomes'
import { wrap } from '../../base/math'
import { GIRTH } from '../edge/edge.constants'
import type { Cell } from '../here'
import type { Tree } from './ground'
import { FORE, FRAME, MIDDLE, TREES } from './ground.constants'
import type { WideLand } from './wideLand'
import type { Taken } from '../../village/lay/layVillages'
import type { CleftPlan } from '../../yonder/ground/cleftPlan'

/* Owners of trees start here, above those of stones. */
const FIRST_TREE = 4096

/* From tree to tree, so that they come out even once round the world. */
const STEP = { x: GIRTH.col / TREES.round, y: GIRTH.row / FORE / TREES.round } as const

const LEAVES = [M.leafA, M.leafB, M.leafB, M.leafC]
const POINTED = new Set<number>([M.conifer, M.coniferDark])
const LOW = new Set<number>([M.reed, M.hedge])

function kindAt(land: WideLand, home: number, x: number, y: number, h: number): number {
  if (home === BIOME.hotDesert || home === BIOME.beach) {
    return land.river(x, y) < 30 || home === BIOME.beach ? M.palm : (h & 3) === 0 ? M.hedge : M.reed
  }
  const cold = land.cold(x, y) + land.height(x, y) * 0.014 + (home === BIOME.taiga ? 0.75 : 0.1)
  if (cold > 0.42 + ((h & 255) / 255) * 0.4) {
    return (h & 256) !== 0 ? M.conifer : M.coniferDark
  }
  return LEAVES[(h >>> 9) & 3]
}

/* How a crown is at a share of its full growth: a bush is wide for its height. */
const wideAt = (grown: number): number => 0.3 + 0.7 * grown

function plant(f: Field, x: number, y: number, kind: number, grow: number, owner: number, grown: number): Tree {
  const pointed = POINTED.has(kind)
  const low = LOW.has(kind)
  const high = (pointed ? 19 : low ? 4 : 15) * grow * grown
  stampCrown(f, { x, y }, (pointed ? 4.2 : low ? 2.2 : 5.6) * grow * wideAt(grown), high, kind, owner, pointed)
  return { col: x + f.frame.ox, row: y * FORE + f.frame.oy, high, kind }
}

/* Trees where the land is wooded, as the game's woods stand, large enough to walk among. A land without life has no wood to read, so it stays empty. `ship` keeps the ground under her clear; `grown` below 1 is the same wood when it was young. None grows where the cleft or the way to it is. Gives where they stand. */
export function layWoods(f: Field, land: WideLand, taken: Taken, ship: Cell = MIDDLE, grown = 1, cleft: CleftPlan | null = null): Tree[] {
  const trees: Tree[] = []
  const { ox, oy } = f.frame
  const [sx, sy] = [ship.col - ox, (ship.row - oy) / FORE]
  const [left, back] = [Math.floor(-ox / STEP.x), Math.floor(-oy / FORE / STEP.y)]
  for (let j = back; j * STEP.y < (FRAME.h - oy) / FORE; j++) {
    for (let i = left; i * STEP.x < FRAME.w - ox; i++) {
      /* Each stands by its place in the world, the same from whichever ground it is seen. */
      const h = hash32(land.seed, wrap(j, TREES.round) * TREES.round + wrap(i, TREES.round))
      const x = (i + (h & 255) / 255) * STEP.x
      const y = (j + ((h >>> 8) & 255) / 255) * STEP.y
      const thick = land.wood(x, y) + (land.noise.fbm(land.grain.x(x, y) / 54 + 40, land.grain.y(x, y) / 54) - 0.5) * 1.1
      const c = cellAt(f, x, y)
      if (c < 0 || thick < TREES.from + ((h >>> 16) & 255) / 400 || !land.dry(x, y) || Math.hypot(x - sx, y - sy) < TREES.free || f.owner[c] !== 0 || taken(x + ox, y * FORE + oy, 0) || cleft?.free({ col: x + ox, row: y * FORE + oy }, TREES.off) === false) {
        continue
      }
      trees.push(plant(f, x, y, kindAt(land, land.homeAt(x, y), x, y, h >>> 3), 0.72 + ((h >>> 21) & 255) / 510, FIRST_TREE + ((h >>> 4) & 0x3fff), grown))
    }
  }
  return trees
}
