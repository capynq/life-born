import { describe, expect, test } from 'bun:test'
import { laterWorld, RailWorlds } from '../src/app/railWorlds'
import { chronicleOf, moreText, thinChronicle, type ChronicleItem, type ChronicleNames } from '../src/app/worldChronicle'
import { bandText, laneLeftOf, sinceText } from '../src/app/worldStrip'
import type { WorldRow } from '../src/app/worldWatch'
import { WORLD_ROW_NAMES } from '../src/features/worlds/frame'
import { pastCounts, pastWorldMap } from '../src/render/worldPast'
import type { WorldMap } from '../src/render/worldMap'
import { LOG, NONE, WORLD } from '../src/systems/world/config'
import { MARK, type PastWorld } from '../src/systems/world/snapshot'

const NAMES: ChronicleNames = {
  country: (id) => ['Aro', 'Bel', 'Cim', 'Dor'][id] ?? '',
  city: (id) => ['Ost', 'Pell'][id] ?? '',
  cityAt: (region) => (region === 5 ? 'Pell' : ''),
}

function log(rows: number[][]): Float64Array {
  return new Float64Array(rows.flat())
}

describe('the world chronicle read from the log', () => {
  test('a war and its peace are one picture with its length and result; an unmatched peace stands alone', () => {
    const items = chronicleOf(log([[100, LOG.warBegun, 0, 1, -1], [150, LOG.warEnded, 1, 0, 3], [200, LOG.warEnded, 2, 3, 0]]), NAMES)
    expect(items.map((i) => i.kind)).toEqual(['war', 'peace'])
    expect(items[0].text).toBe('War: Aro against Bel; 50 years, Bel came out ahead')
    expect(items[1].text).toBe('Peace between Cim and Dor: neither side gained')
  })

  test('each kind reads its own fields; the leap and the end have pictures; other stage rows, ordinary foundings and towns taken are left out', () => {
    const items = chronicleOf(
      log([
        [1, LOG.founded, 0, -1, 0],
        [2, LOG.firstCity, 1, 0, 5],
        [3, LOG.founded, 2, 0, 0],
        [4, LOG.breakup, 0, 3, 0],
        [5, LOG.union, 0, 1, 0],
        [6, LOG.collapse, 0, 2, 0],
        [7, LOG.capitalMoved, 1, 0, 5],
        [8, LOG.plague, 0, 0, 5],
        [9, LOG.fall, 12, 2, 0],
        [10, LOG.worldGov, 3, 4, 0],
        [11, LOG.stage, 3, 2, 0],
        [11.5, LOG.stage, 4, 3, 0],
        [12, LOG.cityTaken, 1, 0, 5],
        [13, LOG.ended, 0, 0, 0],
      ]),
      NAMES,
    )
    expect(items.map((i) => [i.kind, i.text])).toEqual([
      ['firstCity', 'The first city: Pell'],
      ['breakaway', 'Cim broke away from Aro'],
      ['breakaway', 'Dor broke away from Aro'],
      ['union', 'Bel joined Aro'],
      ['collapse', 'Aro collapsed into 3 pieces'],
      ['capital', 'Bel moved its capital to Pell'],
      ['plague', 'Plague broke out near Pell'],
      ['fall', 'The Fall: 2 countries ended, 12 towns left in ruins'],
      ['worldGov', 'Dor: one government for the whole world'],
      ['leap', 'The leap: they went to the stars'],
      ['ended', 'Their world’s story ended'],
    ])
  })
})

function item(kind: ChronicleItem['kind'], year: number, rank: number): ChronicleItem {
  return { key: `${kind}${year}`, kind, icon: 'war', year, rank, text: kind }
}

describe('thinning the pictures', () => {
  test('the most important kind keeps its place, then the newest; the rest fold into the nearest kept picture', () => {
    const items = [item('war', 10, 2), item('collapse', 11, 8), item('peace', 12, 1), item('war', 50, 2), item('war', 52, 2), item('union', 90, 6)]
    const placed = thinChronicle(items, (year) => year / 100, 200, 20)
    expect(placed.map((p) => p.item.key)).toEqual(['collapse11', 'war52', 'union90'])
    expect(placed[0].more.map((m) => m.key)).toEqual(['war10', 'peace12'])
    expect(placed[1].more.map((m) => m.key)).toEqual(['war50'])
    expect(moreText(placed[0].more)).toBe(' (and 1 war, 1 peace nearby)')
    expect(moreText([])).toBe('')
  })

  test('a picture that would stand under the war mark folds into its neighbour', () => {
    const items: ChronicleItem[] = [10, 50].map((year) => ({ key: `k${year}`, kind: 'war', icon: 'war', year, rank: 2, text: '' }))
    const placed = thinChronicle(items, (year) => year / 100, 200, 20, 0.52)
    expect(placed.map((p) => p.item.year)).toEqual([10])
    expect(placed[0].more.map((m) => m.year)).toEqual([50])
  })

  test('items with no place on the track are left out, and kept pictures are at least the room apart', () => {
    const items = Array.from({ length: 40 }, (_, k) => item('war', k, 2))
    const placed = thinChronicle(items, (year) => (year < 5 ? null : year / 40), 400, 20)
    expect(placed.every((p) => p.item.year >= 5)).toBe(true)
    for (let k = 1; k < placed.length; k++) {
      expect((placed[k].left - placed[k - 1].left) * 400).toBeGreaterThanOrEqual(20)
    }
    expect(placed.reduce((n, p) => n + 1 + p.more.length, 0)).toBe(35)
  })
})

describe('the strip axis', () => {
  test('a year falls in its stage block, and an open stage takes its start from the log', () => {
    const axis = [
      { stage: 0, left: 0, right: 0.5, from: 0, to: 100 },
      { stage: 1, left: 0.5, right: 1, from: Number.NaN, to: Number.NaN },
    ]
    const at = laneLeftOf(axis, new Map([[1, 100]]))
    expect(at(-5)).toBeNull()
    expect(at(50)).toBe(0.25)
    expect(at(150)).toBe(0.75)
  })

  test('years read in their own scale', () => {
    expect(sinceText(2130)).toBe('2,130 yr')
    expect(sinceText(21_000)).toBe('21 kyr')
    expect(sinceText(2_100_000)).toBe('2.1 Myr')
    expect(bandText(6800, 7783)).toBe('6,800 yr – 7,783 yr')
    expect(bandText(7_500_000, 7_500_980)).toBe('7.5 Myr +980 yr')
    expect(bandText(900, 900)).toBe('900 yr')
  })
})

function row(over: Partial<WorldRow>): WorldRow {
  const r = Object.fromEntries(WORLD_ROW_NAMES.map((n) => [n, n === 'ended' ? -1 : 0])) as WorldRow
  return { ...r, rec: over.civ ?? 0, ...over }
}

describe('the rail world columns', () => {
  test('never step back in time for the same world', () => {
    const a = { era: 2, countries: 4, cities: 10, year: 500 }
    expect(laterWorld(undefined, a)).toBe(a)
    expect(laterWorld(a, { ...a, year: 400, countries: 9 })).toBe(a)
    expect(laterWorld(a, { ...a, year: 600, countries: 3 }).countries).toBe(3)
  })

  test('take each civ’s living world row, and none for a civ with no record', () => {
    const rail = new RailWorlds()
    const rows = [row({ civ: 3, sysId: 9, slot: 1, era: 2, countries: 4, cities: 12, year: 500 }), row({ civ: 4, sysId: 8, slot: 0, ended: 7 })]
    expect(rail.of(3, rows)).toEqual({ era: 2, countries: 4, cities: 12, year: 500 })
    expect(rail.of(3, [row({ civ: 3, sysId: 9, slot: 1, era: 1, countries: 2, cities: 3, year: 450 })])?.countries).toBe(4)
    expect(rail.of(4, rows)).toBeNull()
    expect(rail.of(5, rows)).toBeNull()
  })
})

const R = WORLD.regions

function nowMap(): WorldMap {
  const cells = R * 2
  const land = {
    cellRegion: Uint16Array.from({ length: cells }, (_, c) => c % R),
    hab: Uint8Array.from({ length: cells }, (_, c) => (c < cells - 4 ? 1 : 0)),
    habitable: Uint8Array.from({ length: R }, (_, r) => (r === 0 ? 0 : 1)),
    site: Int32Array.from({ length: R }, (_, r) => r),
  }
  return { version: 3, civ: 7, seed: 11, era: 5, stage: 4, land, ownerCell: new Uint8Array(cells), colour: Uint8Array.from([4, 5, 6]), devast: new Float32Array(R), front: new Uint8Array(R), wars: new Set([1]), towns: [], routes: [], countries: [], cities: [], alive: 3, living: 0, ruins: 0, warList: [] } as unknown as WorldMap
}

describe('a snapshot as a map', () => {
  test('owners, marks and towns of the past year on today’s land and colours', () => {
    const owner = new Uint8Array(R).fill(NONE)
    owner[1] = 2
    owner[2] = 2
    owner[3] = 0
    const marks = new Uint8Array(R)
    marks[2] = MARK.front | MARK.devast
    marks[3] = MARK.plague
    const past: PastWorld = { year: 900, era: 2, stage: 3, kind: 0, owner, marks, towns: [{ region: 1, size: 3, capital: true, ruin: false, purpose: 0, era: 2 }, { region: 4, size: 1, capital: false, ruin: true, purpose: 0, era: 1 }] }
    expect(pastCounts(past)).toEqual({ countries: 2, cities: 1, ruins: 1 })
    const now = nowMap()
    const map = pastWorldMap(past, now)
    expect(map.version).toBeLessThan(0)
    expect([map.era, map.stage, map.alive, map.living, map.ruins]).toEqual([2, 3, 2, 1, 1])
    expect(map.colour).toBe(now.colour)
    expect(map.land).toBe(now.land)
    expect(map.wars.size).toBe(0)
    expect([map.ownerCell[1], map.ownerCell[2], map.ownerCell[3], map.ownerCell[R + 1], map.ownerCell[4]]).toEqual([2, 2, 0, 2, NONE])
    expect([map.front[2], map.front[3], map.devast[2], map.devast[3]]).toEqual([1, 0, 0.5, 0])
    expect(map.towns.map((t) => [t.region, t.cell, t.country, t.capital, t.ruin, t.diedAt])).toEqual([
      [1, 1, 2, true, false, -1],
      [4, 4, NONE, false, true, 900],
    ])
    expect(pastWorldMap(past, now).version).toBeLessThan(map.version)
  })

  test('a region it held that today’s land cannot hold still carries its owner, and its towns stand on one of its cells', () => {
    const owner = new Uint8Array(R).fill(NONE)
    owner[0] = 1
    const past: PastWorld = { year: 50, era: 1, stage: 3, kind: 0, owner, marks: new Uint8Array(R), towns: [{ region: 0, size: 3, capital: true, ruin: false, purpose: 0, era: 1 }] }
    const now = nowMap()
    now.land.site[0] = -1
    const map = pastWorldMap(past, now)
    expect([map.ownerCell[0], map.ownerCell[R]]).toEqual([1, 1])
    expect(map.towns[0].cell).toBeGreaterThanOrEqual(0)
    expect(now.land.cellRegion[map.towns[0].cell]).toBe(0)
    expect(map.towns[0].capital).toBe(true)
  })
})
