import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Hamlet, Hut, Rooted } from '../village'
import { apart, cellOf, type Lie } from './lie'

const WAYS = 12

/* What is remembered of a village while its ground is made anew or he is away: all that it has built stays there. */
export const rootedOf = ({ id, hearth, keepsakes, stands, plots }: Hamlet): Rooted => ({ id, hearth, stands, plots, ...(keepsakes === undefined ? {} : { keepsakes }) })

/* Whether no water has come to something so large that stands there. */
export function isDry(lie: Lie, at: Cell, r: number): boolean {
  const wet = (c: number): boolean => c < 0 || lie.wet[c] > 0
  for (let k = 0; k < WAYS; k++) {
    const a = (k / WAYS) * Math.PI * 2
    for (const d of [r / 2, r]) {
      if (wet(cellOf(lie, at.col + Math.cos(a) * d, at.row + Math.sin(a) * d * FORE))) {
        return false
      }
    }
  }
  return !wet(cellOf(lie, at.col, at.row))
}

/* Whether no water at all lies under something round; `isDry` only feels about for it, and a stream slips through. */
export function isUnwet(lie: Lie, at: Cell, r: number): boolean {
  for (let j = -Math.ceil(r * FORE); j <= r * FORE; j++) {
    for (let i = -Math.ceil(r); i <= r; i++) {
      const c = cellOf(lie, at.col + i, at.row + j)
      if (Math.hypot(i, j / FORE) <= r && (c < 0 || lie.wet[c] > 0)) {
        return false
      }
    }
  }
  return true
}

/* How large each of the houses that stood before may be now, oldest first, so that no two lie in each other: each can be built in one of its `forms`, the newest first. It takes the newest that there is room for; where not even the smallest has room beside an older house it is gone (null). */
export function roomFor(forms: readonly (readonly Hut[])[]): (Hut | null)[] {
  const out = forms.map((all) => all.reduce<Hut | null>((least, h) => (least === null || h.r < least.r ? h : least), null))
  const clear = (h: Hut, but: number): boolean => out.every((k, n) => k === null || n === but || apart(k, h) >= k.r + h.r)
  out.forEach((h, k) => {
    if (h !== null && out.slice(0, k).some((q) => q !== null && apart(q, h) < q.r + h.r)) {
      out[k] = null
    }
  })
  forms.forEach((all, k) => {
    if (out[k] !== null) {
      out[k] = all.find((h) => clear(h, k)) ?? out[k]
    }
  })
  return out
}
