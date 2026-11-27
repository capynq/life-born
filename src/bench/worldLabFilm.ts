import { closerCityOf, familyOf, type WorldLook } from '../render/closer/fromWorld'
import type { CloserCity } from '../render/closer/types'
import { STAGE } from '../systems/civ/config'
import { advance } from '../systems/civ/loop'
import { buildWorld, classById } from '../systems/world/classes'
import { createRun, type WorldRun } from '../systems/world/run'
import { advanceWorld } from '../systems/world/tick'
import { cityById } from '../systems/world/state'
import type { City, WorldState } from '../systems/world/types'
import { cityAt } from './worldLabCloser'

/* Filmstrips from the real model (W2 owner gate): one town through every era, and one struck to ruin and built over. Each frame is the Closer record of one region at one tick of a full run; the run is the lab's own (one civ of the real civ model driving one world). */
export interface Frame {
  city: CloserCity
  caption: string
  year: number
}

interface Runner {
  run: WorldRun
  look: WorldLook
  family: number
}

const HORIZON = 700e6
const CAUSE_TEXT = ['', 'faded', 'war', 'they left', 'famine', 'the Fall', 'plague']

function runner(cls: string, seed: number): Runner {
  const built = buildWorld(classById(cls), 1000 + seed)
  const run = createRun(seed, built.land, built.kind.under)
  const look: WorldLook = { surface: built.surface, climate: built.climate, input: built.input, land: built.land, massEarth: built.planet.massEarth }
  return { run, look, family: familyOf(look) }
}

/* Every world tick of a whole history, in order, until the horizon after the leap (the growth film) or the end. */
function play(r: Runner, each: (s: WorldState) => boolean, horizon = HORIZON): void {
  const { run } = r
  let year = run.found
  let leap = -1
  for (let guard = 0; guard < 200000; guard++) {
    const s = run.world
    if (s.stage === STAGE.ended || (leap >= 0 && year - leap > horizon)) {
      return
    }
    if (leap < 0 && s.stage >= STAGE.starfaring) {
      leap = year
    }
    year += s.stage === STAGE.rising ? 2000 : s.stage <= STAGE.spacefaring ? 10 : 1e7
    advance(run.civ, Math.floor(year))
    while (advanceWorld(run.world, run.land, Math.min(run.civ.civYear, year + 1), 1) === 1) {
      if (each(run.world)) {
        return
      }
    }
  }
}

function recordOf(r: Runner, s: WorldState, city: City): CloserCity {
  return closerCityOf(r.look, s, city, s.year, r.family)
}

/* The oldest town still standing at the end of the run, followed by its site from the first town there: a frame at the start and the end of every era it lives through. */
export function growthFilm(cls: string, seed: number): Frame[] {
  const probe = runner(cls, seed)
  play(probe, () => false)
  const oldest = probe.run.world.cities.filter((c) => c.diedAt < 0).sort((a, b) => a.founded - b.founded || b.peak - a.peak)[0]
  const region = oldest?.region ?? -1
  const r = runner(cls, seed)
  const frames: Frame[] = []
  let lastEra = -1
  let last: Frame | null = null
  play(r, (s) => {
    const city = region >= 0 ? cityAt(s, region) : undefined
    if (city === undefined || city.diedAt >= 0) {
      return false
    }
    const f = { city: recordOf(r, s, city), caption: '', year: s.year }
    if (city.eraNow !== lastEra) {
      if (last !== null) {
        frames.push({ ...last, caption: `end of E${lastEra}` })
      }
      frames.push({ ...f, caption: city.eraNow < lastEra ? `after the Fall, E${city.eraNow}` : `start of E${city.eraNow}` })
      lastEra = city.eraNow
    }
    last = f
    return false
  })
  if (last !== null) {
    frames.push({ ...(last as Frame), caption: `E${lastEra}, last` })
  }
  return frames
}

/* The first town struck to ruin (war, plague, famine or the Fall) whose site is later built over: before, the ruin, the ruin before resettling, the new town, the new town grown. */
export function struckFilm(cls: string, seed: number): Frame[] {
  const probe = runner(cls, seed)
  let target = -1
  play(probe, (s) => {
    const fresh = s.cities.find((c) => c.builtOver >= 0 && c.diedAt < 0)
    if (fresh !== undefined) {
      target = fresh.region
      return true
    }
    return false
  }, Infinity)
  if (target < 0) {
    return []
  }
  const r = runner(cls, seed)
  const frames: Frame[] = []
  let prev: Frame | null = null
  let phase = 0
  let grownAt = 0
  let prevId = -1
  play(r, (s) => {
    const city = cityAt(s, target)
    if (city === undefined) {
      return false
    }
    const f: Frame = { city: recordOf(r, s, city), caption: '', year: s.year }
    const replaced = prev !== null && city.id !== prevId && city.diedAt < 0 && city.builtOver >= 0
    if (phase === 0 && (city.diedAt >= 0 || replaced)) {
      const ruin = city.diedAt >= 0 ? city : cityById(s, city.builtOver)
      if (prev !== null) {
        frames.push({ ...prev, caption: 'before' })
      }
      if (ruin !== undefined) {
        frames.push({ city: recordOf(r, s, ruin), caption: `struck: ${CAUSE_TEXT[ruin.cause] ?? ''}`, year: s.year })
      }
      phase = 1
      if (replaced) {
        frames.push({ ...f, caption: 'resettled' })
        phase = 2
        grownAt = city.peak
      }
    } else if (phase === 1 && city.diedAt < 0) {
      if (prev !== null) {
        frames.push({ ...prev, caption: 'ruin, before resettling' })
      }
      frames.push({ ...f, caption: 'resettled' })
      phase = 2
      grownAt = city.peak
    } else if (phase === 2 && city.diedAt < 0 && city.size > Math.max(4 * grownAt, 0.02)) {
      frames.push({ ...f, caption: 'grown' })
      phase = 3
    } else if (phase === 3 && (city.eraNow !== prev?.city.eraNow || city.diedAt >= 0)) {
      frames.push({ ...f, caption: city.diedAt >= 0 ? 'struck again' : 'next era' })
      return true
    }
    prev = f
    prevId = city.id
    return false
  }, Infinity)
  return frames
}
