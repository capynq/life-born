import type { Region } from '../../engine/region'
import { BIN_S, hazardRow, impactsInBin, lifeTierOf, scratchImpacts } from '../../systems/bombardment'
import { formsAt } from '../../systems/formation'
import type { SlotMode } from '../../systems/habitability'
import { lifeImpact, openLife, stepLadder, type LifeSlot, type LifeWorld } from '../../systems/life'
import type { PlanetSpec } from '../../systems/types'
import type { SystemRecord } from '../planetSystems/types'
import { touchLife } from './stamp'
import { hostFacts, isCandidate, modeAtAge, modeNow, stateNow, worldOf, type HostFacts } from './facts'

const WALK_STEPS = 100
const WALK_BISECTIONS = 30
const scratch = scratchImpacts()

/* When the slot's current mode began, walking the host's pure light curve back from its present age in steps of 1% of that age (its present mass and pair; a giant only past STELLAR.giantFrom of its life), then bisecting the first step that differs. It goes no earlier than the host's age 0 and no earlier than the world's own formation (birth plus formsAt), so a world that formed late starts then. */
function spellStart(facts: HostFacts, planet: PlanetSpec, mode: SlotMode, now: number): number {
  let startAge = 0
  let same = facts.age
  for (let i = 1; i <= WALK_STEPS; i++) {
    const age = (facts.age * (WALK_STEPS - i)) / WALK_STEPS
    if (modeAtAge(facts, planet, age) !== mode) {
      let lo = age
      let hi = same
      for (let j = 0; j < WALK_BISECTIONS; j++) {
        const mid = (lo + hi) / 2
        if (modeAtAge(facts, planet, mid) === mode) {
          hi = mid
        } else {
          lo = mid
        }
      }
      startAge = hi
      break
    }
    same = age
  }
  return Math.max(now - (facts.age - startAge), facts.born + formsAt(facts.seed, facts.record.sysId, planet))
}

interface Walk {
  planet: PlanetSpec
  world: LifeWorld
  entry: LifeSlot
  at: number
}

function advance(walk: Walk, to: number): void {
  if (to > walk.at) {
    walk.entry = stepLadder(walk.entry, walk.world, walk.at, to)
    walk.at = to
  }
}

/* Gives a record that predates life its entries (L12-civ-4), once, silently. Each slot habitable now gets an entry whose spell began where its light curve says it did, then the ladder runs to now with LB-65's base impact stream from the spell's first bin up to the record's impact cursor (impactsInBin as bombard reads it, the record's last shower bin included), each hit read at the end of its bin on the ladder the world is on, as the live hook reads it (a bin that closed before the spell began is skipped); the bins after the cursor reach the entries through the live hook. Slots not habitable now get none. It is a pure function of the record and the host, so the same save back-fills the same way. Returns the bins it walked, at least 1, for the tick's budget. */
export function backfillHost(region: Region, index: number, record: SystemRecord, now: number): number {
  const facts = hostFacts(region, index, record)
  const walks: Walk[] = []
  if (facts !== undefined) {
    for (const planet of facts.spec.planets) {
      const state = isCandidate(facts, planet) ? stateNow(facts, planet) : null
      const mode = modeNow(state)
      if (mode !== 0) {
        const start = spellStart(facts, planet, mode, now)
        walks.push({ planet, world: worldOf(facts, planet, state), entry: openLife(planet.index, mode, start), at: start })
      }
    }
  }
  record.lifeAt = now
  if (facts === undefined || walks.length === 0) {
    record.life = []
    touchLife(region)
    return 1
  }
  const first = Math.floor(Math.min(...walks.map((walk) => walk.at)) / BIN_S)
  const known = record.bornAt !== undefined
  const key = { seed: facts.seed, sysId: record.sysId }
  const showerBin = record.showerBin ?? -1
  const hazard = hazardRow(facts.seed, record.sysId)
  const last = Math.min(record.bin ?? 0, Math.floor(now / BIN_S))
  for (let bin = Math.max(0, first); bin < last; bin++) {
    const n = impactsInBin(hazard, bin, known ? facts.born : -Infinity, bin === showerBin, scratch)
    for (let j = 0; j < n; j++) {
      const walk = walks.find((candidate) => candidate.planet.index === scratch[j].slot)
      if (walk !== undefined && walk.entry.since < bin + BIN_S) {
        advance(walk, bin + BIN_S)
        walk.entry = lifeImpact(walk.entry, key, lifeTierOf(scratch[j].tier, walk.entry.mode === 2) as 0 | 3 | 4, bin)
      }
    }
  }
  for (const walk of walks) {
    advance(walk, now)
  }
  record.life = walks.map((walk) => walk.entry)
  touchLife(region)
  return Math.max(1, last - first)
}
