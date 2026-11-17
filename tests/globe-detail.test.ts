import { describe, expect, test } from 'bun:test'
import { cellCodesFor, detailWidthFor, GlobeDetail } from '../src/render/globeDetail'
import { generateClimate, generateSurface, representativeTempK, samplePlanet, TERRAIN } from '../src/surface'
import { RIVER_SHADE } from '../src/surface/biomes'
import type { Climate, Surface } from '../src/surface/types'

const SEED = 101

function world(seed = SEED): { surface: Surface; climate: Climate } {
  const planet = samplePlanet('temperate', seed)
  const surface = generateSurface(planet, 'temperate', seed)
  const climate = generateClimate(surface, planet, representativeTempK('temperate'))
  return { surface, climate }
}

describe('detailWidthFor', () => {
  test('steps the level of detail by radius', () => {
    expect(detailWidthFor(27.9)).toBe(0)
    expect(detailWidthFor(28)).toBe(256)
    expect(detailWidthFor(55.9)).toBe(256)
    expect(detailWidthFor(56)).toBe(512)
    expect(detailWidthFor(111.9)).toBe(512)
    expect(detailWidthFor(112)).toBe(1024)
    expect(detailWidthFor(200)).toBe(1024)
  })
})

describe('GlobeDetail bake', () => {
  test('is deterministic: two bakes of the same world are byte-identical', () => {
    const a = world()
    const b = world()
    const first = new GlobeDetail(a.surface, a.climate)
    const second = new GlobeDetail(b.surface, b.climate)
    first.request(1024)
    second.request(1024)
    const mapA = first.bakeAll()
    const mapB = second.bakeAll()
    expect(mapA.width).toBe(1024)
    expect(mapA.height).toBe(512)
    expect(Buffer.compare(Buffer.from(mapA.code), Buffer.from(mapB.code))).toBe(0)
  })

  test('downsampled to the canonical grid, at least 97% of texels match the canonical cell', () => {
    for (const seed of [101, 202, 303]) {
      const { surface, climate } = world(seed)
      const detail = new GlobeDetail(surface, climate)
      detail.request(1024)
      const map = detail.bakeAll()
      const canonicalCodes = cellCodesFor(surface, climate)
      const { cols, rows } = surface
      const votes = new Map<number, Map<number, number>>()
      for (let y = 0; y < map.height; y++) {
        const cy = Math.floor(((y + 0.5) / map.height) * rows)
        for (let x = 0; x < map.width; x++) {
          const cx = Math.floor(((x + 0.5) / map.width) * cols)
          const cell = cy * cols + cx
          const code = map.code[y * map.width + x]
          let tally = votes.get(cell)
          if (tally === undefined) {
            tally = new Map()
            votes.set(cell, tally)
          }
          tally.set(code, (tally.get(code) ?? 0) + 1)
        }
      }
      let matches = 0
      for (let cell = 0; cell < cols * rows; cell++) {
        let best = -1
        let bestCount = -1
        for (const [code, count] of votes.get(cell) ?? []) {
          if (count > bestCount) {
            bestCount = count
            best = code
          }
        }
        if (best === canonicalCodes[cell]) {
          matches++
        }
      }
      expect(matches / (cols * rows)).toBeGreaterThanOrEqual(0.97)
    }
  })

  test('per texel, the organic edges keep most texels on the nearest canonical cell', () => {
    const { surface, climate } = world()
    const detail = new GlobeDetail(surface, climate)
    detail.request(1024)
    const map = detail.bakeAll()
    const canonicalCodes = cellCodesFor(surface, climate)
    const { cols, rows } = surface
    let matches = 0
    for (let y = 0; y < map.height; y++) {
      const cy = Math.floor(((y + 0.5) / map.height) * rows)
      for (let x = 0; x < map.width; x++) {
        const cx = Math.floor(((x + 0.5) / map.width) * cols)
        if (map.code[y * map.width + x] === canonicalCodes[cy * cols + cx]) {
          matches++
        }
      }
    }
    expect(matches / (map.width * map.height)).toBeGreaterThanOrEqual(0.85)
  })

  test('progresses 128 -> 256 -> 512 -> 1024 and keeps the best finished level while a finer one bakes', () => {
    const { surface, climate } = world()
    const detail = new GlobeDetail(surface, climate)
    expect(detail.best.width).toBe(surface.cols)
    detail.request(1024)
    const widths: number[] = [detail.best.width]
    let steps = 0
    let maxRowsOnStep = 0
    while (detail.pending) {
      detail.step()
      steps++
      if (detail.best.width !== widths[widths.length - 1]) {
        widths.push(detail.best.width)
      }
      maxRowsOnStep = Math.max(maxRowsOnStep, detail.bakingWidth)
    }
    expect(widths).toEqual([128, 256, 512, 1024])
    expect(steps).toBe(2 + 4 + 8)
    expect(detail.best.height).toBe(512)
    expect(detail.step()).toBe(false)
  })

  test('a finer level is requested only as far as the radius asks', () => {
    const { surface, climate } = world()
    const detail = new GlobeDetail(surface, climate)
    detail.request(detailWidthFor(60))
    detail.bakeAll()
    expect(detail.best.width).toBe(512)
    expect(detail.pending).toBe(false)
  })

  test('a climate refresh keeps the previous best map until the new level is baked', () => {
    const { surface, climate } = world()
    const before = new GlobeDetail(surface, climate)
    before.request(512)
    before.bakeAll()
    const after = new GlobeDetail(surface, { ...climate }, before)
    expect(after.best).toBe(before.best)
    expect(after.pending).toBe(false)
    after.request(1024)
    expect(after.pending).toBe(true)
    after.step()
    expect(after.best.width).toBe(512)
    after.bakeAll()
    expect(after.best.width).toBe(1024)
  })

  test('a climate change re-bakes to the new climate, not the old one', () => {
    const { surface, climate } = world()
    const shifted: Climate = { ...climate, shade: Uint8Array.from(climate.shade, (code) => (code + 3) % 9) }
    const before = new GlobeDetail(surface, climate)
    before.request(512)
    before.bakeAll()
    const after = new GlobeDetail(surface, shifted, before)
    after.request(512)
    expect(after.pending).toBe(true)
    after.bakeAll()
    const fresh = new GlobeDetail(surface, shifted)
    fresh.request(512)
    fresh.bakeAll()
    expect(after.best.width).toBe(512)
    expect(Buffer.compare(Buffer.from(after.best.code), Buffer.from(fresh.best.code))).toBe(0)
  })

  test('rivers are baked in as the river shade', () => {
    const { surface, climate } = world()
    const river = new Uint8Array(climate.river.length)
    river[0] = 1
    const patched: Climate = { ...climate, river }
    const codes = cellCodesFor(surface, patched)
    expect(codes[0]).toBe(RIVER_SHADE)
    expect(codes[1]).toBe(patched.shade[1])
  })

  test('scars in the terrain are baked in when climate is present', () => {
    const { surface, climate } = world()
    const terrain = Uint8Array.from(surface.terrain)
    terrain[5] = TERRAIN.scar
    const dry: Climate = { ...climate, river: new Uint8Array(climate.river.length) }
    const codes = cellCodesFor({ ...surface, terrain }, dry)
    expect(codes[5]).toBe(TERRAIN.scar)
  })
})
