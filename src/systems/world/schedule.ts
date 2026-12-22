import type { Land } from './land'
import { WORLD } from './config'
import { advanceWorld, nextFullYear, nextTickYear, nextWarYear } from './tick'
import type { WorldState } from './types'

/* The lag scheduler (design 2.3): which worlds tick when. A world's history is a pure function of its inputs, so the schedule decides only when a tick runs, never what it computes: background passes, a watched world kept current, and a full catch-up before a digest or a save all reach the same state. Nothing here is state; the order is recomputed every pass. */
export interface Slot {
  world: WorldState
  land: Land
  /* The civ year the world may tick below (design 2.4: a world ticks only years below civYear). */
  limit: number
}

export interface PassResult {
  watched: number
  background: number
  /* Worlds still behind after the pass. */
  behind: number
}

function ticksFrom(next: number, limit: number, step: number): number {
  return next < 0 || next >= limit ? 0 : 1 + Math.floor((limit - 1 - next) / Math.max(1, step))
}

/* About how many ticks the world still owes below `limit`, on its running grids (rows, event ticks and the next stage's grid change them; the war grid runs to the last war's end): the lag a roster or the lab reports. */
export function pendingTicks(s: WorldState, limit: number): number {
  const step = s.evNext >= 0 ? s.evStep : s.gridStep
  const full = ticksFrom(nextFullYear(s), limit, step)
  if (step <= WORLD.warStep) {
    return full
  }
  const warsEnd = s.wars.reduce((end, w) => Math.max(end, w.end + 1), 0)
  return full + ticksFrom(nextWarYear(s), Math.min(limit, warsEnd), WORLD.warStep)
}

/* How far a world goes on one unit of a background budget: to its next whole tick, with the war ticks before it (they cost next to nothing). */
export function unitLimit(s: WorldState, limit: number): number {
  const full = nextFullYear(s)
  return full < 0 ? limit : Math.min(limit, full + 1)
}

/* The universe year of the oldest tick a world still owes below `limit`, or Infinity when it is current. */
export function owedSince(s: WorldState, limit: number): number {
  const next = nextTickYear(s)
  return next < 0 || next >= limit ? Infinity : next
}

/* One pass: the watched world (an index, or -1) is made current first, outside the budget; then `budget` background units (a tick with the war ticks before it) go one at a time to the world furthest behind the civ year (design 2.3), that is the one whose oldest owed tick is earliest, ties to the lower index. Earliest-owed-first never starves a world: a farming world a few years behind waits while star-age worlds owe older ticks, but every tick they run moves their owed year past it. A world that cannot tick sits out the rest of the pass. */
export function schedulePass(slots: readonly Slot[], budget: number, watched = -1): PassResult {
  let w = 0
  if (watched >= 0 && watched < slots.length) {
    const slot = slots[watched]
    w = advanceWorld(slot.world, slot.land, slot.limit)
  }
  const out = new Uint8Array(slots.length)
  let ran = 0
  while (ran < budget) {
    let best = -1
    let bestYear = Infinity
    for (let i = 0; i < slots.length; i++) {
      if (out[i] === 1) {
        continue
      }
      const owed = owedSince(slots[i].world, slots[i].limit)
      if (owed < bestYear) {
        best = i
        bestYear = owed
      }
    }
    if (best < 0) {
      break
    }
    const slot = slots[best]
    if (advanceWorld(slot.world, slot.land, unitLimit(slot.world, slot.limit)) === 0) {
      out[best] = 1
    } else {
      ran++
    }
  }
  let behind = 0
  for (const slot of slots) {
    behind += pendingTicks(slot.world, slot.limit) > 0 ? 1 : 0
  }
  return { watched: w, background: ran, behind }
}

/* The digest and save schedule: every world caught up to its limit. Returns the ticks run. */
export function catchUpAll(slots: readonly Slot[]): number {
  let ran = 0
  for (const slot of slots) {
    ran += advanceWorld(slot.world, slot.land, slot.limit)
  }
  return ran
}
