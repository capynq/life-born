import { describe, expect, test } from 'bun:test'
import { CloseGlobe } from '../src/render/closeGlobe'
import { COLONY_REACH, GROWN_STEPS, LIT_STEPS, PLACES, PLAN, STEP_DRAWS } from '../src/render/colonies/colonies.constants'
import { cellUnder } from '../src/render/colonies/colonyPlace'
import { colonyOf, type ColonyFacts, type ColonyLook } from '../src/render/colonies/colonyRule'
import { colonySitesOf, grownAt, type ColonySite } from '../src/render/colonies/colonySites'
import { ColonyView } from '../src/render/colonies/colonyView'
import { Framebuffer } from '../src/render/framebuffer'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { drawGlobe, lockedRotation } from '../src/render/globe'
import { planetSeed, representativeTempK, samplePlanet, SEASON_PHASES } from '../src/surface'
import { BIOME, BIOME_SHADE_BASE } from '../src/surface/biomes'
import { civClimate } from '../src/surface/civPaint'
import { isWater } from '../src/surface/lifePaint'
import { NEUTRAL_LOOK, type PlanetLook } from '../src/surface/look'
import { TERRAIN } from '../src/surface/terrain'
import type { Climate, Surface } from '../src/surface/types'
import type { PlanetClass } from '../src/systems/types'
import { STAGE } from '../src/systems/civ/config'

/* Colonies on other worlds (LB-143). */

const TAU = 2 * Math.PI
const SOLID: readonly PlanetClass[] = ['barren', 'frozen', 'desert', 'temperate', 'ocean', 'lava']

const facts = (f: Partial<ColonyFacts>): ColonyFacts => ({ stage: STAGE.starfaring, share: 0.4, hue: 3, dark: false, own: false, peak: 1, leapt: true, ...f })
const look = (grown: number, more: Partial<ColonyLook> = {}): ColonyLook => ({ grown, lit: 1, hue: 3, ruined: false, ...more })

interface World {
  slot: PortraitSurface
  surface: Surface
  climate: Climate
  sites: readonly ColonySite[]
}

interface When { warmer?: number; season?: number; tilt?: number; look?: Partial<PlanetLook> }

function at(cls: PlanetClass, sys: number, { warmer = 0, season = 0, tilt, look }: When = {}): World {
  const slot = new PortraitSurface()
  slot.select(samplePlanet(cls, planetSeed(sys, 3)), cls, sys, 3, representativeTempK(cls) + warmer, season, tilt, { ...NEUTRAL_LOOK, ...look })
  const surface = slot.current!
  const climate = slot.climateMap!
  return { slot, surface, climate, sites: colonySitesOf(surface, climate) }
}

const world = (cls: PlanetClass, sys: number): World => at(cls, sys, { season: 0.25, tilt: 0 })

/* Every place, plan and part of a world's colony. */
const namesAt = (cls: PlanetClass, sys: number, when: When = {}): string[] => at(cls, sys, when).sites.map((s) => s.name)

const drownedSites = (w: World): readonly ColonySite[] => colonySitesOf({ ...w.surface, terrain: new Uint8Array(w.surface.terrain.length).fill(TERRAIN.shallowWater) }, undefined)

type Hooked = Pick<CloseGlobe, 'colony' | 'settle' | 'draw'> & { colonies: { draw(f: unknown): void; glow: { count: number } } }

/* The world's own globe with that colony on it, its k-th place turned `at` from the middle. */
function paint(w: World, R: number, l: ColonyLook | null, o: { at?: number; light?: { x: number; y: number }; k?: number; times?: number } = {}): { fb: Framebuffer; ms: number[]; lights: number } {
  const globe = new CloseGlobe() as unknown as Hooked
  globe.colony = l
  const draw = globe.colonies.draw.bind(globe.colonies)
  const ms: number[] = []
  globe.colonies.draw = (f) => {
    for (let n = 0; n < (o.times ?? 1); n++) {
      const t = performance.now()
      draw(f)
      ms.push(performance.now() - t)
    }
  }
  const size = 2 * R + 9
  const fb = new Framebuffer(size, size)
  fb.clear(0)
  const options = { viewLon: w.sites[o.k ?? 0].place.lon * TAU - 1.5 * Math.PI + (o.at ?? 0), clouds: false }
  globe.settle(w.slot, R, options)
  globe.draw(fb, R + 4, R + 4, R, w.slot, o.light ?? { x: -0.7, y: -0.7 }, 0, options)
  return { fb, ms, lights: globe.colonies.glow.count }
}

/* The pixels a colony changes on its globe. */
function marks(w: World, R: number, l: ColonyLook, o: Parameters<typeof paint>[3] = {}): number[] {
  const bare = paint(w, R, null, o).fb
  const with_ = paint(w, R, l, o).fb
  return [...with_.pixels.keys()].filter((k) => with_.pixels[k] !== bare.pixels[k])
}

const NIGHT = { at: 0.9, light: { x: -1, y: 0 } }

describe('what stands of a colony', () => {
  test('nothing before the leap or without a share, more with every light held', () => {
    expect(colonyOf(facts({ stage: STAGE.spacefaring }))).toBeNull()
    expect(colonyOf(facts({ share: 0 }))).toBeNull()
    const grown = [0.01, 0.1, 0.4, 0.8, 1].map((share) => colonyOf(facts({ share }))!.grown)
    expect(grown).toEqual([...grown].sort((a, b) => a - b))
    expect(grown[0]).toBeGreaterThan(0)
    expect(grown[4]).toBe(1)
  })

  test('a dark age puts its lights out and leaves it standing', () => {
    expect(colonyOf(facts({ dark: true }))).toEqual({ ...colonyOf(facts({}))!, lit: 0 })
  })

  test('the end leaves ruins only where a people had left its home, larger for a greater one', () => {
    expect(colonyOf(facts({ stage: STAGE.ended, leapt: false }))).toBeNull()
    const small = colonyOf(facts({ stage: STAGE.ended, share: 0, peak: 2 }))!
    const great = colonyOf(facts({ stage: STAGE.ended, share: 0, peak: 300 }))!
    expect([small.ruined, small.lit]).toEqual([true, 0])
    expect(great.grown).toBeGreaterThan(small.grown)
  })
})

describe('where it stands', () => {
  test('never in the sea where there is land, never in lava, on a cliff or near a pole, over many worlds', () => {
    let seen = 0
    let level = 0
    for (const cls of SOLID) {
      for (let sys = 0; sys < 40; sys++) {
        const { surface, climate, sites } = world(cls, sys)
        const { cols, rows, height, terrain } = surface
        const slope = (cell: number): number => {
          const row = Math.floor(cell / cols)
          const about = [-1, 0, 1].flatMap((r) => [-1, 0, 1].map((c) => Math.min(rows - 1, Math.max(0, row + r)) * cols + ((cell + c + cols) % cols)))
          return Math.max(...about.map((k) => Math.abs(height[k] - height[cell])))
        }
        const slopes = [...height.keys()].filter((k) => !isWater(terrain[k])).map(slope).sort((a, b) => a - b)
        /* A few specks of land leave no choice but the flattest of them. */
        const land = [...terrain.keys()].filter((k) => !isWater(terrain[k]) && Math.abs((Math.floor(k / cols) + 0.5) / rows - 0.5) < 0.21).length
        for (const { place, plan } of sites) {
          if (plan === PLAN.raft) {
            expect(land).toBeLessThan(5)
            continue
          }
          expect(isWater(terrain[place.cell]) || isWater(climate.shade[place.cell])).toBe(false)
          expect([TERRAIN.lava as number, BIOME_SHADE_BASE + BIOME.lake, BIOME_SHADE_BASE + BIOME.ocean]).not.toContain(climate.shade[place.cell])
          expect(terrain[place.cell]).not.toBe(TERRAIN.lava)
          expect(Math.abs(place.lat - 0.5)).toBeLessThan(0.22)
          if (land > 60) {
            level++
            expect(slope(place.cell)).toBeLessThanOrEqual(slopes[Math.floor(slopes.length * 0.85)])
          }
          seen++
        }
      }
    }
    expect(seen).toBeGreaterThan(400)
    expect(level).toBeGreaterThan(seen * 0.95)
  })

  test('what it is built of fits the ground', () => {
    const plansOf = (cls: PlanetClass): number[] => [...new Set(Array.from({ length: 12 }, (_, sys) => world(cls, sys).sites.map((s) => s.plan)).flat())].sort()
    expect(plansOf('barren')).toEqual([PLAN.rock])
    expect(plansOf('frozen')).toEqual([PLAN.ice])
    expect(plansOf('desert')).toEqual([PLAN.desert])
    expect(plansOf('temperate')).toContain(PLAN.garden)
  })

  test('each later building stands on ground that carries it too', () => {
    const { surface, sites } = world('ocean', 14)
    const middle = sites[0].parts.filter((p) => p.from > 0)
    expect(middle.length).toBeGreaterThan(4)
    for (const part of middle) {
      expect(isWater(surface.terrain[cellUnder(sites[0].place, part.a, part.b, surface.cols, surface.rows)])).toBe(false)
    }
  })

  test('a world with no land gets rafts', () => {
    expect(drownedSites(world('ocean', 25)).map((s) => s.plan)).toEqual([PLAN.raft, PLAN.raft, PLAN.raft])
  })

  test('the same after a reload, whatever a people paints over the ground', () => {
    for (const cls of ['barren', 'desert', 'temperate'] as const) {
      const a = world(cls, 6)
      const spots = JSON.stringify(a.sites)
      expect(JSON.stringify(world(cls, 6).sites)).toBe(spots)
      for (const cover of [0.15, 0.5]) {
        const over = civClimate(a.climate, a.surface, { stage: STAGE.starfaring, hue: 2, mode: 0, ice: false, cover })
        expect(JSON.stringify(colonySitesOf(a.surface, over))).toBe(spots)
      }
    }
  })

  test('no season, and no warming or cooling by 5 or 10 K, moves a place or changes a building', () => {
    for (const cls of SOLID) {
      for (let sys = 0; sys < 30; sys++) {
        const usual = namesAt(cls, sys)
        expect(usual.length).toBeGreaterThan(0)
        for (let k = 1; k < SEASON_PHASES; k++) {
          expect(namesAt(cls, sys, { season: k / SEASON_PHASES })).toEqual(usual)
        }
        for (const warmer of [-10, -5, 5, 10]) {
          expect(namesAt(cls, sys, { warmer, season: 0.25 })).toEqual(usual)
        }
      }
    }
  }, 60000)

  test('the strip, the card and the close-up name the same sites, whatever lives there or is built on it', () => {
    for (const cls of ['temperate', 'ocean', 'desert'] as const) {
      for (let sys = 0; sys < 10; sys++) {
        const strip = namesAt(cls, sys)
        expect(namesAt(cls, sys, { season: 0.75, tilt: 0.4, look: { life: 7 } })).toEqual(strip)
        expect(namesAt(cls, sys, { season: 0.25, look: { life: 3, age: 9 } })).toEqual(strip)
      }
    }
  })

  test('seas freeze over once as a world cools, on the same step of warmth in every season', () => {
    let froze = 0
    for (const cls of ['temperate', 'ocean'] as const) {
      for (let sys = 0; sys < 6; sys++) {
        const plans = Array.from({ length: 24 }, (_, k) => [0, 0.25, 0.6].map((season) => namesAt(cls, sys, { warmer: 200 + 5 * k - representativeTempK(cls), season }).join()))
        expect(plans.every(([a, b, c]) => a === b && b === c)).toBe(true)
        const changes = plans.filter(([a], k) => k > 0 && a !== plans[k - 1][0]).length
        expect(changes).toBeLessThanOrEqual(1)
        froze += changes
      }
    }
    expect(froze).toBeGreaterThan(8)
  })

  test('a world that keeps one face to its star shows its first place whatever way the light falls', () => {
    const drawnWith = (w: World, light: { x: number; y: number }, colony?: ColonyView): Uint8Array => {
      const fb = new Framebuffer(40, 40)
      fb.clear(0)
      drawGlobe(fb, fb.emissive, 20, 20, 14, w.surface, { rotation: lockedRotation(light), lightDir: light, clouds: false, colony }, w.climate)
      return fb.pixels
    }
    for (const cls of SOLID) {
      for (let sys = 0; sys < 40; sys++) {
        const w = world(cls, sys)
        const view = new ColonyView()
        /* The least a colony shows: its first place alone. */
        view.settle(w.surface, w.climate, look(0.3), true)
        for (let k = 0; k < 8; k++) {
          const light = { x: Math.cos((k * TAU) / 8), y: Math.sin((k * TAU) / 8) }
          expect(drawnWith(w, light, view)).not.toEqual(drawnWith(w, light))
        }
      }
    }
  }, 60000)
})

describe('how it grows', () => {
  test('only ever adds, and its places come one after another', () => {
    const { sites } = world('barren', 11)
    let was = -1
    for (let g = 0; g <= 1.0001; g += 0.05) {
      const n = sites.reduce((sum, site, k) => sum + site.parts.filter((p) => p.from <= grownAt(k, g)).length, 0)
      expect(n).toBeGreaterThanOrEqual(was)
      was = n
    }
    expect(PLACES.map((_, k) => grownAt(k, 0.5) >= 0)).toEqual([true, true, false])
    expect(sites[0].parts.every((p) => p.from <= 1 && Math.hypot(p.a, p.b) + Math.max(p.w, p.h) * 0.3 < COLONY_REACH)).toBe(true)
  })

  test('a first look shows it as it stands; from then on a step at a time', () => {
    const w = world('barren', 11)
    const view = new ColonyView()
    view.update(w.surface, w.climate, look(0.5))
    const at = view.stamp
    view.update(w.surface, w.climate, look(0.5))
    expect(view.stamp).toBe(at)
    let steps = 0
    for (let k = 0; k < GROWN_STEPS * STEP_DRAWS; k++) {
      const before = view.stamp
      view.update(w.surface, w.climate, look(1))
      steps += view.stamp - before
    }
    expect(steps).toBe(GROWN_STEPS / 2)
    for (let k = 0; k < LIT_STEPS * STEP_DRAWS + 4; k++) {
      view.update(w.surface, w.climate, look(1, { lit: 0 }))
    }
    expect(view.stamp).toBe(at + steps + LIT_STEPS)
  })

  test('a world that changes for good has its colony rebuilt in place, never in a jump', () => {
    const warm = world('temperate', 11)
    const cold = at('temperate', 11, { warmer: 200 - representativeTempK('temperate') })
    const view = new ColonyView()
    const inner = view as unknown as { grown: number; sites: readonly ColonySite[] }
    view.update(warm.surface, warm.climate, look(1))
    const was = inner.sites
    expect(inner.grown).toBe(GROWN_STEPS)
    let swapped = -1
    let last = inner.grown
    for (let k = 0; k < 3 * GROWN_STEPS * STEP_DRAWS + 200; k++) {
      view.update(cold.surface, cold.climate, look(1))
      expect(Math.abs(inner.grown - last)).toBeLessThanOrEqual(1)
      if (swapped < 0 && inner.sites !== was) {
        swapped = inner.grown
      }
      last = inner.grown
    }
    expect(swapped).toBeLessThanOrEqual(1)
    expect(swapped).toBeGreaterThanOrEqual(0)
    expect(inner.grown).toBe(GROWN_STEPS)
    expect(inner.sites[0].plan).toBe(PLAN.ice)
    expect(inner.sites[0].place.cell).toBe(was[0].place.cell)
  })

  test('a world that goes under a deck of cloud loses it at once', () => {
    const w = world('barren', 11)
    const deck = world('gas-giant', 11)
    const view = new ColonyView()
    const inner = view as unknown as { grown: number; sites: readonly ColonySite[] }
    view.update(w.surface, w.climate, look(1))
    const was = view.stamp
    view.update(deck.surface, deck.climate, look(1))
    expect([inner.sites.length, inner.grown]).toEqual([0, 0])
    expect(view.stamp).toBeGreaterThan(was)
    const after = view.stamp
    view.update(deck.surface, deck.climate, look(1))
    expect(view.stamp).toBe(after)
  })

  test('one whose world dries out, freezes or loses its air mostly stays where it stood', () => {
    let kept = 0
    for (let sys = 0; sys < 40; sys++) {
      const home = world('temperate', sys).sites[0].place.cell
      kept += (['desert', 'frozen', 'barren'] as const).filter((cls) => world(cls, sys).sites[0].place.cell === home).length
    }
    expect(kept).toBeGreaterThan(120 * 0.6)
  })

  test('one that becomes a people of its own keeps its place and is full grown', () => {
    const own = colonyOf(facts({ own: true, share: 0, stage: STAGE.worldwide }))!
    expect([own.grown, own.lit, own.ruined]).toEqual([1, 1, false])
  })
})

describe('how it is drawn', () => {
  test('a spot of light on a small globe, at night too, and never smaller on the way in', () => {
    for (const cls of ['barren', 'frozen', 'desert', 'temperate', 'ocean'] as const) {
      const w = world(cls, 11)
      let was = 0
      for (const R of [5, 8, 12, 18, 26, 36, 50, 70, 100]) {
        const n = marks(w, R, look(1), NIGHT).length
        expect(n).toBeGreaterThan(0)
        expect(n).toBeGreaterThanOrEqual(was * 0.8)
        was = n
      }
    }
  })

  test('glows at night only, and not in a dark age or once ruined', () => {
    const w = world('barren', 11)
    const lights = (l: ColonyLook, o: Parameters<typeof paint>[3]): number => paint(w, 60, l, o).lights
    const day = { light: { x: 0, y: w.sites[0].place.lat < 0.5 ? -0.01 : 0.01 } }
    expect(lights(look(0.3), NIGHT)).toBeGreaterThan(20)
    expect(lights(look(0.3), day)).toBe(0)
    expect(lights(look(0.3, { lit: 0 }), NIGHT)).toBe(0)
    expect(lights(look(1, { lit: 0, ruined: true }), NIGHT)).toBe(0)
  })

  test('ruins stand where the colony stood', () => {
    for (const cls of ['barren', 'frozen', 'desert', 'temperate'] as const) {
      const w = world(cls, 11)
      const lived = new Set(marks(w, 80, look(1)))
      const left = marks(w, 80, look(1, { lit: 0, ruined: true }))
      expect(left.length).toBeGreaterThan(lived.size * 0.3)
      expect(left.filter((k) => lived.has(k)).length).toBeGreaterThan(left.length * 0.75)
    }
  })

  test('turns away with the globe and stands still while it does', () => {
    const w = world('barren', 11)
    expect(marks(w, 60, look(0.3), { at: Math.PI })).toEqual([])
    const a = paint(w, 60, look(0.8))
    const b = paint(w, 60, look(0.8))
    expect(Bun.hash(a.fb.pixels)).toBe(Bun.hash(b.fb.pixels))
  })

  test('budget: a full colony on a globe 120 px across stays under 0.2 ms', () => {
    for (const cls of ['barren', 'frozen', 'desert', 'temperate', 'ocean'] as const) {
      const w = world(cls, 11)
      const ms = paint(w, 60, look(1), { times: 400 }).ms.slice(200).sort((a, b) => a - b)
      console.log(`${cls}: median ${ms[100].toFixed(3)} ms, 95th ${ms[190].toFixed(3)} ms`)
      expect(ms[100]).toBeLessThan(0.2)
    }
  })
})
