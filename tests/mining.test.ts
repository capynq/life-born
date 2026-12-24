import { beforeEach, describe, expect, test } from 'bun:test'
import { closeAlpha } from '../src/render/closeup'
import { CloseGlobe } from '../src/render/closeGlobe'
import { colonySitesOf } from '../src/render/colonies/colonySites'
import type { ColonyLook } from '../src/render/colonies/colonyRule'
import { addDisc, clearDiscs } from '../src/render/craftDiscs'
import { Framebuffer } from '../src/render/framebuffer'
import { berthsOf } from '../src/render/mining/beltRigs'
import { clearMining, drawMining, miningDiscs, miningMarks, type MiningView } from '../src/render/mining/drawMining'
import { HAUL_S, RIG_APART, RIGS, ROUND_S } from '../src/render/mining/mining.constants'
import { forgetMiningPictures } from '../src/render/mining/miningPicture'
import { moonBaseOf, rigsOf, scoopSites } from '../src/render/mining/miningRule'
import { depotPx, rigPx, rigShipPx, scoopShipPx } from '../src/render/mining/miningSize'
import { STATE } from '../src/render/stations/stations.constants'
import type { StationLook } from '../src/render/stations/stationRule'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { bakeBelt } from '../src/render/systemBelts'
import { planetSeed, samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { moonKind } from '../src/surface/moons'
import type { MoonSpec, PlanetSpec } from '../src/systems'
import type { BeltSpec } from '../src/systems/types'

/* Moon bases, gas scoops and belt rigs of a people's home system (LB-143). */

const S = 200
const works = (grown: number, state: number = STATE.live): StationLook => ({ grown, state, ferries: 1 }) as StationLook
const GROWTHS = Array.from({ length: 50 }, (_, k) => k / 10)

const planet = (index: number, x: number, composition: PlanetSpec['composition']): PlanetSpec => ({ index, x, composition }) as PlanetSpec
const HOME = planet(2, 1, 'rocky')
const PLANETS = [planet(0, 0.4, 'rocky'), planet(1, 0.7, 'rocky'), HOME, planet(3, 1.6, 'rocky'), planet(4, 5.2, 'gasGiant'), planet(5, 9.5, 'gasGiant'), planet(6, 19, 'iceGiant')]
const BELT: BeltSpec = { kind: 'asteroid', x0: 2.2, x1: 3.3, count: 160 } as BeltSpec
const BELT_SEED = 77

interface Scene {
  R?: number
  zoom?: number
  clock?: number
  t?: number
  seed?: number
  look?: StationLook
  belts?: boolean
  at?: { x: number; y: number }
  star?: { x: number; y: number }
}

/* One giant in the middle of the picture, or a belt round a star of the picture's middle. */
function draw(o: Scene): Framebuffer {
  const { R = 60, zoom = 20000, clock = 0, t = 0, seed = 9, look = works(4.9), belts = false } = o
  const at = o.at ?? { x: S / 2, y: S / 2 }
  const star = o.star ?? (belts ? at : { x: -900, y: 500 })
  const fb = new Framebuffer(S, S)
  fb.clear(0)
  clearDiscs()
  clearMining()
  const disc = belts ? -1 : addDisc(at.x, at.y, R)
  const view: MiningView = {
    seed,
    sysId: 4,
    sx: star.x,
    sy: star.y,
    planets: belts ? [] : [HOME, PLANETS[4]],
    belts: belts ? [{ belt: BELT, seed: BELT_SEED }] : [],
    zoom,
    alpha: 1,
    t,
    clock,
    placeOf: () => ({ ...at, r: R }),
    discOf: () => disc,
  }
  drawMining(fb, { civ: 5, hue: 3, slot: HOME.index, looks: [look] }, view)
  return fb
}

const seen = (): string => JSON.stringify(miningMarks())
const kinds = (kind: string): ReturnType<typeof miningMarks> => miningMarks().filter((m) => m.kind === kind)
const inked = (fb: Framebuffer): number[] => [...fb.pixels.keys()].filter((k) => fb.pixels[k] !== 0)

beforeEach(() => forgetMiningPictures())

describe('what is mined', () => {
  test('nothing without a station, and more, never less, with its growth', () => {
    expect(moonBaseOf(undefined, 0, 3)).toBeNull()
    expect(scoopSites(undefined, 2, PLANETS)).toEqual([])
    expect(rigsOf(undefined, 'asteroid')).toBe(0)
    expect([0, 1, 2].map((m) => moonBaseOf(works(0), m, 3))).toEqual([null, null, null])
    expect(rigsOf(works(0), 'asteroid')).toBe(0)
    const counts = [
      (g: number): number => [0, 1, 2].filter((m) => moonBaseOf(works(g), m, 3) !== null).length,
      (g: number): number => moonBaseOf(works(g), 0, 3)?.grown ?? 0,
      (g: number): number => scoopSites(works(g), 2, PLANETS).length,
      (g: number): number => scoopSites(works(g), 2, PLANETS).reduce((n, s) => n + s.ships, 0),
      (g: number): number => rigsOf(works(g), 'asteroid'),
      (g: number): number => rigsOf(works(g), 'kuiper'),
    ]
    for (const count of counts) {
      const all = GROWTHS.map(count)
      expect(all).toEqual([...all].sort((a, b) => a - b))
      expect(all[all.length - 1]).toBeGreaterThan(all[0])
    }
    expect(rigsOf(works(4.99), 'asteroid')).toBeLessThanOrEqual(RIGS.asteroid.most)
  })

  test('a base stays a few domes, and only the moons the trips serve have one', () => {
    for (const g of GROWTHS) {
      expect(moonBaseOf(works(g), 0, 3)?.grown ?? 0).toBeLessThan(0.34)
      expect(moonBaseOf(works(g), 3, 3)).toBeNull()
    }
  })

  test('scoops work gas and ice giants alone, those the trips reach, never the seat', () => {
    const sites = scoopSites(works(4.9), 2, PLANETS).map((s) => s.planet.index)
    expect(sites[0]).toBe(4)
    expect(sites.every((k) => k >= 4)).toBe(true)
    expect(scoopSites(works(4.9), 4, PLANETS).map((s) => s.planet.index)).not.toContain(4)
    expect(scoopSites(works(1.5), 2, PLANETS)).toEqual([])
  })

  test('dark or broken works have no ships and no light on a moon', () => {
    for (const state of [STATE.dark, STATE.broken]) {
      expect(scoopSites(works(4.9, state), 2, PLANETS).every((s) => s.ships === 0)).toBe(true)
      expect(moonBaseOf(works(4.9, state), 0, 3)).toMatchObject({ lit: 0, ruined: state === STATE.broken })
      draw({ look: works(4.9, state) })
      expect(miningMarks().map((m) => m.kind)).toEqual(['depot'])
      draw({ look: works(4.9, state), belts: true, zoom: 40 })
      expect(kinds('rig').length).toBeGreaterThan(0)
      expect(kinds('hauler').length).toBe(0)
    }
  })
})

describe('size', () => {
  test('nothing gets smaller on the way in', () => {
    const zooms = Array.from({ length: 120 }, (_, k) => 30 * Math.pow(1.06, k))
    const sizes = [
      (z: number): number => depotPx(4.9, z, Math.min(90, 1 + z / 300)),
      (z: number): number => scoopShipPx(z, Math.min(90, 1 + z / 300)),
      rigPx,
      rigShipPx,
    ]
    for (const size of sizes) {
      const all = zooms.map(size)
      for (let k = 1; k < all.length; k++) {
        expect(all[k]).toBeGreaterThanOrEqual(all[k - 1] - 1e-9)
      }
    }
  })

  test('a scoop is small beside its giant at every size of it', () => {
    for (const R of [5, 9, 20, 40, 90, 200]) {
      for (const g of [0.6, 2, 4.9]) {
        expect(depotPx(g, 27000, R)).toBeLessThanOrEqual(Math.max(1, R * 0.25))
        expect(scoopShipPx(27000, R)).toBeLessThanOrEqual(R * 0.2)
      }
    }
  })
})

describe('a gas scoop', () => {
  test('the same seconds give the same picture, also with nothing kept', () => {
    const a = draw({ clock: 33 })
    const was = seen()
    draw({ clock: 90 })
    forgetMiningPictures()
    const b = draw({ clock: 33 })
    expect(seen()).toBe(was)
    expect(Bun.hash(b.pixels)).toBe(Bun.hash(a.pixels))
  })

  test('the seconds the system turns by do not move it: only its own clock does', () => {
    const a = draw({ clock: 33, t: 0 })
    const b = draw({ clock: 33, t: 500 })
    expect(Bun.hash(b.pixels)).toBe(Bun.hash(a.pixels))
    expect(Bun.hash(draw({ clock: 40 }).pixels)).not.toBe(Bun.hash(a.pixels))
  })

  test('station and ships never jump, through every stay, dive and climb', () => {
    const step = 1 / 30
    let before: { x: number; y: number }[] = []
    let most = 0
    for (let c = 0; c < ROUND_S * 2; c += step) {
      draw({ clock: c })
      const now = miningMarks().map(({ x, y }) => ({ x, y }))
      now.forEach((p, k) => before[k] !== undefined && (most = Math.max(most, Math.hypot(p.x - before[k].x, p.y - before[k].y))))
      before = now
    }
    /* A docked ship goes with its station, which moves by whole pixels both ways at once. */
    expect(most).toBeLessThan(1.5)
  })

  test('its ships come down to the clouds and back to the station', () => {
    let low = 9
    let home = 9
    for (let c = 0; c < ROUND_S; c += 0.25) {
      draw({ clock: c })
      const [depot] = kinds('depot')
      for (const m of kinds('scoop')) {
        if (Math.abs(m.z) < 0.2) {
          low = Math.min(low, Math.hypot(m.x - S / 2, m.y - S / 2, m.z * 60) / 60)
        }
        home = Math.min(home, Math.hypot(m.x - depot.x, m.y - depot.y) / 60)
      }
    }
    expect(low).toBeLessThan(1.05)
    expect(low).toBeGreaterThan(0.95)
    expect(home).toBeLessThan(0.4)
  })

  test('a clock that stands at its start shows the station of every giant', () => {
    for (let seed = 0; seed < 40; seed++) {
      expect(inked(draw({ seed, look: works(4.9, STATE.dark) })).length).toBeGreaterThan(0)
    }
  })

  test('behind the giant nothing of it shows on the disc', () => {
    let hidden = 0
    for (let c = 0; c < 170; c += 2) {
      const fb = draw({ clock: c, look: works(4.9, STATE.dark) })
      const [depot] = kinds('depot')
      if (depot.z < 0 && Math.hypot(depot.x - S / 2, depot.y - S / 2) < 40) {
        hidden++
        expect(inked(fb).length).toBe(0)
      }
    }
    expect(hidden).toBeGreaterThan(5)
  })

  test('the room it asks for holds the whole station all the way round', () => {
    for (const R of [4, 8, 20, 60]) {
      for (const seed of [1, 2, 3, 4]) {
        for (const g of [0.7, 2.5, 4.9]) {
          for (let c = 0; c < 170; c += 5) {
            const fb = draw({ R, seed, clock: c, look: works(g, STATE.dark) })
            const [room] = miningDiscs()
            for (const k of inked(fb)) {
              const dx = Math.abs((k % S) + 0.5 - room.x)
              const dy = Math.abs(Math.floor(k / S) + 0.5 - room.y)
              expect(dx <= room.side! + 1.5 && dy <= room.r + 1.5).toBe(true)
            }
          }
        }
      }
    }
  })

  test('a giant of a pixel or two shows none and asks for no room', () => {
    expect(inked(draw({ R: 2 })).length).toBe(0)
    expect(miningDiscs().length).toBe(0)
  })
})

describe('the rigs of a belt', () => {
  const berths = berthsOf({ seed: BELT_SEED, belt: BELT }, 1234)

  test('stand on real rocks of the belt, clear of each other, the same each time', () => {
    const rocks = bakeBelt(BELT_SEED, BELT)
    expect(berths.length).toBeGreaterThanOrEqual(RIGS.asteroid.most)
    for (const b of berths) {
      expect(b.r).toBe(rocks.r[b.rock])
      expect(b.bearing).toBe(rocks.bearing[b.rock])
      expect(rocks.size[b.rock]).toBeGreaterThanOrEqual(2)
    }
    for (const a of berths) {
      for (const b of berths) {
        const gap = Math.abs(Math.atan2(Math.sin(a.bearing - b.bearing), Math.cos(a.bearing - b.bearing)))
        expect(a === b || gap > RIG_APART).toBe(true)
      }
    }
    expect(berthsOf({ seed: BELT_SEED, belt: { ...BELT } }, 1234)).toEqual([...berths])
  })

  test('two peoples have their own, kept side by side', () => {
    const other = berthsOf({ seed: BELT_SEED, belt: BELT }, 99)
    expect(berthsOf({ seed: BELT_SEED, belt: BELT }, 1234)).toBe(berths)
    expect(berthsOf({ seed: BELT_SEED, belt: BELT }, 99)).toBe(other)
  })

  test('a new rig never moves an old one', () => {
    let before: string[] = []
    for (const g of GROWTHS) {
      draw({ belts: true, zoom: 28, look: works(g) })
      const now = kinds('rig').map((m) => `${m.x},${m.y}`)
      expect(now.slice(0, before.length)).toEqual(before)
      before = now
    }
    expect(before.length).toBeGreaterThan(3)
  })

  test('a ship never jumps on its round, also where one round ends and the next begins', () => {
    const zoom = 1200
    const own = ((): { x: number; y: number } => {
      draw({ belts: true, zoom: 28 })
      const [rig] = kinds('rig')
      return { x: S / 2 - ((rig.x - S / 2) * zoom) / 28, y: S / 2 - ((rig.y - S / 2) * zoom) / 28 }
    })()
    let before: { x: number; y: number } | null = null
    let most = 0
    for (let k = 0; k < HAUL_S * 4 * 30; k++) {
      draw({ belts: true, zoom, clock: k / 30, at: own })
      const [m] = kinds('hauler')
      expect(m).toBeDefined()
      most = Math.max(most, before === null ? 0 : Math.hypot(m.x - before.x, m.y - before.y))
      before = m
    }
    expect(most).toBeLessThan(1)
  })

  test('they go as the belt goes, from full on the map to nothing at a world', () => {
    expect(closeAlpha(300)).toBe(1)
    expect(inked(draw({ belts: true, zoom: 28 })).length).toBeGreaterThan(5)
    expect(inked(draw({ belts: true, zoom: 6000, at: { x: S / 2 - 2.7 * 6000, y: S / 2 } })).length).toBe(0)
  })
})

describe('a base on a moon', () => {
  const MOON = { name: 'm', xm: 6, e: 0, omega: 0, m0: 0, period: 2, radiusEarth: 0.27 } as unknown as MoonSpec
  const lucky = Array.from({ length: 300 }, (_, k) => k).find((k) => moonKind({ ...MOON, xm: 0.08 }, 'gas-giant', planetSeed(k, 3), 0) === 'volcanic')!
  const CASES = [
    ['barren', 'temperate', 4, 6, 250],
    ['icy', 'frozen', 7, 6, 90],
    ['volcanic', 'gas-giant', lucky, 0.08, 130],
  ] as const

  for (const [kind, parent, sys, xm, temp] of CASES) {
    test(`shows on ${kind} ground, dark and ruined too`, () => {
      const moon = { ...MOON, xm }
      const seed = planetSeed(sys, 3)
      expect(moonKind(moon, parent, seed, 0)).toBe(kind)
      const slot = new PortraitSurface()
      slot.selectMoon(moon, samplePlanet('barren', seed), parent, seed, 0, temp, 0, NEUTRAL_LOOK)
      const [site] = colonySitesOf(slot.current!, slot.climateMap!, false)
      const paint = (look: ColonyLook | null): Framebuffer => {
        const globe = new CloseGlobe()
        globe.colony = look
        const fb = new Framebuffer(S, S)
        fb.clear(0)
        const o = { clouds: false, viewLon: site.place.lon * 2 * Math.PI - 1.5 * Math.PI }
        globe.settle(slot, 88, o)
        globe.draw(fb, S / 2, S / 2, 88, slot, { x: -0.7, y: -0.6 }, 0, o)
        return fb
      }
      const bare = paint(null)
      const drawn = [STATE.live, STATE.dark, STATE.broken].map((state) => paint(moonBaseOf(works(4.9, state), 0, 3)))
      for (const fb of drawn) {
        const own = [...fb.pixels.keys()].filter((k) => fb.pixels[k] !== bare.pixels[k])
        expect(own.length).toBeGreaterThan(60)
        expect(own.length).toBeLessThan(Math.PI * 88 * 88 * 0.08)
      }
      expect(new Set(drawn.map((fb) => Bun.hash(fb.pixels))).size).toBe(3)
    })
  }
})
