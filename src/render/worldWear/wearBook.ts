import { Kind } from '../../sim/bodies'
import { effectiveSpec, formsAt, hostsSystem, systemOfStar, type HostColumns, type PlanetSpec } from '../../systems'
import { cappedSpec } from '../../systems/ceiling'
import { ageHost, habitabilityLight, hostTimeOf } from '../../systems/habitability'
import { hostClimate } from '../../systems/handRows'
import { hostCeiling } from '../../systems/lost'
import { pairAt } from '../../systems/pairDisplay'
import { canWear, worldWear, type WorldWear } from '../../systems/rareWorlds'
import type { SystemRoster } from '../sceneState'
import type { BodyView } from '../view'
import { BOOK, WEAR_STEP, WEAR_STEPS } from './wear.constants'

/* What the worlds of the page wear, by the world: those of the systems in view are read each frame, all others in turn, a slice a frame. What shows moves to what the world is at a calm pace; a world met for the first time shows it at once. */

type World = Pick<PlanetSpec, 'm0'>
interface Candidate {
  slot: number
  planet: PlanetSpec
  from: number
  met: boolean
}
interface Held {
  shown: WorldWear
  now: WorldWear
  seen: number
}

const KEYS = ['air', 'dust', 'puff', 'core'] as const
const NONE: Candidate[] = []
const held = new Map<number, Held>()
/* By the id of their system, with the ceiling its worlds were read under. */
const candidates = new Map<number, { ceiling: number; list: Candidate[] }>()
let seedNow = Number.NaN
let lastTime = 0
let lastWall = Number.NaN
let next = 0
let frames = 0
let fresh = 0

function candidatesOf(worldSeed: number, sysId: number, ceiling: number): Candidate[] {
  let known = candidates.get(sysId)
  if (known === undefined || known.ceiling !== ceiling) {
    if (candidates.size >= BOOK.systems) {
      candidates.clear()
    }
    fresh++
    const list = cappedSpec(systemOfStar(worldSeed, sysId), ceiling).planets.flatMap((planet, slot) => (canWear(planet) ? [{ slot, planet, from: formsAt(worldSeed, sysId, planet), met: false }] : []))
    known = { ceiling, list: list.length === 0 ? NONE : list }
    candidates.set(sysId, known)
  }
  return known.list
}

function readHost(view: BodyView, i: number, time: number, worldSeed: number): void {
  const id = view.id?.[i] ?? i
  const sysId = view.sysId !== undefined && view.sysId[i] >= 0 ? view.sysId[i] : id
  const ceiling = hostCeiling(view as HostColumns, i)
  const list = candidatesOf(worldSeed, sysId, ceiling)
  if (list.length === 0) {
    return
  }
  const born = view.sysBornAt?.[i] ?? -1
  const starAge = born >= 0 ? time - born : (view.age?.[i] ?? 0)
  const host = ageHost(view.mass?.[i] ?? 0, pairAt(worldSeed, view, i, id), hostTimeOf(view, i))
  const { lum } = habitabilityLight(host.mass, host.pair)
  const climate = hostClimate(view, i)
  const planets = climate === 0 ? null : effectiveSpec(systemOfStar(worldSeed, sysId), view.sysTraits?.[i] ?? 0, climate, ceiling).planets
  for (const it of list) {
    if (starAge < it.from) {
      continue
    }
    const now = worldWear(planets?.[it.slot] ?? it.planet, lum, starAge, starAge - it.from)
    note(it, view.kind[i] === Kind.Star ? now : { air: 0, dust: 0, puff: 0, core: held.get(it.planet.m0)?.now.core ?? 0 })
  }
}

function note(it: Candidate, now: WorldWear): void {
  const { m0 } = it.planet
  const entry = held.get(m0)
  if (entry !== undefined) {
    entry.now = now
    entry.seen = frames
  } else if (now.air + now.dust + now.puff + now.core > 0) {
    held.set(m0, { shown: it.met ? { air: 0, dust: 0, puff: 0, core: 0 } : { ...now }, now, seen: frames })
  }
  it.met = true
}

function settle(wallS: number): void {
  const most = BOOK.perS * wallS
  for (const [m0, { shown, now, seen }] of held) {
    let left = 0
    for (const key of KEYS) {
      const way = now[key] - shown[key]
      shown[key] = Math.abs(way) <= most ? now[key] : shown[key] + Math.sign(way) * most
      left += shown[key]
    }
    if (left === 0 || frames - seen > BOOK.restFrames) {
      held.delete(m0)
    }
  }
}

/* Once a drawn frame, after the systems in view are known and before anything asks. */
export function fillWears(view: BodyView, time: number | undefined, worldSeed: number, roster: SystemRoster, realTime: number): void {
  if (time === undefined || view.sysId === undefined) {
    return
  }
  if (worldSeed !== seedNow || time < lastTime || time - lastTime > BOOK.jumpS) {
    seedNow = worldSeed
    held.clear()
    candidates.clear()
    next = 0
  }
  lastTime = time
  frames++
  fresh = 0
  for (let k = 0; k < roster.count; k++) {
    readHost(view, roster.slots[k].index, time, worldSeed)
  }
  let hosts = 0
  const { count } = view
  for (let n = 0; n < count && hosts < BOOK.hosts && fresh < BOOK.fresh; n++) {
    next = next + 1 < count ? next + 1 : 0
    if (hostsSystem(view.kind[next], view.sysId[next])) {
      hosts++
      readHost(view, next, time, worldSeed)
    }
  }
  settle(Number.isNaN(lastWall) ? 0 : Math.max(0, realTime - lastWall))
  lastWall = realTime
}

/* What a world wears as of the last frame drawn, or null. */
export function wearOf(planet: World): Readonly<WorldWear> | null {
  return held.size === 0 ? null : (held.get(planet.m0)?.shown ?? null)
}

/* What a kept picture of it goes by: another number once a share has moved a step, -1 when it wears nothing. */
export function wearStep(planet: World): number {
  const wear = wearOf(planet)
  return wear === null ? -1 : WEAR_STEP * KEYS.reduce((sum, key) => sum * (WEAR_STEPS + 1) + Math.round(wear[key] * WEAR_STEPS), 1)
}
