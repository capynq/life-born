import { describe, expect, test } from 'bun:test'
import { CIV_LIGHT_COLUMNS, civDigestOf, civFrame, civStateOf } from '../src/features/civs'
import { originOf, ORIGIN_TOLERANCE } from '../src/features/civs/backfill'
import { NO_SLOT } from '../src/features/civs/colony'
import { hostGone, presentPlanets } from '../src/features/civs/refresh'
import { candidatesOf } from '../src/features/life/facts'
import { SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems/types'
import { buildGraph } from '../src/systems/civ/graph'
import { CIV } from '../src/systems/civ/config'
import { claimLight, curveOf } from '../src/systems/civ/world'
import { queueBreakaway } from '../src/systems/civ/split'
import type { CivSink } from '../src/systems/civ/types'
import { Rng } from '../src/sim/rng'
import { bodyStateHash } from '../src/sim/stateHash'
import type { StampedCommand } from '../src/engine/commands'
import { SimHost } from '../src/worker/simHost'
import { FIXTURE_600, FIXTURE_COARSE, foundTestCivs, loadRecord, openSave, settle, watch, worldOf, type TestHome } from './helpers/civSim'

const TIMEOUT = 300_000
const STEPS = 900
const CIVS = 6

function outcome(host: SimHost): string {
  settle(host)
  return `${host.region.steps}|${bodyStateHash(host.region.bodies)}|${civDigestOf(host.region)}`
}

/* The fixture sits 333 steps before the light tier's first coarser cadence. */
const COARSE_STEPS = 900

function curveNow(host: SimHost): string {
  const w = worldOf(host)
  const { p, c } = curveOf(w).get(w.lights.count, w.lights.linkCount)
  return `${p}/${c}`
}

function setUp(options: ConstructorParameters<typeof SimHost>[0] extends infer O ? Partial<O> : never = {}): { host: SimHost; homes: TestHome[]; start: number } {
  const host = openSave(FIXTURE_600, options)
  const homes = foundTestCivs(host, CIVS)
  watch(host, homes[0])
  watch(host, homes[2])
  return { host, homes, start: host.region.steps }
}

function plainTo(host: SimHost, steps: number): void {
  while (host.region.steps < steps) {
    host.region.step()
  }
}

describe('the sim light graph', () => {
  test('its neighbour lists are buildGraph’s on the same lights', () => {
    const host = openSave(FIXTURE_600)
    const w = worldOf(host)
    const g = w.graph
    const state = civStateOf(host.region)
    const listed = Array.from({ length: g.n }, (_, i) => i).filter((i) => state.host[i] >= 0)
    expect(listed.length).toBeGreaterThan(200)
    const ref = buildGraph({ x: listed.map((i) => g.x[i]), y: listed.map((i) => g.y[i]), rich: listed.map((i) => g.rich[i]), period: g.period })
    listed.forEach((i, k) => {
      const ours = Array.from(g.nIdx.subarray(g.nStart[i], g.nStart[i + 1]))
      const theirs = Array.from(ref.nIdx.subarray(ref.nStart[k], ref.nStart[k + 1])).map((j) => listed[j])
      expect(ours).toEqual(theirs)
      expect(Array.from(g.nDist.subarray(g.nStart[i], g.nStart[i + 1]))).toEqual(Array.from(ref.nDist.subarray(ref.nStart[k], ref.nStart[k + 1])))
    })
  }, TIMEOUT)

  test('a host lost between refreshes leaves the neighbour lists as the last refresh built them, after a resume too', () => {
    const host = openSave(FIXTURE_600)
    plainTo(host, host.region.steps + 5)
    const state = civStateOf(host.region)
    const w = worldOf(host)
    const g = w.graph
    const lost = Array.from({ length: g.n }, (_, i) => i).find((i) => state.host[i] >= 0 && g.nStart[i + 1] > g.nStart[i])!
    hostGone(state, w, lost, w.civYear)
    const save = host.takeSave(0)
    const resumed = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    const r = worldOf(resumed).graph
    expect(Array.from(r.nStart.subarray(0, r.n + 1))).toEqual(Array.from(g.nStart.subarray(0, g.n + 1)))
    expect(Array.from(r.nIdx)).toEqual(Array.from(g.nIdx))
    expect(r.nStart[lost + 1]).toBeGreaterThan(r.nStart[lost])
    plainTo(host, host.region.steps + 400)
    plainTo(resumed, host.region.steps)
    expect(outcome(resumed)).toBe(outcome(host))
  }, TIMEOUT)

  test('an older save is anchored at the bang: the epoch clock sits on a whole step', () => {
    const host = openSave(FIXTURE_600)
    const { origin, drift } = originOf(host.region)
    expect(drift).toBeLessThan(ORIGIN_TOLERANCE)
    expect(civStateOf(host.region).origin).toBe(origin)
    const bang = loadRecord(FIXTURE_600).snapshot.commandLog.find((entry) => entry.command.type === 'bang')
    if (bang !== undefined) {
      expect(origin).toBe(bang.step)
    }
  }, TIMEOUT)
})

describe('civs in the sim, founded by the test', () => {
  test('paced equals unpaced under random chunking with holds, on both host paths', () => {
    const paced: SimHost[] = []
    const held = { beforeStep: 0, catchUp: 0 }
    let sawCap = false
    for (const [chunkSeed, player] of [
      [1, true],
      [2, true],
      [3, false],
    ] as const) {
      const { host } = setUp({ maxStepsPerTick: 3 })
      host.speed = 4
      host.handle({ type: 'setPace', scale: 1, player })
      const pacer = host.civPacer
      for (const path of ['beforeStep', 'catchUp'] as const) {
        const run = pacer[path].bind(pacer) as (a: never, b?: never) => boolean
        pacer[path] = ((a: never, b?: never) => {
          const reached = run(a, b)
          held[path] += reached ? 0 : 1
          return reached
        }) as never
      }
      const rng = new Rng(chunkSeed)
      const goal = host.region.steps + STEPS
      let guard = 0
      while (host.region.steps < goal && guard++ < 100_000) {
        host.advance(rng.range(1, 3000), Infinity)
        sawCap ||= host.paceScaleNow < host.pace.scale
      }
      paced.push(host)
    }
    expect(held.beforeStep).toBeGreaterThan(0)
    expect(held.catchUp).toBeGreaterThan(0)
    expect(sawCap).toBe(true)
    for (const host of paced) {
      const plain = setUp().host
      plainTo(plain, host.region.steps)
      expect(outcome(host)).toBe(outcome(plain))
    }
    const w = worldOf(paced[0])
    expect(w.civs.length).toBeGreaterThanOrEqual(CIVS)
    expect(w.civs.some((civ) => civ.lights > 1)).toBe(true)
  }, TIMEOUT)

  test('resume mid-ask with a pending civChoice equals the uninterrupted run and a replay of the command log', () => {
    const run = (resume: boolean): { host: SimHost; chosen: { civ: number; tp: number; option: number } } => {
      let { host } = setUp()
      const goal = host.region.steps + STEPS
      let chosen: { civ: number; tp: number; option: number } | null = null
      while (host.region.steps < goal) {
        const civ = host.region.civ!
        civ.runHeld!(civ.yearAt(host.region.steps + 1)!)
        const w = worldOf(host)
        if (chosen === null && w.asks.length > 0) {
          const ask = w.asks[0]
          chosen = { civ: ask.civ, tp: ask.tp, option: 1 }
          host.region.enqueueAt({ type: 'civChoice', ...chosen }, civ.year() + 20)
          if (resume) {
            const save = host.takeSave(0)
            host = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
          }
          continue
        }
        host.region.step()
      }
      if (chosen === null) {
        throw new Error('no ask opened')
      }
      return { host, chosen }
    }
    const straight = run(false)
    const resumed = run(true)
    const expected = outcome(straight.host)
    expect(outcome(resumed.host)).toBe(expected)
    const civ = worldOf(straight.host).civs[straight.chosen.civ]
    expect(civ.tpOutcome[straight.chosen.tp]).toBe(straight.chosen.option)

    const fixtureLog = loadRecord(FIXTURE_600).snapshot.commandLog.length
    const log: StampedCommand[] = straight.host.region.commandLog.slice(fixtureLog)
    expect(log.some((entry) => entry.command.type === 'civChoice')).toBe(true)
    const replay = openSave(FIXTURE_600)
    foundTestCivs(replay, CIVS)
    replay.region.scheduleCommands(log)
    plainTo(replay, straight.host.region.steps)
    expect(outcome(replay)).toBe(expected)
  }, TIMEOUT)

  test('a breakaway relabels at most splitBatch lights per step', () => {
    const { host } = setUp()
    plainTo(host, host.region.steps + 3)
    settle(host)
    const w = worldOf(host)
    const parent = w.civs[0]
    const owned: number[] = []
    for (let j = 0; j < w.graph.n && owned.length < 30; j++) {
      if (w.graph.open[j] === 1 && w.lights.owner[j] < 0 && w.inbound[j] < 0) {
        claimLight(w, parent, j, w.civYear)
        owned.push(j)
      }
    }
    const cluster = owned.slice(5, 27)
    queueBreakaway(w, parent, cluster, w.civYear)
    const perStep: number[] = []
    const sink = w.sink as CivSink
    let relabels = 0
    Object.defineProperty(w, 'sink', { configurable: true, writable: true, enumerable: false, value: ((kind, civ, year, a, b) => {
      relabels += kind === 'relabel' ? 1 : 0
      sink(kind, civ, year, a, b)
    }) as CivSink })
    for (let k = 0; k < 6; k++) {
      relabels = 0
      host.region.step()
      perStep.push(relabels)
    }
    expect(Math.max(...perStep)).toBeLessThanOrEqual(CIV.splitBatch)
    expect(perStep.reduce((a, b) => a + b, 0)).toBe(cluster.length)
    const child = w.civs[w.civs.length - 1]
    expect(child.parent).toBe(parent.id)
    expect(cluster.every((light) => w.lights.owner[light] === child.id)).toBe(true)
  }, TIMEOUT)

  test('a resume across the coarsening crossing (seed 3, step 175,833 at 1,502 settled lights and 5,321 links: cadence 4 to 5) equals the uninterrupted run', () => {
    const straight = openSave(FIXTURE_COARSE)
    const start = straight.region.steps
    const floor = `1/${CIV.load.cMin}`
    expect(curveNow(straight)).toBe(floor)
    let crossed = false
    while (straight.region.steps < start + COARSE_STEPS) {
      straight.region.step()
      crossed ||= curveNow(straight) !== floor
    }
    expect(crossed).toBe(true)
    const live = openSave(FIXTURE_COARSE)
    plainTo(live, start + 150)
    const save = live.takeSave(0)
    const resumed = new SimHost({ seed: live.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    plainTo(resumed, start + COARSE_STEPS)
    expect(outcome(resumed)).toBe(outcome(straight))
  }, TIMEOUT)

  test('the civ light table names each settled light a kept life-capable slot, never its owner\'s home slot, and reading it moves nothing', () => {
    const { host, start } = setUp()
    plainTo(host, start + STEPS)
    settle(host)
    const before = civDigestOf(host.region)
    const table = civFrame(host.region).civLights
    expect(civDigestOf(host.region)).toBe(before)
    expect(table.length % CIV_LIGHT_COLUMNS).toBe(0)
    const w = worldOf(host)
    const state = civStateOf(host.region)
    const records = host.region.component<SystemRecord>(SYSTEM_COMPONENT)
    let named = 0
    for (let o = 0; o < table.length; o += CIV_LIGHT_COLUMNS) {
      const slot = table[o + 11]
      if (slot === NO_SLOT) {
        continue
      }
      named++
      const light = w.graph.sys.indexOf(table[o])
      const record = records.get(state.host[light]) as SystemRecord
      expect(presentPlanets(host.region, record).some((p) => p.index === slot)).toBe(true)
      expect((candidatesOf(host.region.seed, record.sysId) >>> slot) & 1).toBe(1)
      const owner = w.civs[table[o + 2]]
      if (owner.home === light) {
        expect(slot).not.toBe(owner.slot)
      }
    }
    expect(named).toBeGreaterThan(0)
    expect(civFrame(host.region).civLights).toEqual(table)
  }, TIMEOUT)
})
