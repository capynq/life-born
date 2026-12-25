import { describe, expect, test } from 'bun:test'
import { generateClimate, generateSurface, planetSeed, samplePlanet } from '../src/surface'
import { CIV_SHADE_BASE, LIFE_SHADE, LIFE_SHADE_BASE } from '../src/surface/biomes'
import { lifeCodeOf, LIFE_CODES } from '../src/surface/lifeGate'
import { sameLook } from '../src/surface/morph'
import { lookCode } from '../src/render/surfaceSlot'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import type { Climate } from '../src/surface/types'
import type { PlanetClass } from '../src/systems/types'

const look = (life?: number) => ({ metals: 1, age: 1000, tone: 0.55, ...(life === undefined ? {} : { life }) })

function world(cls: PlanetClass, seed: number, tempK: number) {
  const planet = samplePlanet(cls, seed)
  const surface = generateSurface(planet, cls, planetSeed(seed, 0))
  return { planet, surface, at: (life?: number): Climate => generateClimate(surface, planet, tempK, 0, 0.4, look(life)) }
}

function painted(climate: Climate): number {
  let n = 0
  for (const s of climate.shade) {
    if (s >= LIFE_SHADE_BASE) {
      n++
    }
  }
  return n
}

function differs(a: Climate, b: Climate): number {
  let n = 0
  for (let i = 0; i < a.shade.length; i++) {
    if (a.shade[i] !== b.shade[i]) {
      n++
    }
  }
  return n
}

describe('the life paint on a globe', () => {
  const sea = world('ocean', 2024, 282)
  const land = world('temperate', 11, 288)
  const ice = world('icy-ocean', 7, 150)

  test('a look with no rung and a lifeless world paint nothing', () => {
    for (const w of [sea, land, ice]) {
      expect(painted(w.at())).toBe(0)
      expect(painted(w.at(0))).toBe(0)
    }
  })

  test('life brought to one cell is painted round it alone, wider with every rung, and is the whole world\'s from land life on', () => {
    const { planet, surface, at } = land
    const cell = at(1).shade.indexOf(LIFE_SHADE.shoreWater)
    const sown = (life: number): Climate => generateClimate(surface, planet, 288, 0, 0.4, { ...look(life), sown: cell })
    const marks = [1, 2, 3, 4, 5].map((rung) => painted(sown(rung)))
    expect(marks[0]).toBeGreaterThan(0)
    expect(marks[0]).toBeLessThan(painted(at(1)) / 8)
    expect(sown(1).shade[cell]).toBe(LIFE_SHADE.shoreWater)
    for (let k = 1; k < marks.length; k++) {
      expect(marks[k]).toBeGreaterThan(marks[k - 1])
    }
    expect(differs(sown(6), at(6))).toBe(0)
    expect(differs(at(1), land.at(1))).toBe(0)
    expect(lookCode({ ...look(1), sown: cell })).not.toBe(lookCode(look(1)))
    expect(sameLook({ cls: 'temperate', wet: true, bare: false, life: 1, sown: cell }, { cls: 'temperate', wet: true, bare: false, life: 1 })).toBe(false)
  })

  test('a world with life is marked from the first rung and the marks only grow', () => {
    for (const w of [sea, land]) {
      const counts = [1, 2, 3, 4, 5].map((r) => painted(w.at(r)))
      expect(counts[0]).toBeGreaterThan(40)
      for (let k = 1; k < counts.length; k++) {
        expect(counts[k]).toBeGreaterThanOrEqual(counts[k - 1])
      }
      expect(counts[4]).toBeGreaterThan(counts[0])
      expect(differs(w.at(1), w.at(0))).toBeGreaterThan(40)
    }
  })

  test('the marks stay a minor share of the map: a mat, a bloom and a reef, not a continent', () => {
    for (const rung of [1, 3, 5, 7]) {
      expect(painted(sea.at(rung)) / sea.at(rung).shade.length).toBeLessThan(0.4)
    }
  })

  test('a world under an ice shell shows a glow net that grows with the rungs it can climb', () => {
    const counts = [1, 4, 5, 7].map((r) => painted(ice.at(r)))
    expect(counts[0]).toBeGreaterThan(40)
    for (let k = 1; k < counts.length; k++) {
      expect(counts[k]).toBeGreaterThan(counts[k - 1])
    }
    expect(ice.at(7).shade.includes(LIFE_SHADE.iceGlow)).toBe(true)
    expect(ice.at(1).shade.includes(LIFE_SHADE.iceGlow)).toBe(false)
    expect(painted(ice.at(7)) / ice.at(7).shade.length).toBeLessThan(0.4)
  })

  test('the surface paint never lands on ice or on a world that cannot hold the life', () => {
    expect(ice.at(3).shade.includes(LIFE_SHADE.bloom)).toBe(false)
    expect(sea.at(3).shade.includes(LIFE_SHADE.iceGlow)).toBe(false)
    const desert = world('desert', 11, 330)
    expect(painted(desert.at(3))).toBe(0)
    const giant = world('gas-giant', 5, 110)
    expect(painted(giant.at(3))).toBe(0)
  })

  test('the marks are seeded by the world: the same world paints the same, another world differently', () => {
    const again = world('ocean', 2024, 282)
    expect(Array.from(again.at(4).shade)).toEqual(Array.from(sea.at(4).shade))
    const other = world('ocean', 2025, 282)
    expect(differs(other.at(4), sea.at(4))).toBeGreaterThan(200)
  })

  test('a painted climate is cached per base climate and rung', () => {
    expect(sea.at(4)).toBe(sea.at(4))
    expect(sea.at(4)).not.toBe(sea.at(5))
    expect(sea.at(4).biome).toBe(sea.at(5).biome)
  })

  test('the life shades have their own colours and the look key tells the rungs apart', () => {
    expect(CIV_SHADE_BASE).toBe(LIFE_SHADE_BASE + 9)
    const keys = new Set([undefined, 0, 1, 2, 3, 4, 5, 6, 7].map(lifeCodeOf))
    expect(keys.size).toBe(LIFE_CODES)
  })

  test('step 1 is visible on the globe at card size', () => {
    const draw = (life: number): Uint8Array => {
      const fb = new Framebuffer(48, 48)
      fb.clear(C.void)
      drawGlobe(fb, fb.emissive, 24, 24, 21, sea.surface, { rotation: 1.2, lightDir: { x: -1, y: -0.2 }, axialTilt: 0.4, clouds: false }, sea.at(life))
      return Uint8Array.from(fb.pixels)
    }
    const a = draw(0)
    const b = draw(1)
    let changed = 0
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        changed++
      }
    }
    expect(changed).toBeGreaterThan(15)
    expect(changed).toBeLessThan(400)
  })
})
