import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { C } from '../src/render/palette'
import { cloudClock } from '../src/render/relief/cloudClock'
import { clearGrounds } from '../src/render/relief/groundBake'
import { planetSeed, representativeTempK, samplePlanet } from '../src/surface'
import type { PlanetClass } from '../src/systems/types'
import { PlanetPortrait } from '../src/ui/portrait'
import { SavedList, type SavedRowData } from '../src/ui/savedList'
import type { TipLayer } from '../src/ui/tooltip'
import { StubElement } from './helpers/stubDom'

/* A canvas that takes whole pictures, for the parts of the HUD that present a framebuffer. */
class PictureElement extends StubElement {
  puts = 0

  override getContext(): ReturnType<StubElement['getContext']> {
    const image = (width: number, height: number): unknown => ({ width, height, data: new Uint8ClampedArray(width * height * 4) })
    return Object.assign(super.getContext(), { createImageData: image, putImageData: () => void this.puts++, drawImage: () => {}, save: () => {}, restore: () => {} })
  }
}

const page = globalThis as { document?: unknown }
const before = page.document

beforeAll(() => {
  page.document = { createElement: (tag: string) => new PictureElement(tag), createElementNS: (_: string, tag: string) => new PictureElement(tag), createTextNode: () => new PictureElement('#text') }
})
afterAll(() => {
  page.document = before
})
afterEach(clearGrounds)

const pixelsOf = (portrait: PlanetPortrait): Uint8Array => Uint8Array.from((portrait as unknown as { fb: { pixels: Uint8Array } }).fb.pixels)

function rowOf(k: number, cls: PlanetClass): SavedRowData {
  return { key: `${k}`, name: `W${k}`, state: '', art: { kind: 'planet', planet: samplePlanet(cls, planetSeed(101, k)), cls, starSeed: 101, planetIndex: k, tempK: representativeTempK(cls) }, open: () => {} }
}

const artsOf = (rows: readonly SavedRowData[]): Uint8Array[] => {
  const list = new SavedList({} as TipLayer)
  list.render(rows)
  const arts = (list as unknown as { arts: Map<string, { planet: PlanetPortrait }> }).arts
  return rows.map((row) => pixelsOf((arts.get(row.key) as { planet: PlanetPortrait }).planet))
}

describe('a picture drawn a single time', () => {
  test('every world of the Saved list is whole at once, clouds and all, however many are drawn together', () => {
    const rows = Array.from({ length: 8 }, (_, k) => rowOf(k + 1, k % 2 === 0 ? 'ocean' : 'temperate'))
    const together = artsOf(rows)
    const apart = artsOf(rows)
    expect(together).toEqual(apart)
    const white = together.map((pixels) => pixels.filter((ink) => ink === C.white || ink === C.snow || ink === C.mist).length)
    expect(Math.min(...white)).toBeGreaterThan(0)
    expect(Math.max(...white)).toBeGreaterThan(20)
  })
})

describe('the card', () => {
  const drawsOver = (cls: PlanetClass, world?: object): number => {
    const portrait = new PlanetPortrait()
    portrait.show(samplePlanet(cls, planetSeed(101, 3)), cls, 101, 3, representativeTempK(cls))
    portrait.still({ x: -1, y: 0 })
    if (world !== undefined) {
      portrait.setWorld(world as never)
    }
    const canvas = (portrait as unknown as { presenter: { artCanvas: PictureElement } }).presenter.artCanvas
    const from = canvas.puts
    const turns = cloudClock.turns
    for (let k = 1; k <= 20; k++) {
      cloudClock.turns = turns + k / 50
      portrait.frame(0, { x: -1, y: 0 }, performance.now() + k * 1000)
    }
    cloudClock.turns = turns
    return canvas.puts - from
  }

  test('is drawn again for a moving sky only where it has clouds', () => {
    expect(drawsOver('temperate')).toBe(20)
    expect(drawsOver('barren')).toBe(0)
    expect(drawsOver('lava')).toBe(0)
  })
})
