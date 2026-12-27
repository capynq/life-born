import { smooth } from '../../base/math'
import type { Cell } from '../../land/here'
import { apart, offBy, ringSearch } from '../../village/lay/lie'
import { wayTo, type Beast } from './beast'
import { isOpen, stands, wayRound, type Land } from './footing'
import { wayOff } from './fright'
import { FOOTING, HERD, TURNS_S } from './herd.constants'

/* Each lets go of where it was going, and soon finds another thing to do. */
export const letGo = (beasts: readonly Beast[]): void => beasts.forEach((k) => {
  k.lasts = Math.min(k.lasts, k.draws.next() * TURNS_S)
  k.sets(null)
})

/* Away from it, with the others and not into them. */
export function escape(who: Beast, from: Cell, mid: Cell, beasts: readonly Beast[]): number {
  const all = wayOff(from, mid)
  const own = wayOff(from, who)
  const near = apart(from, who)
  /* What stands in its midst drives it the way it goes already, not to and fro. */
  const mine = (near < 30 ? 1.4 : 0.45) * smooth(1, 9, near)
  const theirs = smooth(4, 22, apart(from, mid))
  const on = 1.6 - Math.min(mine, 0.8) - theirs * 0.8
  let x = Math.cos(all) * theirs + Math.cos(own) * mine + Math.cos(who.yaw) * on
  let y = Math.sin(all) * theirs + Math.sin(own) * mine + Math.sin(who.yaw) * on
  const lost = apart(mid, who)
  if (lost > 34) {
    const back = wayTo(who, mid)
    x += Math.cos(back) * Math.min(1, (lost - 34) / 50)
    y += Math.sin(back) * Math.min(1, (lost - 34) / 50)
  }
  for (const k of beasts) {
    const d = apart(k, who)
    if (k !== who && d < 13) {
      const off = d < 0.5 ? who.id : wayOff(k, who)
      x += Math.cos(off) * (1 - d / 13) * 1.5
      y += Math.sin(off) * (1 - d / 13) * 1.5
    }
  }
  return Math.atan2(y, x)
}

/* A little aside where another stands in its way. */
export function asideOf(who: Beast, way: number, beasts: readonly Beast[]): number {
  for (const k of beasts) {
    const d = apart(k, who)
    if (k !== who && k !== who.mother && d < 9) {
      const at = wayTo(who, k)
      const by = Math.atan2(Math.sin(way - at), Math.cos(way - at))
      if (Math.abs(by) < 1.1) {
        return at + (by < 0 ? -1.2 : 1.2)
      }
    }
  }
  return way
}

/* Where the water begins on the way to its own place there. */
export function shoreTo(who: Beast, { here }: Land, to: Cell): Cell {
  const n = Math.ceil(apart(who, to))
  for (let k = 0; k < n; k++) {
    const at = { col: who.col + ((to.col - who.col) * k) / n, row: who.row + ((to.row - who.row) * k) / n }
    if (here.wet(at.col, at.row) > 0) {
      return at
    }
  }
  return to
}

/* A place for a young one by its mother. */
export const beside = (mother: Beast, land: Land): Cell => {
  const own = offBy(mother, HERD.beside, 2)
  const good = (c: Cell): boolean => stands(land, c) && isOpen(land, mother, c)
  return good(own) ? own : (ringSearch(mother, 1.5, HERD.beside, (c) => apart(c, mother) > 3 && good(c)) ?? { col: mother.col, row: mother.row })
}

/* The one in the midst of them. */
export const leadOf = (beasts: readonly Beast[], mid: Cell): Beast => beasts.reduce((a, k) => (k.mother === null && apart(k, mid) < apart(a, mid) ? k : a))

/* Where none can be, in deep water or under her as she comes down, it makes for the nearest good ground. */
export function saves(dt: number, who: Beast, land: Land, run: number): void {
  who.refuge ??= ringSearch(who, 3, FOOTING.refuge, (c) => stands(land, c))
  if (who.does !== 'flee') {
    who.begin('walk', 1)
  }
  who.heeds = null
  who.bears = who.refuge === null ? null : wayTo(who, who.refuge)
  who.go(dt, run * 0.6, () => true)
}

/* All close together about their middle, heads up, before what hunts them. Gives the pace it goes at. */
export function gathers(who: Beast, mid: Cell, land: Land, walk: number): number {
  if (apart(who, mid) < HERD.huddles) {
    who.aside()
    return 0
  }
  if (who.thinks <= 0) {
    who.bears = wayRound(land, who, wayTo(who, mid), FOOTING.ahead)
  }
  return walk * 1.5
}
