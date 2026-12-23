import { describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { CivLooks } from '../src/app/civLooks'
import { CIV_EPITAPH_COLUMNS, CIV_FLAG, CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { CloseGlobe } from '../src/render/closeGlobe'
import { lineInk } from '../src/render/civInk'
import { Framebuffer } from '../src/render/framebuffer'
import { drawGlobe } from '../src/render/globe'
import { C, PALETTE_SIZE } from '../src/render/palette'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { Kind } from '../src/sim/bodies'
import { generateClimate, generateSurface, planetSeed, samplePlanet } from '../src/surface'
import { CELL_NIGHT, CELL_RAMP_FLAT, CIV_SHADE_BASE, CIV_SHADE_COUNT, CIV_SHADE_RUIN, CIV_SHADE_SCORCH, LIFE_SHADE_BASE, SHADE_COUNT } from '../src/surface/biomes'
import { CIV_KEYS, CIV_MODE, civKeyOf, civModeOf, type CivLook } from '../src/surface/civLook'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { CIV_KIND } from '../src/surface/biomes'
import { STAGE } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import type { FrameData } from '../src/worker/protocol'
import type { Climate } from '../src/surface/types'
import type { PlanetClass } from '../src/systems/types'
import { lightTable } from './helpers/civLights'

const civ = (stage: number, cover: number, mode: number = CIV_MODE.calm, extra: Partial<CivLook> = {}): CivLook => ({ stage, hue: 3, cover, mode, ice: false, colony: false, ...extra })

function world(cls: PlanetClass, seed: number, tempK: number) {
  const planet = samplePlanet(cls, seed)
  const surface = generateSurface(planet, cls, planetSeed(seed, 0))
  return { planet, surface, at: (c?: CivLook, life = 7): Climate => generateClimate(surface, planet, tempK, 0, 0.4, { ...NEUTRAL_LOOK, life, ...(c === undefined ? {} : { civ: c }) }) }
}

const painted = (climate: Climate): number => climate.shade.reduce((n, s) => n + (s >= CIV_SHADE_BASE ? 1 : 0), 0)
const count = (climate: Climate, code: number): number => climate.shade.reduce((n, s) => n + (s === code ? 1 : 0), 0)
const lit = (climate: Climate, hue = 3): number => [CIV_KIND.dim, CIV_KIND.light, CIV_KIND.bright].reduce((n, kind) => n + count(climate, CIV_SHADE_BASE + hue * 4 + kind), 0)
const bright = (climate: Climate, hue = 3): number => count(climate, CIV_SHADE_BASE + hue * 4 + CIV_KIND.bright)

function fnv(pixels: Uint8Array): number {
  let h = 2166136261
  for (let i = 0; i < pixels.length; i++) {
    h = Math.imul(h ^ pixels[i], 16777619)
  }
  return h >>> 0
}

function checksum(w: ReturnType<typeof world>, c: CivLook, size = 48, R = 21): number {
  const fb = new Framebuffer(size, size)
  fb.clear(C.void)
  drawGlobe(fb, fb.emissive, size / 2, size / 2, R, w.surface, { rotation: 1.2, lightDir: { x: -1, y: -0.2 }, axialTilt: 0.4, clouds: false, gameTime: 0 }, w.at(c))
  return fnv(fb.pixels)
}

describe('the civilisation paint on a globe', () => {
  const land = world('temperate', 11, 288)
  const sea = world('ocean', 2024, 282)
  const ice = world('icy-ocean', 7, 150)

  test('no civ, a world a civ cannot live on and an ended civ under ice paint nothing', () => {
    expect(painted(land.at())).toBe(0)
    expect(land.at(civ(STAGE.starfaring, 0.55)).shade).not.toEqual(land.at().shade)
    expect(painted(world('gas-giant', 5, 110).at(civ(STAGE.starfaring, 0.55)))).toBe(0)
    expect(painted(world('lava', 5, 1100).at(civ(STAGE.starfaring, 0.55)))).toBe(0)
    expect(ice.at(civ(STAGE.ended, 0))).toBe(ice.at())
  })

  test('the layer grows with the stage and its cover, and what shows at a cover shows at every higher one', () => {
    const steps = [civ(STAGE.settled, 0.04), civ(STAGE.settled, 0.14), civ(STAGE.worldwide, 0.25), civ(STAGE.worldwide, 0.42), civ(STAGE.spacefaring, 0.5), civ(STAGE.starfaring, 0.55)]
    const counts = steps.map((s) => painted(land.at(s)))
    for (let k = 1; k < counts.length; k++) {
      expect(counts[k]).toBeGreaterThan(counts[k - 1])
    }
    expect(counts[0]).toBeGreaterThan(20)
    const low = land.at(steps[1]).shade
    const high = land.at(steps[3]).shade
    let lost = 0
    for (let i = 0; i < low.length; i++) {
      if (low[i] >= CIV_SHADE_BASE && high[i] < CIV_SHADE_BASE) {
        lost++
      }
    }
    expect(lost).toBe(0)
  })

  test('the layer stays a dim share of the map and in the civ hue only', () => {
    const c = land.at(civ(STAGE.starfaring, 0.55))
    expect(painted(c) / c.shade.length).toBeLessThan(0.3)
    for (const s of c.shade) {
      if (s >= CIV_SHADE_BASE) {
        expect(s < CIV_SHADE_SCORCH ? Math.floor((s - CIV_SHADE_BASE) / 4) : 3).toBe(3)
      }
    }
    expect(count(land.at(civ(STAGE.starfaring, 0.55, CIV_MODE.calm, { hue: 9 })), CIV_SHADE_BASE + 9 * 4 + CIV_KIND.light)).toBeGreaterThan(20)
  })

  test('the marks are seeded by the world: the same world paints the same, another differently', () => {
    const again = world('temperate', 11, 288)
    expect(Array.from(again.at(civ(STAGE.worldwide, 0.3)).shade)).toEqual(Array.from(land.at(civ(STAGE.worldwide, 0.3)).shade))
    const other = world('temperate', 12, 288)
    let differs = 0
    const a = other.at(civ(STAGE.worldwide, 0.3)).shade
    const b = land.at(civ(STAGE.worldwide, 0.3)).shade
    for (let i = 0; i < a.length; i++) {
      differs += a[i] !== b[i] ? 1 : 0
    }
    expect(differs).toBeGreaterThan(200)
  })

  test('the paint depends on the look key only: a cover inside a bucket paints the bucket', () => {
    const w = world('temperate', 31, 288)
    const first = w.at(civ(STAGE.worldwide, 0.301))
    const second = w.at(civ(STAGE.worldwide, 0.324))
    expect(second).toBe(first)
    const fresh = world('temperate', 31, 288)
    expect(Array.from(fresh.at(civ(STAGE.worldwide, 0.324)).shade)).toEqual(Array.from(first.shade))
  })

  test('the civ colours keep their inks under a star of another colour', () => {
    const red = generateClimate(land.surface, land.planet, 288, 0, 0.4, { ...NEUTRAL_LOOK, tone: 0.2, life: 7, civ: civ(STAGE.starfaring, 0.55) })
    const ramp = red.ramp as Uint8Array
    const light = CIV_SHADE_BASE + 3 * 4 + CIV_KIND.bright
    expect(Array.from(ramp.slice(light * 4, light * 4 + 4))).toEqual(Array.from(CELL_RAMP_FLAT.slice(light * 4, light * 4 + 4)))
    expect(red.night?.[light]).toBe(CELL_NIGHT[light])
  })

  test('a painted climate is cached per look', () => {
    const look = civ(STAGE.worldwide, 0.3)
    expect(land.at(look)).toBe(land.at({ ...look }))
    expect(land.at(look)).not.toBe(land.at(civ(STAGE.worldwide, 0.3, CIV_MODE.war)))
    expect(land.at(look).biome).toBe(land.at().biome)
  })

  test('each home pattern shows on the globe', () => {
    const calm = land.at(civ(STAGE.worldwide, 0.4))
    const at = (mode: number): Climate => land.at(civ(STAGE.worldwide, 0.4, mode))
    expect(count(at(CIV_MODE.war), CIV_SHADE_SCORCH)).toBeGreaterThan(5)
    expect(count(calm, CIV_SHADE_SCORCH)).toBe(0)
    expect(painted(at(CIV_MODE.famine))).toBeLessThan(painted(calm))
    expect(lit(at(CIV_MODE.plague))).toBeLessThan(lit(calm))
    expect(bright(at(CIV_MODE.golden))).toBeGreaterThan(bright(calm))
    expect(painted(at(CIV_MODE.golden))).toBeGreaterThan(painted(calm))
    expect(count(at(CIV_MODE.stagnation), CIV_SHADE_BASE + 3 * 4 + CIV_KIND.dim)).toBeGreaterThan(count(calm, CIV_SHADE_BASE + 3 * 4 + CIV_KIND.dim))
    expect(bright(at(CIV_MODE.boom))).toBeGreaterThan(bright(calm))
    expect(painted(at(CIV_MODE.broken))).toBeLessThan(painted(calm))
    expect(count(at(CIV_MODE.broken), CIV_SHADE_RUIN)).toBeGreaterThan(5)
    expect(count(at(CIV_MODE.dark), CIV_SHADE_RUIN)).toBeGreaterThan(5)
    expect(at(CIV_MODE.uprising).shade).not.toEqual(calm.shade)
  })

  test('an ended civ leaves ruins and no lights', () => {
    const c = land.at(civ(STAGE.ended, 0))
    expect(count(c, CIV_SHADE_RUIN)).toBeGreaterThan(30)
    expect(lit(c)).toBe(0)
  })

  test('a colony is a lighter version: fewer marks, no scars, no ruins', () => {
    const home = land.at(civ(STAGE.starfaring, 0.55))
    const colony = land.at(civ(STAGE.starfaring, 0.1, CIV_MODE.calm, { colony: true }))
    expect(painted(colony)).toBeGreaterThan(5)
    expect(painted(colony)).toBeLessThan(painted(home) / 3)
    expect(colony.orbits).toBeUndefined()
  })

  test('a civ under the ice glows along the cracks and never paints a surface city', () => {
    const counts = [civ(STAGE.settled, 0.1, 0, { ice: true }), civ(STAGE.worldwide, 0.3, 0, { ice: true }), civ(STAGE.starfaring, 0.55, 0, { ice: true })].map((c) => painted(ice.at(c)))
    expect(counts[0]).toBeGreaterThan(20)
    expect(counts[1]).toBeGreaterThan(counts[0])
    expect(counts[2]).toBeGreaterThan(counts[1])
    expect(painted(ice.at(civ(STAGE.starfaring, 0.55))) / ice.at().shade.length).toBeLessThan(0.25)
    const c = ice.at(civ(STAGE.starfaring, 0.55))
    expect(count(c, CIV_SHADE_SCORCH) + count(c, CIV_SHADE_RUIN)).toBe(0)
    const life = ice.at(undefined, 7)
    let onLife = 0
    for (let i = 0; i < life.shade.length; i++) {
      onLife += c.shade[i] >= CIV_SHADE_BASE && life.shade[i] < LIFE_SHADE_BASE ? 1 : 0
    }
    expect(onLife).toBeGreaterThan(0)
  })

  test('an ocean world with little land still shows its civilisation', () => {
    expect(painted(sea.at(civ(STAGE.starfaring, 0.55)))).toBeGreaterThan(40)
  })

  test('stations: none before the space age, more at the stars, fewer in a dark age, none for a colony or an ice world still at home', () => {
    const orbits = (c: CivLook): number => land.at(c).orbits?.length ?? 0
    expect(orbits(civ(STAGE.worldwide, 0.4))).toBe(0)
    expect(orbits(civ(STAGE.spacefaring, 0.5))).toBeGreaterThanOrEqual(2)
    expect(orbits(civ(STAGE.starfaring, 0.55))).toBeGreaterThan(orbits(civ(STAGE.spacefaring, 0.46)))
    expect(orbits(civ(STAGE.starfaring, 0.55, CIV_MODE.dark))).toBeLessThan(orbits(civ(STAGE.starfaring, 0.55)))
    expect(orbits(civ(STAGE.starfaring, 0.55, 0, { colony: true }))).toBe(0)
    expect(ice.at(civ(STAGE.spacefaring, 0.5, 0, { ice: true })).orbits).toBeUndefined()
    expect(ice.at(civ(STAGE.starfaring, 0.55, 0, { ice: true })).orbits?.length ?? 0).toBeGreaterThan(0)
  })

  test('the stations draw as dots on a card-size globe and not on a strip-size one', () => {
    const draw = (c: CivLook, size: number, R: number): Uint8Array => {
      const fb = new Framebuffer(size, size)
      fb.clear(C.void)
      drawGlobe(fb, fb.emissive, size / 2, size / 2, R, land.surface, { rotation: 1.2, lightDir: { x: -1, y: -0.2 }, axialTilt: 0.4, clouds: false, gameTime: 0 }, land.at(c))
      return fb.pixels
    }
    const bare = { ...civ(STAGE.starfaring, 0.55) }
    const noStations = land.at(bare)
    const withoutOrbits = { ...noStations, orbits: undefined }
    const fb = new Framebuffer(48, 48)
    fb.clear(C.void)
    drawGlobe(fb, fb.emissive, 24, 24, 21, land.surface, { rotation: 1.2, lightDir: { x: -1, y: -0.2 }, axialTilt: 0.4, clouds: false, gameTime: 0 }, withoutOrbits)
    const plain = Uint8Array.from(fb.pixels)
    const dotted = draw(bare, 48, 21)
    let changed = 0
    for (let i = 0; i < plain.length; i++) {
      changed += plain[i] !== dotted[i] ? 1 : 0
    }
    expect(changed).toBeGreaterThan(0)
    expect(changed).toBeLessThan(12)
    const strip = new Framebuffer(14, 14)
    strip.clear(C.void)
    drawGlobe(strip, strip.emissive, 7, 7, 6.5, land.surface, { rotation: 1.2, lightDir: { x: -1, y: -0.2 }, axialTilt: 0.4, clouds: false, gameTime: 0 }, withoutOrbits)
    expect(Array.from(draw(bare, 14, 6.5))).toEqual(Array.from(strip.pixels))
  })

  test('the close-up draws the civ: the lights of its towns by night, stations as crosses from a big globe', () => {
    const planetSeedOf = planetSeed(11, 0)
    const planet = samplePlanet('temperate', 11)
    planet.period = 1000
    const draw = (c: CivLook | undefined, R: number, lut: boolean): { pixels: Uint8Array; inks: number; line: number } => {
      const slot = new PortraitSurface()
      slot.select(planet, 'temperate', 11, 0, 288, 0.25, undefined, { ...NEUTRAL_LOOK, life: 7, ...(c === undefined ? {} : { civ: c }) })
      expect(planetSeedOf).toBeGreaterThan(-1)
      const globe = new CloseGlobe({ lut })
      globe.settle(slot, R)
      const size = Math.ceil(R * 2.6)
      const fb = new Framebuffer(size, size)
      fb.clear(C.void)
      globe.draw(fb, size / 2, size / 2, R, slot, { x: 0.85, y: 0.3 }, 0.37 * slot.day, { clouds: false })
      let inks = 0
      let line = 0
      for (const p of fb.pixels) {
        inks += p >= PALETTE_SIZE ? 1 : 0
        line += p === lineInk(3) ? 1 : 0
      }
      return { pixels: Uint8Array.from(fb.pixels), inks, line }
    }
    const look = civ(STAGE.starfaring, 0.55)
    for (const R of [40, 120]) {
      const lutDraw = draw(look, R, true)
      expect(lutDraw.inks).toBeGreaterThan(R / 4)
      expect(draw(undefined, R, true).inks).toBe(0)
      expect(Array.from(lutDraw.pixels)).toEqual(Array.from(draw(look, R, false).pixels))
    }
    const small = draw(look, 40, true)
    const big = draw(look, 120, true)
    expect(big.line).toBeGreaterThan(0)
    expect(small.line).toBeGreaterThan(0)
  })

  test('the look key tells every look apart and stays under its bound', () => {
    expect(civKeyOf(undefined)).toBe(0)
    const keys = new Set<number>()
    for (const stage of [STAGE.settled, STAGE.worldwide, STAGE.spacefaring, STAGE.starfaring, STAGE.inward, STAGE.ended]) {
      for (const mode of Object.values(CIV_MODE)) {
        for (const hue of [0, 5, 15]) {
          for (const cover of [0, 0.1, 0.3, 0.55]) {
            for (const flags of [{}, { ice: true }, { colony: true }]) {
              keys.add(civKeyOf(civ(stage, cover, mode, { hue, ...flags })))
            }
          }
        }
      }
    }
    expect(keys.size).toBe(6 * 10 * 3 * 4 * 3)
    expect(Math.max(...keys)).toBeLessThan(CIV_KEYS)
  })

  test('the civ shades follow the life shades', () => {
    expect(CIV_SHADE_BASE).toBe(LIFE_SHADE_BASE + 9)
    expect(SHADE_COUNT).toBe(CIV_SHADE_BASE + CIV_SHADE_COUNT)
    expect(SHADE_COUNT).toBeLessThan(256)
  })

  test('home patterns and star patterns map onto the globe looks', () => {
    expect(civModeOf(PATTERN.homeBoom, 0)).toBe(CIV_MODE.boom)
    expect(civModeOf(PATTERN.homeBoom, 1)).toBe(CIV_MODE.broken)
    expect(civModeOf(PATTERN.golden, 0)).toBe(CIV_MODE.golden)
    expect(civModeOf(PATTERN.darkAge, 0)).toBe(CIV_MODE.dark)
    expect(civModeOf(PATTERN.darkAge, 1)).toBe(CIV_MODE.stagnation)
    expect(civModeOf(PATTERN.stagnation, 0)).toBe(CIV_MODE.stagnation)
    expect(civModeOf(PATTERN.inwardUprising, 0)).toBe(CIV_MODE.uprising)
    expect(civModeOf(-1, 0)).toBe(CIV_MODE.calm)
  })

  test('globe pins: the civ paint at card size', () => {
    const pins = {
      settled: checksum(land, civ(STAGE.settled, 0.1)),
      cities: checksum(land, civ(STAGE.worldwide, 0.35)),
      starfaring: checksum(land, civ(STAGE.starfaring, 0.55)),
      war: checksum(land, civ(STAGE.worldwide, 0.35, CIV_MODE.war)),
      golden: checksum(land, civ(STAGE.starfaring, 0.55, CIV_MODE.golden)),
      ended: checksum(land, civ(STAGE.ended, 0)),
      colony: checksum(land, civ(STAGE.starfaring, 0.1, CIV_MODE.calm, { colony: true })),
      ice: checksum(ice, civ(STAGE.starfaring, 0.55, CIV_MODE.calm, { ice: true })),
    }
    expect(pins).toEqual(PINS)
  })
})

const PINS = {
  settled: 1969818751,
  cities: 1488116014,
  starfaring: 1256787041,
  war: 3349703942,
  golden: 2343687975,
  ended: 291935034,
  colony: 4251011788,
  ice: 712664412,
}

function civFrame(p: { rows?: number[][]; lights?: number[][]; epitaphs?: number[][]; stars?: { id: number; sys: number }[] }): FrameData {
  const stars = p.stars ?? [{ id: 10, sys: 10 }, { id: 11, sys: 11 }]
  return {
    count: stars.length,
    id: Int32Array.from(stars.map((s) => s.id)),
    sysId: Int32Array.from(stars.map((s) => s.sys)),
    kind: Uint8Array.from(stars.map(() => Kind.Star)),
    worldYear: 1e10,
    civRows: Float64Array.from((p.rows ?? []).flat()),
    civEpitaphs: Float64Array.from((p.epitaphs ?? []).flat()),
    civAsks: new Float64Array(0),
    civLights: lightTable(p.lights ?? []),
    civShips: new Float64Array(0),
  } as unknown as FrameData
}

function row(o: { id: number; host: number; slot: number; stage: number; pattern?: number; cover?: number; flags?: number }): number[] {
  const out = new Array<number>(CIV_ROW_COLUMNS).fill(0)
  out[0] = o.id
  out[1] = -1
  out[2] = o.host
  out[3] = o.slot
  out[4] = -1
  out[6] = o.stage
  out[12] = o.flags ?? 0
  out[13] = o.pattern ?? -1
  out[18] = o.cover ?? 0.3
  return out
}

function lightRow(sys: number, host: number, civId: number, share: number, colony = -1): number[] {
  const out = new Array<number>(CIV_LIGHT_COLUMNS).fill(-1)
  out[0] = sys
  out[1] = host
  out[2] = civId
  out[3] = share
  out[5] = 0
  out[6] = 0
  out[11] = colony
  return out
}

describe('what the page tells the globe about a civilisation', () => {
  const looks = (book: CivBook, phase = new Map<number, number>()): CivLooks => new CivLooks({ book, hues: { hueOf: (id) => (id === 1 ? 5 : -1) }, phase })

  test('a homeworld reads its stage, cover, pattern and hue from the tables', () => {
    const book = new CivBook()
    book.read(civFrame({ rows: [row({ id: 1, host: 10, slot: 2, stage: STAGE.worldwide, pattern: PATTERN.homeBoom, cover: 0.37 })] }))
    const phase = new Map<number, number>([[1, 1]])
    const mark = looks(book, phase).markOf(10, 10, 2)
    expect(mark).toEqual({ stage: STAGE.worldwide, hue: 5, cover: 0.37, mode: CIV_MODE.broken, ice: false, colony: false })
    expect(looks(book).markOf(10, 10, 3)).toBeUndefined()
    expect(looks(book).markOf(11, 11, 2)).toBeUndefined()
  })

  test('a civ with no hue on the map gets a fixed one from its id, and a rising civ and an ice flag read', () => {
    const book = new CivBook()
    book.read(civFrame({ rows: [row({ id: 7, host: 10, slot: 1, stage: STAGE.spacefaring, flags: CIV_FLAG.ice }), row({ id: 8, host: 11, slot: 0, stage: STAGE.rising })] }))
    const mark = looks(book).markOf(10, 10, 1)
    expect(mark?.ice).toBe(true)
    expect(mark?.hue).toBeGreaterThanOrEqual(0)
    expect(looks(book).markOf(10, 10, 1)?.hue).toBe(mark?.hue as number)
    expect(looks(book).markOf(11, 11, 0)).toBeUndefined()
  })

  test('a settled system lights the world the sim names, and its home keeps the home look', () => {
    const book = new CivBook()
    book.read(civFrame({ rows: [row({ id: 1, host: 10, slot: 2, stage: STAGE.starfaring })], lights: [lightRow(10, 10, 1, 0.5, 1), lightRow(11, 11, 1, 1, 4), lightRow(12, 12, 1, 1)], stars: [{ id: 10, sys: 10 }, { id: 11, sys: 11 }, { id: 12, sys: 12 }] }))
    const colony = looks(book).markOf(11, 11, 4)
    expect(colony?.colony).toBe(true)
    expect(colony?.cover).toBeCloseTo(0.2, 5)
    expect(looks(book).markOf(11, 11, 3)).toBeUndefined()
    expect(looks(book).markOf(10, 10, 1)?.colony).toBe(true)
    expect(looks(book).markOf(10, 10, 2)?.colony).toBe(false)
    expect(looks(book).markOf(12, 12, 0)).toBeUndefined()
  })

  test('an ended civ leaves ruins on the world the page saw it live on while they last (the sim\'s ruin rule), and none when the page never saw it', () => {
    const book = new CivBook()
    book.read(civFrame({ rows: [row({ id: 1, host: 10, slot: 2, stage: STAGE.starfaring })] }))
    book.read(civFrame({ epitaphs: [[1, 10, 0, 1e10 - 5e5, 1, 3, -1, 1, 0, 1].slice(0, CIV_EPITAPH_COLUMNS)] }))
    const ruin = looks(book).markOf(10, 10, 2)
    expect(ruin?.stage).toBe(STAGE.ended)
    expect(looks(book).markOf(10, 10, 3)).toBeUndefined()
    const faded = new CivBook()
    faded.read(civFrame({ rows: [row({ id: 1, host: 10, slot: 2, stage: STAGE.starfaring })] }))
    faded.read(civFrame({ epitaphs: [[1, 10, 0, 1e9, 1, 3, -1, 1, 0, 1].slice(0, CIV_EPITAPH_COLUMNS)] }))
    expect(looks(faded).markOf(10, 10, 2)).toBeUndefined()
    const fresh = new CivBook()
    fresh.read(civFrame({ epitaphs: [[1, 10, 0, 1e9, 1, 3, -1, 1, 0, 1]] }))
    expect(looks(fresh).markOf(10, 10, 2)).toBeUndefined()
  })
})
