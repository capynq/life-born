import { describe, expect, test } from 'bun:test'
import { civFrame, CIV_SHIP_COLUMNS, SHIP_KIND } from '../src/features/civs'
import { shipsOf } from '../src/features/civs/frame'
import { CIV, LAUNCH_LOG } from '../src/systems/civ/config'
import { lightDist } from '../src/systems/civ/graph'
import { advanceSteps } from '../src/systems/civ/loop'
import { sendVoyagers, startReplicating } from '../src/systems/civ/probes'
import { onLaunch } from '../src/systems/civ/stars'
import { rebuildLinks } from '../src/systems/civ/lights'
import { stepLights } from '../src/systems/civ/trade'
import { STOCK_CAP } from '../src/systems/civ/vars'
import { createWorld, curveOf, loseLight } from '../src/systems/civ/world'
import { galaxyGraph, injectStarfaring } from './helpers/civGraph'
import { FIXTURE_COARSE, openSave, worldOf } from './helpers/civSim'

const K = CIV.links

function hubWorld(): { w: ReturnType<typeof createWorld>; hub: number } {
  const g = galaxyGraph(8, 200, 50)
  const w = createWorld(3, g, 0)
  let hub = 0
  for (let i = 0; i < g.n; i++) {
    hub = g.nStart[i + 1] - g.nStart[i] > g.nStart[hub + 1] - g.nStart[hub] ? i : hub
  }
  return { w, hub }
}

describe('the flight table', () => {
  test('colony ships and probes ship their true launch year; in flight launch <= civ year <= arrive, landed ones come from the log inside its window', () => {
    const { w, hub } = hubWorld()
    const [civ] = injectStarfaring(w, [hub], w.civYear)
    for (let light = 0; light < w.graph.n; light++) {
      if (light !== hub) {
        loseLight(w, light, w.civYear)
      }
    }
    const launchedAt = w.civYear
    for (let i = 0; i < 4; i++) {
      onLaunch(w, civ, i, launchedAt)
    }
    sendVoyagers(w, civ, launchedAt)
    startReplicating(w, civ, launchedAt)
    const seen = [0, 0, 0]
    let sawFirstBatch = false
    let pausedProbe = 0
    let landed = 0
    for (let step = 0; step < 2400; step++) {
      advanceSteps(w, 1)
      const rows = shipsOf(w)
      for (let o = 0; o < rows.length; o += CIV_SHIP_COLUMNS) {
        const [, from, to, launch, arrive, kind] = rows.subarray(o, o + CIV_SHIP_COLUMNS)
        expect(launch).toBeLessThanOrEqual(w.civYear)
        expect(arrive).toBeGreaterThanOrEqual(launch)
        if (arrive < w.civYear) {
          expect(w.civYear - launch).toBeLessThanOrEqual(LAUNCH_LOG.windowYears)
          landed++
          continue
        }
        seen[kind]++
        if (kind === SHIP_KIND.colony) {
          expect(launch).toBeGreaterThanOrEqual(launchedAt)
          sawFirstBatch ||= launch === launchedAt
          expect(arrive - launch).toBe(Math.round(lightDist(w.graph, from, to) * ((CIV.pcPerUnit * CIV.lyPerPc) / CIV.shipC)))
        } else {
          const speed = kind === SHIP_KIND.replicator ? CIV.probeC : CIV.voyagerC
          const travel = Math.round((lightDist(w.graph, from, to) * CIV.pcPerUnit * CIV.lyPerPc) / speed)
          expect(arrive - launch).toBe(travel)
          pausedProbe += kind === SHIP_KIND.replicator && launch > launchedAt ? 1 : 0
        }
      }
    }
    expect(seen[SHIP_KIND.colony]).toBeGreaterThan(0)
    expect(sawFirstBatch).toBe(true)
    expect(seen[SHIP_KIND.replicator]).toBeGreaterThan(0)
    expect(seen[SHIP_KIND.voyager]).toBeGreaterThan(0)
    expect(pausedProbe).toBeGreaterThan(0)
    expect(landed).toBeGreaterThan(0)
  })

  test('on a real run the frame never ships a row outside its flight, a widened old heap included', () => {
    const host = openSave(FIXTURE_COARSE, {})
    const w = worldOf(host)
    expect(w.heap.stride).toBe(8)
    let rows = 0
    for (let step = 0; step < 3000; step++) {
      host.region.step()
      const ships = civFrame(host.region).civShips
      for (let o = 0; o < ships.length; o += CIV_SHIP_COLUMNS) {
        rows++
        expect(ships[o + 3]).toBeLessThanOrEqual(w.civYear)
        expect(ships[o + 4]).toBeGreaterThanOrEqual(ships[o + 3])
        expect(w.civYear - ships[o + 3]).toBeLessThanOrEqual(Math.max(LAUNCH_LOG.windowYears, ships[o + 4] - ships[o + 3]))
      }
    }
    expect(rows).toBeGreaterThan(0)
  }, 300_000)
})

describe('the trade flow per link', () => {
  test('a link moves stock away from its richer end at its visit rate, and the lane is seen from both ends', () => {
    const { w, hub } = hubWorld()
    injectStarfaring(w, [hub], w.civYear)
    const t = w.lights
    const s = t.slotOf[hub]
    const j = t.links[s * K]
    const sj = t.slotOf[j]
    expect(j).toBeGreaterThanOrEqual(0)
    const back = [0, 1, 2, 3].find((k) => t.links[sj * K + k] === hub)
    t.stock[s] = STOCK_CAP
    t.stock[sj] = 0
    const { c } = curveOf(w).get(t.count, t.linkCount)
    for (let step = 0; step < 4 * c; step++) {
      stepLights(w, step, w.civYear)
    }
    expect(t.flow[s * K]).toBeGreaterThan(0)
    expect(back).toBeDefined()
    expect(t.flow[sj * K + (back as number)]).toBeLessThan(0)
    for (let slot = 0; slot < t.count; slot++) {
      for (let k = 0; k < K; k++) {
        if (t.links[slot * K + k] < 0) {
          expect(t.flow[slot * K + k]).toBe(0)
        }
      }
    }
  })

  test('two lights at the same stock carry no flow, a cut link fades and a rebuilt link starts at zero', () => {
    const { w, hub } = hubWorld()
    const [civ] = injectStarfaring(w, [hub], w.civYear)
    const t = w.lights
    t.stock.fill(STOCK_CAP / 2)
    const s = t.slotOf[hub]
    t.flow[s * K] = 0.5
    civ.tradeCut = 1
    const { c } = curveOf(w).get(t.count, t.linkCount)
    for (let step = 0; step < 6 * c; step++) {
      stepLights(w, step, w.civYear)
    }
    expect(Math.abs(t.flow[s * K])).toBeLessThan(0.5 * 0.75 ** 3)
    civ.tradeCut = 0
    t.stock.fill(STOCK_CAP / 2)
    t.flow.fill(0)
    for (let step = 0; step < 4 * c; step++) {
      stepLights(w, step, w.civYear)
    }
    expect(Math.max(...t.flow.subarray(0, t.links.length).map(Math.abs))).toBeLessThan(0.05 * STOCK_CAP)
  })

  test('a link keeps its flow when a nearer neighbour moves it to another slot', () => {
    const { w, hub } = hubWorld()
    injectStarfaring(w, [hub], w.civYear)
    const t = w.lights
    const s = t.slotOf[hub]
    const targets = Array.from(t.links.subarray(s * K, s * K + K))
    expect(targets.every((j) => j >= 0)).toBe(true)
    targets.forEach((j, k) => {
      t.links[s * K + (K - 1 - k)] = j
      t.flow[s * K + (K - 1 - k)] = k + 1
    })
    rebuildLinks(t, w.graph, hub, () => true)
    expect(Array.from(t.links.subarray(s * K, s * K + K))).toEqual(targets)
    expect(Array.from(t.flow.subarray(s * K, s * K + K))).toEqual([1, 2, 3, 4])
  })
})
