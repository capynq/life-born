import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { Camera, SYSTEM_FADE_TO_PX } from '../src/render/camera'
import { SceneRenderer } from '../src/render/scene'
import { drawSystemTraffic } from '../src/render/sceneTraffic'
import { emptyScene, type CivScene } from '../src/render/territoryScene'
import { LANE, lanesOf } from '../src/render/trafficLanes'
import { hohmannYears } from '../src/systems/hohmann'
import { lanePhase } from '../src/render/trafficPhase'
import { MIN_SPEED_PX } from '../src/render/sceneTraffic.constants'
import type { CraftLeg, SystemCraft } from '../src/render/trafficTypes'
import type { PlanetSpec } from '../src/systems'
import { STAGE } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import { buildersOf, seatCraftOf, swarmGrows } from '../src/app/systemTraffic'
import { legU } from '../src/app/craftLegs'
import { CraftScene } from '../src/app/craftScene'
import { trafficCardOf } from '../src/app/trafficCard'
import type { Flight } from '../src/app/civFlight'
import { LEG_S } from '../src/app/systemTraffic.constants'

const seat = (stage: number, pattern = -1, ring = 0, seatSlot = 2) => ({ stage, pattern, seatHost: 101, seatSlot, ring })

describe('who has craft (LB-133 step 6)', () => {
  test('none before the space age, after the end, seatless or in a dark age', () => {
    for (const stage of [STAGE.rising, STAGE.settled, STAGE.worldwide, STAGE.ended]) {
      expect(seatCraftOf(seat(stage)).hops).toBe(0)
    }
    expect(seatCraftOf(seat(STAGE.starfaring, -1, 1, -1)).hops).toBe(0)
    expect(seatCraftOf(seat(STAGE.starfaring, PATTERN.darkAge)).busy).toBe(0)
    expect(seatCraftOf(seat(STAGE.inward, PATTERN.homeDark)).busy).toBe(0)
  })

  test('more as the stage rises; a golden age fills, a civil war thins; habitats from the ring', () => {
    const busy = [STAGE.spacefaring, STAGE.starfaring, STAGE.inward].map((s) => seatCraftOf(seat(s)).busy)
    expect(busy).toEqual([1, 2, 2.5])
    expect(seatCraftOf(seat(STAGE.spacefaring)).hops).toBe(1)
    expect(seatCraftOf(seat(STAGE.starfaring)).hops).toBe(2)
    expect(seatCraftOf(seat(STAGE.starfaring, PATTERN.golden)).busy).toBe(3)
    expect(seatCraftOf(seat(STAGE.starfaring, PATTERN.civilWar)).busy).toBe(1)
    expect(seatCraftOf(seat(STAGE.starfaring, -1, 0.56)).habitats).toBe(6)
  })

  test('builders follow the sim\'s swarm rule: none finished, paused or derelict; inward faster, other lights slower', () => {
    expect(swarmGrows({ stage: STAGE.spacefaring, pattern: -1 }, 0, true, false)).toBe(false)
    expect(swarmGrows({ stage: STAGE.starfaring, pattern: PATTERN.civilWar }, 0, true, false)).toBe(false)
    expect(swarmGrows({ stage: STAGE.starfaring, pattern: PATTERN.overreach }, 1, true, false)).toBe(false)
    expect(swarmGrows({ stage: STAGE.starfaring, pattern: PATTERN.overreach }, 0, true, false)).toBe(true)
    expect(swarmGrows({ stage: STAGE.inward, pattern: PATTERN.inwardUprising }, 0, true, false)).toBe(false)
    expect(swarmGrows({ stage: STAGE.starfaring, pattern: -1 }, 0, false, true)).toBe(false)
    expect(buildersOf({ stage: STAGE.starfaring, P: 1 }, true, 1)).toBe(0)
    const home = buildersOf({ stage: STAGE.starfaring, P: 1 }, true, 0.36)
    expect(buildersOf({ stage: STAGE.inward, P: 1 }, true, 0.36)).toBeGreaterThan(home)
    expect(buildersOf({ stage: STAGE.starfaring, P: 1 }, false, 0.36)).toBeLessThan(home)
    expect(buildersOf({ stage: STAGE.starfaring, P: 0 }, false, 0.36)).toBe(1)
  })
})

function planet(index: number, x: number, moons = 0, composition: PlanetSpec['composition'] = 'rocky'): PlanetSpec {
  return { name: `p${index}`, index, x, e: 0, omega: 0, m0: 0, period: 100, composition, massEarth: 1, radiusEarth: 1, wet: false, moons: Array.from({ length: moons }, (_, k) => ({ name: `m${k}`, xm: 0.05, e: 0, omega: 0, m0: k, period: 10, radiusEarth: 0.2 })) }
}

const craftOf = (o: Partial<SystemCraft>): SystemCraft => ({ sysId: 101, civ: 4, hue: 2, seat: 2, hops: 2, busy: 2, habitats: 0, ring: 0, builders: 0, builderCiv: -1, builderHue: 2, builderSeat: -1, swarm: 0, ...o })

describe('lanes between real bodies', () => {
  const worlds = [planet(0, 0.1), planet(1, 0.2, 0, 'gasGiant'), planet(2, 0.37, 2), planet(3, 0.6), planet(4, 1.4, 0, 'iceGiant')]

  test('a Hohmann hop from 1 AU to 1.52 AU round the Sun takes about 0.7 years', () => {
    expect(hohmannYears(1 / 2.7, 1.52 / 2.7, 1)).toBeCloseTo(0.709, 2)
  })

  test('reach 1: the seat\'s moons and its two nearest worlds; reach 2: every world; builders in one convoy from one world', () => {
    const near = lanesOf(craftOf({ hops: 1 }), worlds, 1, 0.5)
    expect(near.filter((l) => l.kind === LANE.moon).length).toBe(2)
    expect(near.filter((l) => l.kind === LANE.hop).map((l) => l.to?.index).sort()).toEqual([1, 3])
    expect(lanesOf(craftOf({ hops: 2 }), worlds, 1, 0.5).filter((l) => l.kind === LANE.hop).length).toBe(4)
    const build = lanesOf(craftOf({ hops: 0, builders: 5, seat: -1 }), worlds, 1, 0.5)
    expect(build.map((l) => [l.from.index, l.count])).toEqual([[0, 5]])
    expect(lanesOf(craftOf({ hops: 0, builders: 4, builderSeat: 3 }), worlds, 1, 0.5).map((l) => l.from.index)).toEqual([3])
  })

  test('the hop craft are shared over the lanes, nearest first: a space-age seat 1 to 3 in all, a starfaring one a few on each', () => {
    const hopCraft = (busy: number, hops: number): number[] => lanesOf(craftOf({ hops, busy }), worlds, 1, 0.5).filter((l) => l.kind === LANE.hop).map((l) => l.count)
    expect(hopCraft(1, 1)).toEqual([1, 1])
    expect(hopCraft(0.5, 2)).toEqual([1, 1])
    expect(hopCraft(2, 2)).toEqual([2, 2, 2, 2])
    expect(hopCraft(1.25, 2)).toEqual([2, 1, 1, 1])
  })

  test('every lane flies at a screen speed in the watchable window', () => {
    const lanes = lanesOf(craftOf({ hops: 2, habitats: 6, ring: 1, builders: 3 }), worlds, 1, 0.5)
    expect(new Set(lanes.map((l) => l.kind)).size).toBe(4)
    for (const l of lanes) {
      expect(l.speedPx).toBeGreaterThanOrEqual(MIN_SPEED_PX)
      expect(l.speedPx).toBeLessThanOrEqual(40)
    }
  })
})

describe('a lane\'s place is carried from draw to draw', () => {
  test('it moves by the flow seconds times its rate, stands while the clock stands, and a load or a stall moves nothing', () => {
    const key = 987654321
    expect(lanePhase(key, 10, 0.5, 0.25)).toBeCloseTo(0.25, 9)
    expect(lanePhase(key, 10, 0.5, 0)).toBeCloseTo(0.25, 9)
    expect(lanePhase(key, 10.2, 0.5, 0)).toBeCloseTo(0.35, 9)
    expect(lanePhase(key, 10.4, 2, 0)).toBeCloseTo(0.75, 9)
    expect(lanePhase(key, 30, 0.5, 0)).toBeCloseTo(0.75, 9)
    expect(lanePhase(key, 3, 0.5, 0)).toBeCloseTo(0.75, 9)
    expect(lanePhase(key, 3.4, 4, 0)).toBeCloseTo(2.35, 9)
  })
})

describe('a launch\'s leg', () => {
  const streak: Flight = { civ: 4, from: 1, to: 2, launch: 1000, arrive: 1100, probe: false, born: 10, streak: true }
  const long: Flight = { ...streak, streak: false, launch: 1000, arrive: 101000 }

  test('a departure shows for LEG_S from launch, an arrival for the LEG_S before it lands', () => {
    expect(legU(streak, false, { run: 10.6, year: 0, pace: 1 })).toBeCloseTo(0.6 / LEG_S, 6)
    expect(legU(streak, false, { run: 10 + LEG_S + 0.01, year: 0, pace: 1 })).toBe(-1)
    expect(legU(streak, true, { run: 10.05, year: 0, pace: 1 })).toBe(-1)
    expect(legU(long, false, { run: 0, year: 1000 + 0.5 * 2000, pace: 2000 })).toBeCloseTo(0.5 / LEG_S, 6)
    expect(legU(long, true, { run: 0, year: 101000 - 0.3 * 2000, pace: 2000 })).toBeCloseTo(0.3 / LEG_S, 6)
  })

  test('paused, it stands: the clocks do not move and the pace is kept', () => {
    const c = { run: 10.5, year: 1500, pace: 2000 }
    expect(legU(long, false, c)).toBe(legU(long, false, { ...c }))
    expect(legU(streak, false, c)).toBe(legU(streak, false, { ...c }))
  })
})

describe('the scene\'s craft from the civ tables', () => {
  test('a starfaring civ gets hops and builders; an ended one nothing', () => {
    const info: { id: number; stage: number; pattern: number; seatHost: number; seatSlot: number; homeHost: number; ring: number; P: number } = { id: 4, stage: STAGE.starfaring, pattern: -1, seatHost: 101, seatSlot: 2, homeHost: 101, ring: 0.5, P: 1 }
    const book = { civs: new Map([[4, info]]), rev: 1, count: 0, sys: new Int32Array(0), civ: new Int32Array(0), colony: new Int32Array(0), flags: new Uint8Array(0), sysOfHost: () => 7 }
    const swarms = { byHost: new Map([[101, { sysId: 7, host: 101, swarm: 0.36, civ: 4, since: 0 }]]), rev: 1 }
    const hues = { hueOf: () => 3, changes: 0, size: 1 }
    const scene = new CraftScene()
    scene.sync(book as never, swarms, hues, new Map())
    const c = scene.craft.get(101)
    expect(c?.hops).toBe(2)
    expect(c?.habitats).toBe(6)
    expect(c?.builders).toBeGreaterThan(0)
    info.stage = STAGE.ended
    book.rev = 2
    scene.sync(book as never, swarms, hues, new Map())
    expect(scene.craft.size).toBe(0)
  })

  test('the craft stand at the seat the civ row names: gone from a lost birth world, at the new seat meanwhile, nowhere while seatless, and home again once the people returned', () => {
    const info = { id: 4, stage: STAGE.starfaring, pattern: -1, seatHost: 101, seatSlot: 2, homeHost: 101, ring: 0.5, P: 1 }
    const book = { civs: new Map([[4, info]]), rev: 1, count: 0, sys: new Int32Array(0), civ: new Int32Array(0), colony: new Int32Array(0), flags: new Uint8Array(0), sysOfHost: (host: number) => host - 94 }
    const scene = new CraftScene()
    const seated = (seatHost: number, seatSlot: number): [number, number, number, number][] => {
      Object.assign(info, { seatHost, seatSlot })
      book.rev++
      scene.sync(book as never, { byHost: new Map(), rev: 1 }, { hueOf: () => 3, changes: 0, size: 1 }, new Map())
      return [...scene.craft].map(([host, c]) => [host, c.seat, c.hops, c.habitats])
    }
    const home = seated(101, 2)
    expect(home).toEqual([[101, 2, 2, 6]])
    expect(seated(205, 1)).toEqual([[205, 1, 2, 6]])
    expect(seated(-1, -1)).toEqual([])
    expect(seated(101, 2)).toEqual(home)
    const back = scene.craft.get(101)!
    const worlds = [planet(0, 0.1), planet(2, 0.37, 1), planet(3, 0.6)]
    expect(lanesOf(back, worlds, 1, 0.5).map((l) => l.kind).sort()).toEqual([LANE.hop, LANE.hop, LANE.moon, LANE.shuttle])
  })

  test('the card names what flies, and a real launch from its row', () => {
    const ships = new Float64Array([4, 7, 9, 900, 41000, 0])
    const lines = trafficCardOf({ craft: craftOf({ habitats: 7, builders: 3, swarm: 0.364 }), seated: { stage: STAGE.starfaring, pattern: -1 }, planets: [planet(0, 0.1), planet(2, 0.37, 1), planet(3, 0.6)], sysId: 7, ships, year: 1000 })
    expect(lines?.items).toEqual([{ glyph: 'hop', count: '3' }, { glyph: 'shuttle', count: '7' }, { glyph: 'builder', count: '36%' }, { glyph: 'ship', count: '1' }])
    expect(lines?.tip.split('\n').slice(1)).toEqual(['Craft to 1 moon and 2 worlds', 'Shuttles to 7 habitats', 'Builders to the swarm · 36% built', '1 colony ship outbound · arrives in 40 kyr'])
    expect(trafficCardOf({ craft: undefined, seated: { stage: STAGE.starfaring, pattern: PATTERN.darkAge }, planets: [], sysId: 7, ships: new Float64Array(0), year: 0 })?.items).toEqual([{ glyph: 'dark', count: '' }])
    expect(trafficCardOf({ craft: undefined, seated: undefined, planets: [], sysId: 7, ships: new Float64Array(0), year: 0 })).toBeNull()
  })
})

const W = 360
const H = 240
const view = { count: 1, kind: new Uint8Array([Kind.Star]), x: new Float64Array([0]), y: new Float64Array([0]), radius: new Float64Array([0.4]), mass: new Float64Array([12]), id: new Float64Array([101]), flags: new Uint8Array([0]), sysId: new Float64Array([101]) }
const BUSY = craftOf({ seat: 4, hops: 2, busy: 3, habitats: 12, ring: 1, builders: 6, builderCiv: 4, builderSeat: 4, swarm: 0.4 })

function civWith(craft: SystemCraft | null, host: number, years: number, flow: number, legs: CraftLeg[] = []): CivScene {
  const civ = emptyScene()
  if (craft !== null) {
    civ.craft = new Map([[host, craft]])
  }
  civ.craftLegs = legs
  civ.craftAlpha = 1
  civ.craftYears = years
  civ.craftPace = 0.25
  civ.swarmSpin = flow
  return civ
}

function render(civ: CivScene | undefined, at = 3): SceneRenderer {
  const scene = new SceneRenderer(W, H, 5)
  scene.cloudLevel = 'off'
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = (SYSTEM_FADE_TO_PX * 5) / ART_SCALE
  scene.draw(view, camera, { epoch: 'cosmos', time: 100, realTime: at, systemTime: 3, showDarkMatter: false, ...(civ === undefined ? {} : { civ }) })
  return scene
}

const bytes = (s: SceneRenderer): string => Buffer.from(s.fb.pixels.buffer).toString('base64')

describe('drawing the craft', () => {
  test('no craft here: bytes unchanged and nothing written', () => {
    const none = render(civWith(null, 101, 0, 0))
    const elsewhere = render(civWith(BUSY, 999, 0, 0))
    expect(none.craftDots).toBe(0)
    expect(elsewhere.craftDots).toBe(0)
    expect(bytes(elsewhere)).toBe(bytes(none))
    expect(bytes(render(undefined))).toBe(bytes(none))
  })

  test('craft are drawn, the same every time for the same clocks, and stand while the clocks stand', () => {
    const a = render(civWith(BUSY, 101, 0.3, 4), 3)
    expect(a.craftDots).toBeGreaterThan(10)
    const craftPixels = (at: number): number[] => {
      const on = render(civWith(BUSY, 101, 0.3, 4), at).fb.pixels
      const off = render(civWith(null, 101, 0.3, 4), at).fb.pixels
      const out: number[] = []
      for (let i = 0; i < on.length; i++) {
        if (on[i] !== off[i]) {
          out.push(i, on[i])
        }
      }
      return out
    }
    expect(bytes(render(civWith(BUSY, 101, 0.3, 4), 3))).toBe(bytes(a))
    expect(craftPixels(9)).toEqual(craftPixels(3))
    expect(bytes(render(civWith(BUSY, 101, 0.6, 4.3), 3))).not.toBe(bytes(a))
  })

  test('a launch\'s vessel flies out from the star along its true heading', () => {
    const leg: CraftLeg = { host: 101, civ: 4, hue: 3, slot: -1, dx: 1, dy: 0, u: 0.6, inbound: false, far: 9, probe: false }
    const on = render(civWith(null, 101, 0, 0, [leg]))
    const off = render(civWith(null, 101, 0, 0))
    expect(on.craftDots).toBeGreaterThan(4)
    const cx = W / 2
    const cy = H / 2
    for (let i = 0; i < on.fb.pixels.length; i++) {
      if (on.fb.pixels[i] !== off.fb.pixels[i]) {
        expect(i % W).toBeGreaterThan(cx)
        expect(Math.abs(Math.floor(i / W) - cy)).toBeLessThanOrEqual(2)
      }
    }
  })

  test('the ladder: no craft at zero alpha', () => {
    const civ = civWith(BUSY, 101, 0.3, 4)
    civ.craftAlpha = 0
    expect(render(civ).craftDots).toBe(0)
  })

  test('budget: the busiest system with 16 legs draws in well under a millisecond', () => {
    const legs: CraftLeg[] = Array.from({ length: 16 }, (_, k) => ({ host: 101, civ: k, hue: k % 8, slot: k % 2 === 0 ? 4 : -1, dx: Math.cos(k), dy: Math.sin(k), u: (k + 0.5) / 16, inbound: k % 3 === 0, far: 200 + k, probe: k % 4 === 0 }))
    const civ = civWith(BUSY, 101, 0.3, 4, legs)
    const scene = render(civ)
    const roster = (scene as unknown as { roster: Parameters<typeof drawSystemTraffic>[2]['roster'] }).roster
    const camera = new Camera()
    camera.setView(W, H)
    camera.zoom = (SYSTEM_FADE_TO_PX * 5) / ART_SCALE
    const ms: number[] = []
    for (let k = 0; k < 300; k++) {
      civ.craftYears = 0.3 + k * 0.01
      const t0 = performance.now()
      drawSystemTraffic(scene.fb, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: 3, showDarkMatter: false, civ }, { roster, camera, view, seed: 5, alpha: 1 })
      ms.push(performance.now() - t0)
    }
    ms.sort((p, q) => p - q)
    console.log(`system traffic draw: median ${ms[150].toFixed(4)} ms, p95 ${ms[285].toFixed(4)} ms`)
    expect(ms[150]).toBeLessThan(0.5)
  })
})
