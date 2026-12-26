import { describe, expect, test } from 'bun:test'
import { presentPlanets } from '../src/features/civs/refresh'
import { SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { Kind } from '../src/sim/bodies'
import { StarWatch } from '../src/story/play/starWatch'
import { starFactsAt, type StarFacts } from '../src/story/system/starFacts'
import { hostForming } from '../src/systems'
import { formedPlanets } from '../src/systems/lost'
import { moveWorlds, storySystemOf, type StorySystem } from '../src/story/system/storySystem'
import { fieldAt, openField } from '../src/story/system/field'
import { wreckWorldOf } from '../src/story/play/wreckWorld'
import { canLand, isClouded } from '../src/story/land/ground/groundWorld'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { ringSpecFor } from '../src/surface/rings'
import { firstStar, openAge600 } from './helpers/storyStar'

const { host, frame, seed } = openAge600()
const records = host.region.component<SystemRecord>(SYSTEM_COMPONENT)
const stars = Array.from({ length: frame.count }, (_, i) => i)
  .filter((i) => frame.kind[i] === Kind.Star && frame.sysId[i] >= 0)
  .map((i) => ({ i, facts: starFactsAt(frame, seed, i) }))
  .filter(({ facts }) => facts.planets.length > 0)
const systems: StorySystem[] = stars.map(({ facts }) => storySystemOf(facts, (p) => ringSpecFor(p.spec, p.state.cls)?.outer ?? 0))
const planetsOf = (s: StorySystem) => s.worlds.filter((w) => w.parent === null)

describe('the system one flies in', () => {
  test('there are stars enough to judge by', () => {
    expect(stars.length).toBeGreaterThan(20)
  })

  test('it has the worlds the simulation keeps there, but for those still being born', () => {
    for (const { i, facts } of stars) {
      const record = records.get(frame.id[i])
      expect(record).toBeDefined()
      expect(facts.planets.map((p) => p.slot)).toEqual(formedPlanets(presentPlanets(host.region, record as SystemRecord), hostForming(frame, i)).map((p) => p.index))
    }
  })

  test('worlds and belts stand in their true order, moons too', () => {
    for (const s of systems) {
      const true_ = planetsOf(s).map((w) => ({ x: s.facts.planets[w.planet].spec.x, orbit: w.orbit }))
      const belts = s.belts.map((b, k) => ({ x: (s.facts.spec.belts[k].x0 + s.facts.spec.belts[k].x1) / 2, orbit: b.r }))
      const rings = [...true_, ...belts].sort((a, b) => a.x - b.x).map((r) => r.orbit)
      expect(rings).toEqual([...rings].sort((a, b) => a - b))
      for (const planet of planetsOf(s)) {
        const moons = s.worlds.filter((w) => w.parent === planet)
        const spec = s.facts.planets[planet.planet].spec
        expect(moons.length).toBe(spec.moons.length)
        const by = moons.sort((a, b) => spec.moons[a.moon].xm - spec.moons[b.moon].xm).map((m) => m.orbit)
        expect(by).toEqual([...by].sort((a, b) => a - b))
      }
    }
  })

  test('nothing ever touches: sun, worlds, moons and belts keep room at every hour', () => {
    for (const s of systems) {
      const rings = [...planetsOf(s).map((w) => ({ from: w.orbit - w.room, to: w.orbit + w.room })), ...s.belts.map((b) => ({ from: b.r - b.wide, to: b.r + b.wide }))].sort((a, b) => a.from - b.from)
      let last = s.sunR * 1.5
      for (const r of rings) {
        expect(r.from).toBeGreaterThan(last)
        last = r.to
      }
      for (const planet of planetsOf(s)) {
        let edge = planet.r
        for (const m of s.worlds.filter((w) => w.parent === planet).sort((a, b) => a.orbit - b.orbit)) {
          expect(m.orbit - m.r).toBeGreaterThan(edge)
          edge = m.orbit + m.r
        }
        expect(edge).toBeLessThanOrEqual(planet.room + 1e-6)
      }
    }
  })

  test('a larger world is drawn larger, and a moon moves on with its planet', () => {
    for (const s of systems) {
      const by = planetsOf(s).sort((a, b) => s.facts.planets[a.planet].spec.radiusEarth - s.facts.planets[b.planet].spec.radiusEarth).map((w) => w.r)
      expect(by).toEqual([...by].sort((a, b) => a - b))
      moveWorlds(s, 77)
      for (const m of s.worlds.filter((w) => w.parent !== null)) {
        expect(Math.hypot(m.x - (m.parent?.x ?? 0), m.y - (m.parent?.y ?? 0))).toBeCloseTo(m.orbit, 6)
      }
    }
  })

  test('each globe is made from the very facts of its world', () => {
    for (const s of systems) {
      for (const { id, prep } of rigPrepsOf(s)) {
        const w = s.worlds[id]
        const p = s.facts.planets[w.planet]
        expect(prep.starSeed).toBe(s.facts.starSeed)
        expect(prep.cls).toBe(w.moon < 0 ? p.state.cls : 'barren')
        if (w.moon < 0) {
          expect([prep.planet, prep.seedIndex, prep.tempK]).toEqual([p.spec, p.slot, p.state.tempK])
        }
      }
    }
  })
})

describe('what space does to her', () => {
  const s = systems.reduce((a, b) => (b.worlds.length > a.worlds.length ? b : a))
  test('over a world the way down is open and the air is thick; far off there is neither', () => {
    moveWorlds(s, 0)
    const w = s.worlds[0]
    const over = fieldAt(s, w.x + w.r * 0.3, w.y, w.vx, w.vy, openField())
    expect([over.world?.id, over.over]).toEqual([w.id, true])
    expect(over.air).toBeGreaterThan(0.9)
    const off = fieldAt(s, s.deep * 2, 0, 0, 0, openField())
    expect([off.world, off.over, off.air]).toEqual([null, false, 0])
  })

  test('the sun presses back whoever comes too near', () => {
    const near = fieldAt(s, s.sunR * 1.2, 0, 0, 0, openField())
    expect(near.ax).toBeGreaterThan(0)
    expect(near.heat).toBeGreaterThan(0.5)
  })
})

test('life the boots left is on its globe only round its cell, and the globe is made anew as it spreads, dies or covers the land', () => {
  const { facts, cradle, since } = firstStar(frame, seed)
  const index = frame.id.subarray(0, frame.count).indexOf(cradle.hostId)
  const row = (cell: number, took: number, rung: number): number[] => [1, 1e9, facts.sysId, cradle.wet, cell, 0, 1, took, took === 1 ? 0 : 4, rung]
  const withActs = (...rows: number[][]): StarFacts => starFactsAt({ ...frame, acts: Float64Array.from(rows.flat()) }, seed, index, since)
  const sownOf = (star: StarFacts): (number | undefined)[] => star.planets.filter((p) => p.look.sown !== undefined).flatMap((p) => [p.slot, p.look.sown])
  expect(sownOf(withActs(row(900, 1, 1)))).toEqual([cradle.wet, 900])
  expect(sownOf(withActs(row(900, 1, 1), row(1200, 1, 1)))).toEqual([cradle.wet, 1200])
  for (const none of [row(900, 0, 0), row(900, 1, 0), row(900, 1, 6)]) {
    expect(sownOf(withActs(none))).toEqual([])
  }
  const sees = (acts: number[]): StarWatch => {
    const watch = new StarWatch(() => ({ ...frame, acts: Float64Array.from(acts) }), seed, facts, since)
    watch.look()
    return watch
  }
  expect(sees([]).against(facts)).toBe('same')
  expect(sees(row(900, 1, 1)).against(facts)).toBe('changed')
  expect(sees(row(900, 1, 1)).against(withActs(row(900, 1, 1)))).toBe('same')
  expect(sees([]).against(withActs(row(900, 1, 1)))).toBe('changed')
  const replaced = [1, 1e9, facts.sysId, cradle.wet, 900, 0, 1, 1, 1, 1]
  expect(sownOf(withActs(replaced))).toEqual([])
  const risen = { ...facts, planets: facts.planets.map((p) => ({ ...p, look: { ...p.look, life: (p.look.life ?? 0) + 1 } })) }
  expect(sees([]).against(risen)).toBe('changed')
})

describe('the world the old ship lies on', () => {
  const landable = (s: StorySystem) => s.worlds.filter((w) => canLand(rigPrepsOf(s)[w.id].prep) && !isClouded(rigPrepsOf(s)[w.id].prep))

  test('the dead one the first star was chosen for, wherever one can come down on it', () => {
    let judged = 0
    for (const s of systems) {
      for (const w of landable(s).filter((k) => k.moon < 0)) {
        const { slot } = s.facts.planets[w.planet]
        expect(wreckWorldOf(s, { dead: slot })).toEqual({ slot, moon: -1, spot: -1 })
        judged++
      }
    }
    expect(judged).toBeGreaterThan(10)
  })

  test('else a moon, else a planet as dry as any there', () => {
    for (const s of systems) {
      const all = landable(s)
      const lies = wreckWorldOf(s, { dead: -1 })
      if (all.length === 0) {
        expect(lies).toBeNull()
      } else {
        expect((lies?.moon ?? -1) >= 0).toBe(all.some((w) => w.moon >= 0))
      }
    }
  })
})
