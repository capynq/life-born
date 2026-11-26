import { describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import { CIV_MARK, CIV_ROW_COLUMNS, CIV_SHIP_COLUMNS } from '../src/features/civs/frame'
import { Camera } from '../src/render/camera'
import { CIV_HUES, CIV_INK_HEX, INK_BASE, lineInk, shadeInk, tintInk } from '../src/render/civInk'
import { HueBook } from '../src/render/civHues'
import { Framebuffer } from '../src/render/framebuffer'
import { PALETTE_ABGR, PALETTE_RGB, PALETTE_SIZE } from '../src/render/palette'
import { Territory, emptyStamps, growStamps, type CivScene } from '../src/render/territory'
import { civLine, civTipText } from '../src/ui/hud'
import type { FrameData } from '../src/worker/protocol'

interface Star {
  id: number
  sys: number
  x: number
  y: number
}

function civRow(id: number, homeHost: number, capitalSys: number, lights: number, parent = -1, pattern = -1): number[] {
  const row = new Array<number>(CIV_ROW_COLUMNS).fill(0)
  row[0] = id
  row[1] = parent
  row[2] = homeHost
  row[3] = 0
  row[4] = capitalSys
  row[6] = 4
  row[9] = lights
  row[13] = pattern
  return row
}

function lightRow(sys: number, host: number, civ: number, mark = false): number[] {
  return [sys, host, civ, 1, 10, mark ? -1 : 0, mark ? CIV_MARK : 0, -1, -1, -1, -1, -1]
}

function frameOf(stars: readonly Star[], rows: number[][], lights: number[][], ships: number[][] = [], worldYear = 1e10): FrameData {
  return {
    count: stars.length,
    id: Int32Array.from(stars.map((s) => s.id)),
    sysId: Int32Array.from(stars.map((s) => s.sys)),
    x: Float64Array.from(stars.map((s) => s.x)),
    y: Float64Array.from(stars.map((s) => s.y)),
    civRows: Float64Array.from(rows.flat()),
    civEpitaphs: new Float64Array(0),
    civAsks: new Float64Array(0),
    civLights: Float64Array.from(lights.flat()),
    civShips: Float64Array.from(ships.flat()),
    worldYear,
  } as unknown as FrameData
}

function viewOf(frame: FrameData): CivSceneInput['view'] {
  return { count: frame.count, kind: new Uint8Array(frame.count), x: frame.x, y: frame.y, radius: new Float32Array(frame.count), sysId: frame.sysId, id: frame.id }
}

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(200, 120)
  camera.x = 0
  camera.y = 0
  camera.zoom = zoom
  return camera
}

const STARS: Star[] = [
  { id: 10, sys: 100, x: -20, y: 0 },
  { id: 11, sys: 101, x: -14, y: 2 },
  { id: 12, sys: 102, x: 14, y: -2 },
  { id: 13, sys: 103, x: 20, y: 0 },
  { id: 14, sys: 104, x: 0, y: 12 },
]

describe('civ inks', () => {
  test('sit after the art palette, which colour searches still stop at', () => {
    expect(INK_BASE).toBe(PALETTE_SIZE)
    expect(CIV_INK_HEX.length).toBe(CIV_HUES * 3)
    expect(PALETTE_ABGR.length).toBe(PALETTE_SIZE + CIV_INK_HEX.length)
    expect(PALETTE_RGB.length).toBe(PALETTE_ABGR.length * 3)
    expect(new Set(CIV_INK_HEX).size).toBe(CIV_INK_HEX.length)
    const lum = (i: number): number => PALETTE_RGB[i * 3] + PALETTE_RGB[i * 3 + 1] + PALETTE_RGB[i * 3 + 2]
    for (let hue = 0; hue < CIV_HUES; hue++) {
      expect(lum(tintInk(hue))).toBeLessThan(lum(shadeInk(hue)))
      expect(lum(shadeInk(hue))).toBeLessThan(lum(lineInk(hue)))
      expect(lum(tintInk(hue))).toBeLessThan(3 * 100)
    }
  })

  test('every hue sits in the cool to magenta range, away from star colours, and stays muted', () => {
    for (let hue = 0; hue < CIV_HUES; hue++) {
      for (const ink of [tintInk(hue), shadeInk(hue), lineInk(hue)]) {
        const [r, g, b] = [PALETTE_RGB[ink * 3] / 255, PALETTE_RGB[ink * 3 + 1] / 255, PALETTE_RGB[ink * 3 + 2] / 255]
        const max = Math.max(r, g, b)
        const min = Math.min(r, g, b)
        const d = max - min
        const h = max === r ? (((g - b) / d) % 6) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60
        const deg = (h + 360) % 360
        expect(deg).toBeGreaterThanOrEqual(148)
        expect(deg).toBeLessThanOrEqual(342)
        expect(d / (1 - Math.abs(max + min - 1))).toBeLessThan(0.34)
      }
    }
  })
})

describe('hue book', () => {
  test('no two civs in view share a hue, and a hue sticks to its civ', () => {
    const book = new HueBook()
    book.assign([1, 2, 3], () => -1)
    const first = [1, 2, 3].map((c) => book.hueOf(c))
    expect(new Set(first).size).toBe(3)
    book.assign([2, 3, 4], () => -1)
    expect([2, 3].map((c) => book.hueOf(c))).toEqual(first.slice(1))
    expect(new Set([2, 3, 4].map((c) => book.hueOf(c))).size).toBe(3)
  })

  test('a newcomer avoids every held hue while one is free, and a breakaway avoids its parent', () => {
    const book = new HueBook()
    book.assign([1], () => -1)
    book.assign([2], () => -1)
    expect(book.hueOf(2)).not.toBe(book.hueOf(1))
    book.assign([3], (civ) => (civ === 3 ? 1 : -1))
    expect(book.hueOf(3)).not.toBe(book.hueOf(1))
  })

  test('two civs that met with one hue: the older keeps it', () => {
    const book = new HueBook()
    for (let civ = 0; civ < CIV_HUES; civ++) {
      book.assign([civ], () => -1)
    }
    book.assign([100], () => -1)
    const shared = book.hueOf(100)
    const older = [...Array(CIV_HUES).keys()].find((civ) => book.hueOf(civ) === shared)!
    book.assign([older, 100], () => -1)
    expect(book.hueOf(older)).toBe(shared)
    expect(book.hueOf(100)).not.toBe(shared)
  })

  test('past the hue count a hue repeats and is counted', () => {
    const book = new HueBook()
    const civs = [...Array(CIV_HUES + 2).keys()]
    book.assign(civs, () => -1)
    expect(book.overflows).toBe(2)
    expect(new Set(civs.slice(0, CIV_HUES).map((c) => book.hueOf(c))).size).toBe(CIV_HUES)
    book.release(0)
    expect(book.hueOf(0)).toBe(-1)
  })
})

function sceneWith(stamps: { x: number; y: number; civ: number; ink: number; level: number }[], radius: number, borders: boolean): CivScene {
  let s = growStamps(emptyStamps(), stamps.length)
  stamps.forEach((p, k) => {
    s.x[k] = p.x
    s.y[k] = p.y
    s.civ[k] = p.civ
    s.ink[k] = p.ink
    s.edge[k] = p.ink + 1
    s.level[k] = p.level
  })
  s = { ...s, n: stamps.length }
  return { stamps: s, radius, borders, rings: [], diamonds: [], dots: [], lines: [] }
}

describe('territory', () => {
  test('an empty scene writes no pixel', () => {
    const fb = new Framebuffer(40, 30)
    new Territory().draw(fb, sceneWith([], 5, true))
    expect(fb.pixels.every((p) => p === 0)).toBe(true)
  })

  test('a tint stays inside its disc, dithered and dim', () => {
    const fb = new Framebuffer(40, 30)
    new Territory().draw(fb, sceneWith([{ x: 20, y: 15, civ: 1, ink: tintInk(3), level: 0.62 }], 6, true))
    let lit = 0
    for (let y = 0; y < 30; y++) {
      for (let x = 0; x < 40; x++) {
        if (fb.pixels[y * 40 + x] !== 0) {
          lit++
          expect(Math.hypot(x - 20, y - 15)).toBeLessThan(7.5)
          expect(fb.pixels[y * 40 + x]).toBe(tintInk(3))
        }
      }
    }
    expect(lit).toBeGreaterThan(10)
    expect(lit).toBeLessThan(Math.PI * 36 * 0.62)
  })

  test('two civs meet on a seam in their edge inks; one civ has none', () => {
    const fb = new Framebuffer(40, 30)
    const scene = sceneWith([{ x: 16, y: 15, civ: 1, ink: tintInk(0), level: 0.6 }, { x: 24, y: 15, civ: 2, ink: tintInk(8), level: 0.6 }], 7, true)
    new Territory().draw(fb, scene)
    const seam = [...fb.pixels].filter((p) => p === tintInk(0) + 1 || p === tintInk(8) + 1).length
    expect(seam).toBeGreaterThan(8)
    const same = new Framebuffer(40, 30)
    new Territory().draw(same, sceneWith([{ x: 16, y: 15, civ: 1, ink: tintInk(0), level: 0.6 }, { x: 24, y: 15, civ: 1, ink: tintInk(0), level: 0.6 }], 7, true))
    expect([...same.pixels].filter((p) => p === tintInk(0) + 1).length).toBe(0)
  })

  test('one civ\'s overlapping lights read as one patch: the cover is the max, never the sum', () => {
    const one = new Framebuffer(40, 30)
    new Territory().draw(one, sceneWith([{ x: 20, y: 15, civ: 1, ink: tintInk(2), level: 0.2 }], 7, true))
    const stacked = new Framebuffer(40, 30)
    new Territory().draw(stacked, sceneWith([0, 1, 2, 3].map(() => ({ x: 20, y: 15, civ: 1, ink: tintInk(2), level: 0.2 })), 7, true))
    expect([...stacked.pixels]).toEqual([...one.pixels])
  })

  test('a probe mark is a diamond, a home mark a ring', () => {
    const fb = new Framebuffer(40, 30)
    const scene = sceneWith([], 5, false)
    scene.diamonds.push(10, 10, 3, lineInk(2), 1, 0, 1)
    scene.rings.push(30, 15, 4, lineInk(5), 1)
    new Territory().draw(fb, scene)
    const at = (ink: number): [number, number][] => {
      const out: [number, number][] = []
      fb.pixels.forEach((p, i) => {
        if (p === ink) {
          out.push([i % 40, Math.floor(i / 40)])
        }
      })
      return out
    }
    const diamond = at(lineInk(2))
    expect(diamond.length).toBe(12)
    expect(diamond.every(([x, y]) => Math.abs(x - 10) + Math.abs(y - 10) === 3)).toBe(true)
    const ring = at(lineInk(5))
    expect(ring.some(([x, y]) => Math.abs(x - 30) + Math.abs(y - 15) > 4)).toBe(true)
  })
})

describe('civ book', () => {
  test('lights name systems; a system the frame lost is skipped; the first read only primes', () => {
    const book = new CivBook()
    const frame = frameOf(STARS, [civRow(1, 10, 100, 2)], [lightRow(100, 10, 1), lightRow(101, 11, 1), lightRow(999, 99, 1)])
    expect(book.read(frame)).toBe(true)
    expect(book.read(frame)).toBe(false)
    expect(book.count).toBe(3)
    expect(book.indexOfRow(0)).toBe(0)
    expect(book.indexOfRow(2)).toBe(-1)
    expect(book.added.length).toBe(0)
    book.read(frameOf(STARS, [civRow(1, 10, 100, 2)], [lightRow(100, 10, 1), lightRow(102, 12, 1), lightRow(103, 13, 2, true)]))
    expect(book.added).toEqual([{ sys: 102, civ: 1, mark: false }, { sys: 103, civ: 2, mark: true }])
    expect(book.removed.map((c) => c.sys).sort()).toEqual([101, 999])
    expect(book.homeSysOf(book.civs.get(1)!)).toBe(100)
  })
})

describe('civ layer', () => {
  const input = (frame: FrameData, camera: Camera, at = 10): CivSceneInput => ({ view: viewOf(frame), camera, at, far: 0, system: 0, selected: -1 })

  test('no civ: no scene, so the map is untouched', () => {
    const layer = new CivLayer()
    const frame = frameOf(STARS, [], [])
    layer.observe(frame, 0)
    expect(layer.scene(input(frame, cameraAt(3)))).toBeNull()
  })

  test('two civs in view wear two hues; lost lights and civs out of view draw nothing', () => {
    const layer = new CivLayer()
    const frame = frameOf(STARS, [civRow(1, 10, 100, 2), civRow(2, 13, 103, 2), civRow(3, 77, 777, 1)], [lightRow(100, 10, 1), lightRow(101, 11, 1), lightRow(102, 12, 2), lightRow(103, 13, 2), lightRow(777, 77, 3), lightRow(104, 14, 2, true)])
    layer.observe(frame, 0)
    const scene = layer.scene(input(frame, cameraAt(3)))!
    expect(scene.stamps.n).toBe(4)
    expect(new Set([...scene.stamps.civ.slice(0, 4)])).toEqual(new Set([1, 2]))
    expect(layer.hues.hueOf(1)).not.toBe(layer.hues.hueOf(2))
    expect(layer.hues.hueOf(3)).toBe(-1)
    expect(scene.rings.length / 5).toBe(2)
    expect(scene.diamonds.length / 7).toBe(1)
    expect(layer.seen).toBe(true)
    expect(layer.tally()).toEqual({ live: 3, starfaring: 3, lights: 5, ended: 0 })
  })

  test('tint cover stays at or under the design level; one faint probe diamond per light, under the home ring', () => {
    const layer = new CivLayer()
    const frame = frameOf(STARS, [civRow(1, 10, 100, 1), civRow(2, 13, 103, 1)], [lightRow(100, 10, 1), lightRow(103, 13, 2), lightRow(104, 14, 1, true), lightRow(104, 14, 2, true)])
    layer.observe(frame, 0)
    const scene = layer.scene(input(frame, cameraAt(3), 30))!
    for (let k = 0; k < scene.stamps.n; k++) {
      expect(scene.stamps.level[k]).toBeLessThanOrEqual(0.2 + 1e-6)
    }
    expect(scene.diamonds.length / 7).toBe(1)
    const ringAlpha = Math.min(...[0, 1].map((k) => scene.rings[k * 5 + 4]))
    expect(scene.diamonds[4]).toBeLessThan(ringAlpha / 2)
    expect(scene.diamonds[3]).toBe(lineInk(layer.hues.hueOf(layer.book.civ[2])))
    const map = layer.scene({ ...input(frame, cameraAt(3), 31), far: 0.4 })!
    expect(map.diamonds.length).toBe(0)
  })

  test('at map zoom no marks or ships; at system zoom the tint fades out', () => {
    const layer = new CivLayer()
    const ships = [[1, 100, 104, 0, 2e10, 0].slice(0, CIV_SHIP_COLUMNS)]
    const frame = frameOf(STARS, [civRow(1, 10, 100, 1)], [lightRow(100, 10, 1), lightRow(104, 14, 1, true)], ships, 1e10)
    layer.observe(frame, 0)
    const far = layer.scene({ ...input(frame, cameraAt(3)), far: 1 })!
    expect(far.diamonds.length).toBe(0)
    expect(far.dots.length).toBe(0)
    const near = layer.scene({ ...input(frame, cameraAt(3), 30) })!
    expect(near.diamonds.length).toBe(7)
    expect(near.dots.length).toBeGreaterThan(0)
    const system = layer.scene({ ...input(frame, cameraAt(3), 31), system: 1 })!
    expect(system.stamps.level[0]).toBe(0)
    expect(system.borders).toBe(false)
  })

  test('a settled light pulses once the book is primed; an ended civ leaves embers', () => {
    const layer = new CivLayer()
    layer.observe(frameOf(STARS, [civRow(1, 10, 100, 1)], [lightRow(100, 10, 1)]), 0)
    layer.observe(frameOf(STARS, [civRow(1, 10, 100, 2)], [lightRow(100, 10, 1), lightRow(101, 11, 1)]), 1)
    expect(layer.fx.pulses.map((p) => [p.sys, p.kind])).toEqual([[101, 'settle']])
    const ended = frameOf(STARS, [], [])
    ;(ended as { civEpitaphs: Float64Array }).civEpitaphs = Float64Array.from([1, 100, 0, 1, 1, 2])
    layer.observe(ended, 2)
    expect(layer.fx.embers.map((e) => e.sys).sort()).toEqual([100, 101])
    const scene = layer.scene(input(ended, cameraAt(3), 2.5))!
    expect(scene.stamps.n).toBe(2)
    expect(scene.stamps.civ[0]).toBe(-2)
  })
})

describe('hud tally', () => {
  test('reads as a count with a hover of starfaring, settled and ended', () => {
    expect(civLine(3)).toBe('CIVILISATIONS 3')
    expect(civTipText(1, 1, 0)).toBe('1 STARFARING · 1 LIGHT SETTLED · 0 ENDED')
    expect(civTipText(2, 40, 1)).toBe('2 STARFARING · 40 LIGHTS SETTLED · 1 ENDED')
  })
})

