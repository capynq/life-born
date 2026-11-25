import type { SlotData } from './replay'
import type { Recorded, SlotOutcome } from './types'

export const HORIZONS = [2700, 3600, 5400]
const LONG_LIVED = 1080
const BIG_BY = 1800

export interface Universe {
  data: Recorded
  slots: SlotData[]
}

export interface Tally {
  nS: number
  mS: number
  minds: number
  ice: number
  big: number
  bigWith: number
  mindsInBig: number
  universes: number
}

export const emptyTally = (): Tally => ({ nS: 0, mS: 0, minds: 0, ice: 0, big: 0, bigWith: 0, mindsInBig: 0, universes: 0 })

export function addTally(into: Tally, from: Tally): void {
  for (const key of Object.keys(into) as (keyof Tally)[]) {
    into[key] += from[key]
  }
}

/* The surface-bearing continuity chains whose run reaches 3 Gyr (1,080 game-s) by horizon h (epoch s), counting a surface/ice switch as continuous. Keys are "slotIndex:chain". */
function longChains(universe: Universe, h: number): Set<string> {
  const cut = h + universe.data.offset
  const out = new Set<string>()
  universe.slots.forEach((slot, index) => {
    const runs = new Map<number, { start: number; end: number; surface: boolean }>()
    slot.spells.forEach((spell, i) => {
      const end = Math.min(spell.end < 0 ? Infinity : spell.end, cut)
      if (end <= spell.start) {
        return
      }
      const chain = slot.chainOf[i]
      const run = runs.get(chain) ?? { start: spell.start, end, surface: false }
      run.end = Math.max(run.end, end)
      run.surface ||= spell.mode === 1
      runs.set(chain, run)
    })
    for (const [chain, run] of runs) {
      if (run.surface && run.end - run.start >= LONG_LIVED) {
        out.add(`${index}:${chain}`)
      }
    }
  })
  return out
}

/* The live key of every key at the mark nearest below the horizon, and the live keys of the big galaxies (80 stars by 1,800 epoch s, from any mark's records). */
function galaxiesAt(data: Recorded, h: number): { live: (key: number) => number; big: Set<number> } {
  const mark = data.marks[String(h)]
  const liveSet = new Set(mark.records.map((r) => r.key))
  const memo = new Map<number, number>()
  const live = (key: number): number => {
    const hit = memo.get(key)
    if (hit !== undefined) {
      return hit
    }
    let at = key
    let found = -1
    for (let hop = 0; hop < 400; hop++) {
      if (liveSet.has(at)) {
        found = at
        break
      }
      const next = mark.successor[at]
      if (next === undefined || next < 0) {
        break
      }
      at = next
    }
    memo.set(key, found)
    return found
  }
  const big = new Set<number>()
  for (const m of Object.values(data.marks)) {
    for (const r of m.records) {
      if (r.bigAt >= 0 && r.bigAt <= BIG_BY) {
        const key = live(r.key)
        if (key >= 0) {
          big.add(key)
        }
      }
    }
  }
  return { live, big }
}

export interface HorizonContext {
  h: number
  cut: number
  long: Set<string>
  live: (key: number) => number
  big: Set<number>
}

export function contextOf(universe: Universe, h: number): HorizonContext {
  const galaxies = galaxiesAt(universe.data, h)
  return { h, cut: h + universe.data.offset, long: longChains(universe, h), ...galaxies }
}

export function tallyOf(outcomes: readonly SlotOutcome[], ctx: HorizonContext): Tally {
  const t = emptyTally()
  t.universes = 1
  t.nS = ctx.long.size
  t.big = ctx.big.size
  const withMinds = new Set<number>()
  const done = new Set<string>()
  outcomes.forEach((out, index) => {
    for (const arrival of out.minds) {
      if (arrival.time >= ctx.cut) {
        continue
      }
      t.minds++
      t.ice += arrival.mode === 2 ? 1 : 0
      const key = `${index}:${arrival.chain}`
      if (ctx.long.has(key) && !done.has(key)) {
        done.add(key)
        t.mS++
      }
      const galaxy = ctx.live(arrival.key)
      if (ctx.big.has(galaxy)) {
        withMinds.add(galaxy)
        t.mindsInBig++
      }
    }
  })
  t.bigWith = withMinds.size
  return t
}

export function firstMinds(outcomes: readonly SlotOutcome[], offset: number): number {
  let best = Infinity
  for (const out of outcomes) {
    for (const arrival of out.minds) {
      best = Math.min(best, (arrival.time - offset) / 60)
    }
  }
  return best
}

export const quantile = (xs: readonly number[], p: number): number => [...xs].sort((a, b) => a - b)[Math.floor(p * (xs.length - 1))]
