import { turnTo } from '../../base/math'
import { wayTo, type Beast } from '../../beasts/herd/beast'
import { steps, wayRound, type Land } from '../../beasts/herd/footing'
import { FOOTING } from '../../beasts/herd/herd.constants'
import { WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { apart, offBy } from '../../village/lay/lie'
import { BARS } from '../hunters.constants'
import type { Bar, Field } from './field'

const ASIDE = Math.PI * 0.56

const within = (bars: readonly Bar[], at: Cell): Bar | null => bars.find((k) => apart(k.at, at) < k.r) ?? null

/* The nearest place out of a round it may not go into. */
export function clearOf(bars: readonly Bar[], to: Cell): Cell {
  const bar = within(bars, to)
  if (bar === null) {
    return to
  }
  const a = wayTo(bar.at, to)
  return offBy(bar.at, Math.cos(a) * (bar.r + BARS.clear), Math.sin(a) * (bar.r + BARS.clear))
}

/* The way it takes where a round lies before it: along its rim, on the side it is on already. */
function past(who: Beast, wants: number, far: number, bars: readonly Bar[]): number {
  for (const { at, r } of bars) {
    const d = apart(who, at)
    const to = wayTo(who, at)
    if (d < r) {
      return to + Math.PI
    }
    const off = turnTo(to, wants)
    if (d < r + BARS.clear * 3 && d < far + r && Math.abs(off) < ASIDE) {
      return to + (off < 0 ? -ASIDE : ASIDE)
    }
  }
  return wants
}

/* It goes on dry ground and through shallows only; one that is in deeper water already may wade out. */
const shores = (land: Land, who: Beast): Land => (land.here.wet(who.col, who.row) > WET.shallow ? land : { ...land, wades: WET.shallow })

/* And never deeper into a round that is barred. */
const free = (land: Land, who: Beast, bars: readonly Bar[]) => (at: Cell): boolean =>
  steps(land, who, at) && bars.every((k) => apart(k.at, at) >= Math.min(k.r, apart(k.at, who)))

/* One step to a place at so many cells a second, so low. How far it is yet. */
export function sneaks(dt: number, who: Beast, { land: all, bars }: Field, to: Cell, pace: number, low: number): number {
  const land = shores(all, who)
  const at = clearOf(bars, to)
  const far = apart(who, at)
  who.crouch = low
  who.thinks -= dt
  if (who.thinks <= 0) {
    who.thinks = FOOTING.thinks
    who.bears = wayRound(land, who, past(who, wayTo(who, at), far, bars), Math.min(far, FOOTING.ahead))
  }
  if (who.does !== 'walk') {
    who.begin('walk', 0)
  }
  who.go(dt, pace * Math.min(1, 0.3 + far / 12), free(land, who, bars))
  return who.bears === null ? Infinity : far
}

/* It stands, so low, and does not take its eyes off something; `turns`: it turns its whole body there. */
export function stares(dt: number, who: Beast, { land, bars }: Field, what: Cell | null, low: number, turns = false): void {
  who.crouch = low
  if (who.does !== 'watch') {
    who.begin('watch', 0)
    who.aside()
  }
  who.heeds = what
  if (turns && what !== null) {
    who.bears = wayTo(who, what)
  }
  who.go(dt, 0, free(shores(land, who), who, bars))
}

/* Straight away from something. */
export function slips(dt: number, who: Beast, field: Field, from: Cell, pace: number): void {
  const a = wayTo(from, who)
  sneaks(dt, who, field, offBy(who, Math.cos(a) * 40, Math.sin(a) * 40), pace, 0.2)
}

/* A step back from something, without a turn: it keeps its eyes on it. */
export function backs(dt: number, who: Beast, field: Field, from: Cell, pace: number): void {
  stares(dt, who, field, from, 0.1, true)
  const a = wayTo(from, who)
  const to = offBy(who, Math.cos(a) * pace * dt, Math.sin(a) * pace * dt)
  if (free(shores(field.land, who), who, field.bars)(to)) {
    who.col = to.col
    who.row = to.row
    who.speed = pace
  }
}
