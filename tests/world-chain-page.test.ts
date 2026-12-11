import { beforeAll, describe, expect, test } from 'bun:test'
import { chainBefore, chainOf, headRowOf, isCompact, type ChainNames } from '../src/app/worldChain'
import { EARLIER_MAX, earlierOf, pastNow } from '../src/app/worldEarlier'
import { WorldLands } from '../src/app/worldLands'
import { LookBackQueue } from '../src/app/worldLookBackQueue'
import { ruinsOfRow, ruinsShownIn } from '../src/app/worldRuins'
import { WorldViews } from '../src/app/worldViews'
import { WorldWatch, type WorldRow, type WorldWatchSource } from '../src/app/worldWatch'
import { WORLD_CITY_COLUMNS, WORLD_CITY_NAMES, WORLD_ROW_NAMES } from '../src/features/worlds/frame'
import { ENDED_WORLDS_KEPT } from '../src/features/worlds/types'
import { buildWorldMap } from '../src/render/worldMap'
import { pastCounts, pastWorldMap } from '../src/render/worldPast'
import { SNAP, WORLD } from '../src/systems/world/config'
import { unpack } from '../src/systems/world/snapshot'
import type { SimHost } from '../src/worker/simHost'
import type { FrameData } from '../src/worker/protocol'
import { ANSWERS_KEPT, WorldTablesStore } from '../src/worker/worldTables'
import type { TestHome } from './helpers/civSim'
import { chainStart, drive } from './helpers/worldChain'

const TIMEOUT = 600_000
const names: ChainNames = { name: (civ) => `P${civ}`, born: (civ) => (civ === 99 ? Number.NaN : civ * 10) }

function row(over: Partial<Record<(typeof WORLD_ROW_NAMES)[number], number>>): WorldRow {
  const out = {} as WorldRow
  WORLD_ROW_NAMES.forEach((name) => (out[name] = over[name] ?? (name === 'ended' || name === 'prev' ? -1 : 0)))
  return out
}

describe('the chain of a world (LB-132 slice B, page)', () => {
  const rows = [
    row({ civ: 1, sysId: 5, slot: 2, ended: 100, prev: -1, bits: 16 }),
    row({ civ: 4, sysId: 5, slot: 2, ended: 300, prev: 1, bits: 16 }),
    row({ civ: 7, sysId: 5, slot: 2, ended: -1, prev: 4 }),
    row({ civ: 2, sysId: 6, slot: 0, ended: 50, prev: -1 }),
    row({ civ: 3, sysId: 6, slot: 1, ended: -1, prev: -1 }),
  ]

  test('the peoples of a world come oldest first from the living record, each with its name, years and cut-down state', () => {
    const chain = chainOf(rows, 5, 2, names)
    expect(chain.map((l) => l.civ)).toEqual([1, 4, 7])
    expect(chain.map((l) => l.name)).toEqual(['P1', 'P4', 'P7'])
    expect(chain.map((l) => l.founded)).toEqual([10, 40, 70])
    expect(chain.map((l) => l.ended)).toEqual([100, 300, -1])
    expect(chain.map((l) => l.live)).toEqual([false, false, true])
    expect(chain.map((l) => l.compact)).toEqual([true, true, false])
    expect(isCompact(rows[0])).toBe(true)
  })

  test('a world with no living people reads from the latest ended record; a world of one people is a chain of one', () => {
    expect(chainOf(rows.slice(0, 2), 5, 2, names).map((l) => l.civ)).toEqual([1, 4])
    expect(chainOf(rows, 6, 0, names).map((l) => l.civ)).toEqual([2])
    expect(chainOf(rows, 6, 1, names).map((l) => l.civ)).toEqual([3])
    expect(chainOf(rows, 9, 9, names)).toEqual([])
  })

  test('the peoples before a civ stop at the first, and a first people has none', () => {
    expect(chainBefore(rows, 7, names).map((l) => l.civ)).toEqual([1, 4])
    expect(chainBefore(rows, 4, names).map((l) => l.civ)).toEqual([1])
    expect(chainBefore(rows, 1, names)).toEqual([])
    expect(chainBefore(rows, 42, names)).toEqual([])
  })

  test('a founding year the page does not hold is NaN, a link to a missing record or a cycle ends the walk', () => {
    expect(chainOf([row({ civ: 99, sysId: 1, slot: 0, ended: 5 })], 1, 0, names)[0].founded).toBeNaN()
    const lost = [row({ civ: 8, sysId: 1, slot: 0, ended: -1, prev: 55 })]
    expect(chainOf(lost, 1, 0, names).map((l) => l.civ)).toEqual([8])
    const loop = [row({ civ: 1, sysId: 1, slot: 0, ended: 5, prev: 2 }), row({ civ: 2, sysId: 1, slot: 0, ended: 9, prev: 1 })]
    expect(chainOf(loop, 1, 0, names).length).toBe(2)
    const other = [row({ civ: 1, sysId: 1, slot: 0, ended: 5 }), row({ civ: 2, sysId: 2, slot: 0, ended: 9, prev: 1 })]
    expect(chainOf(other, 2, 0, names).map((l) => l.civ)).toEqual([2])
  })

  test('the head is the one WorldWatch.rowOf reads', () => {
    const store = new WorldTablesStore()
    store.rowsStamp = 1
    store.rows = Float64Array.from(rows.flatMap((r) => WORLD_ROW_NAMES.map((name) => r[name])))
    const watch = new WorldWatch({ worlds: store, watchWorld: () => undefined })
    for (const [sysId, slot] of [[5, 2], [6, 0], [6, 1]]) {
      expect(headRowOf(watch.rows, sysId, slot)?.civ).toBe(watch.rowOf(sysId, slot)?.civ)
    }
  })
})

describe('the ruins a page shows of an ended world', () => {
  const city = (diedAt: number): number[] => WORLD_CITY_NAMES.map((n) => (n === 'diedAt' ? diedAt : 0))
  const table = Float64Array.from([city(-1), city(100), city(5e5), city(2e6)].flat())

  test('the rows of a city table count only the ruins the sim keeps at that civ year', () => {
    expect(table.length).toBe(4 * WORLD_CITY_COLUMNS)
    expect(ruinsShownIn(table, 1e6)).toBe(3)
    expect(ruinsShownIn(table, 1e6 + 100)).toBe(2)
    expect(ruinsShownIn(table, 1e6 + 5e5)).toBe(1)
    expect(ruinsShownIn(table, 5e9)).toBe(0)
    expect(ruinsShownIn(new Float64Array(0), 0)).toBe(0)
  })

  test("a row alone gives all of a living world's ruins, none of a cut-down record's, and none once the ending itself has faded", () => {
    expect(ruinsOfRow(row({ ruins: 9, ended: -1 }), 5e9)).toBe(9)
    expect(ruinsOfRow(row({ ruins: 9, ended: 100 }), 100 + WORLD.ruinFadeYears - 1)).toBe(9)
    expect(ruinsOfRow(row({ ruins: 9, ended: 100 }), 100 + WORLD.ruinFadeYears)).toBe(0)
    expect(ruinsOfRow(row({ ruins: 9, ended: 100, bits: 16 }), 101)).toBe(0)
  })
})

describe('the look-back asks and answers', () => {
  test('one ask is in flight at a time, the next goes when its answer comes, a lost ask times out, and a civ is not queued twice', () => {
    const sent: number[] = []
    const serial = new Map<number, number>()
    let now = 0
    const queue = new LookBackQueue({ serialOf: (c) => serial.get(c) ?? 0 }, (c) => sent.push(c), () => now)
    queue.ask(1)
    queue.ask(2)
    queue.ask(2)
    queue.ask(1)
    expect(sent).toEqual([1])
    queue.pump()
    expect(sent).toEqual([1])
    serial.set(1, 1)
    queue.pump()
    expect(sent).toEqual([1, 2])
    now = 5000
    queue.pump()
    expect(queue.busy).toBe(false)
    queue.ask(2)
    expect(sent).toEqual([1, 2, 2])
  })

  test('the store keeps each civ its own answer, the last of all in `snapshots`, and drops the oldest past its cap', () => {
    const store = new WorldTablesStore()
    const answer = (civ: number): FrameData => ({ worldStamp: 0, worldRows: new Float64Array(0), worldDetailStamp: 0, worldDetailCiv: -1, worldRegions: new Float64Array(0), worldSnapCiv: civ, worldSnapshots: new TextEncoder().encode(JSON.stringify({ civ, snaps: [{ year: civ, kind: SNAP.era, era: 0, stage: 0, ticks: 0, data: '' }] })) }) as unknown as FrameData
    store.take(answer(3))
    store.take(answer(5))
    expect(store.snapshotsOf(3)?.civ).toBe(3)
    expect(store.snapshotsOf(5)?.civ).toBe(5)
    expect(store.snapshots?.civ).toBe(5)
    expect(store.snapshotsOf(4)).toBeNull()
    const first = store.serialOf(3)
    store.take(answer(3))
    expect(store.serialOf(3)).toBeGreaterThan(first)
    for (let civ = 100; civ < 100 + ANSWERS_KEPT; civ++) {
      store.take(answer(civ))
    }
    expect(store.snapshotsOf(3)).toBeNull()
    expect(store.snapshotsOf(5)).toBeNull()
    expect(store.snapshotsOf(100 + ANSWERS_KEPT - 1)).not.toBeNull()
  })
})

interface Taken {
  host: SimHost
  homes: TestHome[]
  store: WorldTablesStore
  frame(): FrameData
  look(civ: number): void
  watch(home: TestHome): void
}

function rowsOf(store: WorldTablesStore): WorldRow[] {
  return new WorldWatch({ worlds: store, watchWorld: () => undefined }).rows.slice()
}

/* The two-people world of the chain fixture, stopped at step 24 (a civ 2 that ended at step 16 still holds its ruins, civs 0 and 1 are cut down, a second people of home 0 lives) and at step 27 (civ 2 cut down too). */
describe('a world with two peoples, from real tables', () => {
  let at24: Taken
  let at27: Taken

  function take(host: SimHost, homes: TestHome[]): Taken {
    const store = new WorldTablesStore()
    const t: Taken = {
      host,
      homes,
      store,
      frame: () => {
        host.region.step()
        const frame = host.snapshot().frame
        store.take(frame)
        return frame
      },
      look: (civ) => host.handle({ type: 'worldLookBack', civ }),
      watch: (home) => host.handle({ type: 'watchWorld', world: { sysId: home.sysId, slot: home.slot } }),
    }
    return t
  }

  beforeAll(() => {
    const young = chainStart(ENDED_WORLDS_KEPT)
    drive(young.host, young.homes, young.start, 0, 24)
    at24 = take(young.host, young.homes)
    at24.frame()
    const old = chainStart(ENDED_WORLDS_KEPT)
    drive(old.host, old.homes, old.start, 0, 27)
    at27 = take(old.host, old.homes)
    at27.frame()
    for (const civ of [0, 6]) {
      at27.look(civ)
      at27.frame()
    }
  }, TIMEOUT)

  test('the rows give home 0 two peoples, the first cut down, and a dead world of one people', () => {
    const rows = rowsOf(at27.store)
    const home0 = at27.homes[0]
    const chain = chainOf(rows, home0.sysId, home0.slot, names)
    expect(chain.map((l) => l.civ)).toEqual([0, 6])
    expect(chain.map((l) => [l.live, l.compact])).toEqual([[false, true], [true, false]])
    expect(chainBefore(rows, 6, names).map((l) => l.civ)).toEqual([0])
    const home1 = at27.homes[1]
    const dead = chainOf(rows, home1.sysId, home1.slot, names)
    expect(dead.map((l) => [l.civ, l.live, l.compact])).toEqual([[1, false, true]])
    expect(headRowOf(rows, home1.sysId, home1.slot)?.civ).toBe(1)
  })

  test("an earlier people's strip segments are its era pictures and its end, each pointing at its own snapshot, and a people with no answer has none", () => {
    const rows = rowsOf(at27.store)
    const links = chainBefore(rows, 6, names)
    const peoples = earlierOf(links, (civ) => at27.store.snapshotsOf(civ)?.snaps ?? null)
    expect(peoples.length).toBe(1)
    const [first] = peoples
    expect(first.civ).toBe(0)
    expect(first.name).toBe('P0')
    const snaps = at27.store.snapshotsOf(0)!.snaps
    expect(first.eras.length).toBeGreaterThan(1)
    expect(new Set(first.eras.map((e) => e.key)).size).toBe(first.eras.length)
    for (const era of first.eras) {
      expect(era.civ).toBe(0)
      expect([SNAP.era as number, SNAP.end as number]).toContain(snaps[era.index].kind)
      expect(era.tip.startsWith('The P0:')).toBe(true)
    }
    expect(snaps[first.eras.at(-1)!.index].kind).toBe(SNAP.end)
    const indices = first.eras.map((e) => e.index)
    expect(indices).toEqual([...indices].sort((a, b) => a - b))
    const lastEra = first.eras.filter((e) => snaps[e.index].kind === SNAP.era).at(-1)!
    expect(first.peak).toEqual(lastEra)
    expect(first.tip).toContain(', up to ')
    expect(first.nextTip).toBe('After the P0, others')
    expect(earlierOf(links, () => null, 'P6')[0].nextTip).toBe('After the P0, the P6')
    expect(earlierOf(links, () => null)[0].peak).toBeNull()
    expect(earlierOf(links, () => null)[0].eras).toEqual([])
    expect(earlierOf(chainBefore(rows, 0, names), () => null)).toEqual([])
  })

  test(`at most ${EARLIER_MAX} earlier peoples are shown, the most recent`, () => {
    const many = Array.from({ length: EARLIER_MAX + 3 }, (_, k) => ({ civ: k, name: `P${k}`, founded: 0, ended: 1, live: false, compact: true, sysId: 1, slot: 0, stamp: '' }))
    const out = earlierOf(many, () => null)
    expect(out.length).toBe(EARLIER_MAX)
    expect(out[0].civ).toBe(3)
  })

  test("the look-back of an earlier people draws on a stand-in palette and its own civ, with counts from its snapshot", () => {
    const home0 = at27.homes[0]
    const rows = rowsOf(at27.store)
    const head = headRowOf(rows, home0.sysId, home0.slot)!
    const lands = new WorldLands(at27.host.region.seed)
    let frame = 0
    let land = lands.landOf(head, frame++)
    while (land === null) {
      land = lands.landOf(head, frame++)
    }
    const detail = at27.store.detail
    const now = buildWorldMap({ civ: head.civ, seed: land.seed, era: head.era, stage: head.stage, regions: detail?.regions ?? new Float64Array(0), countries: new Float64Array(0), cities: new Float64Array(0), wars: new Float64Array(0) }, land)
    const stand = pastNow(now, 0)
    expect(stand.civ).toBe(0)
    expect(stand.countries).toEqual([])
    expect(Math.max(...stand.colour)).toBeLessThan(WORLD.palette)
    const snaps = at27.store.snapshotsOf(0)!.snaps
    const index = snaps.findIndex((s) => s.kind === SNAP.era && unpack(s).owner.some((o) => o !== 255))
    for (const snap of index >= 0 ? [snaps[index]] : snaps.slice(0, 1)) {
      const past = unpack(snap)
      const map = pastWorldMap(past, stand, land)
      expect(map.civ).toBe(0)
      expect(map.alive).toBe(pastCounts(past).countries)
    }
  })

  test('an ended record keeps its ruins on the page while they are young, and the map and the card drop them once they fade; a cut-down record draws and counts none', () => {
    const t = at24
    const home2 = t.homes[2]
    t.watch(home2)
    t.frame()
    const rows = rowsOf(t.store)
    const mine = rows.find((r) => r.civ === 2)!
    expect(mine.ended).toBeGreaterThanOrEqual(0)
    expect(isCompact(mine)).toBe(false)
    expect(mine.ruins).toBeGreaterThan(0)
    const client: WorldWatchSource = { worlds: t.store, watchWorld: () => undefined }
    let year = t.frame().worldYear
    const views = new WorldViews({ seed: t.host.region.seed, client, watchedCiv: () => -1, placeOf: () => null, civYear: () => year })
    const place = { sysId: home2.sysId, slot: home2.slot }
    let ticks = 0
    const settle = (): void => {
      for (let k = 0; k < 40; k++) {
        views.sync(place, ticks++)
      }
    }
    settle()
    const young = views.mapOf(place)!
    expect(young.ruins).toBeGreaterThan(0)
    expect(views.cardFor(place)?.ruins).toBe(young.ruins)
    expect(young.towns.filter((town) => town.ruin).length).toBe(young.ruins)
    year = mine.ended + WORLD.ruinFadeYears
    settle()
    const faded = views.mapOf(place)!
    expect(faded).not.toBe(young)
    expect(faded.ruins).toBe(0)
    expect(faded.towns.filter((town) => town.ruin).length).toBe(0)
    expect(views.cardFor(place)?.ruins).toBe(0)
  }, TIMEOUT)

  test('a dead world whose record is cut down reads true: no living numbers, no ruins, no stale towns, and an honest note', () => {
    const t = at27
    const home1 = t.homes[1]
    t.watch(home1)
    t.frame()
    t.frame()
    const rows = rowsOf(t.store)
    const mine = rows.find((r) => r.civ === 1)!
    expect(isCompact(mine)).toBe(true)
    expect([mine.countries, mine.cities, mine.ruins, mine.pop]).toEqual([0, 0, 0, 0])
    const client: WorldWatchSource = { worlds: t.store, watchWorld: () => undefined }
    const civYear = t.frame().worldYear
    const views = new WorldViews({ seed: t.host.region.seed, client, watchedCiv: () => -1, placeOf: () => null, civYear: () => civYear })
    const place = { sysId: home1.sysId, slot: home1.slot }
    let ticks = 0
    for (let k = 0; k < 40; k++) {
      views.sync(place, ticks++)
    }
    const map = views.mapOf(place)
    expect(map).not.toBeNull()
    expect(map!.towns).toEqual([])
    expect([map!.alive, map!.living, map!.ruins]).toEqual([0, 0, 0])
    const card = views.cardFor(place)!
    expect([card.countries, card.cities, card.ruins, card.wars, card.ended]).toEqual([0, 0, 0, 0, true])
    expect(card.note).toContain('long gone')
    expect(views.currentView).toBe('natural')
    expect(card.largest).toEqual([])
  }, TIMEOUT)
})
