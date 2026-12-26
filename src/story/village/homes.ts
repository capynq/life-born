import { pastRound } from '../land/footing'
import { FORE, WET } from '../land/ground/ground.constants'
import type { Cell, Here } from '../land/here'
import { clearOf } from './lay/plot'
import { apart, footway, offBy, ringSearch } from './lay/lie'
import type { Hamlet, Hut, Keepsakes, Plot } from './village'
import { ASIDE, BEYOND, FORGE, HEARTH, STONE } from './village.constants'

type Homes = readonly Hamlet[]

/* So near to a wall one does not walk, and so far out a corner may stand beyond the `r` of its house. */
const WALL = 2
const CORNER = 8

/* Whether a place lies in a house, or within `more` of its walls. */
export function inHut({ col, row, hw, hd, ux, uy }: Hut, at: Cell, more = 0): boolean {
  const x = at.col - col
  const y = (at.row - row) / FORE
  return hd === 0 ? Math.hypot(x, y) < hw + more : Math.abs(x * ux + y * uy) < hw + more && Math.abs(y * ux - x * uy) < hd + more
}

export const overWell = (k: Keepsakes | undefined, at: Cell, more: number): boolean => k !== undefined && k.well !== null && apart(at, k.well) < k.well.r + more

/* Whether a place lies in the workshop, or within `more` of its walls. */
export const overForge = (k: Keepsakes | undefined, at: Cell, more: number): boolean => k !== undefined && k.forge !== null && Math.abs(at.col - k.forge.col) < FORGE.hw + more && Math.abs(at.row - k.forge.row) / FORE < FORGE.hd + more

/* One walks neither through a house nor through its fire. Asked for whole grounds, so the houses are looked at only from close by. */
export const inHomes = (homes: Homes, at: Cell): boolean => homes.some((h) => {
  const far = apart(at, h.hearth)
  return far < HEARTH.r + 1 || (h.stone !== null && apart(at, h.stone) < STONE.half) || overWell(h.keepsakes, at, 1) || overForge(h.keepsakes, at, WALL) || (far < h.reach + WALL + CORNER && h.huts.some((k) => inHut(k, at, WALL)))
})

export const overHut = (k: Hut, at: Cell): boolean => inHut(k, at, ASIDE.hut)
export const overPlot = (p: Plot, at: Cell): boolean => !clearOf(p, at, ASIDE.field)

/* What lies there cannot be got at, or hardly: it is in a house, by its wall or in the fire. */
export const overHouse = (homes: Homes, at: Cell): boolean => homes.some((h) => apart(at, h.hearth) < HEARTH.r + ASIDE.thing || (h.stone !== null && apart(at, h.stone) < STONE.half + ASIDE.thing) || overWell(h.keepsakes, at, ASIDE.thing) || overForge(h.keepsakes, at, ASIDE.thing) || h.huts.some((k) => inHut(k, at, ASIDE.thing)))

/* Where she may not come down: by a house, by the fire, on what they have sown. Where land is scarce she makes do with a `share` of that room. */
export function overHomes(homes: Homes, at: Cell, share = 1): boolean {
  const hut = ASIDE.hut * share
  const sown = (p: Plot): boolean => !clearOf(p, at, ASIDE.field * share)
  return homes.some(({ hearth, huts, plots, keepsakes: k }) => apart(at, hearth) < ASIDE.hearth * share || huts.some((h) => inHut(h, at, hut)) || plots.some(sown) || overWell(k, at, hut) || overForge(k, at, hut) || (k?.garden != null && sown(k.garden)))
}

/* Where to walk now on the way to a place so as to pass the houses between. */
export function pastHomes(homes: Homes, at: Cell, to: Cell): Cell {
  let best = to
  let least = Infinity
  for (const { huts, hearth, stone, keepsakes } of homes) {
    for (const k of [...huts, { ...hearth, r: HEARTH.r + 2 }, ...(stone === null ? [] : [{ ...stone, r: STONE.r }]), ...(keepsakes?.well == null ? [] : [{ ...keepsakes.well, r: keepsakes.well.r + 2 }]), ...(keepsakes?.forge == null ? [] : [{ ...keepsakes.forge, r: FORGE.r }])]) {
      const far = apart(at, k)
      const way = far < least ? pastRound(at, to, k, k.r) : to
      if (way !== to) {
        best = way
        least = far
      }
    }
  }
  return best
}

/* How much stands between one there and the fire: a house on the way counts for many trees, one close before his window for much, and a tree near his eyes for more than a far one. */
function hiddenFrom(at: Cell, { hearth, huts }: Hamlet, trees: readonly Cell[]): number {
  const x = hearth.col - at.col
  const y = (hearth.row - at.row) / FORE
  const far = Math.hypot(x, y) || 1
  const off = (k: Cell): { on: number; by: number } => {
    const hx = k.col - at.col
    const hy = (k.row - at.row) / FORE
    return { on: (hx * x + hy * y) / far, by: Math.abs(hx * y - hy * x) / far }
  }
  const walls = huts.reduce((sum, k) => {
    const { on, by } = off(k)
    const before = on > 0 && by < on * ASIDE.view + k.r ? Math.max(0, 1 - on / ASIDE.crowds) * ASIDE.crowd : 0
    return sum + before + (on > 0 && on < far && by < k.r + ASIDE.sight ? 1 : 0)
  }, 0)
  const leaves = trees.reduce((sum, k) => {
    const { on, by } = off(k)
    return on > 0 && on < far && by < ASIDE.crown + on * ASIDE.cone ? sum + ASIDE.leaf * (2 - on / far) : sum
  }, 0)
  return walls + leaves
}

/* Where she sets down by a village: beyond its houses, best before it and a little to one side, with its fire in sight if that can be; on an islet too small for both, on the nearest land beyond. */
export function asideOf(here: Here, hamlet: Hamlet, trees: readonly Cell[], stands: (at: Cell) => boolean): Cell | null {
  const { hearth, reach, seed } = hamlet
  const near = Math.min(ASIDE.most, reach + ASIDE.more)
  const first = Math.PI / 2 + ((seed & 1) === 0 ? ASIDE.lean : -ASIDE.lean)
  const dry = (at: Cell): boolean => footway((col, row) => here.wet(col, row), at, hearth, WET.knee)
  const close = trees.filter((k) => apart(k, hearth) < near + ASIDE.over)
  let best: Cell | null = null
  let least = Infinity
  for (let far = near; far < near + ASIDE.over; far += ASIDE.step) {
    for (let k = 0; k < ASIDE.ways; k++) {
      const a = first + (k / ASIDE.ways) * Math.PI * 2
      const at = offBy(hearth, Math.cos(a) * far, Math.sin(a) * far)
      const off = (1 - Math.cos(a - first)) * ASIDE.turned + (far - near) * ASIDE.farther
      const sight = off < least ? off + hiddenFrom(at, hamlet, close) : Infinity
      const worth = sight < least && stands(at) ? sight + (dry(at) ? 0 : ASIDE.swims) : Infinity
      if (worth < least) {
        best = at
        least = worth
      }
    }
  }
  return best ?? ringSearch(hearth, BEYOND.step, BEYOND.most, stands)
}
