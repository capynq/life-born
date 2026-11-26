import type { Region } from '../../engine/region'
import { effectivePlanet } from '../../systems/bombardment'
import { LIFE_CAUSE, nextRung, openLife, rogueWorld, shiftMode, stepLadder, type LifeSlot } from '../../systems/life'
import { moonTopRung, rogueDrawSlot, rogueMode } from '../../systems/moons'
import { specFor } from '../../systems/specMemo'
import type { SystemRecord } from '../planetSystems/types'
import { announceStep } from './read'
import { touchLife } from './stamp'
import { LIFE_STRIDE } from './types'

function climb(region: Region, index: number, record: SystemRecord, entry: LifeSlot, from: number, to: number): LifeSlot {
  const top = moonTopRung(entry.mode)
  if (entry.mode === 0 || to <= from || nextRung(entry.mode, entry.rung, top) === undefined) {
    return entry
  }
  const stepped = stepLadder(entry, rogueWorld(region.seed, record.sysId), from, to, top)
  if (stepped.rung > entry.rung) {
    announceStep(region, record.sysId, region.bodies.id[index], index, entry.slot, entry.rung, stepped.rung, entry.mode, null)
  }
  return stepped
}

/* Reads one rogue planet (the body at `index`, with its own record) at `to`. A rogue is its origin planet under the dark light, through its own traits (bit rogueIdx: a comet's water), so its mode never changes by itself: a wet world of ICY_OCEAN_MASS or more keeps an ocean under its ice. Its one entry (slot rogueDrawSlot(rogueIdx), so its draws repeat neither its origin planet's nor a moon's) opens at its release, or one stride back for a rogue of an old save, which starts fresh; it climbs the under-ice ladder capped below minds, with no impacts and no 10 km clock. Life never carries over from the origin slot. A rogue with no ocean gains nothing. */
export function readRogue(region: Region, index: number, record: SystemRecord, to: number): void {
  const origin = specFor(region.seed, record.sysId).planets[record.rogueIdx]
  if (origin === undefined) {
    return
  }
  const traits = record.traits ?? 0
  const mode = rogueMode(traits === 0 ? origin : effectivePlanet(origin, traits, 0))
  const entry = record.life?.[0]
  if (entry === undefined && mode === 0) {
    return
  }
  const from = record.lifeAt ?? Math.max(to - region.bodies.age[index], to - LIFE_STRIDE)
  if (to <= from) {
    return
  }
  let current = entry ?? openLife(rogueDrawSlot(record.rogueIdx), mode, from)
  let at = from
  if (current.mode !== mode) {
    const before = climb(region, index, record, current, from, to)
    current = shiftMode(before, mode, to, LIFE_CAUSE.star)
    at = to
    if (current.rung < before.rung) {
      announceStep(region, record.sysId, region.bodies.id[index], index, current.slot, before.rung, current.rung, before.mode, LIFE_CAUSE.star)
    }
  }
  const stepped = climb(region, index, record, current, at, to)
  if (stepped !== entry) {
    record.life = [stepped]
    if (entry === undefined || stepped.rung !== entry.rung || stepped.mode !== entry.mode) {
      touchLife(region)
    }
  }
  record.lifeAt = to
}

/* An absorbed rogue's record leaves with its body, so a living rogue's fall is told first (cause merger). */
export function rogueAbsorbed(region: Region, index: number, record: SystemRecord | undefined): void {
  const entry = record?.life?.[0]
  if (record === undefined || entry === undefined) {
    return
  }
  touchLife(region)
  if (entry.mode !== 0 && entry.rung > 0) {
    announceStep(region, record.sysId, region.bodies.id[index], index, entry.slot, entry.rung, 0, entry.mode, LIFE_CAUSE.merger)
  }
}
