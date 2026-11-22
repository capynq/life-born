import { describe, expect, test } from 'bun:test'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { starTone } from '../src/render/stars'
import {
  BIOME,
  generateClimate,
  generateSurface,
  moonKind,
  moonSurface,
  ringSpecFor,
  TERRAIN,
  type Climate,
  type Surface,
} from '../src/surface'
import { moonClimate, rampInputsOf } from '../src/surface/climate'
import { CELL_RAMP_FLAT, BIOME_SHADE_BASE } from '../src/surface/biomes'
import { heatOf, heatStepOf, NEUTRAL_LOOK, rampLookFor, rockTintOf, starGainOf, SUN_TONE, type PlanetLook } from '../src/surface/look'
import { PALETTE_RGB } from '../src/render/palette'
import { planetStateFor, lightOfLum } from '../src/systems/classify'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import type { MoonSpec, PlanetSpec } from '../src/systems/types'

function spec(overrides: Partial<PlanetSpec>): PlanetSpec {
  return { name: 'p', index: 0, x: 3, e: 0, omega: 0, m0: 0, period: 1, composition: 'rocky', massEarth: 1, radiusEarth: 1, wet: false, moons: [], ...overrides }
}

function count(climate: Climate, biome: number): number {
  let n = 0
  for (const s of climate.shade) {
    if (s === BIOME_SHADE_BASE + biome) {
      n++
    }
  }
  return n
}

describe('heat ramp', () => {
  test('nothing below 350 K, full at 900 K, in steps', () => {
    expect(heatOf(300)).toBe(0)
    expect(heatOf(350)).toBe(0)
    expect(heatOf(900)).toBe(1)
    expect(heatOf(5000)).toBe(1)
    expect(heatStepOf(349)).toBe(0)
    expect(heatStepOf(620)).toBeGreaterThan(0)
    expect(heatStepOf(900)).toBe(4)
  })

  test('a hot world gets its own darker ramp, a glow and a dim night colour; a cool one shares the flat ramp', () => {
    const cool = generateClimate(generateSurface(spec({}), 'desert', 11), spec({}), 300)
    const hot = generateClimate(generateSurface(spec({}), 'desert', 11), spec({}), 800)
    expect(cool.ramp).toBeUndefined()
    expect(hot.ramp).toBeDefined()
    expect(hot.heat ?? 0).toBeGreaterThan(0.5)
    const hotDesert = BIOME_SHADE_BASE + BIOME.hotDesert
    const lum = (ramp: Uint8Array, k: number): number => PALETTE_RGB[ramp[hotDesert * 4 + k] * 3] + PALETTE_RGB[ramp[hotDesert * 4 + k] * 3 + 1] + PALETTE_RGB[ramp[hotDesert * 4 + k] * 3 + 2]
    expect(lum(hot.ramp as Uint8Array, 3)).toBeLessThan(lum(CELL_RAMP_FLAT, 3))
    expect(hot.night).toBeDefined()
  })

  test('two hot temperatures far apart paint differently, two close ones alike', () => {
    const surface = generateSurface(spec({}), 'desert', 11)
    const a = generateClimate(surface, spec({}), 420)
    const b = generateClimate(surface, spec({}), 430)
    const c = generateClimate(surface, spec({}), 880)
    expect(a.ramp).toBe(b.ramp)
    expect(a.ramp).not.toBe(c.ramp)
  })
})

describe('ice only where water ice is plausible', () => {
  test('a cold dry rock shows no ice sheet, a cold wet one does', () => {
    const dry = spec({ wet: false })
    const wet = spec({ wet: true })
    const dryClimate = generateClimate(generateSurface(dry, 'desert', 5), dry, 200)
    const wetClimate = generateClimate(generateSurface(wet, 'super-earth', 5), wet, 200)
    expect(count(dryClimate, BIOME.iceSheet)).toBe(0)
    expect(count(dryClimate, BIOME.bareRock)).toBeGreaterThan(0)
    expect(count(wetClimate, BIOME.iceSheet)).toBeGreaterThan(0)
  })

  test('a hot icy world shows rock, not ice, and a cold one keeps its ice', () => {
    const icy = spec({ composition: 'icy', wet: true })
    const surface = generateSurface(icy, 'frozen', 8)
    const hot = generateClimate(surface, icy, 500)
    const cold = generateClimate(surface, icy, 150)
    expect(count(hot, BIOME.iceSheet)).toBe(0)
    expect(count(cold, BIOME.iceSheet)).toBeGreaterThan(0)
    expect(hot.shade.includes(TERRAIN.ice)).toBe(false)
  })

  test('no hot world has snow-capped peaks', () => {
    const p = spec({ wet: false, massEarth: 2 })
    const climate = generateClimate(generateSurface(p, 'super-earth', 14), p, 600)
    expect(count(climate, BIOME.alpine)).toBe(0)
    expect(count(climate, BIOME.iceSheet)).toBe(0)
  })
})

describe('starlight colour', () => {
  test('the Sun is neutral, a red dwarf is redder than a hot star', () => {
    expect(starGainOf(SUN_TONE)).toBeNull()
    const red = starGainOf(starTone(1.5))
    const blue = starGainOf(starTone(60))
    expect(red).not.toBeNull()
    expect(blue).not.toBeNull()
    if (red === null || blue === null) {
      return
    }
    expect(red[0] / red[2]).toBeGreaterThan(blue[0] / blue[2])
    expect(Math.max(...red)).toBeCloseTo(1, 9)
  })

  test('an M dwarf and a 40 mass star give one planet different ramps, the Sun gives the shared one', () => {
    const p = spec({ wet: true })
    const surface = generateSurface(p, 'temperate', 3)
    const at = (mass: number): Climate => generateClimate(surface, p, 285, 0, 0.3, { ...NEUTRAL_LOOK, tone: starTone(mass) })
    expect(at(GAME_MASS_PER_SUN).ramp).toBeUndefined()
    const dwarf = at(1.5)
    const hot = at(40)
    expect(dwarf.ramp).toBeDefined()
    expect(hot.ramp).toBeDefined()
    expect(Array.from(dwarf.ramp as Uint8Array)).not.toEqual(Array.from(hot.ramp as Uint8Array))
  })
})

describe('variety from metals, age and mass', () => {
  test('metals redden or grey the rock, a solar host leaves a mid-aged Earth mass untinted', () => {
    expect(rockTintOf(1, 1000, 1, 280)).toBeNull()
    const rich = rockTintOf(3, 1000, 1, 280)
    const poor = rockTintOf(0.1, 1000, 1, 280)
    expect(rich?.rgb[0] ?? 0).toBeGreaterThan(poor?.rgb[0] ?? 255)
  })

  test('four planets of one class differ when their hosts differ', () => {
    const p = spec({ massEarth: 1 })
    const surface = generateSurface(p, 'desert', 9)
    const looks: PlanetLook[] = [NEUTRAL_LOOK, { metals: 3, age: 1000, tone: SUN_TONE }, { metals: 0.1, age: 2000, tone: SUN_TONE }, { metals: 1, age: 100, tone: SUN_TONE }]
    const ramps = looks.map((look) => generateClimate(surface, p, 300, 0, 0.3, look).ramp)
    expect(ramps[0]).toBeUndefined()
    const distinct = new Set(ramps.slice(1).map((r) => Array.from(r as Uint8Array).join(',')))
    expect(distinct.size).toBe(3)
  })

  test('the same look gives the same climate object', () => {
    const p = spec({})
    const surface = generateSurface(p, 'desert', 9)
    const look = { metals: 3, age: 1000, tone: SUN_TONE }
    expect(generateClimate(surface, p, 300, 0, 0.3, look)).toBe(generateClimate(surface, p, 300, 0, 0.3, { ...look }))
  })

  test('a gas giant picks a band palette by its name and a hot one gets a thermal tint', () => {
    const names = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf']
    const ramps = new Set(
      names.map((name) => {
        const p = spec({ name, composition: 'gasGiant', massEarth: 200, radiusEarth: 10 })
        return Array.from(rampLookFor(rampInputsOf(generateSurface(p, 'gas-giant', 4), p, 120, NEUTRAL_LOOK))?.ramp ?? []).join(',')
      }),
    )
    expect(ramps.size).toBeGreaterThan(2)
    const p = spec({ name: 'alpha', composition: 'gasGiant', massEarth: 200, radiusEarth: 10 })
    const hot = rampLookFor(rampInputsOf(generateSurface(p, 'gas-giant', 4), p, 700, NEUTRAL_LOOK))
    expect(hot?.heat ?? 0).toBeGreaterThan(0)
  })
})

describe('moon kinds', () => {
  const moon = (xm: number): MoonSpec => ({ name: 'm', xm, e: 0, omega: 0, m0: 0, period: 5, radiusEarth: 0.3 })

  test('inner moons of a gas giant roll separately', () => {
    const kinds = new Set<string>()
    for (let seed = 1; seed < 40; seed++) {
      kinds.add([0, 1, 2, 3].map((i) => moonKind(moon(0.05), 'gas-giant', seed, i)).join(','))
    }
    const mixed = [...kinds].some((k) => k.includes('volcanic') && k.includes('icy'))
    expect(mixed).toBe(true)
  })

  test('a moon surface follows its kind and each moon of a parent differs', () => {
    let seed = 1
    while (moonKind(moon(0.05), 'gas-giant', seed, 0) !== 'volcanic') {
      seed++
    }
    expect(moonSurface(moon(0.05), 'gas-giant', seed, 0).terrain.includes(TERRAIN.sulphur)).toBe(true)
    const a = moonSurface(moon(0.5), 'gas-giant', seed, 1)
    const b = moonSurface(moon(0.5), 'gas-giant', seed, 2)
    expect(Array.from(a.terrain)).not.toEqual(Array.from(b.terrain))
  })

  test('a moon rig draws its kind with no weather: an icy moon is ice, a barren one is not', () => {
    const icy = moonSurface(moon(0.5), 'gas-giant', 7, 3)
    const barren = moonSurface(moon(0.5), 'temperate', 7, 3)
    expect(icy.terrain.includes(TERRAIN.ice)).toBe(true)
    expect(barren.terrain.includes(TERRAIN.ice)).toBe(false)
    const slot = new PortraitSurface()
    const asPlanet = spec({ name: 'moon' })
    slot.selectMoon(moon(0.5), asPlanet, 'gas-giant', 7, 3, 100)
    expect(slot.current?.terrain.includes(TERRAIN.ice)).toBe(true)
    expect(slot.climateMap?.airless).toBe(true)
  })

  test('a moon climate is its terrain with the host look', () => {
    const s: Surface = moonSurface(moon(0.5), 'temperate', 7, 3)
    const c = moonClimate(s, 800, rampInputsOf(s, spec({}), 800, NEUTRAL_LOOK))
    expect(c.shade[0]).toBe(s.terrain[0])
    expect(c.heat ?? 0).toBeGreaterThan(0)
  })
})

describe('the surface cache key covers the ring', () => {
  test('two giants with the same seed, class and wetness but different rings get their own surfaces', () => {
    let a: PlanetSpec | null = null
    let b: PlanetSpec | null = null
    for (let k = 0; k < 400 && (a === null || b === null); k++) {
      const p = spec({ name: `g${k}`, composition: 'gasGiant', massEarth: 100 + k, radiusEarth: 10 })
      const ring = ringSpecFor(p, 'gas-giant')
      if (ring !== null && a === null) {
        a = p
      } else if (ring !== null && a !== null && ring.seed !== ringSpecFor(a, 'gas-giant')?.seed) {
        b = p
      }
    }
    expect(a).not.toBeNull()
    expect(b).not.toBeNull()
    if (a === null || b === null) {
      return
    }
    const sa = generateSurface(a, 'gas-giant', 77)
    const sb = generateSurface(b, 'gas-giant', 77)
    expect(sa).not.toBe(sb)
    expect(sa.rings).toEqual(ringSpecFor(a, 'gas-giant'))
    expect(sb.rings).toEqual(ringSpecFor(b, 'gas-giant'))
  })
})

describe('the runaway greenhouse comes on gradually', () => {
  test('a wet Earth-mass world warms by degrees as its star brightens through the zone edge', () => {
    const light = (lum: number) => lightOfLum(lum)
    const p = spec({ wet: true, massEarth: 1, x: 0.97 / 2.7 })
    const temps: number[] = []
    for (let lum = 1; lum <= 1.4; lum += 0.01) {
      temps.push(planetStateFor(p, light(lum)).tempK)
    }
    let biggest = 0
    for (let i = 1; i < temps.length; i++) {
      biggest = Math.max(biggest, Math.abs(temps[i] - temps[i - 1]))
    }
    expect(biggest).toBeLessThan(40)
    expect(temps[temps.length - 1]).toBeGreaterThan(temps[0] + 100)
    expect(planetStateFor(p, light(1.4)).cls).toBe('greenhouse')
    expect(planetStateFor(p, light(1)).cls).not.toBe('greenhouse')
  })
})
