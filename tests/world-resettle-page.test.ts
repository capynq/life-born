import { beforeAll, describe, expect, test } from 'bun:test'
import { chainBefore, chainOf, headRowOf, type ChainNames } from '../src/app/worldChain'
import { RETURNED_COPY } from '../src/app/worldChain.constants'
import { earlierOf } from '../src/app/worldEarlier'
import { EarlierRuins, ruinsOfPictures } from '../src/app/worldEarlierRuins'
import { RailWorlds } from '../src/app/railWorlds'
import { WorldViews } from '../src/app/worldViews'
import { WorldWatch, type WorldRow } from '../src/app/worldWatch'
import { WORLD_ROW_NAMES } from '../src/features/worlds/frame'
import { recordOfCiv, worldsStateOf } from '../src/features/worlds/state'
import { RECORD_ID_BASE } from '../src/features/worlds/types'
import { drawWorldMarks, type MarkGrid } from '../src/render/worldMarks'
import { STAGE } from '../src/systems/civ/config'
import { homeWorldLost } from '../src/systems/civ/hooks'
import { worldSafe } from '../src/systems/civ/seat'
import { SNAP, WORLD } from '../src/systems/world/config'
import { takeSnapshot, unpack } from '../src/systems/world/snapshot'
import type { City } from '../src/systems/world/types'
import type { SimHost } from '../src/worker/simHost'
import { WorldTablesStore } from '../src/worker/worldTables'
import { worldOf } from './helpers/civSim'
import { leapYear, newRun, tickByTick } from './helpers/worldRun'
import { homeSetUp, plainTo, recordsOf } from './helpers/worldSim'

/* LB-133: a people back on the birth world it lost, on the page: two records of one civ in a chain, told apart by record id, and the towns that fell with the world shown as ruins under the fresh record. */
const TIMEOUT = 300_000
const FRESH = RECORD_ID_BASE

function row(over: Partial<WorldRow>): WorldRow {
  const r = Object.fromEntries(WORLD_ROW_NAMES.map((n) => [n, n === 'ended' || n === 'prev' ? -1 : 0])) as WorldRow
  return { ...r, rec: over.civ ?? 0, ...over }
}

const names: ChainNames = { name: (civ) => `P${civ}`, born: (civ) => civ * 10, lives: () => true }
const lost = row({ civ: 4, sysId: 5, slot: 2, ended: 300, era: 6, countries: 0, cities: 0, year: 300 })
const back = row({ civ: 4, rec: FRESH, sysId: 5, slot: 2, prev: 4, era: 0, year: 0 })

describe('two records of one people in a chain', () => {
  test('the head is the fresh record, and the lost one is returned to, not away', () => {
    for (const rows of [[lost, back], [back, lost]]) {
      expect(headRowOf(rows, 5, 2)?.rec).toBe(FRESH)
      expect(chainOf(rows, 5, 2, names).map((l) => [l.rec, l.civ, l.live, l.away, l.returned])).toEqual([[4, 4, false, false, true], [FRESH, 4, true, false, false]])
      expect(chainBefore(rows, FRESH, names).map((l) => l.rec)).toEqual([4])
      expect(chainBefore(rows, 4, names)).toEqual([])
    }
    expect(chainOf([lost], 5, 2, names).map((l) => [l.away, l.returned])).toEqual([[true, false]])
  })

  test('lost again, the second record is where they rose and the first is still one they came back from', () => {
    const rows = [lost, { ...back, ended: 900 }]
    expect(chainOf(rows, 5, 2, names).map((l) => [l.rec, l.away, l.returned])).toEqual([[4, false, true], [FRESH, true, false]])
    expect(headRowOf(rows, 5, 2)?.rec).toBe(FRESH)
  })

  test('the strip says they lost the world and came back, and names the people between when there was one', () => {
    const [first] = earlierOf(chainBefore([lost, back], FRESH, names), () => null, 'P4')
    expect([first.rec, first.civ]).toEqual([4, 4])
    expect(first.tip).toBe(`The P4 ${RETURNED_COPY.lived}`)
    expect(first.nextTip).toBe(RETURNED_COPY.next('P4'))
    const between = row({ civ: 9, sysId: 5, slot: 2, ended: 700, prev: 4 })
    const three = earlierOf(chainBefore([lost, between, { ...back, prev: 9 }], FRESH, names), () => null, 'P4')
    expect(three.map((p) => p.nextTip)).toEqual(['After the P4, the P9', 'After the P9, the P4'])
  })

  test('the ruins under the fresh record come from every record before it, another people between them too, while the shared rule keeps them; a cut-down or bare record is not asked for', () => {
    const between = row({ civ: 9, sysId: 5, slot: 2, ended: 700, prev: 4, ruins: 3 })
    const head = { ...back, prev: 9 }
    const askedFor = (rows: WorldRow[], year: number): number[] => {
      const asks: number[] = []
      new EarlierRuins({ snapshotsOf: () => null, lookBack: (rec) => asks.push(rec) }).under(head, rows, year, 0)
      return asks
    }
    const old = { ...lost, ruins: 5 }
    expect(askedFor([old, between, head], 800)).toEqual([9, 4])
    expect(askedFor([old, between, head], 300 + WORLD.ruinFadeYears)).toEqual([9])
    expect(askedFor([{ ...old, bits: 16 }, { ...between, ruins: 0 }, head], 800)).toEqual([])
  })

  test('the rail reads the fresh record and is not held back by the lost one', () => {
    const rail = new RailWorlds()
    expect(rail.of(4, [{ ...lost, ended: -1, cities: 40 }])?.cities).toBe(40)
    expect(rail.of(4, [lost, back])).toEqual({ era: 0, countries: 0, cities: 0, year: 0 })
  })
})

interface Taken {
  host: SimHost
  store: WorldTablesStore
  asked: number[]
  views: WorldViews
  /* The ruins the lost record holds, from the sim (at most WORLD.ruinsKept). */
  cities: City[]
  civ: number
  place: { sysId: number; slot: number }
  lostYear: number
  year: { now: number }
  step(n?: number): void
}

let t: Taken

beforeAll(() => {
  const { host } = homeSetUp()
  plainTo(host, host.region.steps + 900)
  const w = worldOf(host)
  const first = recordsOf(host).find((r) => w.civs[r.civ].stage >= STAGE.starfaring && w.civs[r.civ].stage !== STAGE.ended && r.world.cities.some((c) => c.diedAt < 0))!
  const civ = w.civs[first.civ]
  const store = new WorldTablesStore()
  const asked: number[] = []
  const year = { now: 0 }
  const place = { sysId: first.key.sysId, slot: first.key.slot }
  const views = new WorldViews({
    seed: host.region.seed,
    client: { worlds: store, watchWorld: (world) => host.handle({ type: 'watchWorld', world }) },
    watchedCiv: () => -1,
    placeOf: () => null,
    lookBack: (rec) => {
      asked.push(rec)
      host.handle({ type: 'worldLookBack', civ: rec })
    },
    civYear: () => year.now,
    lives: () => true,
  })
  let tick = 0
  const step = (n = 1): void => {
    for (let k = 0; k < n; k++) {
      const frame = host.snapshot().frame
      store.take(frame)
      views.sync(place, tick++ * 0.1)
    }
  }
  const lostYear = w.civYear
  homeWorldLost(w, civ.id, lostYear, null)
  w.script!(w, lostYear, civ.id)
  worldSafe(w, civ, lostYear + 5, true)
  w.script!(w, lostYear + 5, civ.id)
  host.region.step()
  year.now = w.civYear
  step(60)
  t = { host, store, asked, views, cities: first.world.cities.slice(), civ: civ.id, place, lostYear, year, step }
}, TIMEOUT)

describe('the ruins under a resettled head, from real tables', () => {
  const rows = (): readonly WorldRow[] => t.views.watch.rows

  test('the world is read by its fresh record, and the lost one is asked for by its own record id', () => {
    const head = t.views.watch.rowOf(t.place.sysId, t.place.slot)!
    expect([head.civ, head.rec, head.prev, head.ended]).toEqual([t.civ, FRESH, t.civ, -1])
    expect(t.views.watch.homeOfCiv(t.civ)).toEqual(t.place)
    expect(t.views.mapOf(t.place)?.rec).toBe(FRESH)
    expect(t.asked).toEqual([t.civ])
    t.views.lookBack(FRESH)
    t.step(2)
    expect(t.asked).toEqual([t.civ, FRESH])
    expect(t.views.snapshotsOf(FRESH)?.civ).toBe(FRESH)
    expect(t.views.snapshotsOf(t.civ)?.snaps.length).toBeGreaterThan(0)
    expect(recordOfCiv(worldsStateOf(t.host.region), t.civ)?.rid).toBe(FRESH)
  })

  test('its ground holds the ruins the lost record keeps, as many as the sim counts, each where a town stood', () => {
    const map = t.views.mapOf(t.place)!
    const row = rows().find((r) => r.rec === t.civ)!
    const earlier = map.earlier ?? []
    expect(row.ruins).toBe(t.cities.length)
    expect(earlier.length).toBeGreaterThan(0)
    expect(earlier.length).toBeLessThanOrEqual(row.ruins)
    const fell = t.cities.filter((c) => c.diedAt === t.lostYear)
    expect(earlier.filter((r) => r.diedAt === t.lostYear).length).toBe(fell.length)
    const stood = new Set(unpack(t.views.snapshotsOf(t.civ)!.snaps.at(-1)!).towns.map((town) => town.region))
    expect(earlier.every((r) => stood.has(r.region))).toBe(true)
    /* 160 towns stood and the sim keeps 64 of them: the pictures hold no city id, so the page's 64 are its best reading of the last founded (50 of the sim's own here; the largest first would give 16). */
    expect([stood.size, row.ruins]).toEqual([WORLD.citiesAlive, WORLD.ruinsKept])
    const kept = new Set(fell.map((c) => c.region))
    expect(earlier.filter((r) => kept.has(r.region)).length).toBeGreaterThanOrEqual(48)
    for (const r of earlier) {
      expect(r.ruin).toBe(true)
      expect(r.diedAt).toBeLessThanOrEqual(t.lostYear)
      expect(map.land.cellRegion[r.cell]).toBe(r.region)
    }
    expect(map.towns).toEqual([])
    expect([map.living, map.ruins]).toEqual([0, earlier.length])
  })

  test('the world opens in Cities, its card counts them, and the globe draws a cross for each in Cities only', () => {
    const map = t.views.mapOf(t.place)!
    expect(t.views.currentView).toBe('cities')
    const card = t.views.cardFor(t.place)!
    expect([card.ruins, card.note, card.ended]).toEqual([map.ruins, null, false])
    const { cols, rows: high } = map.land
    const drawn = (view: 'countries' | 'cities'): number => {
      const n = cols * high
      const g: MarkGrid = { stride: cols, index: new Uint8Array(n), cell: new Int32Array(n), lit: new Float32Array(n).fill(1), owner: new Uint8Array(n), x0: 0, y0: 0, x1: cols - 1, y1: high - 1, phX: 0, phY: 0, emissive: null }
      drawWorldMarks(g, map, (c, out) => Object.assign(out, { x: c % cols, y: Math.floor(c / cols), front: true, lit: 1 }), { view, radius: 60 })
      return g.index.filter((v) => v !== 0).length
    }
    expect(drawn('cities')).toBeGreaterThan(0)
    expect(drawn('countries')).toBe(0)
  })

  test('they go when the shared rule says so, and nothing more is asked', () => {
    const asks = t.asked.length
    const now = t.year.now
    t.year.now = t.lostYear + WORLD.ruinFadeYears - 1
    t.step(2)
    expect(t.views.mapOf(t.place)!.ruins).toBeGreaterThan(0)
    t.year.now = t.lostYear + WORLD.ruinFadeYears
    t.step(2)
    expect(t.views.mapOf(t.place)!.ruins).toBe(0)
    expect(t.views.currentView).toBe('natural')
    t.year.now = now
    t.step(2)
    expect(t.views.mapOf(t.place)!.ruins).toBeGreaterThan(0)
    expect(t.asked.length).toBe(asks)
  })

  test('an answer without its end picture is asked for again; a first people is never asked for', () => {
    const snaps = t.views.snapshotsOf(t.civ)!
    expect(ruinsOfPictures(snaps.snaps.slice(0, -1))).toBeNull()
    const asks: number[] = []
    const ruins = new EarlierRuins({ snapshotsOf: () => ({ ...snaps, snaps: snaps.snaps.slice(0, -1) }), lookBack: (rec) => asks.push(rec) })
    const head = rows().find((r) => r.rec === FRESH)!
    for (const wall of [0, 100, 1999, 2000]) {
      expect(ruins.under(head, rows(), t.year.now, wall)).toEqual([])
    }
    expect(asks).toEqual([t.civ, t.civ])
    const other = rows().find((r) => r.rec === r.civ && r.civ !== t.civ)!
    ruins.under(other, rows(), t.year.now, 9000)
    expect(asks.length).toBe(2)
    expect(new WorldWatch({ worlds: t.store, watchWorld: () => undefined }).rows.length).toBe(rows().length)
  })
})

describe('the ruins an end picture gives, against the model', () => {
  test('towns standing at the end fell that year; an older ruin is never dated later than it fell, and one with no picture to date it is left out', () => {
    let older = 0
    let dated = 0
    for (const seed of [1, 2, 3, 4, 7]) {
      const run = newRun('temperate', seed)
      const end = leapYear('temperate', seed) + 1
      tickByTick(run, end)
      const s = run.world
      takeSnapshot(s, run.land, SNAP.end, end)
      const cities = s.cities.map((c) => ({ ...c }))
      const out = ruinsOfPictures(s.snaps.era)!
      const standing = cities.filter((c) => c.diedAt < 0)
      const fell = cities.filter((c) => c.diedAt >= 0)
      expect(out.slice(0, standing.length).map((r) => r.region).sort()).toEqual(standing.map((c) => c.region).sort())
      expect(out.slice(0, standing.length).every((r) => r.diedAt === end)).toBe(true)
      const old = out.slice(standing.length)
      expect(old.length).toBeLessThanOrEqual(fell.length)
      for (const r of old) {
        expect(fell.some((c) => c.region === r.region && c.purpose === r.purpose && c.eraNow === r.era && c.diedAt >= r.diedAt)).toBe(true)
      }
      expect(out.map((r) => r.diedAt)).toEqual(out.map((r) => r.diedAt).sort((a, b) => b - a))
      older += fell.length
      dated += old.length
    }
    expect(older).toBeGreaterThan(0)
    expect(dated).toBeGreaterThan(0)
  })
})
