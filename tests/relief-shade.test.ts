import { describe, expect, test } from 'bun:test'
import { CloseGlobe } from '../src/render/closeGlobe'
import { blankShading } from '../src/render/closeGlobeShade'
import { ensureSprite, newSpriteBuffers } from '../src/render/closeGlobeSprite'
import { buildTable } from '../src/render/closeGlobeTable'
import { drawGlobe } from '../src/render/globe'
import { clearGrounds } from '../src/render/relief/groundBake'
import { groundWidthFor } from '../src/render/relief/bakeBudget'
import { DISSOLVE_STEPS, GroundView } from '../src/render/relief/groundView'
import { generateClimate } from '../src/surface'
import { MORPH_STEPS } from '../src/surface/morph'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { FEATURE } from '../src/render/relief/groundGrid'
import { MAT, MAT_OF_SHADE, MATERIALS } from '../src/render/relief/materials.constants'
import { matTable, TABLE_SHIFT } from '../src/render/relief/matTable'
import { reliefLookOf } from '../src/render/relief/reliefLook'
import { shadeRelief } from '../src/render/relief/reliefShade'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { generateSurface, planetSeed, representativeTempK, samplePlanet, type Surface } from '../src/surface'
import { LIFE_SHADE } from '../src/surface/biomes'
import { mixAt } from '../src/surface/morphMix'
import { planMorph } from '../src/surface/morphPlan'
import { TERRAIN } from '../src/surface/terrain'
import type { Climate } from '../src/surface/types'
import type { PlanetClass } from '../src/systems/types'

const R = 60
const SIZE = 2 * R + 16
const MID = SIZE / 2

function slotOf(cls: PlanetClass): PortraitSurface {
  const slot = new PortraitSurface()
  slot.select(samplePlanet(cls, planetSeed(101, 4)), cls, 101, 4, representativeTempK(cls), 0.25)
  return slot
}

function surfaceOf(cls: PlanetClass): Surface {
  const seed = planetSeed(101, 3)
  return generateSurface(samplePlanet(cls, seed), cls, seed)
}

function draw(globe: CloseGlobe, slot: PortraitSurface, size: number, viewLon: number, light = { x: -0.8, y: -0.6 }): Uint8Array {
  const fb = new Framebuffer(SIZE, SIZE)
  fb.clear(C.void)
  globe.draw(fb, MID, MID, size, slot, light, 0, { viewLon, clouds: false })
  return Uint8Array.from(fb.pixels)
}

function settled(slot: PortraitSurface, size: number): CloseGlobe {
  const globe = new CloseGlobe()
  globe.settle(slot, size)
  return globe
}

describe('a solid world lit from its star', () => {
  test('only a world with air has a rim of it', () => {
    for (const [cls, airless] of [['barren', true], ['lava', true], ['icy-ocean', true], ['desert', false], ['temperate', false]] as const) {
      const look = reliefLookOf(surfaceOf(cls), undefined)
      expect([cls, look.air === null]).toEqual([cls, airless])
    }
  })

  test('a desert a few pixels wide wears a quieter limb than a large one', () => {
    const slot = slotOf('desert')
    const rim = (size: number): Set<number> => {
      const p = draw(settled(slot, size), slot, size, 0, { x: -1, y: 0 })
      const row = p.slice(MID * SIZE, (MID + 1) * SIZE).filter((c) => c !== C.void)
      return new Set([row[0], row[row.length - 1]])
    }
    expect(rim(9.5)).toEqual(new Set([C.ochre, C.navy]))
    expect(rim(30)).toEqual(new Set([C.peach, C.maroon]))
  })

  test('the relief follows the light: the same ground lit from the other side is another picture, and its night side is dark', () => {
    const slot = slotOf('barren')
    const left = draw(settled(slot, R), slot, R, 0, { x: -1, y: 0 })
    const right = draw(settled(slot, R), slot, R, 0, { x: 1, y: 0 })
    const tones = (p: Uint8Array, from: number, to: number): number => new Set(p.slice(MID * SIZE + MID + from, MID * SIZE + MID + to)).size
    expect(tones(left, -50, -10)).toBeGreaterThan(tones(left, 48, 58))
    expect(tones(right, 10, 50)).toBeGreaterThan(tones(right, -58, -48))
  })

  test('the dither rides with the ground: one pixel of turn moves the picture and leaves little else changed', () => {
    for (const cls of ['barren', 'desert', 'frozen'] as const) {
      const slot = slotOf(cls)
      const globe = settled(slot, R)
      let odd = 0
      let seen = 0
      let last = draw(globe, slot, R, 0)
      for (let turn = 1; turn <= 12; turn++) {
        const now = draw(globe, slot, R, -turn / R)
        for (let y = MID - 28; y < MID + 28; y++) {
          for (let x = MID - 28; x < MID + 28; x++) {
            const k = y * SIZE + x
            seen++
            odd += now[k] !== last[k] && now[k] !== last[k - 1] && now[k] !== last[k + 1] ? 1 : 0
          }
        }
        last = now
      }
      expect(odd / seen).toBeLessThan(0.05)
    }
  })

  test('a change of size leaves the dither where it was', () => {
    const slot = slotOf('desert')
    const near = settled(slot, R)
    draw(near, slot, R, 2.3)
    draw(near, slot, R + 1, 2.3)
    const back = draw(near, slot, R, 2.3)
    expect(back).toEqual(draw(settled(slot, R), slot, R, 2.3))
  })

  test('a world part way through a change takes each cell from the side it has reached', () => {
    const a = slotOf('desert')
    const b = slotOf('ocean')
    const from = { surface: a.current!, climate: a.climateMap! }
    const to = { surface: b.current!, climate: b.climateMap! }
    const mid = mixAt(planMorph(from, to), from, to, 8)
    const look = reliefLookOf(mid.surface, mid.climate)
    expect(look.sides.length).toBe(2)
    expect(new Set(look.pick)).toEqual(new Set([0, 1]))
  })
})

describe('the materials', () => {
  test('a world that starts to change keeps the picture it had until its own map is baked', () => {
    const from = slotOf('temperate')
    const to = slotOf('barren')
    const a = { surface: from.current as Surface, climate: from.climateMap as Climate }
    const b = { surface: { ...(to.current as Surface), seed: a.surface.seed }, climate: to.climateMap as Climate }
    const globe = settled(from, 180)
    const big = (slot: PortraitSurface): Uint8Array => {
      const fb = new Framebuffer(400, 400)
      globe.draw(fb, 200, 200, 180, slot, { x: -0.8, y: -0.6 }, 0, { clouds: false })
      return Uint8Array.from(fb.pixels)
    }
    const was = big(from)
    const mid = mixAt(planMorph(a, b), a, b, 1)
    Object.defineProperty(from, 'current', { get: () => mid.surface })
    Object.defineProperty(from, 'climateMap', { get: () => mid.climate })
    expect(big(from)).toEqual(was)
  })

  test('new ground under cells that look the same comes in patches, none at the start and all at the end', () => {
    const side = (bare: boolean): { surface: Surface; climate: Climate } => {
      const seed = planetSeed(101, 3)
      const planet = { ...samplePlanet('barren', seed), bare }
      const surface = generateSurface(planet, 'barren', seed)
      return { surface, climate: generateClimate(surface, planet, representativeTempK('barren'), 0) }
    }
    const a = side(false)
    const b = side(true)
    const plan = planMorph(a, b)
    const share = (step: number): number => {
      const toB = mixAt(plan, a, b, step).climate.mix?.toB as Uint8Array
      return toB.reduce((sum, v) => sum + v, 0) / toB.length
    }
    expect(share(0)).toBe(0)
    expect(share(MORPH_STEPS / 2)).toBeGreaterThan(0.3)
    expect(share(MORPH_STEPS / 2)).toBeLessThan(0.7)
    expect(share(MORPH_STEPS)).toBe(1)
  })

  test('a card waiting for a finer ground stops waiting once the deck it turned to is made', () => {
    clearGrounds()
    const ground = new GroundView()
    const fb = new Framebuffer(96, 96)
    const opts = { rotation: 0, lightDir: { x: -1, y: 0 }, ground }
    drawGlobe(fb, undefined, 48, 48, 40, surfaceOf('temperate'), opts)
    expect(ground.pending).toBe(true)
    const deck = surfaceOf('gas-giant')
    const want = groundWidthFor(40)
    drawGlobe(fb, undefined, 48, 48, 40, deck, opts)
    expect(ground.pending).toBe(true)
    expect(ground.shown[0].width).toBeLessThan(want)
    const until = performance.now() + 4000
    let draws = 0
    while (ground.pending && performance.now() < until) {
      drawGlobe(fb, undefined, 48, 48, 40, deck, opts)
      draws++
    }
    expect(ground.pending).toBe(false)
    expect(ground.shown[0].width).toBe(want)
    expect(draws).toBeGreaterThanOrEqual(DISSOLVE_STEPS - 1)
  })

  test('a cloud deck tells the layer painted over it which cell, whose land and what light each pixel has', () => {
    const table = buildTable(20, 24)
    const buf = newSpriteBuffers()
    ensureSprite(buf, 48)
    const n = buf.stride * buf.stride
    const world = { cell: new Int32Array(n).fill(-1), owner: new Uint8Array(n).fill(255), lit: new Float32Array(n), cells: null, owners: Uint8Array.from({ length: 8 * 4 }, (_, k) => k) }
    const look = reliefLookOf(surfaceOf('gas-giant'), undefined)
    const ground = new GroundView()
    ground.settle(look, 20)
    shadeRelief(table, { ...blankShading(), R: 20, W: 8, H: 4, cols: 8, rows: 4, code: new Uint8Array(32), world }, look, ground, buf)
    const mid = 24 * buf.stride + 24
    expect(world.cell[mid]).toBeGreaterThanOrEqual(0)
    expect(world.owner[mid]).toBe(world.cell[mid])
    expect(world.lit[mid]).toBeGreaterThan(0.9)
    expect(new Set(world.cell.filter((c) => c >= 0)).size).toBeGreaterThan(10)
  })

  test('life keeps marks of its own in the water and in the ice', () => {
    const marks = [LIFE_SHADE.shoreWater, LIFE_SHADE.bloomThin, LIFE_SHADE.bloom, LIFE_SHADE.bloomDense, LIFE_SHADE.reef]
    const plain = [MAT.deep, MAT.sea, MAT.shelf] as readonly number[]
    expect(new Set(marks.map((shade) => MAT_OF_SHADE[shade])).size).toBe(marks.length)
    for (const shade of marks) {
      expect(plain).not.toContain(MAT_OF_SHADE[shade])
    }
    expect(matTable('shell')[LIFE_SHADE.iceTint << TABLE_SHIFT]).toBe(MAT.liveIce)
    expect(matTable('shell')[(TERRAIN.ice << TABLE_SHIFT) | FEATURE.none]).toBe(MAT.shell)
    expect(matTable('shell')[(LIFE_SHADE.iceVein << TABLE_SHIFT) | FEATURE.linea]).toBe(MAT.glowIce)
  })

  test('every ramp has six steps', () => {
    for (const { ramp } of MATERIALS) {
      expect(ramp.length).toBe(6)
    }
  })
})
