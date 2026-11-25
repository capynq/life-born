import { describe, expect, test } from 'bun:test'
import { appendFileSync } from 'node:fs'
import { yearOfStep } from '../src/engine/civClock'
import { CIV, END, STAGE } from '../src/systems/civ/config'
import { advanceSteps } from '../src/systems/civ/loop'
import { PATTERNS } from '../src/systems/civ/patterns'
import type { CivWorld } from '../src/systems/civ/types'
import { createWorld } from '../src/systems/civ/world'
import { checkBooks, foundingPlan, galaxyGraph, minuteOfYear, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'

/* The synthetic census (C1 estimate for C2): one big synthetic galaxy of 2,000 lights, 100 minds foundings from 33 to 90 game-min, run at the default rate's step clock. CIV_CENSUS=1 runs seeds 1 to 3 to 90 min and writes the rows to CIV_OUT; otherwise a short smoke on seed 1. */
const WINDOW = 300
const PHYSICS: readonly number[] = [END.worldLost, END.universe]
/* The largest real galaxy record at 30 min (swarm audit, seed 1): 263 members. Half of it is the 'united' mark for a real big galaxy. */
const BIG_RECORD = 263

interface Census {
  seed: number
  alive: Record<number, number>
  starfaring: Record<number, number>
  settled: Record<number, number>
  bornMinds: number
  bornBreakaway: number
  ended: number
  endedTps: number[]
  firstStarfarer: number
  firstContact: number
  united: number
  firstLost: number
  leader: Record<number, number>
  leaderHalfBig: number
  faults: string[]
  window: { patterns: number; splits: number; settles: number; windows: number; withPattern: number }
}

function runCensus(seed: number, toMin: number): Census {
  const g = galaxyGraph(seed)
  const w: CivWorld = createWorld(seed, g, 33 * STEPS_PER_MIN)
  const c: Census = {
    seed,
    alive: {},
    starfaring: {},
    settled: {},
    bornMinds: 0,
    bornBreakaway: 0,
    ended: 0,
    endedTps: [],
    firstStarfarer: -1,
    firstContact: -1,
    united: -1,
    firstLost: -1,
    leader: {},
    leaderHalfBig: -1,
    faults: [],
    window: { patterns: 0, splits: 0, settles: 0, windows: 0, withPattern: 0 },
  }
  let patternsHere = 0
  const inWindow = (year: number): boolean => {
    const min = minuteOfYear(year)
    return min >= 37 && min < 55
  }
  w.sink = (kind, civ, year, a) => {
    if (kind === 'found') {
      if (a === 0) {
        c.bornMinds++
      } else {
        c.bornBreakaway++
      }
    } else if (kind === 'stage' && a === STAGE.starfaring && c.firstStarfarer < 0) {
      c.firstStarfarer = minuteOfYear(year)
    } else if (kind === 'contact' && c.firstContact < 0) {
      c.firstContact = minuteOfYear(year)
    } else if (kind === 'ended') {
      c.ended++
      c.endedTps.push(w.civs[civ].tpCount)
      if (c.firstLost < 0 && !PHYSICS.includes(a)) {
        c.firstLost = minuteOfYear(year)
      }
    }
    if (!inWindow(year)) {
      return
    }
    if ((kind === 'patternStart' || kind === 'patternEnd' || kind === 'patternPhase') && !PATTERNS[a].home) {
      c.window.patterns++
      patternsHere++
    } else if (kind === 'split') {
      c.window.splits++
    } else if (kind === 'settle') {
      c.window.settles++
    }
  }
  queuePlan(w, foundingPlan(seed, g), yearOfStep)
  const size = g.galaxySize.get(0) ?? g.n
  while (w.step < toMin * STEPS_PER_MIN) {
    patternsHere = 0
    advanceSteps(w, WINDOW)
    const min = Math.round(w.step / STEPS_PER_MIN)
    const midMin = (w.step - WINDOW / 2) / STEPS_PER_MIN
    if (midMin >= 37 && midMin < 55) {
      c.window.windows++
      c.window.withPattern += patternsHere > 0 ? 1 : 0
    }
    const most = Math.max(0, ...w.live.map((id) => w.civs[id].lights))
    if (c.united < 0 && most >= size / 2) {
      c.united = w.step / STEPS_PER_MIN
    }
    if (c.leaderHalfBig < 0 && most >= BIG_RECORD / 2) {
      c.leaderHalfBig = w.step / STEPS_PER_MIN
    }
    if (w.step % (5 * STEPS_PER_MIN) === 0) {
      c.alive[min] = w.live.length
      c.starfaring[min] = w.live.filter((id) => w.civs[id].stage === STAGE.starfaring).length
      c.settled[min] = w.lights.count
      c.leader[min] = most
      c.faults.push(...checkBooks(w))
    }
  }
  return c
}

function check(c: Census): void {
  expect(c.faults).toEqual([])
  for (const tps of c.endedTps) {
    expect(tps).toBeGreaterThanOrEqual(3)
  }
  expect(c.bornMinds).toBeGreaterThan(0)
}

describe('synthetic census', () => {
  test('smoke: seed 1 to 50 min', () => {
    const c = runCensus(1, 50)
    check(c)
    expect(c.alive[50]).toBeGreaterThan(0)
  }, 60_000)

  if (process.env.CIV_CENSUS === '1') {
    test('seeds 1 to 3 to 90 min', () => {
      for (const seed of [1, 2, 3]) {
        const c = runCensus(seed, 90)
        check(c)
        const line = JSON.stringify({ ...c, endedTps: undefined, faults: c.faults.length, tpsMin: Math.min(...c.endedTps), tpsMax: Math.max(...c.endedTps), splitMin: CIV.splitMin })
        console.log(line)
        const out = process.env.CIV_OUT
        if (out !== undefined) {
          appendFileSync(out, `${line}\n`)
        }
      }
    }, 600_000)
  }
})
