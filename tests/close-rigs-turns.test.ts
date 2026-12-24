import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import { OWES, type CloseBodyRig, type RigPrep } from '../src/render/closeBodyRig'
import { CloseRigs } from '../src/render/closeRigs'
import { morphBook } from '../src/render/morphBook'
import { worldLookOf } from '../src/render/morphSlot'
import { clearClimateCache, clearSurfaceCache, planetSeed, seasonBucket } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { generateSystem } from '../src/systems'
import { habitabilityOf } from '../src/systems/habitability'

const LIGHT = { x: 1, y: 0 }
const FRAME_MS = 1000 / 60
const MOST = 26

const WORLDS: RigPrep[] = Array.from({ length: 12 }, (_, s) => s + 1)
  .flatMap((s) => generateSystem(s).planets.map((planet): RigPrep => {
    const state = habitabilityOf(planet, 1, null)
    return { planet, cls: state.cls, starSeed: s * 101, seedIndex: planet.index, tempK: state.tempK, look: NEUTRAL_LOOK }
  }))
  .slice(0, MOST)

const FOCUS: RigPrep = { ...WORLDS[0], cls: 'temperate', starSeed: 999, tempK: 285 }

type Shown = (CloseBodyRig | null)[]

/* The system view's worlds, asked for once a frame as the game asks, with a focus of the close-up beside them or none. */
function view(speed: number, count: number, focus: boolean): { preps: RigPrep[]; frame: () => Shown } {
  const rigs = new CloseRigs()
  const preps = WORLDS.slice(0, count)
  let n = 0
  return {
    preps,
    frame: () => {
      const time = (n++ * speed) / 60
      rigs.beginFrame()
      if (focus) {
        rigs.acquire('focus', true, () => FOCUS, LIGHT, time)
      }
      return preps.map((prep, k) => rigs.acquire(`w${k}`, false, () => prep, LIGHT, time))
    },
  }
}

function allMade(frame: () => Shown): void {
  let n = 0
  while (!frame().every((rig) => rig !== null && rig.ready)) {
    expect(n++).toBeLessThan(6000)
  }
}

beforeEach(() => {
  clearSurfaceCache()
  clearClimateCache()
  morphBook.clear()
})

afterAll(() => morphBook.clear())

describe('whose turn it is to be made again', () => {
  for (const speed of [1, 2, 8, 64]) {
    for (const count of [8, MOST]) {
      for (const focus of [false, true]) {
        test(`${speed}x, ${count} worlds${focus ? ' and a focus' : ''}: no world waits while the others turn twice`, () => {
          const { frame } = view(speed, count, focus)
          allMade(frame)
          const seasons = new Array<number>(count).fill(-1)
          const turnsWhileWaiting = new Array<number>(count).fill(0)
          let turns = 0
          for (let n = 0; n < 1800; n++) {
            const shown = frame()
            const turned = shown.map((rig, k) => {
              const season = seasonBucket(rig!.slot.season)
              const moved = seasons[k] !== -1 && seasons[k] !== season
              seasons[k] = season
              return moved
            })
            turns += turned.filter((moved) => moved).length
            shown.forEach((rig, k) => {
              turnsWhileWaiting[k] = turned[k] || rig!.owes === OWES.nothing ? 0 : turnsWhileWaiting[k] + turned.filter((moved) => moved).length
              expect(turnsWhileWaiting[k]).toBeLessThanOrEqual(count + 1)
            })
          }
          expect(turns).toBeGreaterThan(count)
        })
      }
    }
  }

  test('a world that dries, is stripped, changes class or warms goes before the seasons, whichever it is', () => {
    const changes: ((p: RigPrep) => RigPrep)[] = [
      (p) => ({ ...p, planet: { ...p.planet, wet: !p.planet.wet } }),
      (p) => ({ ...p, planet: { ...p.planet, bare: true } }),
      (p) => ({ ...p, cls: p.cls === 'barren' ? 'frozen' : 'barren' }),
      (p) => ({ ...p, tempK: p.tempK + 40 }),
    ]
    const { preps, frame } = view(64, MOST, true)
    allMade(frame)
    for (const change of changes) {
      const last = MOST - 1
      const was = preps[last]
      preps[last] = change(was)
      let turns = 0
      let seasons = frame().map((rig) => seasonBucket(rig!.slot.season))
      for (let n = 0; ; n++) {
        expect(n).toBeLessThan(1500)
        const shown = frame()
        const now = shown.map((rig) => seasonBucket(rig!.slot.season))
        turns += now.filter((season, k) => k !== last && season !== seasons[k]).length
        seasons = now
        const { owes } = shown[last]!
        if (owes === OWES.season || owes === OWES.nothing) {
          break
        }
      }
      expect(turns).toBeLessThanOrEqual(1)
    }
  })
})

describe('a change that the card follows too', () => {
  test('a waiting world tells the morph book only what is true, so the change runs once and settles', () => {
    const { preps, frame } = view(2, MOST, false)
    const target = MOST - 1
    preps[target] = { ...preps[target], cls: 'temperate', tempK: 285 }
    const key = `g:${planetSeed(preps[target].starSeed, preps[target].seedIndex)}`
    let ms = 0
    const tick = (): Shown => {
      ms += FRAME_MS
      morphBook.tick(ms, false)
      const { planet, cls, look, tempK } = preps[target]
      morphBook.track(key, worldLookOf(planet, cls, look!, tempK), 1)
      return frame()
    }
    allMade(tick)
    for (let n = 0; n < 90; n++) {
      tick()
    }
    preps[target] = { ...preps[target], cls: 'desert', tempK: 330 }
    let settled = -1
    let step = 0
    for (let n = 0; n < 1800 && settled < 0; n++) {
      const rig = tick()[target]!
      const latch = morphBook.peek(key)!
      expect(latch.aim).toBe(1)
      expect(latch.to.cls).toBe('desert')
      expect(rig.slot.morph?.step ?? step).toBeGreaterThanOrEqual(step)
      step = rig.slot.morph?.step ?? step
      settled = rig.slot.morph === null && rig.slot.current?.kind === 'desert' ? n : -1
    }
    expect(step).toBeGreaterThan(8)
    expect(settled).toBeGreaterThan(600)
    expect(settled).toBeLessThan(900)
  })
})

test('a world lets its kept ground go once, in the first frame it is no longer asked for', () => {
  const rigs = new CloseRigs()
  rigs.beginFrame()
  const rig = rigs.acquire('focus', true, () => FOCUS, LIGHT, 0) as CloseBodyRig
  let freed = 0
  rig.rest = () => {
    freed++
  }
  rigs.beginFrame()
  rigs.acquire('focus', true, () => FOCUS, LIGHT, 0)
  rigs.beginFrame()
  expect(freed).toBe(0)
  rigs.beginFrame()
  expect(freed).toBe(1)
  rigs.beginFrame()
  expect(freed).toBe(1)
})
