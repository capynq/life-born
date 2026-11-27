import { STAGE } from '../civ/config'
import { PATTERN } from '../civ/patterns'
import { endAll, updateCities } from './cities'
import { LOG, RUIN, WORLD } from './config'
import { checkCapitals, claim, updateStrength } from './countries'
import { farm, grow, roam, seedCradle, seedFarms } from './growth'
import type { Land } from './land'
import { maybeBreakaway } from './politics'
import { COL, varsAt } from './script'
import { addLog } from './state'
import type { CivVars, WorldState } from './types'
import { advanceWars, greatWar, maybeBorderWar } from './wars'

const vars: CivVars = { stage: 0, progress: 0, cover: 0, K: 0, T: 0, era: 0, pattern: -1 }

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

/* A consumed row: a stage change resets the grid at its year; the civ's war pattern starts a great war with one-year event ticks to the pattern's end. */
function applyRow(s: WorldState, land: Land, row: number[], year: number): void {
  const prev = s.row
  s.row = row
  if (prev.length === 0 || row[COL.stage] !== prev[COL.stage] || row[COL.stageYear] !== prev[COL.stageYear]) {
    enterStage(s, land, row, year)
  }
  if (s.stage === STAGE.ended) {
    return
  }
  const war = row[COL.pattern] === PATTERN.war
  const fresh = war && (prev.length === 0 || prev[COL.pattern] !== PATTERN.war || prev[COL.patternEnd] !== row[COL.patternEnd])
  if (fresh && s.stage >= STAGE.settled && s.stage <= STAGE.spacefaring) {
    const end = row[COL.patternEnd]
    greatWar(s, land, varsAt(row, year, vars), year, end)
    s.evStep = Math.max(1, Math.ceil((end - year) / WORLD.eventCap))
    s.evNext = year + s.evStep
    s.evEnd = end
  } else if (!war) {
    s.evNext = -1
    s.evEnd = -1
  }
}

function runTick(s: WorldState, land: Land, year: number): void {
  const from = s.year < 0 ? year : s.year
  const dt = year - from
  const v = varsAt(s.row, year, vars)
  const eraChanged = s.ticks > 0 && v.era !== s.era
  s.era = v.era
  const relax = s.gridStep > 0 ? dt / (WORLD.relaxTicks * s.gridStep) : 0
  if (s.stage === STAGE.rising) {
    roam(s, land, dt, year)
    grow(s, land, v, dt, relax)
  } else if (s.stage >= STAGE.settled && s.stage <= STAGE.spacefaring) {
    farm(s, land, dt, v.era, year)
    advanceWars(s, land, v, from, year)
    claim(s, land, v.era, dt, year)
    grow(s, land, v, dt, relax)
    updateCities(s, land, v, eraChanged, year)
    updateStrength(s, land, year)
    checkCapitals(s, year)
    maybeBorderWar(s, land, v, dt, year)
    maybeBreakaway(s, land, v, dt, year)
  } else if (s.stage === STAGE.starfaring || s.stage === STAGE.inward) {
    grow(s, land, v, dt, relax)
    updateCities(s, land, v, eraChanged, year)
    updateStrength(s, land, year)
  }
  s.year = year
  s.ticks++
  s.stageTicks++
}

function earlier(t: number, y: number): number {
  return y >= 0 && (t < 0 || y < t) ? y : t
}

function nextYear(s: WorldState): number {
  return earlier(earlier(s.gridNext, s.evNext), s.queue.length > 0 ? s.queue[0][0] : -1)
}

/* Runs every tick of a year below `limit`, at most `budget` of them, and returns how many ran. Ticks fall on the stage grid, the event grid and every row's own year; rows of a year are consumed before its tick. Any split of the same span gives the same state. */
export function advanceWorld(s: WorldState, land: Land, limit: number, budget = Infinity): number {
  let ran = 0
  while (ran < budget) {
    const t = nextYear(s)
    if (t < 0 || t >= limit) {
      break
    }
    while (s.queue.length > 0 && s.queue[0][0] <= t) {
      applyRow(s, land, s.queue.shift() as number[], t)
    }
    if (s.stage !== STAGE.ended) {
      runTick(s, land, t)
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
  return nextYear(s)
}
