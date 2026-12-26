import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { APPROACH, PLACE } from '../src/story/station/berth.constants'
import { Berth } from '../src/story/station/berth'
import { PLANS } from '../src/story/station/plans/plans'
import { yardPlan } from '../src/story/station/plans/yard'
import { MOON } from '../src/story/system/system.constants'
import { starFactsAt } from '../src/story/system/starFacts'
import { moveWorlds, storySystemOf, type StorySystem } from '../src/story/system/storySystem'
import type { Ship } from '../src/story/flight/ship'
import type { Anchor } from '../src/story/system/anchor'
import type { Camera } from '../src/story/view/camera'
import { Lens } from '../src/story/view/lens'
import { Whole } from '../src/story/view/whole'
import { FITS, GROWS } from '../src/story/view/whole.constants'
import { ringSpecFor } from '../src/surface/rings'
import { openAge600 } from './helpers/storyStar'
import { asFirst } from './helpers/yardRig'

const { frame, seed } = openAge600()
const SEEDS = 24
const systems: StorySystem[] = Array.from({ length: SEEDS }, (_, k) => k).flatMap((k) =>
  Array.from({ length: frame.count }, (_, i) => i)
    .filter((i) => frame.kind[i] === Kind.Star && frame.sysId[i] >= 0)
    .map((i) => starFactsAt(frame, seed + k * 7919, i))
    .filter((facts) => facts.planets.length > 0)
    .map((facts) => storySystemOf(facts, (p) => ringSpecFor(p.spec, p.state.cls)?.outer ?? 0)))
const moons = systems.flatMap((s) => s.worlds.flatMap((m) => (m.parent === null ? [] : [{ m, planet: m.parent }])))

describe('each has room of its own, on many seeds', () => {
  test('there are moons and rings enough to judge by', () => {
    expect(moons.length).toBeGreaterThan(10000)
    expect(moons.filter(({ planet }) => planet.ring > 0).length).toBeGreaterThan(500)
  })

  test('no moon comes to a station, to the way to it or to a ring, nor takes what lies there', () => {
    const station = Math.hypot(PLACE.x, PLACE.y) + APPROACH.far
    for (const { m, planet } of moons) {
      expect(m.orbit - m.r * MOON.reach).toBeGreaterThan(station * planet.r - 1e-6)
      expect(m.orbit - m.r).toBeGreaterThan(planet.ring)
    }
  })

  test('in the view of the whole system they still keep clear of the station and of the next world', () => {
    const { worlds: grow, rounds } = GROWS
    for (const { m, planet } of moons) {
      expect(m.orbit * grow ** rounds - m.r * grow).toBeGreaterThan(Math.hypot(PLACE.x, PLACE.y) * planet.r * grow)
    }
    for (const { worlds } of systems) {
      const planets = worlds.filter((w) => w.parent === null)
      for (const m of worlds) {
        for (const other of m.parent === null ? [] : planets.filter((w) => w !== m.parent)) {
          const apart = Math.abs(other.orbit - (m.parent?.orbit ?? 0))
          expect(apart - m.orbit * grow ** rounds - m.r * grow - other.r * grow).toBeGreaterThan(-1e-6)
        }
      }
    }
  })

  test('all of it is in the picture then: worlds, moons, belts and what stands by the farthest world', () => {
    const [w, h] = [720, 450]
    const rim = (h - FITS.sill) / 2
    for (const star of systems) {
      moveWorlds(star, 0)
      const { worlds, belts } = star
      const last = worlds.filter((k) => k.parent === null).reduce((a, b) => (a.orbit > b.orbit ? a : b))
      const by = { world: last, x: last.x + PLACE.x * last.r, y: last.y + PLACE.y * last.r } as Anchor
      const system = { ...star, anchors: [by] }
      const whole = new Whole(system)
      const lens = new Lens(system)
      whole.cut = () => undefined
      whole.turn(1)
      whole.step(0)
      const camera = { x: 0, y: 0, zoom: 1, far: 1 } as Camera
      const her = { x: 0, y: 0 } as Ship
      lens.set(camera, w, h, 0, 0)
      whole.place(lens, camera, her)
      const out = worlds.map((k) => ((k.parent?.orbit ?? 0) + k.orbit * (k.parent === null ? 1 : lens.grow ** GROWS.rounds)) * lens.z + lens.wr(k))
      const aside = lens.aside(by.x, by.y)
      const stands = last.orbit * lens.z + Math.hypot((by.x - last.x) * lens.z + aside.x, (by.y - last.y) * lens.z + aside.y)
      expect(Math.max(...out, stands, ...belts.map((k) => (k.r + k.wide) * lens.z))).toBeLessThan(rim - FITS.edge + 0.01)
    }
  })

  test('from world to world it is no longer a way than it was', () => {
    const ways = systems.flatMap(({ worlds }) => {
      const by = worlds.filter((w) => w.parent === null).map((w) => w.orbit).sort((a, b) => a - b)
      return by.slice(1).map((r, k) => r - by[k])
    }).sort((a, b) => a - b)
    expect(ways[ways.length >> 1]).toBeLessThan(700)
  })
})

describe('sizes that read right side by side', () => {
  test('a moon is small beside its world', () => {
    for (const { m, planet } of moons) {
      expect(m.r / planet.r).toBeLessThan(MOON.most + 1e-6)
      expect(m.r / planet.r).toBeGreaterThan(MOON.least - 1e-6)
    }
  })

  test('a post is smaller than any moon and a yard than most; neither holds a size while the view closes in', () => {
    const { planet } = moons[0]
    for (const plan of [...Object.values(PLANS), yardPlan(asFirst, () => ({ ship: 0, grown: 0, bays: 0, on: new Set<number>() }))]) {
      const berth = new Berth(planet, plan)
      const wide = (zoom: number): number => (berth.size(zoom) * plan.box.w) / zoom
      expect(wide(1)).toBeLessThan(2 * planet.r * (plan.rests === undefined ? MOON.least : MOON.most))
      for (let zoom = 0.1; zoom < 8; zoom *= 1.3) {
        expect(berth.size(zoom * 1.3) / berth.size(zoom)).toBeCloseTo(1.3, 6)
      }
    }
  })
})
