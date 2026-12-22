import { describe, expect, test } from 'bun:test'
import { moreText, chronicleOf, type ChronicleNames } from '../src/app/worldChronicle'
import { keyText, landKeyOfRow, landKeyOfText } from '../src/app/worldLands'
import { pastLandOf } from '../src/app/worldPastLand'
import { WorldViews } from '../src/app/worldViews'
import type { WorldRow, WorldWatchSource } from '../src/app/worldWatch'
import { WORLD_CITY_COLUMNS, WORLD_CITY_NAMES, WORLD_CLASS_CODES, WORLD_COUNTRY_COLUMNS, WORLD_COUNTRY_NAMES, WORLD_REGION_COLUMNS, WORLD_ROW_COLUMNS, WORLD_ROW_NAMES } from '../src/features/worlds/frame'
import { inputsOfKey, planetOf } from '../src/features/worlds/script'
import { landKeyText } from '../src/features/worlds/state'
import type { LandKey } from '../src/features/worlds/types'
import { buildWorldMap } from '../src/render/worldMap'
import { CAUSE, VIEW_H, VIEW_W } from '../src/render/closer/types'
import { drawCloser, prepareCloser } from '../src/render/closer/draw'
import { sampleCity } from '../src/render/closer/sample'
import { fallEraOf } from '../src/render/closer/fromWorld'
import { LOG, NONE, SNAP, WORLD } from '../src/systems/world/config'
import type { Land } from '../src/systems/world/land'
import { landOfInputs } from '../src/systems/world/globeLand'
import type { Snapshot } from '../src/systems/world/types'
import { WorldTablesStore } from '../src/worker/worldTables'

const SEED = 7
const R = WORLD.regions

function homeSlot(): { sysId: number; slot: number } {
  for (let sysId = 1; sysId < 200; sysId++) {
    const planet = planetOf(SEED, sysId, 0)
    if (planet !== undefined) {
      return { sysId, slot: planet.index }
    }
  }
  throw new Error('no system with a planet')
}

const HOME = homeSlot()

function rowWith(over: Partial<Record<(typeof WORLD_ROW_NAMES)[number], number>>): Float64Array {
  const out = new Float64Array(WORLD_ROW_COLUMNS)
  WORLD_ROW_NAMES.forEach((name, k) => (out[k] = over[name] ?? (name === 'rec' ? (over.civ ?? 0) : name === 'ended' ? -1 : 0)))
  return out
}

const TEMPERATE = WORLD_CLASS_CODES.indexOf('temperate')
const FROZEN = WORLD_CLASS_CODES.indexOf('frozen')

function storeOf(row: Float64Array): WorldTablesStore {
  const store = new WorldTablesStore()
  store.rows = row
  store.rowsStamp = 1
  const regions = new Float64Array(R * WORLD_REGION_COLUMNS)
  for (let r = 0; r < R; r++) {
    regions[r * WORLD_REGION_COLUMNS] = NONE
  }
  const empty = new Float64Array(0)
  store.detail = { civ: 3, regions, countries: empty, cities: empty, wars: empty, log: empty }
  store.detailStamp = 1
  return store
}

describe('a home world whose land key changes (LB-132 slice A, on the page)', () => {
  test('the old map stays until the new land is built, then the map is rebuilt on it', () => {
    const base = { civ: 3, sysId: HOME.sysId, slot: HOME.slot, cls: TEMPERATE, bits: 1, tempK: 288, era: 2, stage: 4, countries: 1 }
    const store = storeOf(rowWith(base))
    const sent: unknown[] = []
    const client: WorldWatchSource = { worlds: store, watchWorld: (w) => void sent.push(w) }
    const views = new WorldViews({ seed: SEED, client, watchedCiv: () => -1, placeOf: () => null })
    const place = { sysId: HOME.sysId, slot: HOME.slot }
    let ticks = 0
    const tick = (): void => views.sync(place, ticks++)
    while (views.mapOf(place) === null && ticks < 20) {
      tick()
    }
    const first = views.mapOf(place)
    expect(first).not.toBeNull()
    expect(ticks).toBeGreaterThan(1)

    store.rows = rowWith({ ...base, cls: FROZEN, bits: 0, tempK: 230 })
    store.rowsStamp = 2
    tick()
    expect(views.mapOf(place)).toBe(first)
    expect(views.cardFor(place)?.ready).toBe(true)
    let held = 0
    while (views.mapOf(place) === first && held < 20) {
      held++
      tick()
    }
    const next = views.mapOf(place)
    expect(held).toBeGreaterThan(0)
    expect(held).toBeLessThan(20)
    expect(next).not.toBeNull()
    expect(next).not.toBe(first)
    expect(next?.land).not.toBe(first?.land)
    expect(next?.version).not.toBe(first?.version)
  })

  test('a map is not carried to another world while its land builds', () => {
    const other = { civ: 9, sysId: HOME.sysId + 1, slot: 0 }
    const store = storeOf(new Float64Array([...rowWith({ civ: 3, sysId: HOME.sysId, slot: HOME.slot, cls: TEMPERATE, bits: 1, tempK: 288, countries: 1 }), ...rowWith({ ...other, cls: TEMPERATE, bits: 1, tempK: 288 })]))
    const views = new WorldViews({ seed: SEED, client: { worlds: store, watchWorld: () => undefined }, watchedCiv: () => -1, placeOf: () => null })
    const place = { sysId: HOME.sysId, slot: HOME.slot }
    for (let t = 0; t < 20; t++) {
      views.sync(place, t)
    }
    expect(views.mapOf(place)).not.toBeNull()
    views.sync({ sysId: other.sysId, slot: other.slot }, 21)
    expect(views.mapOf(place)).toBeNull()
    expect(views.mapOf({ sysId: other.sysId, slot: other.slot })).toBeNull()
  })
})

describe('a snapshot’s own land', () => {
  const key: LandKey = { ...landKeyOfRow(SEED, { ...HOME, cls: TEMPERATE, bits: 1, tempK: 288 }) }
  const past: LandKey = { ...key, cls: 'frozen', wet: 0, tempK: 230 }

  test('the key text a snapshot carries reads back as the key', () => {
    expect(landKeyOfText(SEED, landKeyText(key))).toEqual(key)
    expect(landKeyOfText(SEED, landKeyText({ ...key, under: 1, bare: 1 }))).toEqual({ ...key, under: 1, bare: 1 })
    expect(landKeyOfText(SEED, undefined)).toBeNull()
    expect(landKeyOfText(SEED, 'nonsense')).toBeNull()
    expect(landKeyOfText(SEED, '1:0:mud:1:0:288:0')).toBeNull()
    expect(keyText(landKeyOfText(SEED, landKeyText(past))!)).toBe(keyText(past))
  })

  const today = {} as Land
  const row = { ...HOME, cls: TEMPERATE, bits: 1, tempK: 288 } as unknown as WorldRow
  const snap = (land?: string): Snapshot => ({ year: 5, kind: SNAP.land, era: 2, stage: 4, ticks: 1, data: '', land })

  test('none, today’s key or a text that is no key stand on today’s land', () => {
    const lands = { landOfKey: (): Land | null => { throw new Error('must not build') } }
    for (const land of [undefined, 'junk', landKeyText(key)]) {
      expect(pastLandOf(SEED, lands, snap(land), row, today)).toBe(today)
    }
  })

  test('another key waits for its own land, then stands on it', () => {
    const built = {} as Land
    let asks = 0
    const lands = { landOfKey: (k: LandKey): Land | null => (++asks < 3 ? null : (expect(k).toEqual(past), built)) }
    expect(pastLandOf(SEED, lands, snap(landKeyText(past)), row, today)).toBeNull()
    expect(pastLandOf(SEED, lands, snap(landKeyText(past)), row, today)).toBeNull()
    expect(pastLandOf(SEED, lands, snap(landKeyText(past)), row, today)).toBe(built)
  })
})

describe('the ruin of a town on a region the land can no longer be lived on', () => {
  test('the live map and the closer stand it on a cell of its region, not on cell -1', () => {
    let land: Land | null = null
    let lost = -1
    for (const cls of ['frozen', 'desert', 'ocean', 'lava', 'temperate']) {
      const key: LandKey = { ...landKeyOfRow(SEED, { ...HOME, cls: WORLD_CLASS_CODES.indexOf(cls as (typeof WORLD_CLASS_CODES)[number]), bits: 0, tempK: 250 }) }
      const built = landOfInputs(inputsOfKey(SEED, key), false)
      lost = Array.from(built.site).findIndex((cell) => cell < 0)
      if (lost >= 0) {
        land = built
        break
      }
    }
    expect(land).not.toBeNull()
    const cities = new Float64Array(WORLD_CITY_COLUMNS)
    cities[WORLD_CITY_NAMES.indexOf('id')] = 0
    cities[WORLD_CITY_NAMES.indexOf('region')] = lost
    cities[WORLD_CITY_NAMES.indexOf('diedAt')] = 5
    cities[WORLD_CITY_NAMES.indexOf('country')] = NONE
    const empty = new Float64Array(0)
    const map = buildWorldMap({ civ: 1, seed: land!.seed, era: 2, stage: 4, regions: new Float64Array(R * WORLD_REGION_COLUMNS).fill(NONE), countries: empty, cities, wars: empty }, land!)
    expect(map.towns).toHaveLength(1)
    expect(map.towns[0].ruin).toBe(true)
    expect(land!.cellRegion[map.towns[0].cell]).toBe(lost)
    expect(map.ruins).toBe(1)
  })
})

const NAMES: ChronicleNames = { country: (id) => ['Aro', 'Bel'][id] ?? '', city: () => '', cityAt: () => '' }

describe('the chronicle of a changed land', () => {
  test('a change reads its towns lost and regions given up, either or neither', () => {
    const items = chronicleOf(new Float64Array([10, LOG.landChanged, 2, 3, -1, 20, LOG.landChanged, 1, 0, -1, 30, LOG.landChanged, 0, 1, -1, 40, LOG.landChanged, 0, 0, -1]), NAMES)
    expect(items.map((i) => [i.kind, i.icon, i.text])).toEqual([
      ['land', 'land', 'The land changed: 2 towns lost, 3 regions given up'],
      ['land', 'land', 'The land changed: 1 town lost'],
      ['land', 'land', 'The land changed: 1 region given up'],
      ['land', 'land', 'The land changed'],
    ])
  })

  test('a country that fell with its land has its own line, from the country table in its year, and thinned ones are counted by word', () => {
    const countries = new Float64Array(2 * WORLD_COUNTRY_COLUMNS)
    const set = (k: number, name: (typeof WORLD_COUNTRY_NAMES)[number], v: number): void => void (countries[k * WORLD_COUNTRY_COLUMNS + WORLD_COUNTRY_NAMES.indexOf(name)] = v)
    set(0, 'id', 0)
    set(0, 'ended', -1)
    set(0, 'cause', LOG.countryFell)
    set(1, 'id', 1)
    set(1, 'ended', 15)
    set(1, 'cause', LOG.countryFell)
    const items = chronicleOf(new Float64Array([10, LOG.landChanged, 1, 1, -1, 20, LOG.landChanged, 0, 1, -1]), NAMES, countries)
    expect(items.map((i) => [i.year, i.kind])).toEqual([[10, 'land'], [15, 'countryFell'], [20, 'land']])
    expect(items[1].text).toBe('Bel fell: its land could no longer be lived on')
    set(1, 'cause', LOG.conquest)
    expect(chronicleOf(new Float64Array(0), NAMES, countries)).toEqual([])
    set(1, 'cause', LOG.countryFell)
    const land = chronicleOf(new Float64Array([10, LOG.landChanged, 1, 0, -1]), NAMES)
    expect(moreText([...land, items[1], items[1]])).toBe(' (and 1 land change, 2 countries fell nearby)')
  })
})

describe('the closer on a changed land', () => {
  test('a land change is no era picture when the Fall’s era is read', () => {
    const snap = (year: number, kind: number, era: number): Snapshot => ({ year, kind, era, stage: 4, ticks: 0, data: '' })
    const s = { fallAt: 100, snaps: { era: [snap(50, SNAP.era, 3), snap(80, SNAP.land, 5), snap(90, SNAP.key, 6)] } } as unknown as Parameters<typeof fallEraOf>[0]
    expect(fallEraOf(s)).toBe(3)
  })

  test('iced, dried and drowned each draw a look of their own, apart from every other cause', () => {
    const draw = (cause: number): Uint8Array => {
      const city = sampleCity(0, 4, 0, cause === CAUSE.none ? {} : { cause, ruinAge: 1e7 })
      const scene = prepareCloser(city)
      drawCloser(scene, city, 0)
      return scene.pix.data.slice()
    }
    const all = Object.values(CAUSE).map(draw)
    for (const c of [CAUSE.drowned, CAUSE.iced, CAUSE.dried]) {
      for (let o = 0; o < all.length; o++) {
        if (o === c) {
          continue
        }
        let moved = 0
        for (let i = 0; i < VIEW_W * VIEW_H; i++) {
          moved += all[c][i] !== all[o][i] ? 1 : 0
        }
        expect(moved / (VIEW_W * VIEW_H)).toBeGreaterThan(0.05)
      }
    }
  })
})
