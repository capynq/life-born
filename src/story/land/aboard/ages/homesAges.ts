import type { Field } from '../../../../render/closer/land/field'
import type { Picture } from '../../../../render/closer/light/picture'
import { hash } from '../../../base/math'
import { FORE } from '../../ground/ground.constants'
import { fallComes, groundComes, hutComes, wallComes } from '../../../village/lay/coming'
import { raiseVillages, type Laid } from '../../../village/lay/layVillages'
import { apart } from '../../../village/lay/lie'
import { hutsBy } from '../../../village/lay/raise'
import type { Hamlet, Hut } from '../../../village/village'
import { COMES, FELLED } from '../../../village/village.constants'
import type { Cell } from '../../here'
import { ORDERS, WORD } from './ages.constants'

/* A made land and how it is seen. */
interface Shown {
  f: Field
  p: Picture
}

interface Two {
  was: Shown
  now: Shown
  words: Uint32Array
  place: Uint32Array
}

/* The village as it stands, and the wood that is left about it. */
export function raiseHomes(f: Field, villages: Laid, woods: () => void): void {
  raiseVillages(f, villages)
  woods()
}

/* When each cell that the villages change becomes what it is with them: written over the order of the wood, which is full grown. */
export function homesOrder(hamlets: readonly Hamlet[], { was, now, words, place }: Two): void {
  const n = place.length
  const houses = hutsBy(hamlets)
  for (let o = 0; o < n; o++) {
    let comes = 0
    if (words[o] !== words[n + o]) {
      const c = now.p.cell[o]
      const at: Cell = { col: c % now.f.w, row: Math.floor(c / now.f.w) }
      const h = nearest(hamlets, at)
      const house = houses.get(now.f.owner[c])
      const tree = was.f.owner[was.p.cell[o]]
      if (house !== undefined) {
        comes = wallComes(hutComes(house.h, house.hut), house.hut, (house.hut.row + house.hut.r * FORE - Math.floor(o / now.f.w)) - now.f.ground[c])
      } else if (apart(at, h.hearth) < h.reach + FELLED.out + FELLED.margin) {
        comes = was.p.mat[o] === now.p.mat[o] ? shadeComes(h, at) : tree > 0 ? Math.max(fallComes(h, at, hash(tree, 5)), groundComes(h, at)) : groundComes(h, at)
      }
    }
    place[o] = ((place[o] & ~(ORDERS - 1)) | Math.min(ORDERS - 1, Math.floor(comes * ORDERS))) >>> 0
  }
}

/* Its shadow grows longer as the house rises. */
function shadeOf(comes: number, hut: Hut, at: Cell): number {
  const out = Math.max(0, apart(at, hut) - hut.r * 0.6) / ((hut.wall + hut.rise) * COMES.shade + hut.r * 0.4)
  return comes + COMES.builds * (0.3 + 0.7 * Math.min(1, out))
}

/* Only the light is another: a house stands there now, or a tree no more. */
function shadeComes(h: Hamlet, at: Cell): number {
  const hut = h.huts.filter((k) => apart(k, at) < k.r + (k.wall + k.rise) * COMES.shade).sort((a, b) => apart(a, at) - a.r - apart(b, at) + b.r).at(0)
  return hut === undefined ? fallComes(h, at, 0.5) : shadeOf(hutComes(h, hut), hut, at)
}

function nearest(hamlets: readonly Hamlet[], at: Cell): Hamlet {
  return hamlets.reduce((best, h) => (apart(h.hearth, at) < apart(best.hearth, at) ? h : best))
}

/* The word of a doorway: as dark at every hour. */
export const darkWord = (mat: number): number => (0b010010010010010010 | (8 << WORD.soft) | ((mat << 1) << WORD.stuff)) >>> 0
