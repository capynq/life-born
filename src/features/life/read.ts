import type { Region } from '../../engine/region'
import { LIFE_CAUSE, nextRung, openLife, shiftMode, stepLadder, type LifeCause, type LifeSlot } from '../../systems/life'
import type { PlanetSpec, PlanetState } from '../../systems/types'
import { isCandidate, modeNow, modeWith, stateNow, worldOf, type HostFacts } from './facts'
import { touchLife } from './stamp'
import { changeTime } from './transition'
import { LIFE_STRIDE } from './types'

const scratch: LifeSlot[] = []

/* Why a spell ended: a hit, when the impact traits changed since the worlds were last read (`seen`) and under the old traits the slot would still carry life; your hand, when the climate word changed since then (`seenClimate`, a nudge) and under the old word it would; else the star (it brightened, swelled, dimmed, or gained a companion). A star-star merger is marked by its own hook. */
function causeOf(facts: HostFacts, planet: PlanetSpec, seen: number, seenClimate: number): LifeCause {
  if (seen !== facts.traits && modeWith(facts, planet, seen) !== 0) {
    return LIFE_CAUSE.impact
  }
  return seenClimate !== facts.climate && modeWith(facts, planet, facts.traits, seenClimate) !== 0 ? LIFE_CAUSE.hand : LIFE_CAUSE.star
}

function announce(region: Region, facts: HostFacts, slot: number, from: number, to: number, mode: number, cause: LifeCause | null): void {
  announceStep(region, facts.record.sysId, facts.id, facts.index, slot, from, to, mode, cause)
}

/* A rise (cause null) or a fall of the world in life slot `slot` (a planet, a moon or a rogue: the event's index is that slot) around the body at `at`. */
export function announceStep(region: Region, sysId: number, hostId: number, at: number, slot: number, from: number, to: number, mode: number, cause: LifeCause | null): void {
  const { bodies } = region
  const step = { sysId, hostId, index: slot, from, to, mode, x: bodies.x[at], y: bodies.y[at] }
  if (cause === null) {
    region.events.emit('lifeRose', step)
  } else {
    region.events.emit('lifeFell', { ...step, cause })
  }
}

function climb(region: Region, facts: HostFacts, planet: PlanetSpec, state: PlanetState, entry: LifeSlot, from: number, to: number): LifeSlot {
  if (entry.mode === 0 || to <= from || nextRung(entry.mode, entry.rung) === undefined) {
    return entry
  }
  const stepped = stepLadder(entry, worldOf(facts, planet, state), from, to)
  if (stepped.rung > entry.rung) {
    announce(region, facts, planet.index, entry.rung, stepped.rung, entry.mode, null)
  }
  return stepped
}

/* Reads one host's worlds at `to`: each open ladder banks the time since the record's `lifeAt` in the mode it was on, the slot's mode is read at `to`, and a spell opens, ends or switches at the time it changed (changeTime), the ladder going on in the new mode from there. A slot that is no longer there loses its entry. `seen` is the impact traits the worlds were last read with: a hook read passes the record's traits from before the bombard pass, the grid read the facts' own, and a spell that a flip ended is blamed on the hit (causeOf). `seenClimate` is the climate word they were last read with: the nudge's read passes the word from before it, so a spell the nudge ended is blamed on your hand. The entry list stays in slot order and is replaced only when something changed; `lifeAt` moves to `to`. Reads out of order (a `to` before `lifeAt`) do nothing, and so does a read at `lifeAt` itself unless the traits flipped or the climate was nudged. */
export function readHost(region: Region, facts: HostFacts, to: number, seen: number, seenClimate: number = facts.climate): void {
  const { record } = facts
  const from = record.lifeAt ?? record.bornAt ?? to - LIFE_STRIDE
  if (to < from || (to === from && seen === facts.traits && seenClimate === facts.climate)) {
    return
  }
  const life = record.life ?? []
  const next = scratch
  next.length = 0
  let changed = false
  let shown = false
  let k = 0
  for (const planet of facts.spec.planets) {
    if (!isCandidate(facts, planet)) {
      continue
    }
    while (k < life.length && life[k].slot < planet.index) {
      next.push(life[k++])
    }
    let entry: LifeSlot | undefined = k < life.length && life[k].slot === planet.index ? life[k++] : undefined
    const state = stateNow(facts, planet)
    if (state === null) {
      if (entry !== undefined) {
        changed = true
        shown = true
        if (entry.mode !== 0 && entry.rung > 0) {
          announce(region, facts, planet.index, entry.rung, 0, entry.mode, LIFE_CAUSE.star)
        }
      }
      continue
    }
    const mode = modeNow(state)
    if (entry === undefined && mode === 0) {
      continue
    }
    let at = from
    if (entry === undefined) {
      at = changeTime(facts, planet, mode, from, to, true)
      entry = openLife(planet.index, mode, at)
      changed = true
      shown = true
    } else if (entry.mode !== mode) {
      at = changeTime(facts, planet, mode, from, to, false)
      const before = climb(region, facts, planet, state, entry, from, at)
      const cause = mode === 0 ? causeOf(facts, planet, seen, seenClimate) : LIFE_CAUSE.star
      const shifted = shiftMode(before, mode, at, cause)
      if (shifted.rung < before.rung) {
        announce(region, facts, planet.index, before.rung, shifted.rung, before.mode, cause)
      }
      entry = shifted
      changed = true
      shown = true
    }
    const stepped = climb(region, facts, planet, state, entry, at, to)
    changed ||= stepped !== entry
    shown ||= stepped.rung !== entry.rung
    next.push(stepped)
  }
  while (k < life.length) {
    next.push(life[k++])
  }
  if (changed) {
    record.life = next.slice()
    if (shown) {
      touchLife(region)
    }
  }
  record.lifeAt = to
}
