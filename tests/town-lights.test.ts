import { describe, expect, test } from 'bun:test'
import { CloseGlobe } from '../src/render/closeGlobe'
import { Framebuffer } from '../src/render/framebuffer'
import { CloseBodyRig, type RigPrep } from '../src/render/closeBodyRig'
import { cellCodesFor } from '../src/render/globeDetail'
import { FARM_CODE, YOUNG_FOREST } from '../src/render/relief/landCodes.constants'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { fieldsLayerOf } from '../src/render/towns/townFields'
import { TownLights } from '../src/render/towns/townLights'
import { townSitesOf } from '../src/render/towns/townSites'
import { LIGHT_INK } from '../src/render/towns/towns.constants'
import { projectGlobeCell, type WorldPaintSource } from '../src/render/worldGlobe'
import type { WorldMap, WorldTown } from '../src/render/worldMap'
import { WAY_MOST_S } from '../src/render/way/way.constants'
import { wayClock } from '../src/render/way/wayClock'
import { planetSeed, representativeTempK, samplePlanet, type Climate, type Surface } from '../src/surface'
import { BIOME, BIOME_SHADE_BASE, CIV_SHADE_BASE, CIV_SHADE_SCORCH, RIVER_SHADE } from '../src/surface/biomes'
import { TERRAIN } from '../src/surface/terrain'
import type { CivLook } from '../src/surface/civLook'
import { NEUTRAL_LOOK, type PlanetLook } from '../src/surface/look'
import { STAGE } from '../src/systems/civ/config'
import { ERA, MODE } from '../src/systems/world/config'
import type { PlanetClass } from '../src/systems/types'

const R = 80
const SIZE = 200
const civ = (stage: number, more: Partial<CivLook> = {}): CivLook => ({ stage, hue: 5, cover: 0.45, mode: 0, ice: false, ...more })

function slotOf(look: Partial<PlanetLook>, cls: PlanetClass = 'temperate'): PortraitSurface {
  const slot = new PortraitSurface()
  slot.select(samplePlanet(cls, planetSeed(101, 3)), cls, 101, 3, representativeTempK(cls), 0.25, 0, { ...NEUTRAL_LOOK, ...look })
  return slot
}

const landOfSlot = (slot: PortraitSurface): [Surface, Climate] => [slot.current as Surface, slot.climateMap as Climate]

let seeds = 0
function mapOf(surface: Surface, towns: Partial<WorldTown>[], more: Partial<WorldMap> = {}): WorldMap {
  const full = towns.map((t, id) => ({ id, region: id, cell: 0, size: 50, era: ERA.space, purpose: 0, ruin: false, capital: false, country: 0, diedAt: 0, ...t }))
  return { version: ++seeds, civ: 1, rec: 1, seed: 7, era: ERA.space, stage: 3, land: { cols: surface.cols, rows: surface.rows, mode: MODE.surface }, towns: full, routes: [], ownerCell: new Uint8Array(surface.cols * surface.rows), front: new Uint8Array(0), devast: new Float32Array(0), colour: new Uint8Array(256), wars: new Set(), warList: [], ...more } as unknown as WorldMap
}

const sourceOf = (map: WorldMap, view: WorldPaintSource['view'] = 'natural'): WorldPaintSource => ({ map, view })

function night(slot: PortraitSurface, options: Parameters<CloseGlobe['settle']>[2], lightX = 0): { fb: Framebuffer; lit: number[]; globe: CloseGlobe } {
  const globe = new CloseGlobe()
  const fb = new Framebuffer(SIZE, SIZE)
  globe.settle(slot, R, options)
  globe.draw(fb, SIZE / 2, SIZE / 2, R, slot, { x: lightX, y: lightX === 0 ? 1 : 0 }, 0, options)
  const inks = new Set(LIGHT_INK.slice(1))
  return { fb, globe, lit: [...fb.pixels.keys()].filter((k) => inks.has(fb.pixels[k])) }
}

/* Dry cells the globe shows on its night side when lit from the left. */
function nightCells(slot: PortraitSurface): number[] {
  const [surface, climate] = landOfSlot(slot)
  const { globe } = night(slot, { clouds: false }, -1)
  const s = (globe as unknown as { sh: Parameters<typeof projectGlobeCell>[0] }).sh
  const codes = cellCodesFor(surface, climate)
  const p = { x: 0, y: 0, front: false, lit: 0 }
  return [...codes.keys()].filter((cell) => {
    projectGlobeCell(s, surface.cols, surface.rows, 0, cell, p)
    return p.front && p.lit < -0.2 && Math.hypot(p.x, p.y) < R * 0.9 && [BIOME.grassland, BIOME.shrubland, BIOME.savanna, BIOME.temperateForest, BIOME.hotDesert, BIOME.tundra].some((b) => codes[cell] === BIOME_SHADE_BASE + b)
  })
}

describe('the ground under a people', () => {
  test('is the land it was, whatever the people does, and only its scorch and ruins show', () => {
    const bare = slotOf({ life: 7 })
    const plain = cellCodesFor(...landOfSlot(bare))
    for (const look of [civ(STAGE.settled), civ(STAGE.starfaring, { cover: 0.55 })]) {
      expect(cellCodesFor(...landOfSlot(slotOf({ life: 7, civ: look })))).toEqual(plain)
    }
    const fallen = cellCodesFor(...landOfSlot(slotOf({ life: 7, civ: civ(STAGE.ended) })))
    expect(fallen.some((c, k) => c !== plain[k])).toBe(true)
    expect(fallen.every((c, k) => c === plain[k] || c >= CIV_SHADE_SCORCH)).toBe(true)
  })

  test('keeps its glow under the ice, with no towns', () => {
    const slot = slotOf({ life: 7, civ: civ(STAGE.starfaring, { ice: true }) }, 'icy-ocean' as PlanetClass)
    const [surface, climate] = landOfSlot(slot)
    expect(townSitesOf(climate, null, surface.cols, surface.rows, surface.seed)).toBeNull()
    expect(fieldsLayerOf(surface, climate, null)).toBeNull()
  })

  test('turns to woods with the sixth rung, and the woods grow deep with the next', () => {
    const young = cellCodesFor(...landOfSlot(slotOf({ life: 6 })))
    const grown = cellCodesFor(...landOfSlot(slotOf({ life: 7 })))
    const woods = [...young.keys()].filter((k) => young[k] === YOUNG_FOREST)
    expect(woods.length).toBeGreaterThan(20)
    expect(woods.every((k) => grown[k] === BIOME_SHADE_BASE + BIOME.temperateForest)).toBe(true)
  })
})

describe('farmland', () => {
  test('lies round real towns, wider with their size, and none is left by a ruin', () => {
    const slot = slotOf({ life: 7, civ: civ(STAGE.spacefaring) })
    const [surface, climate] = landOfSlot(slot)
    const cell = nightCells(slot).find((c) => cellCodesFor(surface, climate)[c] === BIOME_SHADE_BASE + BIOME.grassland) as number
    const count = (towns: Partial<WorldTown>[]): number => fieldsLayerOf(surface, climate, mapOf(surface, towns))?.code.filter((c) => c === FARM_CODE + 1).length ?? 0
    expect(count([{ cell, size: 60 }])).toBeGreaterThan(count([{ cell, size: 1 }]))
    expect(count([{ cell, size: 1 }])).toBeGreaterThan(0)
    expect(count([{ cell, ruin: true }])).toBe(0)
  })

  test('is the same object while the towns are the same', () => {
    const [surface, climate] = landOfSlot(slotOf({ life: 7, civ: civ(STAGE.spacefaring) }))
    const cell = [...cellCodesFor(surface, climate)].indexOf(BIOME_SHADE_BASE + BIOME.grassland)
    const layer = fieldsLayerOf(surface, climate, mapOf(surface, [{ cell, size: 50 }]))
    expect(layer).not.toBeNull()
    expect(fieldsLayerOf(surface, climate, mapOf(surface, [{ cell, size: 51 }]))).toBe(layer)
    expect(townSitesOf(climate, mapOf(surface, [{ cell, size: 50 }]), surface.cols, surface.rows, 1)).toBe(townSitesOf(climate, mapOf(surface, [{ cell, size: 51 }]), surface.cols, surface.rows, 1))
  })
})

describe('farmland and the ground beneath', () => {
  const manyTowns = (surface: Surface, climate: Climate): Partial<WorldTown>[] => {
    const codes = cellCodesFor(surface, climate)
    return [...codes.keys()].filter((k) => codes[k] === BIOME_SHADE_BASE + BIOME.grassland).filter((_, k) => k % 5 === 0).map((cell) => ({ cell, size: 60 }))
  }

  test('leaves rivers and fresh scars clear, round real towns and on open land', () => {
    const [surface, climate] = landOfSlot(slotOf({ life: 7, civ: civ(STAGE.starfaring, { cover: 0.55 }) }))
    const map = mapOf(surface, manyTowns(surface, climate))
    for (const by of [map, null]) {
      const first = fieldsLayerOf(surface, climate, by)?.code as Uint8Array
      const fields = [...first.keys()].filter((k) => first[k] > 0)
      expect(fields.length).toBeGreaterThan(50)
      const codes = cellCodesFor(surface, climate)
      expect(codes.some((c) => c === RIVER_SHADE)).toBe(true)
      expect(fields.some((k) => codes[k] === RIVER_SHADE)).toBe(false)
      const terrain = Uint8Array.from(surface.terrain)
      fields.slice(0, 20).forEach((k) => (terrain[k] = TERRAIN.scar))
      const struck = fieldsLayerOf({ ...surface, terrain }, climate, by)?.code as Uint8Array
      expect(fields.slice(0, 20).some((k) => struck[k] > 0)).toBe(false)
      expect(fields.slice(20).every((k) => struck[k] > 0)).toBe(true)
    }
  })

  interface Inside {
    detail: { pending: boolean; best: { width: number; code: Uint8Array }; showingStale: boolean; bestClimate: Climate }
    towns: { stamp: number; now: unknown }
    fields: unknown
  }

  test('settles however fast the towns change, and lets a new state of the world through', () => {
    const slot = slotOf({ life: 7 })
    const [surface, climate] = landOfSlot(slot)
    const all = manyTowns(surface, climate)
    for (const every of [1, 6, 12]) {
      const globe = new CloseGlobe()
      const inside = globe as unknown as Inside
      const fb = new Framebuffer(4, 4)
      const options = { clouds: false, world: sourceOf(mapOf(surface, all.slice(0, 3))) }
      globe.settle(slot, 200, options)
      let settled = 0
      for (let k = 1; k <= 160; k++) {
        if (k % every === 0) {
          options.world = sourceOf(mapOf(surface, all.slice(0, 3 + k)))
        }
        globe.draw(fb, 2, 2, 200, slot, { x: 1, y: 0 }, 0, options)
        settled += inside.detail.pending ? 0 : 1
      }
      expect(settled).toBeGreaterThan(110)
      expect(inside.detail.best.width).toBe(1024)
      const farms = inside.detail.best.code.reduce((n, c) => n + (c === FARM_CODE ? 1 : 0), 0) / inside.detail.best.code.length
      expect(farms).toBeGreaterThan(0.01)
      const next = slotOf({ life: 7, civ: civ(STAGE.ended) })
      for (let k = 0; k < 30; k++) {
        options.world = sourceOf(mapOf(surface, all.slice(0, 200 + k)))
        globe.draw(fb, 2, 2, 200, next, { x: 1, y: 0 }, 0, options)
      }
      expect(inside.detail.bestClimate).toBe(next.climateMap as Climate)
    }
  }, 30000)

  test('a picture taken for a rig\'s colours leaves the towns and their fields alone', () => {
    const at = (cover: number, home: WorldMap | null): RigPrep => ({ planet: samplePlanet('temperate', planetSeed(101, 3)), cls: 'temperate', starSeed: 101, seedIndex: 3, tempK: representativeTempK('temperate'), look: { ...NEUTRAL_LOOK, life: 7, civ: civ(STAGE.spacefaring, { cover }) }, home })
    const light = { x: -1, y: 0 }
    const rig = new CloseBodyRig()
    rig.prepare(at(0.3, null), light, 0)
    const [surface, climate] = landOfSlot(rig.slot)
    const map = mapOf(surface, manyTowns(surface, climate).slice(0, 6))
    const world = sourceOf(map)
    const fb = new Framebuffer(SIZE, SIZE)
    const inside = rig.globe as unknown as Inside
    const show = (): void => void rig.globe.draw(fb, 100, 100, R, rig.slot, light, 0, { clouds: false, world })
    for (let k = 0; k < 80; k++) {
      rig.prepare(at(0.3, map), light, 0)
      show()
    }
    const { stamp, now } = inside.towns
    const { fields } = inside
    expect((now as { sites: unknown[] }).sites.length).toBe(6)
    expect(fields).not.toBeNull()
    for (const cover of [0.35, 0.4, 0.45]) {
      expect(rig.prepare(at(cover, map), light, 0)).toBe(true)
      expect([inside.towns.stamp, inside.towns.now, inside.fields]).toEqual([stamp, now, fields])
      show()
      expect([inside.towns.stamp, inside.towns.now, inside.fields]).toEqual([stamp, now, fields])
      expect(inside.detail.pending).toBe(false)
    }
    rig.globe.draw(fb, 100, 100, 12, rig.slot, light, 0)
    expect(inside.towns.stamp).toBe(stamp)
    rig.small.draw(fb, 100, 100, 12, rig.ringless, light, 0)
    expect((rig.small as unknown as Inside).towns.now).toBe(now)
  })
})

describe('the lights of a home world', () => {
  test('stand where its real towns are, and nowhere else', () => {
    const slot = slotOf({ life: 7, civ: civ(STAGE.spacefaring) })
    const [surface] = landOfSlot(slot)
    const cells = nightCells(slot)
    const cell = cells[cells.length >> 1]
    const { lit, globe } = night(slot, { clouds: false, world: sourceOf(mapOf(surface, [{ cell }])) }, -1)
    const at = globe.cellOnScreen(cell, surface.cols, surface.rows, { x: 0, y: 0, front: false, lit: 0 }) as { x: number; y: number }
    expect(lit.length).toBeGreaterThan(3)
    expect(lit.every((k) => Math.hypot((k % SIZE) - at.x, Math.floor(k / SIZE) - at.y) < 6)).toBe(true)
  })

  test('grow with a town and its age, and go out in a ruin and by day', () => {
    const slot = slotOf({ life: 7, civ: civ(STAGE.spacefaring) })
    const [surface] = landOfSlot(slot)
    const cells = nightCells(slot)
    const some = cells.filter((_, k) => k % Math.ceil(cells.length / 6) === 0)
    const lit = (town: Partial<WorldTown>, era: number = ERA.space, x = -1): number => night(slot, { clouds: false, world: sourceOf(mapOf(surface, some.map((cell) => ({ cell, era, ...town })), { era })) }, x).lit.length
    expect(lit({ size: 60 })).toBeGreaterThan(lit({ size: 5 }))
    expect(lit({ size: 5 })).toBeGreaterThanOrEqual(lit({ size: 1 }))
    expect(lit({ size: 60 })).toBeGreaterThan(lit({ size: 60 }, ERA.kingdoms))
    expect(lit({ size: 60 }, ERA.kingdoms)).toBeGreaterThan(0)
    expect(lit({ ruin: true })).toBe(0)
    expect(lit({ size: 60 }, ERA.space, 1)).toBe(0)
  })

  test('leave the Cities view to its own marks', () => {
    const slot = slotOf({ life: 7, civ: civ(STAGE.spacefaring) })
    const world = mapOf(landOfSlot(slot)[0], [{ cell: nightCells(slot)[0] }])
    const cities = new CloseGlobe()
    const drawn: unknown[] = []
    const { towns } = cities as unknown as { towns: { update(sites: unknown, seed: number): void } }
    towns.update = (sites) => drawn.push(sites)
    for (const view of ['natural', 'cities'] as const) {
      cities.draw(new Framebuffer(SIZE, SIZE), 100, 100, 10, slot, { x: -1, y: 0 }, 0, { world: { ...sourceOf(world, view), map: { ...world, warList: [], ownerCell: new Uint8Array(1), colour: new Uint8Array(256), owner: new Uint8Array(1) } as unknown as WorldMap } })
    }
    expect(drawn[0]).not.toBeNull()
    expect(drawn[1]).toBeNull()
  })

  test('are scattered by its picture where no map is known, more of them the further it has spread', () => {
    const sites = (stage: number, cover: number): number => {
      const [surface, climate] = landOfSlot(slotOf({ life: 7, civ: civ(stage, { cover }) }))
      return townSitesOf(climate, null, surface.cols, surface.rows, surface.seed)?.sites.length ?? 0
    }
    expect(sites(STAGE.settled, 0.1)).toBeGreaterThan(5)
    expect(sites(STAGE.starfaring, 0.5)).toBeGreaterThan(sites(STAGE.settled, 0.1))
    expect(sites(STAGE.ended, 0.4)).toBe(0)
  })

  test('light the home of a star age people whose map never had a city, and none once it is over', () => {
    const lights = (stage: number): number => {
      const [surface, climate] = landOfSlot(slotOf({ life: 7, civ: civ(stage, { cover: 0.55 }) }))
      const map = mapOf(surface, [], { era: ERA.interstellar })
      return townSitesOf(climate, map, surface.cols, surface.rows, surface.seed)?.sites.length ?? 0
    }
    expect(lights(STAGE.starfaring)).toBeGreaterThan(5)
    expect(lights(STAGE.ended)).toBe(0)
  })

  test('are none where its map holds none, whatever its people are now', () => {
    const [surface, climate] = landOfSlot(slotOf({ life: 7, civ: civ(STAGE.starfaring, { cover: 0.55 }) }))
    for (const towns of [[], [{ cell: 4000, ruin: true }]]) {
      const map = mapOf(surface, towns)
      expect(townSitesOf(climate, map, surface.cols, surface.rows, surface.seed)?.sites).toEqual([])
      expect(fieldsLayerOf(surface, climate, map)).toBeNull()
    }
  })

  test('take new roads with the routes and the capital that rank them', () => {
    const [surface, climate] = landOfSlot(slotOf({ life: 7 }))
    const towns = [{ cell: 4000 }, { cell: 4010 }, { cell: 4020 }]
    const at = (routes: WorldMap['routes']): unknown => townSitesOf(climate, mapOf(surface, towns, { routes }), surface.cols, surface.rows, 1)
    const road = [{ a: 4000, b: 4010, lane: false }]
    expect(at(road)).toBe(at(road))
    expect(at([...road, { a: 4010, b: 4020, lane: false }])).not.toBe(at(road))
  })

  test('dim under thin cloud and go out under thick', () => {
    const slot = slotOf({ life: 7, civ: civ(STAGE.starfaring, { cover: 0.55 }) }, 'ocean')
    let clear = 0
    let clouded = 0
    for (let k = 0; k < 6; k++) {
      clear += night(slot, { clouds: false, sky: k / 6 }, -1).lit.length
      clouded += night(slot, { clouds: true, sky: k / 6 }, -1).lit.length
    }
    expect(clouded).toBeGreaterThan(0)
    expect(clouded).toBeLessThan(clear)
  })

  test('do not blink: a town moves with the ground as one piece', () => {
    const slot = slotOf({ life: 7, civ: civ(STAGE.spacefaring) })
    const [surface] = landOfSlot(slot)
    const cells = nightCells(slot)
    const world = sourceOf(mapOf(surface, [{ cell: cells[cells.length >> 1] }]))
    const shape = (viewLon: number): string => {
      const { lit } = night(slot, { clouds: false, world, viewLon }, -1)
      const x = Math.min(...lit.map((k) => k % SIZE))
      const y = Math.min(...lit.map((k) => Math.floor(k / SIZE)))
      return lit.map((k) => `${(k % SIZE) - x},${Math.floor(k / SIZE) - y}`).join(' ')
    }
    const shapes = Array.from({ length: 6 }, (_, k) => shape((k * 1.01) / R))
    expect(new Set(shapes).size).toBeLessThanOrEqual(3)
  })

  test('change hands light by light when the towns change, and at once on another world', () => {
    const slot = slotOf({ life: 7, civ: civ(STAGE.spacefaring) })
    const [surface, climate] = landOfSlot(slot)
    const [a, b] = [10, 60].map((size) => townSitesOf(climate, mapOf(surface, [{ cell: 4000, size }]), surface.cols, surface.rows, 1))
    const { globe } = night(slot, { clouds: false }, -1)
    const { sh: s, buf } = globe as unknown as { sh: Parameters<TownLights['draw']>[0]['s']; buf: Parameters<TownLights['draw']>[0]['buf'] }
    const lights = new TownLights()
    let at = 0
    const frames = (n: number, sites: typeof a, world = 1): number => {
      const { stamp } = lights
      for (let k = 0; k < n; k++) {
        wayClock.step(++at, at / 20, false)
        lights.update(sites, world, R)
        lights.draw({ s, buf, half: SIZE / 2, halfY: SIZE / 2, clouds: null })
      }
      return lights.stamp - stamp
    }
    expect(frames(1, a)).toBe(1)
    expect(frames(20, a)).toBe(0)
    expect(frames(20 * WAY_MOST_S + 1, b)).toBeGreaterThan(2)
    expect(frames(20, b)).toBe(0)
    expect(frames(20, a, 2)).toBe(1)
  })

  test('the picture carries none of the hue marks the map holds', () => {
    const [surface, climate] = landOfSlot(slotOf({ life: 7, civ: civ(STAGE.starfaring) }))
    expect(climate.shade.some((c) => c >= CIV_SHADE_BASE && c < CIV_SHADE_SCORCH)).toBe(true)
    expect(cellCodesFor(surface, climate).some((c) => c >= CIV_SHADE_BASE && c < CIV_SHADE_SCORCH)).toBe(false)
  })
})
