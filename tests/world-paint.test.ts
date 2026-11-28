import { describe, expect, test } from 'bun:test'
import { WORLD_COUNTRY_NAMES, WORLD_REGION_COLUMNS } from '../src/features/worlds/frame'
import { inputsOfKey, planetOf } from '../src/features/worlds/script'
import type { LandKey } from '../src/features/worlds/types'
import { buildWorldMap, type WorldMap } from '../src/render/worldMap'
import { paintWorld, type PaintGrid, type WorldView } from '../src/render/worldPaint'
import { COUNTRY_COLOURS, COUNTRY_STEP, COUNTRY_STEPS, WORLD_INK_BASE, WORLD_MARK } from '../src/render/worldInk'
import { drawWorldMarks, type MarkGrid } from '../src/render/worldMarks'
import { nearSide, pastFacing, pastSpin, pastWorldMap } from '../src/render/worldPast'
import type { PastWorld } from '../src/systems/world/snapshot'
import { generateSurface } from '../src/surface/generate'
import { planetSeed } from '../src/surface/seed'
import { TERRAIN } from '../src/surface/terrain'
import { starSystemSeed } from '../src/systems/seed'
import { NO_CITY, NONE, WORLD } from '../src/systems/world/config'
import { landOfInputs } from '../src/systems/world/globeLand'
import type { Land } from '../src/systems/world/land'

/* LB-130: a home world whose drawn globe moved off the land it was founded on (Zathezar d of seed 2, founded temperate; here its globe has turned ocean) still shows every living country in the Countries view, and a country with only sea round it has its outline. */
const SEED = 2
const SYS = 27476
const SLOT = 2
const isWater = (t: number): boolean => t === TERRAIN.deepWater || t === TERRAIN.shallowWater
const isCountryInk = (i: number): boolean => i >= WORLD_INK_BASE && i < WORLD_INK_BASE + COUNTRY_COLOURS * COUNTRY_STEPS
const colourOfInk = (i: number): number => Math.floor((i - WORLD_INK_BASE) / COUNTRY_STEPS)
const stepOfInk = (i: number): number => (i - WORLD_INK_BASE) % COUNTRY_STEPS

function foundingKey(): LandKey {
  return { sysId: SYS, slot: SLOT, seed: planetSeed(starSystemSeed(SEED, SYS), planetOf(SEED, SYS, SLOT).index), cls: 'temperate', wet: 1, bare: 0, tempK: 245, under: 0 }
}

function mapOf(land: Land, owner: (r: number) => number, ids: number[]): WorldMap {
  const regions = new Float64Array(WORLD.regions * WORLD_REGION_COLUMNS)
  for (let r = 0; r < WORLD.regions; r++) {
    regions[r * WORLD_REGION_COLUMNS] = land.habitable[r] === 1 ? owner(r) : NONE
    regions[r * WORLD_REGION_COLUMNS + 4] = NO_CITY
  }
  const countries = new Float64Array(ids.length * WORLD_COUNTRY_NAMES.length)
  ids.forEach((id, k) => {
    const row: Record<string, number> = { id, parent: -1, founded: 0, ended: -1, cause: 0, root: id, aggr: 0, open: 0, capital: -1, colour: id * 3, strength: 1, regions: 1, form: 0, partner: -1 }
    WORLD_COUNTRY_NAMES.forEach((name, c) => (countries[k * WORLD_COUNTRY_NAMES.length + c] = row[name]))
  })
  return buildWorldMap({ civ: 0, seed: land.seed, era: 0, stage: 0, regions, countries, cities: new Float64Array(0), wars: new Float64Array(0) }, land)
}

/* One pixel per land cell, all in daylight, the plain grey of the picture under it. */
function gridOf(land: Land): PaintGrid {
  const n = land.cols * land.rows
  const cell = new Int32Array(n)
  for (let k = 0; k < n; k++) {
    cell[k] = k
  }
  return { stride: land.cols, index: new Uint8Array(n).fill(5), cell, lit: new Float32Array(n).fill(0.8), owner: new Uint8Array(n), x0: 0, y0: 0, x1: land.cols - 1, y1: land.rows - 1, phX: 0, phY: 0 }
}

function paint(land: Land, map: WorldMap, terrain: Uint8Array, view: WorldView = 'countries', coast = true): PaintGrid {
  const grid = gridOf(land)
  paintWorld(grid, map, { view, borders: true, coast, flash: false, terrain })
  return grid
}

describe('the Countries view on a globe that moved off its founding land (LB-130)', () => {
  const key = foundingKey()
  const land = landOfInputs(inputsOfKey(SEED, key), false)
  const planet = planetOf(SEED, SYS, SLOT)
  const drawn = generateSurface({ ...planet, wet: true, bare: undefined }, 'ocean', key.seed)
  const owned = (r: number): number[] => {
    const out: number[] = []
    for (let c = 0; c < land.cellRegion.length; c++) {
      if (land.cellRegion[c] === r && land.hab[c] === 1) {
        out.push(c)
      }
    }
    return out
  }
  const habitable = land.habList.filter((r) => owned(r).length > 0)
  const drownedShare = (r: number): number => owned(r).filter((c) => isWater(drawn.terrain[c])).length / owned(r).length

  test('the pair really diverged: some owned land is drawn as sea, and one country is drawn wholly as sea', () => {
    expect(drawn.cols).toBe(land.cols)
    expect(drawn.rows).toBe(land.rows)
    expect(habitable.filter((r) => drownedShare(r) === 1).length).toBeGreaterThan(0)
  })

  test('every living country has painted cells, and every owned cell carries its country', () => {
    const drowned = habitable.filter((r) => drownedShare(r) === 1)
    const sunk = new Set(drowned.slice(0, 3))
    const map = mapOf(land, (r) => (sunk.has(r) ? 0 : r % 2 === 0 ? 1 : 2), [0, 1, 2])
    expect(map.alive).toBe(3)
    const grid = paint(land, map, drawn.terrain)
    const painted = new Map<number, number>()
    let ownedCells = 0
    for (let c = 0; c < map.ownerCell.length; c++) {
      const own = map.ownerCell[c]
      if (own === NONE) {
        continue
      }
      ownedCells++
      expect(grid.owner[c]).toBe(own)
      const ink = grid.index[c]
      if (isCountryInk(ink)) {
        expect(colourOfInk(ink)).toBe(map.colour[own] % COUNTRY_COLOURS)
        painted.set(own, (painted.get(own) ?? 0) + 1)
      }
    }
    expect(ownedCells).toBeGreaterThan(100)
    for (const id of [0, 1, 2]) {
      expect(painted.get(id) ?? 0).toBeGreaterThan(0)
    }
  })

  test('a country with only sea round it is outlined', () => {
    const lone = habitable.find((r) => drownedShare(r) === 0 && owned(r).length >= 6) as number
    expect(lone).toBeDefined()
    const map = mapOf(land, (r) => (r === lone ? 0 : r % 2 === 0 ? 1 : 2), [0, 1, 2])
    const sea = new Uint8Array(drawn.terrain.length).fill(TERRAIN.deepWater)
    for (const c of owned(lone)) {
      sea[c] = TERRAIN.lowland
    }
    const only = mapOf(land, (r) => (r === lone ? 0 : NONE), [0])
    expect(only.alive).toBe(1)
    const two = mapOf(land, (r) => (r === lone ? 0 : r === habitable.find((h) => h !== lone) ? 1 : NONE), [0, 1])
    const edgesOf = (grid: PaintGrid): number[] => owned(lone).filter((c) => isCountryInk(grid.index[c]) && stepOfInk(grid.index[c]) === COUNTRY_STEP.edge)
    for (const m of [map, two, only]) {
      expect(edgesOf(paint(land, m, sea)).length).toBeGreaterThan(0)
    }
    expect(edgesOf(paint(land, two, sea, 'countries', false)).length).toBe(0)
  })

  test('a country on cells the picture draws as water is a solid colour, not a faint tint, with one country or many', () => {
    const drowned = habitable.filter((r) => drownedShare(r) === 1)
    const sunk = new Set(drowned.slice(0, 3))
    const many = mapOf(land, (r) => (sunk.has(r) ? 0 : r % 2 === 0 ? 1 : 2), [0, 1, 2])
    const solo = mapOf(land, (r) => (sunk.has(r) ? 0 : NONE), [0])
    expect(solo.alive).toBe(1)
    for (const map of [many, solo]) {
      const grid = paint(land, map, drawn.terrain, 'countries', false)
      let wet = 0
      let inked = 0
      for (let c = 0; c < map.ownerCell.length; c++) {
        if (map.ownerCell[c] === 0 && isWater(drawn.terrain[c])) {
          wet++
          inked += isCountryInk(grid.index[c]) ? 1 : 0
        }
      }
      expect(wet).toBeGreaterThan(10)
      expect(inked / wet).toBeGreaterThan(0.9)
    }
  })

  test('a past map whose owners are all on water today paints every country and crowns its capitals', () => {
    const drowned = habitable.filter((r) => drownedShare(r) === 1).slice(0, 3)
    const owner = new Uint8Array(WORLD.regions).fill(NONE)
    drowned.forEach((r, k) => (owner[r] = k))
    const past: PastWorld = { year: 10, era: 2, stage: 3, kind: 0, owner, marks: new Uint8Array(WORLD.regions), towns: drowned.map((r) => ({ region: r, size: 5, capital: true, ruin: false, purpose: 0, era: 2 })) }
    const map = pastWorldMap(past, mapOf(land, () => NONE, [0, 1, 2]))
    expect(map.alive).toBe(3)
    const grid = paint(land, map, drawn.terrain, 'countries', false)
    const counts = new Map<number, number>()
    for (let c = 0; c < map.ownerCell.length; c++) {
      if (map.ownerCell[c] !== NONE && isCountryInk(grid.index[c])) {
        counts.set(map.ownerCell[c], (counts.get(map.ownerCell[c]) ?? 0) + 1)
      }
    }
    expect([0, 1, 2].map((id) => (counts.get(id) ?? 0) > 0)).toEqual([true, true, true])
    const marks: MarkGrid = { ...grid, emissive: null }
    drawWorldMarks(marks, map, (c, out) => ({ ...out, x: c % land.cols, y: Math.floor(c / land.cols), front: true, lit: 0.8 }), { view: 'countries', radius: 40 })
    const crowns = map.towns.filter((t) => t.capital).map((t) => {
      const x = t.cell % land.cols
      const y = Math.floor(t.cell / land.cols)
      let n = 0
      for (let dy = -6; dy <= 0; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const k = (y + dy) * land.cols + x + dx
          n += k >= 0 && k < grid.index.length && grid.index[k] === WORLD_MARK.crown ? 1 : 0
        }
      }
      return n
    })
    expect(crowns.every((n) => n > 0)).toBe(true)
  })

  test('the look-back globe faces its countries: every capital stays on the near side through the whole sway', () => {
    const lonOf = (r: number): number => ((land.site[r] % land.cols) / land.cols) * 360
    const latOf = (r: number): number => 90 - ((Math.floor(land.site[r] / land.cols) + 0.5) / land.rows) * 180
    const apart = (a: number, b: number): number => Math.abs(((lonOf(a) - lonOf(b) + 540) % 360) - 180)
    const mid = habitable.filter((r) => Math.abs(latOf(r)) < 40)
    const near = (r: number): number[] => [...mid].sort((a, b) => apart(a, r) + Math.abs(latOf(a) - latOf(r)) - (apart(b, r) + Math.abs(latOf(b) - latOf(r)))).slice(0, 3)
    const wide = mid.find((r) => apart(r, mid[0]) > 80 && apart(r, mid[0]) < 100) as number
    const high = [...habitable].filter((r) => Math.abs(latOf(r)) < 60).sort((a, b) => Math.abs(latOf(b)) - Math.abs(latOf(a)))[0]
    expect(wide).toBeDefined()
    const cases = [[mid[0]], near(mid[0]), near(mid[mid.length - 1]), [mid[0], wide], [high]]
    for (const held of cases) {
      const owner = new Uint8Array(WORLD.regions).fill(NONE)
      held.forEach((r, k) => (owner[r] = k))
      const past: PastWorld = { year: 10, era: 2, stage: 3, kind: 0, owner, marks: new Uint8Array(WORLD.regions), towns: held.map((r) => ({ region: r, size: 5, capital: true, ruin: false, purpose: 0, era: 2 })) }
      const map = pastWorldMap(past, mapOf(land, () => NONE, [0, 1, 2]))
      const face = pastFacing(map)
      for (let k = 0; k < 48; k++) {
        const rot = pastSpin(face, k * 500)
        for (const t of map.towns) {
          expect(nearSide(t.cell, land.cols, land.rows, rot)).toBe(true)
        }
      }
    }
  })

  test('the sea is drawn plain in Countries and Cities: no unowned water keeps its own colour', () => {
    const map = mapOf(land, (r) => (r % 2 === 0 ? 1 : 2), [1, 2])
    for (const view of ['countries', 'cities'] as const) {
      const grid = paint(land, map, drawn.terrain, view)
      const seaInks = new Set<number>()
      for (let c = 0; c < map.ownerCell.length; c++) {
        if (map.ownerCell[c] === NONE && isWater(drawn.terrain[c])) {
          seaInks.add(grid.index[c])
        }
      }
      expect(seaInks.has(5)).toBe(false)
      expect(seaInks.size).toBe(1)
    }
  })
})
