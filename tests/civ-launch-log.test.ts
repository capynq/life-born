import { describe, expect, test } from 'bun:test'
import { deserialize, serialize } from 'node:v8'
import { civFrame, CIV_SHIP_COLUMNS, civDigestOf } from '../src/features/civs'
import { shipsOf } from '../src/features/civs/frame'
import { LAUNCH_LOG } from '../src/systems/civ/config'
import { civDigest } from '../src/systems/civ/digest'
import { launchesOf, logLaunch, recentLaunches } from '../src/systems/civ/launches'
import { advanceSteps } from '../src/systems/civ/loop'
import { sendVoyagers } from '../src/systems/civ/probes'
import { onLaunch } from '../src/systems/civ/stars'
import { loseLight, createWorld } from '../src/systems/civ/world'
import { galaxyGraph, injectStarfaring } from './helpers/civGraph'
import { FIXTURE_COARSE, openSave, worldOf } from './helpers/civSim'
import { SimHost } from '../src/worker/simHost'

function hubWorld(): { w: ReturnType<typeof createWorld>; civ: ReturnType<typeof injectStarfaring>[number] } {
  const g = galaxyGraph(8, 200, 50)
  const w = createWorld(3, g, 0)
  let hub = 0
  for (let i = 0; i < g.n; i++) {
    hub = g.nStart[i + 1] - g.nStart[i] > g.nStart[hub + 1] - g.nStart[hub] ? i : hub
  }
  const [civ] = injectStarfaring(w, [hub], w.civYear)
  for (let light = 0; light < g.n; light++) {
    if (light !== hub) {
      loseLight(w, light, w.civYear)
    }
  }
  return { w, civ }
}

describe('the recent-launch log', () => {
  test('a settle launch and a probe departure are each logged once, with their true launch and arrive years', () => {
    const { w, civ } = hubWorld()
    const at = w.civYear
    for (let i = 0; i < 3; i++) {
      onLaunch(w, civ, i, at)
    }
    sendVoyagers(w, civ, at)
    const log = launchesOf(w)
    expect(log.length).toBeGreaterThanOrEqual(3)
    for (const l of log) {
      expect(l.launch).toBeGreaterThanOrEqual(at)
      expect(l.arrive).toBeGreaterThan(l.launch)
    }
    expect(new Set(log.map((l) => `${l.civ}:${l.from}:${l.to}:${l.launch}`)).size).toBe(log.length)
  })

  test('a launch is one row in the frame from its leaving to the end of the window, flying or landed, and gone after it', () => {
    const { w, civ } = hubWorld()
    onLaunch(w, civ, 0, w.civYear)
    const first = launchesOf(w)[0]
    let appearances = 0
    let landedRows = 0
    let last = -1
    for (let step = 0; step < 3 * 30 * LAUNCH_LOG.seconds; step++) {
      advanceSteps(w, 1)
      const rows = shipsOf(w)
      const mine: number[] = []
      for (let o = 0; o < rows.length; o += CIV_SHIP_COLUMNS) {
        if (rows[o + 3] === first.launch && rows[o + 1] === first.from && rows[o + 2] === first.to) {
          mine.push(o)
        }
      }
      expect(mine.length).toBeLessThanOrEqual(1)
      if (mine.length === 1) {
        appearances++
        last = step
        landedRows += rows[mine[0] + 4] < w.civYear ? 1 : 0
      }
    }
    expect(appearances).toBeGreaterThan(30)
    expect(landedRows).toBeGreaterThan(appearances / 2)
    const windowSteps = Math.ceil(LAUNCH_LOG.windowYears / (2_500_000 / 27))
    expect(last).toBeLessThanOrEqual(windowSteps + 1)
    expect(last).toBeGreaterThanOrEqual(windowSteps - 3)
  })

  test('past the cap the newest launches are kept and the oldest go', () => {
    const { w } = hubWorld()
    w.civYear = 1e9
    const total = LAUNCH_LOG.keep + 40
    for (let i = 0; i < total; i++) {
      logLaunch(w, 0, 0, 1, 1e9 - total + i, 1e9 - total + i + 1, 0)
    }
    const log = launchesOf(w)
    expect(log.length).toBe(LAUNCH_LOG.keep)
    expect(Math.min(...log.map((l) => l.launch))).toBe(1e9 - LAUNCH_LOG.keep)
    expect(Math.max(...log.map((l) => l.launch))).toBe(1e9 - 1)
    expect(recentLaunches(w, 1e9, 10).length).toBe(10)
    expect(Math.min(...recentLaunches(w, 1e9, 10).map((l) => l.launch))).toBe(1e9 - 11)
  })

  test('a launch older than the window is not shown, and one still flying comes from the heap, not the log', () => {
    const { w } = hubWorld()
    w.civYear = 1e9
    logLaunch(w, 0, 0, 1, 1e9 - LAUNCH_LOG.windowYears - 5, 1e9 - LAUNCH_LOG.windowYears - 4, 0)
    logLaunch(w, 0, 0, 1, 1e9 - 10, 1e9 - 5, 0)
    logLaunch(w, 0, 0, 1, 1e9 - 10, 1e9 + 5, 0)
    expect(recentLaunches(w, 1e9, 96).map((l) => l.arrive)).toEqual([1e9 - 5])
  })

  test('the log is not part of the world snapshot or its digest', () => {
    const { w, civ } = hubWorld()
    const keys = Object.keys(w)
    onLaunch(w, civ, 0, w.civYear)
    onLaunch(w, civ, 1, w.civYear)
    const before = civDigest(w)
    expect(launchesOf(w).length).toBeGreaterThan(0)
    expect(Object.keys(w)).toEqual(keys)
    expect('launches' in structuredClone(w)).toBe(false)
    const copy = deserialize(serialize(w)) as typeof w
    expect(launchesOf(copy).length).toBe(0)
    expect(civDigest(w)).toBe(before)
    for (let i = 0; i < 5; i++) {
      logLaunch(w, 0, 0, 1, w.civYear, w.civYear + 1, 0)
    }
    expect(civDigest(w)).toBe(before)
  })

  test('a save and a resume leave the log empty and the civ digest unchanged', () => {
    const host = openSave(FIXTURE_COARSE, {})
    const w = worldOf(host)
    let logged = 0
    for (let step = 0; step < 1500 && logged === 0; step++) {
      host.region.step()
      logged = launchesOf(w).length
    }
    expect(logged).toBeGreaterThan(0)
    expect(civFrame(host.region).civShips.length).toBeGreaterThan(0)
    const digest = civDigestOf(host.region)
    const save = host.takeSave(0)
    expect(civDigestOf(host.region)).toBe(digest)
    const resumed = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    expect(launchesOf(worldOf(resumed)).length).toBe(0)
    expect(civDigestOf(resumed.region)).toBe(digest)
  }, 300_000)
})
