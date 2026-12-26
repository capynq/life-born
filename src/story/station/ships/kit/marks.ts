import { clamp, hash, type RGB } from '../../../base/math'
import { between } from '../../../base/tint'
import { shadeOf } from '../../look/shapes'
import type { Cell } from './body'
import type { SignAt } from './draft'
import type { Dress } from './dress'
import { FROST, GLASS, GOLD } from './dress.constants'
import { dim } from '../parts/vessels'

/* Before this a people is young at building ships, and past that it is old. */
const AGE = { young: 0.34, old: 0.7 } as const
const MARK = { band: 0, spine: 1, chevron: 2, tail: 3, twinBand: 4 } as const

/* Where the marks of a people go on a body, and what else is told of its skin. */
export interface Marked {
  x0: number
  x1: number
  /* Its inks, if not those of her skin. */
  tone?: readonly RGB[]
  /* Its first cells are in their colour. */
  nose?: number
  sign?: SignAt
  plain?: boolean
  salt?: number
}

/* Their sign on her side. */
function signed({ sign, dyes }: Dress, { x, y, px }: SignAt, at: Cell): RGB | null {
  const c = sign[Math.floor((at.y - y) / px)]?.[Math.floor((at.x - x) / px)] ?? '.'
  return c === '.' ? null : c === 'o' || c === '+' ? dyes.pale : dyes.mid
}

/* So much of her skin about a sign is left bare. */
const BARE = 7
const near = ({ sign }: Dress, { x, y, px }: SignAt, at: Cell): boolean => at.x > x - BARE && at.x < x + (sign[0]?.length ?? 0) * px + BARE && at.y > y - BARE && at.y < y + sign.length * px + BARE

/* The mark of a people, on every ship of theirs: hoops, a line along her back, arrows at her bow, her tail, or a belt. */
function marked({ mark, dyes }: Dress, t: number, u: number, v: number): RGB | null {
  if (mark === MARK.band) {
    return t > 0.3 && t < 0.365 ? dyes.mid : t > 0.372 && t < 0.38 ? dyes.pale : null
  }
  if (mark === MARK.spine) {
    return v > -0.52 && v < -0.36 ? dyes.mid : v > -0.3 && v < -0.27 ? dyes.deep : null
  }
  if (mark === MARK.chevron) {
    const s = u - Math.abs(v) * 62 - 70
    return s > 0 && s < 108 && s % 36 < 20 ? dyes.mid : null
  }
  if (mark === MARK.tail) {
    return t > 0.86 ? dyes.mid : t > 0.835 && t < 0.848 ? dyes.mid : null
  }
  return (v > 0.42 && v < 0.55) || (v > 0.61 && v < 0.66) ? dyes.mid : null
}

/* What their world and their age have done to her skin: rime on her back, a water line, plates of gold against a hard sun; patches of the young, the even work of the old. */
function worn({ nature, era, second }: Dress, tone: readonly RGB[], base: RGB, at: Cell): RGB {
  const luck = hash(at.seat, 77)
  let c = base
  if (era < AGE.young && luck < 0.13) {
    c = second[2]
  } else if (era > AGE.old) {
    c = between(base, tone[2], 0.65)
  }
  if (nature === 'ice') {
    const edge = -0.66 + Math.sin(at.x * 0.043) * 0.1 + Math.sin(at.x * 0.19) * 0.04 + (at.x % 11 < 3 ? 0.05 : 0)
    return at.v < edge ? between(c, FROST[at.v < edge - 0.1 ? 3 : 2], 0.75) : c
  }
  if (nature === 'sea') {
    return at.v > 0.6 && at.v < 0.63 ? between(c, GLASS[3], 0.8) : at.v > 0.63 ? between(c, GLASS[2], 0.55) : c
  }
  return nature === 'desert' && luck > 0.87 ? GOLD[luck > 0.94 ? 2 : 1] : c
}

/* The colour of each cell of a body's skin. */
export function skinInk(dress: Dress, { x0, x1, tone = dress.skin, nose = 0, sign, plain = false, salt = 5 }: Marked): (at: Cell) => RGB {
  const long = x1 - x0
  return (at) => {
    const s = sign === undefined ? null : signed(dress, sign, at)
    if (s !== null) {
      return s
    }
    const u = at.x - x0
    const c = u < nose ? dress.dyes.mid : plain || (sign !== undefined && near(dress, sign, at)) ? null : marked(dress, clamp(u / long), u, at.v)
    if (c !== null) {
      return c
    }
    const base = worn(dress, tone, shadeOf(tone, dress.tiling === 'plank' ? Math.floor((at.bay + at.row * 2) / 3) * 16 + at.row : at.seat, salt), at)
    return dress.tiling === 'tile' && ((at.along >> 3) + ((at.y + 400) >> 3)) % 2 === 0 ? dim(base, 0.93) : base
  }
}
