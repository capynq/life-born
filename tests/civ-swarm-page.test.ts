import { describe, expect, test } from 'bun:test'
import { SWARM_COLUMNS } from '../src/features/civs/swarmFrame'
import { STAGE } from '../src/systems/civ/config'
import { rungInputOf, rungOf, type RungInput } from '../src/app/civRung'
import { RUNG } from '../src/app/civRung.constants'
import { SwarmIndex } from '../src/app/civSwarms'
import { swarmCardOf } from '../src/app/swarmCard'
import { PLATE_TABLES } from '../src/render/plateTables'
import { swarmPixels } from '../src/ui/swarmRow'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { drawStar } from '../src/render/stars'
import { RUNG_GLYPH, RUNG_TIP } from '../src/ui/swarmText'

function rows(...r: [number, number, number, number, number][]): Float64Array {
  return Float64Array.from(r.flat())
}

const base: RungInput = { stage: STAGE.rising, cover: 0, ring: 0, homeSwarm: 0, halfLights: 0, galaxyStars: 0 }

describe('the energy rung (world-sim 11.1)', () => {
  test('0 before worldwide; I once worldwide and lit at half, or spacefaring on', () => {
    expect(rungOf(base)).toBe(RUNG.zero)
    expect(rungOf({ ...base, stage: STAGE.worldwide, cover: 0.4 })).toBe(RUNG.zero)
    expect(rungOf({ ...base, stage: STAGE.worldwide, cover: 0.5 })).toBe(RUNG.one)
    expect(rungOf({ ...base, stage: STAGE.spacefaring })).toBe(RUNG.one)
    expect(rungOf({ ...base, stage: STAGE.inward })).toBe(RUNG.one)
  })

  test('I+ with the ring at a half, II with the home swarm at a half, II+ at ten lights, towards III at a quarter of the galaxy', () => {
    const starfarer = { ...base, stage: STAGE.starfaring }
    expect(rungOf({ ...starfarer, ring: 0.5 })).toBe(RUNG.onePlus)
    expect(rungOf({ ...starfarer, ring: 0.6, homeSwarm: 0.5, halfLights: 1, galaxyStars: 200 })).toBe(RUNG.two)
    expect(rungOf({ ...starfarer, homeSwarm: 0.7, halfLights: 10, galaxyStars: 200 })).toBe(RUNG.twoPlus)
    expect(rungOf({ ...starfarer, homeSwarm: 0.7, halfLights: 50, galaxyStars: 200 })).toBe(RUNG.towardsThree)
    expect(rungOf({ ...starfarer, homeSwarm: 0.4, halfLights: 50, galaxyStars: 200 })).toBe(RUNG.one)
    expect(rungOf({ ...starfarer, homeSwarm: 0.9, halfLights: 50, galaxyStars: 0 })).toBe(RUNG.twoPlus)
  })

  test('the inputs: the home swarm counts only while the civ holds the light', () => {
    const index = new SwarmIndex()
    index.read(rows([7, 70, 0.8, 3, 0], [8, 80, 0.6, 3, 0], [9, 90, 0.9, -1, 0], [5, 50, 0.3, 3, 0]))
    const info = { id: 3, stage: STAGE.inward, cover: 1, ring: 0, homeHost: 70, galaxy: 4 }
    expect(rungInputOf(info, index, () => 100)).toEqual({ stage: STAGE.inward, cover: 1, ring: 0, homeSwarm: 0.8, halfLights: 2, galaxyStars: 100 })
    expect(rungInputOf({ ...info, homeHost: 90 }, index, () => 100).homeSwarm).toBe(0)
    expect(rungInputOf({ ...info, galaxy: -1 }, index, () => 100).galaxyStars).toBe(0)
  })

  test('a glyph and a tip for every rung', () => {
    expect(RUNG_GLYPH).toHaveLength(Object.keys(RUNG).length)
    expect(RUNG_TIP).toHaveLength(Object.keys(RUNG).length)
  })
})

describe('the page swarm index', () => {
  test('reads rows once per table, by host, and counts each civ at a half', () => {
    const index = new SwarmIndex()
    const store = { rows: rows([1, 10, 0.5, 2, 5], [2, 20, 0.2, 2, 6], [3, 30, 0.7, -1, 7], [4, -1, 0.9, 2, 0]) }
    expect(store.rows.length).toBe(4 * SWARM_COLUMNS)
    expect(index.sync(store)).toBe(true)
    expect(index.sync(store)).toBe(false)
    expect(index.size).toBe(3)
    expect(index.of(30)).toEqual({ sysId: 3, host: 30, swarm: 0.7, civ: -1, since: 7 })
    expect(index.halfOf.get(2)).toBe(1)
    expect(index.anyHalf()?.host).toBe(10)
    expect(index.sync({ rows: new Float64Array(0) })).toBe(true)
    expect(index.size).toBe(0)
    expect(index.anyHalf()).toBeNull()
  })
})

describe('a swarmed star on the map', () => {
  test('a star with no swarm draws exactly as before', () => {
    const a = new Framebuffer(16, 16)
    const b = new Framebuffer(16, 16)
    a.clear(C.void)
    b.clear(C.void)
    drawStar(a, 8, 8, 2, 5, 1.3, 42, 1, 5, 1, 0.8, 0.2)
    drawStar(b, 8, 8, 2, 5, 1.3, 42, 1, 5, 1, 0.8, 0.2, 1)
    expect([...b.pixels]).toEqual([...a.pixels])
  })

  test('its people\'s pip is left off once its plates are seen', () => {
    const index = new SwarmIndex()
    index.read(rows([7, 70, 0.8, 3, 0], [8, 80, 0.01, 3, 0]))
    expect([...index.plated]).toEqual([7])
  })
})

describe('the star card swarm row', () => {
  const plate = { ink: () => 7, tone: 0 }

  test('its picture is the plate ball, more of it covered the more light is caught, not a ring of dots', () => {
    PLATE_TABLES.finish()
    const covered = (swarm: number): number => {
      const view = swarmCardOf(1, { sysId: 1, host: 10, swarm, civ: 2, since: 0 }, () => '#ff0000', plate)!
      const px = swarmPixels(view)
      let lit = 0
      for (let i = 3; i < px.length; i += 4) {
        lit += px[i] > 0 ? 1 : 0
      }
      return lit
    }
    expect(covered(0.9)).toBeGreaterThan(covered(0.1))
    expect(covered(0.9)).toBeGreaterThan(200)
  })
  test('light captured in the holder\'s hue, or an abandoned swarm in grey', () => {
    const live = swarmCardOf(1, { sysId: 1, host: 10, swarm: 0.4, civ: 2, since: 0 }, () => '#ff0000', plate)
    expect(live).toMatchObject({ share: 0.4, hue: '#ff0000', title: 'Light captured 40%' })
    expect(live?.by.startsWith('Held by the ')).toBe(true)
    expect(live?.plates).toMatchObject({ swarm: 0.4, hue: 7, seed: 10 })
    expect(swarmCardOf(1, { sysId: 1, host: 10, swarm: 0.3, civ: -1, since: 0 }, () => '#ff0000', plate)).toMatchObject({ hue: null, plates: { hue: -1 }, by: 'An abandoned swarm, falling' })
    expect(swarmCardOf(1, undefined, () => '#ff0000', plate)).toBeNull()
  })
})
