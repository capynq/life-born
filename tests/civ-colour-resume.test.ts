import { describe, expect, test } from 'bun:test'
import { CivLayer } from '../src/app/civLayer'
import { CivNods } from '../src/app/civNods'
import { NOD_HUE } from '../src/app/civNods.constants'
import { presentPlanets } from '../src/features/civs/refresh'
import { civStateOf } from '../src/features/civs'
import { SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { CIV_HUES } from '../src/render/civInk'
import { END } from '../src/systems/civ/config'
import { endCiv } from '../src/systems/civ/ends'
import { startStarfaring } from '../src/systems/civ/home'
import { galaxyMerged, queueFound } from '../src/systems/civ/hooks'
import { queueBreakaway } from '../src/systems/civ/split'
import { allocateFrame, fillFrame, nextPowerOfTwo } from '../src/worker/frameData'
import type { FrameData } from '../src/worker/protocol'
import { SimHost } from '../src/worker/simHost'
import { FIXTURE_COARSE, openSave, worldOf } from './helpers/civSim'

/* A page opened on `host`, wired as CivPage wires its layer: `see` hands it the newest frame. */
function pageOn(host: SimHost): { layer: CivLayer; see(): void; looks(): string[] } {
  let latest: FrameData | null = null
  const layer = new CivLayer(host.region.seed)
  const nods = new CivNods(host.region.seed, () => latest)
  layer.nods = nods
  layer.hues.wishOf = (civ) => {
    const nod = nods.nodOf(civ)
    return nod === null ? -1 : NOD_HUE[nod]
  }
  return {
    layer,
    see() {
      const frame = allocateFrame(nextPowerOfTwo(host.region.bodies.count))
      fillFrame(host.region, frame)
      latest = frame
      layer.observe(frame, 0)
    },
    looks: () => Array.from({ length: layer.hues.size }, (_, civ) => `${civ}:${layer.hues.hueOf(civ)}.${layer.hues.patternOf(civ)}`),
  }
}

/* Founds up to `count` peoples on open worlds of galaxies that hold none yet. */
function found(host: SimHost, count: number): void {
  const w = worldOf(host)
  const state = civStateOf(host.region)
  const records = host.region.component<SystemRecord>(SYSTEM_COMPONENT)
  const taken = new Set(w.civs.map((civ) => civ.home))
  let queued = 0
  for (let j = 0; j < w.graph.n && queued < count; j++) {
    const record = records.get(state.host[j])
    const planet = w.graph.open[j] === 1 && w.graph.galaxy[j] >= 0 && !taken.has(j) && record !== undefined ? presentPlanets(host.region, record)[0] : undefined
    if (planet !== undefined) {
      queueFound(w, { light: j, slot: planet.index, run: 1, ice: false }, w.civYear)
      queued++
    }
  }
  host.region.step()
}

describe('a people keeps its map colour from a live run into its resume (LB-145)', () => {
  test('founded, broken away, merged and ended under the eyes of one page, every people holds that look on a page opened on the save', () => {
    const host = openSave(FIXTURE_COARSE)
    const live = pageOn(host)
    live.see()
    found(host, 3 * CIV_HUES)
    live.see()
    const early = live.looks()
    const w = worldOf(host)
    const parent = w.civs[w.civs.length - 1]
    startStarfaring(w, parent, w.civYear)
    queueBreakaway(w, parent, [parent.home], w.civYear)
    host.region.step()
    live.see()
    const rebel = w.civs.find((civ) => civ.parent === parent.id)
    expect(rebel).toBeDefined()
    for (const civ of [parent, ...w.civs.filter((one) => one.id % 3 === 0 && one.id !== parent.id)]) {
      endCiv(w, civ, w.civYear, END.self, true)
    }
    host.region.step()
    live.see()
    found(host, 2 * CIV_HUES)
    live.see()
    const [keep, ...lighter] = new Set(w.live.map((id) => w.civs[id].galaxy).filter((key) => key >= 0))
    expect(lighter.length).toBeGreaterThan(0)
    for (const key of lighter) {
      galaxyMerged(w, key, keep, w.civYear)
    }
    host.region.step()
    live.see()
    const moved = w.live.map((id) => w.civs[id]).filter((civ) => civ.galaxy !== civ.birthGalaxy)
    expect(moved.length).toBeGreaterThan(0)
    for (const civ of [...moved.filter((one) => one.id % 2 === 0), w.civs[w.civs.length - 1]]) {
      endCiv(w, civ, w.civYear, END.self, true)
    }
    host.region.step()
    live.see()
    expect(live.layer.book.epitaphs.size).toBeGreaterThan(CIV_HUES)
    expect(live.looks().length).toBeGreaterThan(4 * CIV_HUES)
    expect(live.looks().slice(0, early.length)).toEqual(early)

    const save = host.takeSave(0)
    const resume = (): SimHost => new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    for (const page of [pageOn(resume()), pageOn(resume())]) {
      page.see()
      expect(page.looks()).toEqual(live.looks())
    }
  }, 300_000)
})
