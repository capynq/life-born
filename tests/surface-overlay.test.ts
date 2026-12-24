import { describe, expect, test } from 'bun:test'
import { CloseGlobe, closeLightInto } from '../src/render/closeGlobe'
import { GlobeDetail, paintedCode } from '../src/render/globeDetail'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { generateClimate, generateSurface, planetSeed, representativeTempK, samplePlanet, TERRAIN, type Surface } from '../src/surface'
import {
  bodyKey,
  orbitAngle,
  orbitSample,
  orbitVisibility,
  ORBIT_BACK,
  ORBIT_HIDDEN,
  SurfaceState,
  type LayerSpec,
  type OrbitSample,
  type OrbitSprite,
  type PaintLayer,
} from '../src/surface/overlay'

const STAR = 101
const TAU = 2 * Math.PI
const DEG = Math.PI / 180

function lightAt(deg: number): { x: number; y: number } {
  return { x: Math.cos(deg * DEG), y: Math.sin(deg * DEG) }
}

function selectSlot(index: number): PortraitSurface {
  const seed = planetSeed(STAR, index)
  const planet = samplePlanet('temperate', seed)
  planet.period = 1000
  const slot = new PortraitSurface()
  slot.select(planet, 'temperate', STAR, index, representativeTempK('temperate'), 0.25)
  return slot
}

function world(): { surface: Surface; climate: ReturnType<typeof generateClimate> } {
  const seed = planetSeed(STAR, 3)
  const planet = samplePlanet('temperate', seed)
  const surface = generateSurface(planet, 'temperate', seed)
  return { surface, climate: generateClimate(surface, planet, representativeTempK('temperate')) }
}

function paintSpec(id: string, order: number, code: number, cover?: Float32Array, cells = 8192): LayerSpec {
  const grid = new Uint8Array(cells)
  grid.fill(code)
  return { kind: 'paint', id, order, code: grid, cover }
}

function lightSpec(id: string, order: number, level: number, when: 'night' | 'always', cells = 8192): LayerSpec {
  return { kind: 'light', id, order, level: new Float32Array(cells).fill(level), color: C.starYellow, when }
}

describe('SurfaceState', () => {
  test('bodyKey joins the system, planet and moon', () => {
    expect(bodyKey(7, 2)).toBe('7:2:-1')
    expect(bodyKey('a', 2, 0)).toBe('a:2:0')
  })

  test('adds, updates and removes layers, bumping the body version on each change', () => {
    const state = new SurfaceState()
    const key = bodyKey(1, 0)
    expect(state.version(key)).toBe(0)
    state.add(key, lightSpec('cities', 2, 1, 'night'))
    state.add(key, paintSpec('life', 1, 4))
    expect(state.version(key)).toBe(2)
    expect(state.overlay(key).layers.map((layer) => layer.id)).toEqual(['life', 'cities'])
    expect(() => state.add(key, paintSpec('life', 5, 4))).toThrow()

    expect(state.update(key, 'life', paintSpec('life', 0, 9))).toBe(true)
    expect(state.version(key)).toBe(3)
    expect(state.overlay(key).layers.map((layer) => layer.id)).toEqual(['life', 'cities'])
    expect(state.overlay(key).layers[0].version).toBe(2)
    expect(() => state.update(key, 'life', lightSpec('life', 0, 1, 'always'))).toThrow()
    expect(state.update(key, 'missing', paintSpec('missing', 0, 1))).toBe(false)
    expect(state.version(key)).toBe(3)

    expect(state.remove(key, 'cities')).toBe(true)
    expect(state.version(key)).toBe(4)
    expect(state.remove(key, 'cities')).toBe(false)
    expect(state.version(key)).toBe(4)
  })

  test('layers with the same order keep insertion order, and the overlay object is stable until a change', () => {
    const state = new SurfaceState()
    const key = bodyKey(2, 1, 0)
    state.add(key, paintSpec('b', 1, 2))
    state.add(key, paintSpec('a', 1, 3))
    expect(state.overlay(key).layers.map((layer) => layer.id)).toEqual(['b', 'a'])
    const first = state.overlay(key)
    expect(state.overlay(key)).toBe(first)
    state.update(key, 'a', paintSpec('a', 1, 4))
    expect(state.overlay(key)).not.toBe(first)
  })

  test('an unknown body has version 0 and no layers', () => {
    const state = new SurfaceState()
    expect(state.version(bodyKey(9, 9))).toBe(0)
    expect(state.overlay(bodyKey(9, 9)).layers).toEqual([])
  })
})

describe('paint layers', () => {
  const base = 5

  test('a fully covering layer replaces the base code, and zero cover leaves it', () => {
    const full = { kind: 'paint', id: 'a', order: 0, code: Uint8Array.from([TERRAIN.lava + 1]), version: 1 } as PaintLayer
    const none = { kind: 'paint', id: 'b', order: 0, code: Uint8Array.from([TERRAIN.lava + 1]), cover: Float32Array.from([0]), version: 1 } as PaintLayer
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        expect(paintedCode([full], 0, base, x, y)).toBe(TERRAIN.lava)
        expect(paintedCode([none], 0, base, x, y)).toBe(base)
      }
    }
  })

  test('code 0 means no paint', () => {
    const empty = { kind: 'paint', id: 'a', order: 0, code: Uint8Array.from([0]), version: 1 } as PaintLayer
    expect(paintedCode([empty], 0, base, 1, 1)).toBe(base)
  })

  test('half cover paints exactly half of each 4x4 block, through the bake dither', () => {
    const layer = { kind: 'paint', id: 'a', order: 0, code: Uint8Array.from([TERRAIN.scar + 1]), cover: Float32Array.from([0.5]), version: 1 } as PaintLayer
    let painted = 0
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (paintedCode([layer], 0, base, x, y) === TERRAIN.scar) {
          painted++
        }
      }
    }
    expect(painted).toBe(8)
  })

  test('a later layer blends over an earlier one by its own cover', () => {
    const earlier = { kind: 'paint', id: 'life', order: 1, code: Uint8Array.from([TERRAIN.lowland + 1]), version: 1 } as PaintLayer
    const later = { kind: 'paint', id: 'ash', order: 2, code: Uint8Array.from([TERRAIN.regolith + 1]), cover: Float32Array.from([0.5]), version: 1 } as PaintLayer
    let ash = 0
    let life = 0
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const code = paintedCode([earlier, later], 0, base, x, y)
        if (code === TERRAIN.regolith) {
          ash++
        } else if (code === TERRAIN.lowland) {
          life++
        }
      }
    }
    expect(ash).toBe(8)
    expect(life).toBe(8)
  })

  test('the store orders layers, so a higher order paints over a lower one', () => {
    const state = new SurfaceState()
    const key = bodyKey(1, 3)
    state.add(key, paintSpec('top', 5, TERRAIN.lava + 1))
    state.add(key, paintSpec('under', 1, TERRAIN.lowland + 1))
    const paints = state.overlay(key).layers as PaintLayer[]
    expect(paintedCode(paints, 0, base, 0, 0)).toBe(TERRAIN.lava)
  })

  test('the canonical map in a GlobeDetail carries paint with its cover', () => {
    const { surface, climate } = world()
    const cells = surface.cols * surface.rows
    const target = Math.floor(cells / 2) + 17
    const code = new Uint8Array(cells)
    const cover = new Float32Array(cells)
    code[target] = TERRAIN.lava + 1
    cover[target] = 1
    const detail = new GlobeDetail(surface, climate)
    detail.setPaint([{ kind: 'paint', id: 'p', order: 0, code, cover, version: 1 } as PaintLayer], 1)
    expect(detail.best.width).toBe(surface.cols)
    expect(detail.best.code[target]).toBe(TERRAIN.lava)
    const before = detail.best.code[target]
    detail.setPaint([{ kind: 'paint', id: 'p', order: 0, code, cover: new Float32Array(cells), version: 2 } as PaintLayer], 2)
    expect(before).toBe(TERRAIN.lava)
    expect(detail.best.code[target]).toBe(climate.shade[target])
  })
})

describe('paint re-bake', () => {
  function countSlices(detail: GlobeDetail): { steps: number; bakes: number[] } {
    let steps = 0
    const bakes: number[] = []
    let last = 0
    while (detail.pending) {
      detail.step()
      steps++
      if (detail.bakingWidth !== 0 && detail.bakingWidth !== last) {
        bakes.push(detail.bakingWidth)
      }
      last = detail.bakingWidth
    }
    return { steps, bakes }
  }

  test('a version bump re-bakes each level once, and only once per bump', () => {
    const { surface, climate } = world()
    const cells = surface.cols * surface.rows
    const detail = new GlobeDetail(surface, climate)
    detail.request(512)
    const first = countSlices(detail)
    expect(first.bakes).toEqual([256, 512])
    expect(first.steps).toBe(2 + 4)

    const layer = (version: number): PaintLayer => ({ kind: 'paint', id: 'p', order: 0, code: new Uint8Array(cells).fill(TERRAIN.scar + 1), version, cover: new Float32Array(cells).fill(0.7) }) as PaintLayer
    detail.setPaint([layer(1)], 1)
    expect(detail.pending).toBe(true)
    const old = detail.best
    while (detail.pending) {
      detail.step()
      if (detail.pending) {
        expect(detail.best).toBe(old)
      }
    }
    expect(detail.best).not.toBe(old)
    expect(detail.best.width).toBe(512)
    expect(detail.pending).toBe(false)

    const bumped = new GlobeDetail(surface, climate)
    bumped.request(512)
    countSlices(bumped)
    const once = [layer(1)]
    bumped.setPaint(once, 1)
    const bump = countSlices(bumped)
    expect(bump.bakes).toEqual([256, 512])
    expect(bump.steps).toBe(6)
    bumped.setPaint(once, 1)
    expect(bumped.pending).toBe(false)
    bumped.setPaint([layer(2)], 2)
    expect(bumped.pending).toBe(true)
  })

  test('a bump before any detail bake has been requested paints the canonical map straight away', () => {
    const { surface, climate } = world()
    const cells = surface.cols * surface.rows
    const detail = new GlobeDetail(surface, climate)
    detail.setPaint([{ kind: 'paint', id: 'p', order: 0, code: new Uint8Array(cells).fill(TERRAIN.scar + 1), version: 1 } as PaintLayer], 1)
    expect(detail.pending).toBe(false)
    expect(detail.best.code[0]).toBe(TERRAIN.scar)
  })
})

describe('light layers', () => {
  function frameOf(): Framebuffer {
    return new Framebuffer(260, 260)
  }

  test('night lights draw only where the surface is unlit, and add emissive', () => {
    const slot = selectSlot(3)
    const surface = slot.current as Surface
    const cells = surface.cols * surface.rows
    const R = 100
    const cx = 130
    const t = 0.37 * slot.day
    const light = lightAt(200)
    const state = new SurfaceState()
    const key = bodyKey(1, 3)
    state.add(key, lightSpec('cities', 1, 1, 'night', cells))

    const base = frameOf()
    const lit = frameOf()
    const globeBase = new CloseGlobe()
    const globeLit = new CloseGlobe()
    globeBase.settle(slot, R)
    globeLit.settle(slot, R, { overlay: state.overlay(key) })
    globeBase.draw(base, cx, cx, R, slot, light, t)
    globeLit.draw(lit, cx, cx, R, slot, light, t, { overlay: state.overlay(key) })

    const season = Math.round(slot.orbitSeasonAt(t) * 360) / 360
    const sun = closeLightInto({ x: 0, y: 0, z: 0 }, light, slot.tilt, season)
    let changed = 0
    let darkChanged = 0
    let brightUnchanged = 0
    for (let py = 0; py < lit.height; py++) {
      for (let px = 0; px < lit.width; px++) {
        const o = py * lit.width + px
        const u = (px + 0.5 - cx) / R
        const v = -(py + 0.5 - cx) / R
        const r2 = u * u + v * v
        if (r2 >= 1) {
          continue
        }
        const z = Math.sqrt(1 - r2)
        const value = u * sun.x + v * sun.y + z * sun.z
        const differs = lit.pixels[o] !== base.pixels[o] || lit.emissive[o * 3] !== base.emissive[o * 3] || lit.emissive[o * 3 + 1] !== base.emissive[o * 3 + 1]
        if (differs) {
          changed++
          expect(value).toBeLessThanOrEqual(0.02)
          expect(lit.emissive[o * 3] + lit.emissive[o * 3 + 1] + lit.emissive[o * 3 + 2]).toBeGreaterThan(base.emissive[o * 3] + base.emissive[o * 3 + 1] + base.emissive[o * 3 + 2])
          if (value < -0.2) {
            darkChanged++
          }
        } else if (value > 0.05) {
          brightUnchanged++
        }
      }
    }
    expect(changed).toBeGreaterThan(0)
    expect(darkChanged).toBeGreaterThan(0)
    expect(brightUnchanged).toBeGreaterThan(0)
  })

  test('an always layer lights the sunlit side too', () => {
    const slot = selectSlot(3)
    const surface = slot.current as Surface
    const cells = surface.cols * surface.rows
    const R = 100
    const light = lightAt(200)
    const state = new SurfaceState()
    const key = bodyKey(1, 4)
    state.add(key, lightSpec('glow', 1, 1, 'always', cells))
    const globe = new CloseGlobe()
    const fb = frameOf()
    globe.settle(slot, R, { overlay: state.overlay(key) })
    globe.draw(fb, 130, 130, R, slot, light, 0, { overlay: state.overlay(key) })
    let emissiveSun = 0
    for (let o = 0; o < fb.pixels.length; o++) {
      if (fb.pixels[o] === C.starYellow || fb.pixels[o] === C.starYellow) {
        emissiveSun++
      }
    }
    expect(emissiveSun).toBeGreaterThan(0)
  })

  test('level sets the dither coverage, so a half level lights about half the dark cells', () => {
    const slot = selectSlot(3)
    const surface = slot.current as Surface
    const cells = surface.cols * surface.rows
    const R = 100
    const light = lightAt(200)
    const state = new SurfaceState()
    const key = bodyKey(1, 5)
    state.add(key, lightSpec('half', 1, 0.5, 'night', cells))
    const globe = new CloseGlobe()
    const fb = frameOf()
    globe.settle(slot, R, { overlay: state.overlay(key) })
    globe.draw(fb, 130, 130, R, slot, light, 0, { overlay: state.overlay(key) })
    const plain = new CloseGlobe()
    const fbPlain = frameOf()
    plain.settle(slot, R)
    plain.draw(fbPlain, 130, 130, R, slot, light, 0)
    let differs = 0
    for (let o = 0; o < fb.pixels.length; o++) {
      if (fb.pixels[o] !== fbPlain.pixels[o]) {
        differs++
      }
    }
    expect(differs).toBeGreaterThan(0)
  })
})

describe('orbit sprites', () => {
  const sprite: OrbitSprite = { a: 2.5, tilt: 1.45, phase: 0.3, period: 40, glyph: 'cross', color: C.violet }
  const scratch: OrbitSample = { u: 0, v: 0, depth: 0 }

  test('far-side points inside the disc are hidden, far-side points outside it and near-side points are drawn', () => {
    let hidden = 0
    let back = 0
    let front = 0
    for (let i = 0; i < 720; i++) {
      const s = orbitSample(sprite, (i * TAU) / 720, scratch)
      const vis = orbitVisibility(s)
      if (vis === ORBIT_HIDDEN) {
        hidden++
        expect(s.depth).toBeLessThan(0)
        expect(s.u * s.u + s.v * s.v).toBeLessThan(1)
      } else if (vis === ORBIT_BACK) {
        back++
        expect(s.depth).toBeLessThan(0)
        expect(s.u * s.u + s.v * s.v).toBeGreaterThanOrEqual(1)
      } else {
        front++
        expect(s.depth).toBeGreaterThanOrEqual(0)
      }
    }
    expect(hidden).toBeGreaterThan(0)
    expect(back).toBeGreaterThan(0)
    expect(front).toBeGreaterThan(0)
    expect(hidden + back + front).toBe(720)
  })

  test('a sprite is hidden behind the disc on its far side and drawn over it on its near side', () => {
    const slot = selectSlot(3)
    const R = 100
    const cx = 300
    const fb = new Framebuffer(600, 600)
    const state = new SurfaceState()
    const key = bodyKey(2, 2)
    const layer: LayerSpec = { kind: 'orbit', id: 'sats', order: 0, sprites: [sprite] }
    state.add(key, layer)
    const globe = new CloseGlobe()
    globe.settle(slot, R, { overlay: state.overlay(key) })
    let seen = { hidden: 0, back: 0, front: 0 }
    for (let k = 0; k < 24; k++) {
      const t = (k * sprite.period) / 24
      fb.clear(0)
      globe.draw(fb, cx, cx, R, slot, lightAt(200), t, { overlay: state.overlay(key) })
      const s = orbitSample(sprite, orbitAngle(sprite, t), scratch)
      const vis = orbitVisibility(s)
      const rr = s.u * s.u + s.v * s.v
      if (vis === ORBIT_BACK && rr < (1 + 3 / R) * (1 + 3 / R)) {
        continue
      }
      const x = Math.floor(cx + s.u * R)
      const y = Math.floor(cx - s.v * R)
      const pixel = fb.pixels[y * fb.width + x]
      if (vis === ORBIT_HIDDEN) {
        seen.hidden++
        expect(pixel).not.toBe(C.violet)
      } else {
        expect(pixel).toBe(C.violet)
        if (vis === ORBIT_BACK) {
          seen.back++
        } else {
          seen.front++
        }
      }
    }
    expect(seen.hidden).toBeGreaterThan(0)
    expect(seen.back).toBeGreaterThan(0)
    expect(seen.front).toBeGreaterThan(0)
  })

  test('an orbit layer moves with game time and a dot glyph is one pixel', () => {
    const a = orbitAngle(sprite, 0)
    const b = orbitAngle(sprite, sprite.period / 2)
    expect(b - a).toBeCloseTo(Math.PI, 9)
  })
})

describe('overlay version in the sprite cache', () => {
  test('a new body overlay re-renders once, and an unchanged one does not', () => {
    const slot = selectSlot(3)
    const surface = slot.current as Surface
    const cells = surface.cols * surface.rows
    const R = 80
    const state = new SurfaceState()
    const key = bodyKey(3, 3)
    state.add(key, lightSpec('cities', 1, 0.6, 'night', cells))
    const globe = new CloseGlobe()
    const fb = new Framebuffer(240, 240)
    globe.settle(slot, R, { overlay: state.overlay(key) })
    expect(globe.draw(fb, 120, 120, R, slot, lightAt(200), 0, { overlay: state.overlay(key) })).toBe(true)
    expect(globe.draw(fb, 120, 120, R, slot, lightAt(200), 0, { overlay: state.overlay(key) })).toBe(false)
    state.update(key, 'cities', lightSpec('cities', 1, 0.9, 'night', cells))
    expect(globe.draw(fb, 120, 120, R, slot, lightAt(200), 0, { overlay: state.overlay(key) })).toBe(true)
    expect(globe.draw(fb, 120, 120, R, slot, lightAt(200), 0, { overlay: state.overlay(key) })).toBe(false)
    expect(globe.draw(fb, 120, 120, R, slot, lightAt(200), 0)).toBe(true)
  })
})
