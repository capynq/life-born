import { describe, expect, test } from 'bun:test'
import { WorldViews } from '../src/app/worldViews'
import { WorldWatch, type WorldPlace, type WorldWatchSource } from '../src/app/worldWatch'
import { WORLD_ROW_COLUMNS, WORLD_ROW_NAMES } from '../src/features/worlds/frame'
import { cellCodesFor, GlobeDetail } from '../src/render/globeDetail'
import { cellAt } from '../src/render/worldPortrait'
import { generateClimate, generateSurface, representativeTempK, samplePlanet } from '../src/surface'
import { WorldTablesStore } from '../src/worker/worldTables'

type RowIn = Partial<Record<(typeof WORLD_ROW_NAMES)[number], number>>

function rowsOf(rows: RowIn[]): Float64Array {
  const out = new Float64Array(rows.length * WORLD_ROW_COLUMNS)
  rows.forEach((row, r) => WORLD_ROW_NAMES.forEach((name, k) => (out[r * WORLD_ROW_COLUMNS + k] = row[name] ?? (name === 'rec' ? (row.civ ?? 0) : name === 'ended' ? -1 : 0))))
  return out
}

function source(rows: RowIn[]): WorldWatchSource & { sent: (WorldPlace | null)[]; store: WorldTablesStore } {
  const store = new WorldTablesStore()
  store.rows = rowsOf(rows)
  store.rowsStamp = 1
  const sent: (WorldPlace | null)[] = []
  return { worlds: store, store, sent, watchWorld: (world) => void sent.push(world) }
}

const HOME_A = { civ: 3, sysId: 40, slot: 2, countries: 4 }
const HOME_B = { civ: 7, sysId: 90, slot: 1, countries: 2 }

describe('the one sender of the watched world', () => {
  test('watch mode beats the selection, a plain planet watches nothing, and it sends only on a change', () => {
    const s = source([HOME_A, HOME_B])
    const w = new WorldWatch(s)
    expect(w.sync(-1, { sysId: 40, slot: 2 })).toEqual({ sysId: 40, slot: 2 })
    w.sync(-1, { sysId: 40, slot: 2 })
    expect(w.sync(7, { sysId: 40, slot: 2 })).toEqual({ sysId: 90, slot: 1 })
    expect(w.sync(-1, { sysId: 40, slot: 5 })).toBeNull()
    expect(w.sync(-1, null)).toBeNull()
    expect(s.sent).toEqual([{ sysId: 40, slot: 2 }, { sysId: 90, slot: 1 }, null])
  })

  test('a probe pin wins until cleared', () => {
    const s = source([HOME_A, HOME_B])
    const w = new WorldWatch(s)
    w.pin({ sysId: 90, slot: 1 })
    expect(w.sync(3, { sysId: 40, slot: 2 })).toEqual({ sysId: 90, slot: 1 })
    w.pin(undefined)
    expect(w.sync(3, null)).toEqual({ sysId: 40, slot: 2 })
  })

  test('detail is served only for the target and only while it is the target record’s', () => {
    const s = source([HOME_A, HOME_B])
    const w = new WorldWatch(s)
    w.sync(-1, { sysId: 40, slot: 2 })
    const empty = new Float64Array(0)
    s.store.detail = { civ: 7, regions: empty, countries: empty, cities: empty, wars: empty, log: empty }
    expect(w.detailOf(40, 2)).toBeNull()
    s.store.detail = { ...s.store.detail, civ: 3 }
    expect(w.detailOf(40, 2)?.civ).toBe(3)
    expect(w.detailOf(90, 1)).toBeNull()
  })

  test('a world with a living and an ended record reads the living one, as the worker picks it', () => {
    const w = new WorldWatch(source([{ ...HOME_A, civ: 1, ended: 500 }, HOME_A, { ...HOME_A, civ: 9, ended: 900 }]))
    expect(w.rowOf(40, 2)?.civ).toBe(3)
  })
})

describe('the view a home world opens in', () => {
  test('Countries once the world has countries, Natural before; a pick holds until another world is shown', () => {
    const s = source([{ ...HOME_A, countries: 0 }])
    const views = new WorldViews({ seed: 1, client: s, watchedCiv: () => -1, placeOf: () => null })
    const home = { sysId: 40, slot: 2 }
    views.sync(home, 0)
    expect(views.currentView).toBe('natural')
    expect(views.cardFor(home)?.note).not.toBeNull()
    s.store.rows = rowsOf([HOME_A])
    s.store.rowsStamp = 2
    views.sync(home, 0)
    expect(views.currentView).toBe('countries')
    expect(views.cardFor(home)?.countries).toBe(4)
    views.setView('cities')
    views.sync(home, 0)
    expect(views.currentView).toBe('cities')
    views.sync(null, 0)
    views.sync(home, 0)
    expect(views.currentView).toBe('countries')
    expect(views.cardFor({ sysId: 40, slot: 3 })).toBeNull()
    expect(views.paintFor(home)).toBeUndefined()
  })

  test('an ended world with ruins opens in Cities', () => {
    const s = source([{ ...HOME_A, countries: 0, cities: 0, ruins: 12, ended: 900 }])
    const views = new WorldViews({ seed: 1, client: s, watchedCiv: () => -1, placeOf: () => null })
    views.sync({ sysId: 40, slot: 2 }, 0)
    expect(views.currentView).toBe('cities')
  })
})

describe('the cell under a texel', () => {
  test('cellsAt gives the cell each baked texel was coloured from', () => {
    const planet = samplePlanet('temperate', 77)
    const surface = generateSurface(planet, 'temperate', 77)
    const climate = generateClimate(surface, planet, representativeTempK('temperate'))
    const detail = new GlobeDetail(surface, climate)
    detail.request(512)
    const map = detail.bakeAll()
    let cells = detail.cellsAt(512)
    let asks = 1
    while (cells === null && asks < 1000) {
      cells = detail.cellsAt(512)
      asks++
    }
    expect(asks).toBeGreaterThan(1)
    const codes = cellCodesFor(surface, climate)
    expect(cells).not.toBeNull()
    let off = 0
    for (let i = 0; i < map.code.length; i++) {
      off += codes[(cells as Uint16Array)[i]] === map.code[i] ? 0 : 1
    }
    expect(off).toBe(0)
    expect(detail.cellsAt(surface.cols)).toBeNull()
  })

  test('the portrait reads a cell inside the disc and none outside it', () => {
    expect(cellAt(0, 0, 36, 36, 30, 0, 1, 0, 128, 64)).toBe(-1)
    const c = cellAt(36, 36, 36, 36, 30, 0, 1, 0, 128, 64)
    expect(c).toBeGreaterThanOrEqual(0)
    expect(c).toBeLessThan(128 * 64)
  })
})
