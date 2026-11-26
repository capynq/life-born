import type { Region } from '../../engine/region'
import { formsAt } from '../../systems/formation'
import type { SlotMode } from '../../systems/habitability'
import { LIFE_CAUSE, mergerReset, moonWorld, nextRung, openLife, shiftMode, stepLadder, type LifeSlot } from '../../systems/life'
import { moonCandidates, moonDrawSlot, moonFactsOf, moonOfLifeSlot, moonSlotStateOf, moonTopRung, type MoonFacts } from '../../systems/moons'
import type { PlanetSpec } from '../../systems/types'
import type { SystemRecord } from '../planetSystems/types'
import { ageAtTime, lightAtAge, moonHostFacts, type HostFacts } from './facts'
import { announceStep } from './read'
import { touchLife } from './stamp'
import { changeTimeBy } from './transition'
import { LIFE_STRIDE } from './types'

const slotOf = (moon: MoonFacts): number => moonDrawSlot(moon.slot, moon.moon)

/* The moons a host's read covers, in life-slot order: its natural candidates, plus any moon an entry names that is not one (a world a comet made habitable, LB-8 P2d). */
function moonsOf(seed: number, record: SystemRecord): readonly MoonFacts[] {
  const natural = moonCandidates(seed, record.sysId)
  const extra = (record.moonLife ?? []).filter((entry) => !natural.some((moon) => slotOf(moon) === entry.slot))
  if (extra.length === 0) {
    return natural
  }
  const named = extra.map((entry) => moonOfLifeSlot(entry.slot)).map((at) => moonFactsOf(seed, record.sysId, at.slot, at.moon))
  return [...natural, ...named].sort((a, b) => slotOf(a) - slotOf(b))
}

/* The moon's mode at `time` on the host's pure light curve, its parent read with the record and forming bits of now. */
function moonModeAt(facts: HostFacts, parent: PlanetSpec, moon: MoonFacts, time: number): SlotMode {
  const { record } = facts
  const light = lightAtAge(facts, ageAtTime(facts, time))
  return moonSlotStateOf(parent, moon, light, record.mask, record.cut, facts.forming, facts.pair)?.mode ?? 0
}

function climb(region: Region, facts: HostFacts, parent: PlanetSpec, entry: LifeSlot, from: number, to: number): LifeSlot {
  const top = moonTopRung(entry.mode)
  if (entry.mode === 0 || to <= from || nextRung(entry.mode, entry.rung, top) === undefined) {
    return entry
  }
  const stepped = stepLadder(entry, moonWorld(facts.seed, facts.record.sysId, parent, facts.born), from, to, top)
  if (stepped.rung > entry.rung) {
    announceStep(region, facts.record.sysId, facts.id, facts.index, entry.slot, entry.rung, stepped.rung, entry.mode, null)
  }
  return stepped
}

/* Reads one host's moons at `to`, as readHost reads its planets, on their own clock (`moonAt`, so a moon read never moves the planets' `lifeAt`): each open ladder banks the time since the last read, capped below minds (moonTopRung), and a spell opens, ends or switches at the time its parent's light curve changed it (a moon opens no earlier than its parent formed). A moon whose parent slot is gone (stripped, engulfed, cut by a companion) loses its entry, its life ending with cause star. With no moon cursor yet (a new host, or an old save) the window is one stride, so an old save's moons start fresh, with no back-fill. Moons take no impacts; their clock is the parent's 10 km clock (moonWorld). Nothing is written to a host whose moons have never been habitable. */
export function readMoons(region: Region, facts: HostFacts, to: number): void {
  const { record } = facts
  const moons = moonsOf(facts.seed, record)
  const life = record.moonLife ?? []
  if (moons.length === 0 && life.length === 0) {
    return
  }
  const from = record.moonAt ?? to - LIFE_STRIDE
  if (to <= from) {
    return
  }
  const next: LifeSlot[] = []
  let changed = false
  let shown = false
  let k = 0
  for (const moon of moons) {
    const slot = slotOf(moon)
    while (k < life.length && life[k].slot < slot) {
      next.push(life[k++])
    }
    let entry: LifeSlot | undefined = k < life.length && life[k].slot === slot ? life[k++] : undefined
    const parent = facts.spec.planets[moon.slot]
    const state = moonSlotStateOf(parent, moon, facts.light, record.mask, record.cut, facts.forming, facts.pair)
    if (state === null) {
      if (entry !== undefined) {
        changed = true
        shown = true
        if (entry.mode !== 0 && entry.rung > 0) {
          announceStep(region, record.sysId, facts.id, facts.index, slot, entry.rung, 0, entry.mode, LIFE_CAUSE.star)
        }
      }
      continue
    }
    if (entry === undefined && state.mode === 0) {
      continue
    }
    const modeAt = (time: number): SlotMode => moonModeAt(facts, parent, moon, time)
    let at = from
    if (entry === undefined) {
      at = changeTimeBy(modeAt, facts.born + formsAt(facts.seed, record.sysId, parent), state.mode, from, to)
      entry = openLife(slot, state.mode, at)
      changed = true
      shown = true
    } else if (entry.mode !== state.mode) {
      at = changeTimeBy(modeAt, -Infinity, state.mode, from, to)
      const before = climb(region, facts, parent, entry, from, at)
      const shifted = shiftMode(before, state.mode, at, LIFE_CAUSE.star)
      if (shifted.rung < before.rung) {
        announceStep(region, record.sysId, facts.id, facts.index, slot, before.rung, shifted.rung, before.mode, LIFE_CAUSE.star)
      }
      entry = shifted
      changed = true
      shown = true
    }
    const stepped = climb(region, facts, parent, entry, at, to)
    changed ||= stepped !== entry
    shown ||= stepped.rung !== entry.rung
    next.push(stepped)
  }
  while (k < life.length) {
    next.push(life[k++])
  }
  if (changed) {
    record.moonLife = next
    if (shown) {
      touchLife(region)
    }
  }
  if (record.moonLife !== undefined) {
    record.moonAt = to
  }
}

/* The grid read and the hooks come here: a host with no moon that could carry life, and no entry, is not read at all. `facts` is the planets' read of the same host when there was one. */
export function readMoonsOf(region: Region, index: number, record: SystemRecord, to: number, facts: HostFacts | undefined): void {
  if (moonCandidates(region.seed, record.sysId).length === 0 && (record.moonLife?.length ?? 0) === 0) {
    return
  }
  readMoons(region, facts ?? moonHostFacts(region, index, record), to)
}

/* A star-star merger that keeps the heavy record ends every open moon spell too (cause merger), announced with each moon's own slot; the merged star's moons are read at once after (mergerLife). */
export function mergedMoons(region: Region, record: SystemRecord | undefined, hostId: number, x: number, y: number): Partial<SystemRecord> {
  const before = record?.moonLife
  if (before === undefined) {
    return {}
  }
  const moonLife = mergerReset(before, region.time) ?? before
  touchLife(region)
  before.forEach((entry, k) => {
    if (entry.mode !== 0 && entry.rung > 0) {
      region.events.emit('lifeFell', { sysId: record?.sysId ?? hostId, hostId, index: entry.slot, from: entry.rung, to: 0, mode: entry.mode, cause: moonLife[k].cause, x, y })
    }
  })
  return { moonLife }
}
