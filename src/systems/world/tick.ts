import { STAGE } from '../civ/config'
import { endAll, trimRuins, updateCities } from './cities'
import { BLIGHT, LOG, RUIN, SNAP, WORLD } from './config'
import { checkCapitals, claim, updateStrength } from './countries'
import { maybeRise } from './fall'
import { spreadFamine } from './famine'
import { farm, grow, roam, seedCradle, seedFarms } from './growth'
import type { Land } from './land'
import { applyPattern } from './patterns'
import { spreadPlague } from './plague'
import { maybeBreakaway } from './politics'
import { remapLand } from './remap'
import { COL, ROW_KIND, varsAt } from './script'
import { takeSnapshot } from './snapshot'
import { addLog } from './state'
import type { CivVars, WorldState } from './types'
import { maybeBreakup, maybeUnion, maybeWorldGov } from './unions'
import { advanceWars, maybeBorderWar } from './wars'

const vars: CivVars = { stage: 0, progress: 0, cover: 0, K: 0, T: 0, era: 0, pattern: -1 }
const EVENT_RELAX = -Math.log(1 - WORLD.eventRelax)

/* The stage's tick (design 2.2): its base, or the stage's need over the cap, on whole years. */
function stageStep(stage: number, need: number, ice: boolean): number {
  const t = WORLD.tick
  const c = WORLD.tickCap
  switch (stage) {
    case STAGE.rising:
      return Math.max(t.rising, Math.ceil(need / c.rising))
    case STAGE.settled:
      return Math.max(t.settled, Math.ceil(need / c.settled))
    case STAGE.worldwide:
      return Math.max(t.worldwide, Math.ceil(need / c.worldwide))
    case STAGE.spacefaring:
      return Math.max(ice ? t.spacefaringIce : t.spacefaring, Math.ceil(need / c.spacefaring))
    case STAGE.starfaring:
      return t.starfaring
    case STAGE.inward:
      return t.inward
    default:
      return 0
  }
}

function capOf(stage: number): number {
  const c = WORLD.tickCap
  return stage === STAGE.rising ? c.rising : stage === STAGE.settled ? c.settled : stage === STAGE.worldwide ? c.worldwide : stage === STAGE.spacefaring ? c.spacefaring : Infinity
}

export function pushRow(s: WorldState, row: readonly number[]): void {
  s.queue.push(row.slice())
}

function enterStage(s: WorldState, land: Land, row: number[], year: number): void {
  const stage = row[COL.stage]
  const from = s.stage
  s.stage = stage
  s.stageTicks = 0
  if (from < 0) {
    seedCradle(s, land, year)
    addLog(s, year, LOG.stage, stage, -1)
  }
  if (stage === STAGE.ended) {
    s.gridNext = -1
    s.evNext = -1
    if (from >= 0) {
      takeSnapshot(s, land, SNAP.end, year)
    }
    endAll(s, year, RUIN.ended)
    addLog(s, year, LOG.ended, row[COL.a])
    return
  }
  if (from === STAGE.rising && stage === STAGE.settled) {
    addLog(s, year, LOG.farming, -1, -1, seedFarms(s, land, year))
  }
  if (from >= 0) {
    addLog(s, year, LOG.stage, stage, from)
  }
  s.gridStart = year
  s.gridStep = stageStep(stage, row[COL.need], s.ice === 1)
  s.gridNext = s.gridStep > 0 ? year + s.gridStep : -1
}

/* A consumed row: a stage change resets the grid at its year; the civ's patterns land on the ground (patterns.ts). */
function applyRow(s: WorldState, land: Land, row: number[], year: number): void {
  const prev = s.row
  s.row = row
  if (prev.length === 0 || row[COL.stage] !== prev[COL.stage] || row[COL.stageYear] !== prev[COL.stageYear]) {
    enterStage(s, land, row, year)
  }
  if (s.stage !== STAGE.ended) {
    applyPattern(s, land, prev, row, varsAt(row, year, vars), year)
  }
}

function spreadBlights(s: WorldState, land: Land, v: CivVars, from: number, year: number): void {
  if (s.blights.length === 0) {
    return
  }
  let over = false
  for (const b of s.blights) {
    if (b.kind === BLIGHT.plague) {
      spreadPlague(s, land, b, v, from, year)
    } else {
      spreadFamine(s, land, b, v, from, year)
    }
    over ||= year >= b.end
  }
  if (over) {
    s.blights = s.blights.filter((b) => year < b.end)
  }
}

/* Keyframes for looking back run through the home stages only: the star ages change little on the ground and would thin the home arc's pictures away. */
function snapshots(s: WorldState, land: Land, eraChanged: boolean, year: number): void {
  if (eraChanged) {
    takeSnapshot(s, land, SNAP.era, year)
  }
  if (s.stage >= STAGE.settled && s.stage <= STAGE.spacefaring && s.ticks - s.snaps.lastKey >= s.snaps.every) {
    takeSnapshot(s, land, SNAP.key, year)
  }
}

/* The year the wars have been moved up to. */
function warClock(s: WorldState): number {
  return s.warAt ?? s.year
}

/* A tick between two of the stage's (or a pattern's): the wars alone move over the years since they last did, with the strengths and the era of the last tick. Growth, cities, politics and the tick counts are left to the grid. */
function runWarTick(s: WorldState, land: Land, year: number): void {
  const cityVer = s.cache.cityVer
  advanceWars(s, land, s.era, warClock(s), year)
  if (s.cache.cityVer !== cityVer) {
    trimRuins(s)
  }
  s.warAt = year
}

function runTick(s: WorldState, land: Land, year: number): void {
  const from = s.year < 0 ? year : s.year
  const dt = year - from
  const warFrom = warClock(s)
  const v = varsAt(s.row, year, vars)
  const eraChanged = s.ticks > 0 && v.era !== s.era
  s.era = v.era
  const base = s.gridStep > 0 ? dt / (WORLD.relaxTicks * s.gridStep) : 0
  const relax = s.evEnd >= 0 && year <= s.evEnd ? Math.max(base, EVENT_RELAX) : base
  if (s.stage === STAGE.rising) {
    roam(s, land, dt, year)
    grow(s, land, v, dt, relax, year)
  } else if (s.stage >= STAGE.settled && s.stage <= STAGE.spacefaring) {
    farm(s, land, dt, v.era, year)
    advanceWars(s, land, v.era, warFrom < 0 ? year : warFrom, year)
    spreadBlights(s, land, v, from, year)
    claim(s, land, v.era, dt, year)
    grow(s, land, v, dt, relax, year)
    updateCities(s, land, v, eraChanged, year)
    updateStrength(s, land, year)
    checkCapitals(s, year)
    maybeBorderWar(s, land, v, dt, year)
    maybeBreakaway(s, land, v, dt, year)
    maybeUnion(s, land, v, dt, year)
    maybeWorldGov(s, land, v, dt, year)
    maybeBreakup(s, land, v, dt, year)
    maybeRise(s, land, v, dt, year)
  } else if (s.stage === STAGE.starfaring || s.stage === STAGE.inward) {
    grow(s, land, v, dt, relax, year)
    updateCities(s, land, v, eraChanged, year)
    updateStrength(s, land, year)
  }
  s.year = year
  s.warAt = year
  s.ticks++
  s.stageTicks++
  snapshots(s, land, eraChanged, year)
}

function earlier(t: number, y: number): number {
  return y >= 0 && (t < 0 || y < t) ? y : t
}

/* The year of the next whole tick (the stage grid, the event grid or a row's own year), or -1. */
export function nextFullYear(s: WorldState): number {
  return earlier(earlier(s.gridNext, s.evNext), s.queue.length > 0 ? s.queue[0][0] : -1)
}

/* The war grid: while a world in the home stages has a war on, its wars move every warStep years, and in the year each war ends. -1 with no war (a star-age world moves none). */
export function nextWarYear(s: WorldState): number {
  if (s.wars.length === 0 || s.stage < STAGE.settled || s.stage > STAGE.spacefaring) {
    return -1
  }
  const from = warClock(s)
  let next = from + WORLD.warStep
  for (const w of s.wars) {
    if (w.end > from && w.end < next) {
      next = w.end
    }
  }
  return next
}

/* Where a land row's land comes from, and what the game does once the world has swapped to it (features/worlds/run.ts). `landFor` returns null while the land is still being built: the world then stops before the row, and ticks no further until it can go on. */
export interface LandSource {
  landFor(row: number[]): { land: Land; key: string; loud: boolean } | null
  applied(row: number[]): void
}

/* A land row, consumed at its tick year: the world's regions are re-read on the new land (remap.ts), and it stands on that land from here on. Returns the new land. */
function swapLand(s: WorldState, from: Land, to: { land: Land; key: string; loud: boolean }, year: number): Land {
  s.landKey = to.key
  if (s.stage >= 0 && s.stage !== STAGE.ended) {
    remapLand(s, from, to.land, year, to.loud)
  }
  return to.land
}

/* Runs every tick of a year below `limit`, at most `budget` of them, and returns how many ran. Ticks fall on the stage grid, the event grid and every row's own year, and between them on the war grid (a war tick, the wars alone); rows of a year are consumed before its tick. A land row swaps the world's land (`source`; without one the world stops there). Any split of the same span gives the same state. */
export function advanceWorld(s: WorldState, land: Land, limit: number, budget = Infinity, source?: LandSource): number {
  let ran = 0
  let on = land
  while (ran < budget) {
    const full = nextFullYear(s)
    const war = nextWarYear(s)
    const t = earlier(full, war)
    if (t < 0 || t >= limit) {
      break
    }
    if (t !== full) {
      runWarTick(s, on, t)
      ran++
      continue
    }
    let blocked = false
    while (s.queue.length > 0 && s.queue[0][0] <= t) {
      const row = s.queue[0]
      if (row[COL.kind] === ROW_KIND.land) {
        const to = source === undefined ? null : source.landFor(row)
        if (to === null) {
          blocked = true
          break
        }
        s.queue.shift()
        on = swapLand(s, on, to, t)
        source?.applied(row)
        continue
      }
      applyRow(s, on, s.queue.shift() as number[], t)
    }
    if (blocked) {
      break
    }
    if (s.stage !== STAGE.ended) {
      runTick(s, on, t)
      ran++
    }
    if (s.gridNext >= 0 && s.gridNext <= t) {
      if (s.stageTicks >= WORLD.stretchCap * capOf(s.stage)) {
        s.gridStep *= 2
      }
      s.gridNext = t + s.gridStep
    }
    if (s.evNext >= 0 && s.evNext <= t) {
      s.evNext = t + s.evStep <= s.evEnd ? t + s.evStep : -1
    }
  }
  return ran
}

/* The next year this world would tick, or -1: how far behind a scheduler may let it fall. */
export function nextTickYear(s: WorldState): number {
  return earlier(nextFullYear(s), nextWarYear(s))
}
