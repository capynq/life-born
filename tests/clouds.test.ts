import { afterEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { CloseGlobe } from '../src/render/closeGlobe'
import { drawGlobe } from '../src/render/globe'
import { buildTable, fillTable, makeTable, tableCount } from '../src/render/closeGlobeTable'
import { blankShading } from '../src/render/closeGlobeShade'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB } from '../src/render/palette'
import { cloudWidthFor, CloudView } from '../src/render/relief/cloudView'
import { CLOUD_INK, CLOUD_RAMP, CLOUD_WIDEST, CUT_COLS, CUT_ROWS, SKY_TURN_S, VEIL_CLOUD, VEIL_ZERO } from '../src/render/relief/cloud.constants'
import { CloudClock, skyStep, turnsOfStep } from '../src/render/relief/cloudClock'
import { cloudPass } from '../src/render/relief/cloudShade'
import { CloudVeil } from '../src/render/relief/cloudVeil'
import { DECK_TONES, LEAST_LIFT } from '../src/render/relief/deck.constants'
import { bakeStep, clearGrounds, wholeLevel } from '../src/render/relief/groundBake'
import { DECK_ROW, FAINT_AT, NIGHT_AT, RAMP_ROW } from '../src/render/relief/materials.constants'
import { reliefLookOf } from '../src/render/relief/reliefLook'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { planetSeed, representativeTempK, samplePlanet, type Climate, type Surface } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { MORPH_STEPS } from '../src/surface/morph'
import { mixAt } from '../src/surface/morphMix'
import { planMorph, type MorphSide } from '../src/surface/morphPlan'
import type { PlanetClass } from '../src/systems/types'

const LIGHT = { x: -0.8, y: -0.6 }

afterEach(clearGrounds)

function slotOf(cls: PlanetClass, index = 3, tone = NEUTRAL_LOOK.tone): PortraitSurface {
  const slot = new PortraitSurface()
  slot.select(samplePlanet(cls, planetSeed(101, index)), cls, 101, index, representativeTempK(cls), 0.25, 0, { ...NEUTRAL_LOOK, tone })
  return slot
}

function sideOf(cls: PlanetClass, index = 3): MorphSide {
  const slot = slotOf(cls, index)
  return { surface: slot.current as Surface, climate: slot.climateMap as Climate }
}

function lookOf(cls: PlanetClass, index = 3): ReturnType<typeof reliefLookOf> {
  const { surface, climate } = sideOf(cls, index)
  return reliefLookOf(surface, climate)
}

const luma = (ink: number): number => 0.2126 * PALETTE_RGB[ink * 3] + 0.7152 * PALETTE_RGB[ink * 3 + 1] + 0.0722 * PALETTE_RGB[ink * 3 + 2]

/* The share of the ground a world's clouds cover, by area, over the cells `where` picks. */
function coverOf(cls: PlanetClass, index: number, where: (wet: number) => boolean = () => true): number {
  const { surface, climate } = sideOf(cls, index)
  const { sky } = reliefLookOf(surface, climate)
  if (sky === null) {
    return 0
  }
  const { width, texels } = new CloudVeil().over(wholeLevel(sky.bake, 256), sky.cut, 0)
  let area = 0
  let cloudy = 0
  for (let r = 0; r < width / 2; r++) {
    const share = Math.sin(((r + 0.5) * Math.PI * 2) / width)
    for (let c = 0; c < width; c++) {
      const cell = Math.floor((r * 2 * surface.rows) / width) * surface.cols + Math.floor((c * surface.cols) / width)
      if (where(climate.precip[cell])) {
        area += share
        cloudy += (texels[r * width + c] & 255) > VEIL_ZERO ? share : 0
      }
    }
  }
  return cloudy / area
}

const mean = (values: number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length

describe('the clouds of a world', () => {
  test('are the same for a seed however many slices they are made in, and others for another seed', () => {
    const bake = lookOf('temperate').sky!.bake
    const whole = Int32Array.from(wholeLevel(bake, 256).texels)
    clearGrounds()
    let slices = 0
    while (bakeStep(bake, 256)) {
      slices++
    }
    expect(slices).toBeGreaterThan(20)
    expect(wholeLevel(bake, 256).texels).toEqual(whole)
    expect(wholeLevel(lookOf('temperate', 4).sky!.bake, 256).texels).not.toEqual(whole)
  })

  test('stand only over open ground with air', () => {
    for (const cls of ['temperate', 'ocean', 'desert', 'frozen'] as const) {
      expect([cls, lookOf(cls).sky === null]).toEqual([cls, false])
    }
    for (const cls of ['lava', 'barren', 'icy-ocean', 'greenhouse', 'gas-giant'] as const) {
      expect([cls, lookOf(cls).sky]).toEqual([cls, null])
    }
  })

  test('thin out over dry ground, and are few on a desert and many on an ocean', () => {
    const seeds = [1, 2, 3, 4, 5, 6]
    const dry = mean(seeds.map((i) => coverOf('temperate', i, (wet) => wet < 0.1)))
    const wet = mean(seeds.map((i) => coverOf('temperate', i, (rain) => rain > 0.4)))
    expect(dry).toBeLessThan(wet * 0.6)
    const land = mean(seeds.map((i) => coverOf('temperate', i)))
    expect(mean(seeds.map((i) => coverOf('desert', i)))).toBeLessThan(land * 0.6)
    expect(mean(seeds.map((i) => coverOf('ocean', i)))).toBeGreaterThan(land)
    expect(land).toBeGreaterThan(0.1)
    expect(land).toBeLessThan(0.4)
  })

  test('need to stand thicker over dry ground than over wet ground to show', () => {
    const { surface, climate } = sideOf('temperate')
    const { cut } = reliefLookOf(surface, climate).sky!
    const least = (where: (rain: number) => boolean): number[] =>
      [...climate.precip.keys()]
        .filter((cell) => where(climate.precip[cell]))
        .map((cell) => cut[Math.floor((Math.floor(cell / surface.cols) + 0.5) * (CUT_ROWS / surface.rows)) * CUT_COLS + Math.floor(((cell % surface.cols) + 0.5) * (CUT_COLS / surface.cols))])
    const dry = least((rain) => rain < 0.08)
    const wet = least((rain) => rain > 0.3)
    expect(Math.min(dry.length, wet.length)).toBeGreaterThan(50)
    expect(mean(dry)).toBeGreaterThan(mean(wet) + 15)
  })

  test('meet at the date line', () => {
    const { width, texels } = wholeLevel(lookOf('temperate').sky!.bake, 256)
    const step = (a: number, b: number): number => {
      let sum = 0
      for (let r = 0; r < width / 2; r++) {
        sum += Math.abs((texels[r * width + a] & 255) - (texels[r * width + b] & 255))
      }
      return sum
    }
    const inside = mean(Array.from({ length: width - 1 }, (_, c) => step(c, c + 1)))
    expect(step(width - 1, 0)).toBeLessThan(2 * inside)
  })

  test('the veil calls a texel clear only where no cloud is near it, and shows what the cut leaves', () => {
    const { bake, cut } = lookOf('temperate').sky!
    const level = wholeLevel(bake, 512)
    const { width, texels } = new CloudVeil().over(level, cut, 10 / CUT_COLS)
    let clear = 0
    for (let r = 0; r < width / 2; r++) {
      for (let c = 0; c < width; c++) {
        const k = r * width + c
        const over = (level.texels[k] & 255) - cut[Math.floor((r * CUT_ROWS * 2) / width) * CUT_COLS + ((Math.floor((c * CUT_COLS) / width) - 10) & (CUT_COLS - 1))]
        if ((texels[k] & 255) === 0) {
          clear++
          for (const [dr, dc] of [[0, 0], [0, 4], [0, -4], [4, 0], [-4, 0]]) {
            const near = Math.min(width / 2 - 1, Math.max(0, r + dr)) * width + ((c + dc) & (width - 1))
            expect(texels[near] & 255).toBeLessThanOrEqual(VEIL_CLOUD)
          }
        } else {
          expect(texels[k] & 255).toBe(Math.min(255, Math.max(1, over + VEIL_ZERO)))
        }
      }
    }
    expect(clear / texels.length).toBeGreaterThan(0.2)
  })
})

describe('a clouded globe', () => {
  const R = 100
  const shot = (slot: PortraitSurface, options: { clouds?: boolean; sky?: number }, size = R): Uint8Array => {
    const globe = new CloseGlobe()
    globe.settle(slot, size, options)
    const fb = new Framebuffer(260, 260)
    globe.draw(fb, 130, 130, size, slot, LIGHT, 0, options)
    return Uint8Array.from(fb.pixels)
  }

  test('has shadows beside its clouds, on the side away from the star', () => {
    const slot = slotOf('ocean')
    const over = shot(slot, { sky: 0 })
    const bare = shot(slot, { clouds: false })
    const ramp = new Set<number>(CLOUD_RAMP)
    const cloud = (x: number, y: number): boolean => ramp.has(over[y * 260 + x]) && over[y * 260 + x] !== bare[y * 260 + x]
    let away = 0
    let toward = 0
    for (let y = 60; y < 200; y++) {
      for (let x = 60; x < 200; x++) {
        const k = y * 260 + x
        if (cloud(x, y) || luma(over[k]) >= luma(bare[k])) {
          continue
        }
        away += cloud(x - 3, y - 2) ? 1 : 0
        toward += cloud(x + 3, y + 2) ? 1 : 0
      }
    }
    expect(away).toBeGreaterThan(100)
    expect(away).toBeGreaterThan(1.5 * toward)
  })

  test('its sky is the same however the pass skips clear pixels, and on a table that held another globe before', () => {
    for (const [cls, size] of [['ocean', 90], ['temperate', 130], ['ocean', 200], ['temperate', 240], ['frozen', 330], ['ocean', 450]] as const) {
      const look = lookOf(cls)
      const view = new CloudView()
      view.settle(look.sky, size)
      const half = size + 3
      const fresh = buildTable(size, half)
      const reused = makeTable(tableCount(size + 40, half + 40))
      fillTable(reused, size + 40, half + 40)
      fillTable(reused, size, half)
      const s = { ...blankShading(), R: size, lx: -0.7, ly: 0.5, lz: 0.51, clouds: true }
      let cloudy = 0
      for (let step = 0; step < 12; step++) {
        s.cloudTurns = step / 40
        s.rotTurns = step / 17
        const every = (cloudPass(fresh, s, look.sky!, view, true) as Uint8Array).slice(0, fresh.count)
        cloudy += every.filter((v) => v >= CLOUD_INK).length
        for (const table of [fresh, reused]) {
          const skipped = (cloudPass(table, s, look.sky!, view) as Uint8Array).subarray(0, fresh.count)
          expect(skipped.findIndex((v, e) => v !== every[e])).toBe(-1)
        }
      }
      expect(cloudy).toBeGreaterThan(1000)
    }
  })

  test('skips no cloud of either level while a finer one forms', () => {
    const size = 200
    const look = lookOf('temperate')
    const view = new CloudView()
    view.settle(look.sky, size)
    view.before = wholeLevel(look.sky!.bake, 64)
    const table = buildTable(size, size + 3)
    const s = { ...blankShading(), R: size, lx: -0.7, ly: 0.5, lz: 0.51, clouds: true }
    for (const share of [0.1, 0.5, 0.9]) {
      view.share = share
      const every = (cloudPass(table, s, look.sky!, view, true) as Uint8Array).slice(0, table.count)
      const skipped = (cloudPass(table, s, look.sky!, view) as Uint8Array).subarray(0, table.count)
      expect(every.filter((v) => v >= CLOUD_INK).length).toBeGreaterThan(1000)
      expect(skipped.findIndex((v, e) => v !== every[e])).toBe(-1)
    }
  })

  test('has neither cloud nor shadow with the clouds off, and stays so as the sky moves', () => {
    const slot = slotOf('ocean')
    const bare = shot(slot, { clouds: false, sky: 0 })
    expect(shot(slot, { clouds: false, sky: 0.3 })).toEqual(bare)
    const surface = slot.current as Surface
    const { sky: _sky, ...look } = reliefLookOf(surface, slot.climateMap ?? undefined)
    const globe = new CloseGlobe()
    globe.settle(slot, R, { clouds: false })
    const fb = new Framebuffer(260, 260)
    ;(globe as unknown as { groundFor: (...args: unknown[]) => unknown }).groundFor = () => ({ ...look, sky: null })
    globe.draw(fb, 130, 130, R, slot, LIGHT, 0, { clouds: true })
    expect([...fb.pixels]).toEqual([...bare])
  })

  test('its veil is cut in under 4 ms median at the widest map', () => {
    const { bake, cut } = lookOf('temperate').sky!
    const level = wholeLevel(bake, CLOUD_WIDEST)
    const veil = new CloudVeil()
    const times = Array.from({ length: 40 }, (_, k) => {
      const t0 = performance.now()
      veil.over(level, cut, (k + 1) / CUT_COLS)
      return performance.now() - t0
    }).sort((a, b) => a - b)
    console.log(`cloud veil median ${times[20].toFixed(2)} ms`)
    expect(times[20]).toBeLessThan(4)
  })

  test('shows one sky in the close-up and on the card', () => {
    const slot = slotOf('ocean')
    const [a, b] = [0.1, 0.35].map((sky) => {
      const card = new Framebuffer(80, 80)
      drawGlobe(card, undefined, 40, 40, 30, slot.current as Surface, { rotation: 0, lightDir: LIGHT, sky }, slot.climateMap ?? undefined)
      return card.pixels
    })
    const white = (p: Uint8Array): Set<number> => new Set([...p.keys()].filter((k) => p[k] === C.white || p[k] === C.snow))
    const close = new Framebuffer(80, 80)
    const globe = new CloseGlobe()
    globe.settle(slot, 30, { sky: 0.1 })
    globe.draw(close, 40, 40, 30, slot, LIGHT, 0, { sky: 0.1 })
    const same = white(close.pixels)
    const share = (other: Set<number>): number => [...same].filter((k) => other.has(k)).length / same.size
    expect(same.size).toBeGreaterThan(50)
    expect(share(white(a))).toBeGreaterThan(share(white(b)) + 0.2)
  })

  test('is drawn again only when its clouds have moved a whole pixel', () => {
    const slot = slotOf('ocean')
    const globe = new CloseGlobe()
    globe.settle(slot, R, { sky: 0 })
    const fb = new Framebuffer(260, 260)
    const draw = (sky: number): boolean => globe.draw(fb, 130, 130, R, slot, LIGHT, 0, { sky }) as unknown as boolean
    draw(turnsOfStep(5.1, R))
    const { renders } = globe.stats
    draw(turnsOfStep(5.8, R))
    expect(globe.stats.renders).toBe(renders)
    draw(turnsOfStep(6.1, R))
    expect(globe.stats.renders).toBe(renders + 1)
  })

  test('its clouds form in a clear sky over some draws, not at once', () => {
    const { sky } = lookOf('temperate')
    const view = new CloudView()
    view.update(sky, R, false)
    expect(view.shown).toBeNull()
    wholeLevel(sky!.bake, cloudWidthFor(R))
    view.update(sky, R, false)
    expect(view.shown).not.toBeNull()
    expect(view.before).toBeNull()
    expect(view.share).toBeLessThan(0.2)
    let draws = 0
    while (view.pending && draws < 50) {
      view.update(sky, R, false)
      draws++
    }
    expect(view.share).toBe(1)
    expect(draws).toBeGreaterThan(5)
  })
})

describe('the clock of the clouds', () => {
  test('goes round in its own time by the wall, however fast the world runs, and stands in a pause or where motion is reduced', () => {
    const run = (perFrame: number, still = false): number => {
      const clock = new CloudClock()
      for (let k = 0; k <= 600; k++) {
        clock.step(k * perFrame, k / 60, still)
      }
      return clock.turns
    }
    expect(run(0.01)).toBeCloseTo(10 / SKY_TURN_S, 3)
    expect(run(1000)).toBe(run(0.01))
    expect(run(0)).toBe(0)
    expect(run(1, true)).toBe(0)
  })

  test('is stepped once a frame, with the winds, by the draw phase alone, so the map moves without a card or a close-up; the worker of the globes of Story has clocks of its own', () => {
    const root = new URL('../src/', import.meta.url).pathname
    const having = (what: RegExp): string[] => [...new Bun.Glob('**/*.ts').scanSync(root)].filter((file) => what.test(readFileSync(root + file, 'utf8'))).sort()
    expect(having(/\b(cloudClock|driftClock)\.step\(/)).toEqual(['app/phases/drawPhase.ts', 'story/globes/globeDesk.ts'])
    expect(having(/from '[^']*\/globeDesk'/)).toEqual(['story/globes/globe.worker.ts'])
  })

  test('a long gap does not jump it', () => {
    const clock = new CloudClock()
    for (let k = 0; k <= 600; k++) {
      clock.step(k, k / 60, false)
    }
    expect(clock.turns).toBeCloseTo(10 / SKY_TURN_S, 3)
    const { turns } = clock
    clock.step(9999, 5000, false)
    expect(clock.turns - turns).toBeLessThan(0.2 / SKY_TURN_S)
    expect(skyStep(clock.turns, 100) - skyStep(turns, 100)).toBeLessThanOrEqual(1)
  })
})

describe('the air through a change', () => {
  test('turns with the share of the surface that has turned, and clouds stand only over what has opened', () => {
    for (const [from, to] of [['greenhouse', 'temperate'], ['temperate', 'greenhouse'], ['sub-neptune', 'desert']] as const) {
      const a = sideOf(from)
      const b = sideOf(to)
      const plan = planMorph(a, b)
      const airA = reliefLookOf(a.surface, a.climate).air!.airs[0]!.day
      let last = 0
      for (let step = 1; step < MORPH_STEPS; step++) {
        const mid = mixAt(plan, a, b, step)
        const { air, sides, pick, sky } = reliefLookOf(mid.surface, mid.climate)
        const turned = mid.climate.mix!.toB.reduce((sum, cell) => sum + cell, 0) / mid.climate.mix!.toB.length
        const rim = air!.airs.filter((each) => each!.day !== airA).length / 16
        expect(Math.abs(rim - turned)).toBeLessThanOrEqual(1 / 16)
        expect(rim).toBeGreaterThanOrEqual(last)
        last = rim
        const { cols, rows } = mid.surface
        for (let r = 2; r < rows - 2; r += 5) {
          for (let c = 2; c < cols - 2; c += 7) {
            const decked = [-1, 0, 1].every((d) => [-1, 0, 1].every((q) => sides[pick![(r + d) * cols + c + q]].drift !== null))
            if (decked) {
              expect(sky!.cut[Math.floor(((r + 0.5) * CUT_ROWS) / rows) * CUT_COLS + Math.floor(((c + 0.5) * CUT_COLS) / cols)]).toBe(255)
            }
          }
        }
      }
    }
  })
})

describe('the light of a second star on a deck', () => {
  test('lifts the night of every lane, whatever the tone of its own star', () => {
    for (const cls of ['greenhouse', 'hot-jupiter', 'gas-giant', 'ice-giant', 'sub-neptune'] as const) {
      for (const tone of [0, 0.25, 0.5, 0.75, 1]) {
        for (const index of [1, 3, 5]) {
          const slot = slotOf(cls, index, tone)
          const { ramps } = reliefLookOf(slot.current as Surface, slot.climateMap ?? undefined).sides[0]
          for (let lane = 0; lane < DECK_TONES; lane++) {
            const row = (DECK_ROW + lane) * RAMP_ROW
            expect(luma(ramps[row + FAINT_AT])).toBeGreaterThan(luma(ramps[row + NIGHT_AT]) + LEAST_LIFT)
          }
        }
      }
    }
  })
})
