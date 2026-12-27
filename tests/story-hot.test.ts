import { describe, expect, test } from 'bun:test'
import { CIV_LIGHT_COLUMNS } from '../src/features/civs/frame'
import { COLONY_AT } from '../src/story/play/play.constants'
import { StarWatch } from '../src/story/play/starWatch'
import { WorldNews } from '../src/story/play/worldNews'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { Sleep } from '../src/story/land/aboard/sleep'
import { SLEEP } from '../src/story/land/aboard/aboard.constants'
import { AGE, HERE } from '../src/story/land/aboard/steer/night'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { canLand, groundWorldOf, isOpenWater } from '../src/story/land/ground/groundWorld'
import type { Ground } from '../src/story/land/ground/ground'
import { drawnBack } from '../src/story/land/ground/tide'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import { Here } from '../src/story/land/here'
import { Lands } from '../src/story/land/lands'
import type { Fall } from '../src/story/land/ports'
import { Boat } from '../src/story/village/folk/boats'
import { heatOf, layRow } from '../src/story/land/view/layGround'
import { wreckWorldOf } from '../src/story/play/wreckWorld'
import { tellOf } from '../src/story/scan/space/tells'
import { TELL } from '../src/story/scan/space/space.constants'
import { starFactsAt } from '../src/story/system/starFacts'
import { Kind } from '../src/sim/bodies'
import { yearsToEnd, yearsToTurn } from '../src/story/system/turn'
import { modeOfState } from '../src/systems/habitability'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { flownSystem, firstStar, openAge600 } from './helpers/storyStar'
import { greenPrep, quietNews } from './helpers/storyGround'
import { answerGround, openPage, storyAt, wakeStory } from './helpers/storyPage'

const { frame, seed } = openAge600()
const found = firstStar(frame, seed)
const index = frame.id.subarray(0, frame.count).indexOf(found.facts.starId)
const living = found.facts.planets.find((p) => p.state.cls === 'temperate')!

/* The same frame with its star so many years older. */
const later = (years: number) => {
  const age = Float32Array.from(frame.age)
  age[index] += years / YEARS_PER_GAME_SECOND
  return starFactsAt({ ...frame, age }, seed, index).planets.find((p) => p.slot === living.slot)!
}

const turn = yearsToTurn(frame, seed, index, living.spec)!

const clouded = () => {
  const system = flownSystem(found)
  const id = system.worlds.findIndex((w) => w.moon < 0 && system.facts.planets[w.planet].slot === living.slot)
  const { state } = later(turn + SLEEP.slack)
  const prep = { ...rigPrepsOf(system)[id].prep, cls: state.cls, tempK: state.tempK }
  return { system, id, prep }
}

describe('a living world that will grow too hot', () => {
  test('its end is told ahead, as the star will really have it', () => {
    expect(turn).toBeGreaterThan(1e9)
    expect(modeOfState(later(turn - SLEEP.brink).state)).toBe(1)
    expect(modeOfState(later(turn + 2e6).state)).toBe(0)
  })

  test('the star itself burns for a while longer, and each year that passes is one less', () => {
    const end = yearsToEnd(frame, seed, index)!
    expect(end).toBeGreaterThan(turn)
    const age = Float32Array.from(frame.age)
    age[index] += 1e9 / YEARS_PER_GAME_SECOND
    expect(Math.abs(end - 1e9 - yearsToEnd({ ...frame, age }, seed, index)!)).toBeLessThan(1e4)
    const kind = frame.kind.slice()
    kind[index] = Kind.WhiteDwarf
    expect(yearsToEnd({ ...frame, kind }, seed, index)).toBeNull()
  })

  test('he sleeps only to the brink of it, and past it when he lies down again', () => {
    const asked: (number | null)[] = []
    const lieDown = (...turns: number[]): number => {
      const sleep = new Sleep((year) => asked.push(year))
      for (let k = 0; k < 90; k++) {
        sleep.step(1 / 30, { act: k === 0, rest: true, held: false, click: null } as never, false, quietNews({ turns }))
      }
      return asked.at(-1)! - quietNews().year
    }
    expect(lieDown(turn)).toBe(turn - SLEEP.brink)
    expect(lieDown(SLEEP.brink)).toBe(SLEEP.years)
    expect(lieDown()).toBe(SLEEP.years)
    /* Another world of the star, nearer its end, wakes him first, and once. */
    expect(lieDown(turn, turn - 1e9)).toBe(turn - 1e9 - SLEEP.brink)
    expect(lieDown(turn - SLEEP.brink, SLEEP.brink)).toBe(turn - 2 * SLEEP.brink)
  })

  const green = () => bakeGround({ prep: greenPrep, cell: 30 * 128 + 60, find: true, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 })
  const laid = (ground: Ground): Uint32Array => {
    for (let row = 0; row < ground.h; row++) {
      layRow(ground, row, 0, ground.w, 0, [])
    }
    return ground.ink.slice()
  }

  test('at the brink the land shows it: patches dry out and the water draws back', () => {
    expect(heatOf(null)).toBe(0)
    expect(heatOf(SLEEP.brink)).toBeGreaterThanOrEqual(0.5)
    const ground = green()
    const cool = laid(ground)
    const before = ground.wet.slice()
    const parched = drawnBack(ground, heatOf(SLEEP.brink))
    const hot = laid(parched)
    let land = 0
    let bed = 0
    cool.forEach((ink, o) => {
      const u = ground.cell[o]
      land += before[u] === 0 && hot[o] !== ink ? 1 : 0
      bed += before[u] > 0 && parched.wet[u] === 0 && (hot[o] & 255) > ((hot[o] >> 16) & 255) && (ink & 255) < ((ink >> 16) & 255) ? 1 : 0
    })
    expect(land / cool.length).toBeGreaterThan(0.1)
    expect(bed).toBeGreaterThan(100)
  })

  test('what looks dry is dry: the sea is drawn back from the ground itself, and only ever back', () => {
    const ground = green()
    const before = ground.wet.slice()
    const water = (g: Ground): number => g.wet.reduce((n, deep) => n + (deep > 0 ? 1 : 0), 0)
    const counts = [water(ground)]
    expect(drawnBack(ground, 0)).toBe(ground)
    const half = drawnBack(ground, 0.5)
    counts.push(water(half))
    const all = drawnBack(half, 1)
    counts.push(water(all))
    expect(drawnBack(all, 1)).toBe(all)
    expect(drawnBack(all, 0)).toBe(all)
    expect(all.floor).toBe(ground.floor)
    expect(counts[1]).toBeLessThan(counts[0])
    expect(counts[2]).toBeLessThan(counts[1])
    expect(all.wet.every((deep, u) => deep === 0 || deep === before[u])).toBe(true)
  })

  test('a river that runs into the drying sea is not lost with it', () => {
    const ground = green()
    const inland = ground.wet.findIndex((deep, u) => deep === 0 && ground.shore[u] < 8)
    const half = drawnBack(ground, 0.5)
    ground.wet[inland] = 1
    expect(half.wet[inland]).toBe(1)
    expect(drawnBack(half, 1).wet[inland]).toBe(1)
  })

  test('at the loss itself, when no end is told any more, the water stays back until the ground is made anew', () => {
    const page = openPage()
    try {
      const here = new Here()
      const lands = new Lands(here, { landed: () => undefined, slept: () => undefined, dried: () => undefined, rivers: () => [], worked: () => [] })
      const fall = { prep: greenPrep, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 } as never as Fall
      lands.open(fall, 30 * 128 + 60, { find: true }, quietNews({ turn: SLEEP.brink }))
      answerGround()
      const dried = here.ground!
      expect(dried.ebb).toBeGreaterThan(0)
      lands.step(9, { ...greenPrep, cls: 'desert', tempK: 340 }, MIDDLE, null)
      expect(here.ground).toBe(dried)
      answerGround()
      expect(here.ground).not.toBe(dried)
      expect(here.ground!.ebb ?? 0).toBe(0)
      lands.close()
    } finally {
      page.leave()
    }
  })

  test('a boat the water has left lies where it is', () => {
    const boat = new Boat([{ col: 100, row: 100 }], {} as never, { next: () => 0.5, within: () => 1 } as never)
    const { col, row } = boat
    for (let k = 0; k < 300; k++) {
      boat.step(1 / 30, { wet: () => 0 } as never, { ring: () => undefined } as never, false)
    }
    expect([boat.col, boat.row, boat.fishes, boat.pace]).toEqual([col, row, false, 0])
  })

  test('under its cloud it can still be come down on, onto dry hot ground', () => {
    const { system, id, prep } = clouded()
    expect(prep.cls).toBe('greenhouse')
    expect(canLand(prep)).toBe(true)
    expect(groundWorldOf(prep, 0).surface.cls).toBe('desert')
    const world = groundWorldOf(prep, 0)
    expect(world.surface.terrain.some((_, cell) => isOpenWater(world, cell))).toBe(false)
    for (const cell of [30 * 128 + 60, 20 * 128 + 20, 36 * 128 + 90]) {
      expect(bakeGround({ prep, cell, find: true, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 }).wet.every((deep) => deep === 0)).toBe(true)
    }
    expect(tellOf(system.worlds[id], prep)).toBe(TELL.hot)
  })

  test('the old ship never lies under the cloud', () => {
    const { system, id } = clouded()
    const state = later(turn + SLEEP.slack).state
    const planets = system.facts.planets.map((p) => (p.slot === living.slot ? { ...p, state } : p))
    const hot = { ...system, facts: { ...system.facts, planets }, worlds: system.worlds.map((w, k) => (k === id ? { ...w, cls: state.cls } : w)) }
    expect(wreckWorldOf(hot, { dead: living.slot })?.slot).not.toBe(living.slot)
  })
})

/* The page's story over a running simulation, stepped by hand. */
function running() {
  const { host, frame: first, seed: of } = openAge600()
  const star = firstStar(first, of)
  const s = wakeStory(first, of, storyAt(star))
  Object.assign(s.client, {
    setSpeed: (speed: number) => host.handle({ type: 'setSpeed', speed }),
    setPace: (scale: number, player = false, now = false) => host.handle({ type: 'setPace', scale, player, now }),
    setRest: (on: boolean) => host.handle({ type: 'rest', on }),
    runTo: (year: number | null, yearsPerSecond?: number, people?: never) => host.handle({ type: 'runTo', year, yearsPerSecond, people }),
  })
  const pump = (): void => {
    host.advance(1000 / 60, 40)
    const { frame: now, events } = host.snapshot()
    s.client.latest = now
    s.client.events.push(...events)
    s.step(1 / 60)
  }
  const until = (done: () => boolean): void => {
    for (let k = 0; k < 6000 && !done(); k++) {
      pump()
    }
    expect(done()).toBe(true)
  }
  return { s, pump, until, wet: star.cradle.wet }
}

describe('who wakes him', () => {
  test('a green world nothing has risen on, before it is lost, with the sim run through his sleep', () => {
    const page = openPage()
    try {
      const { s, pump, until, wet } = running()
      until(() => s.journey.stay !== null && s.loop.now === s.journey.stay.landings)
      const { landings, scene } = s.journey.stay!
      const { land } = landings
      const { system, ship } = scene.flight
      const world = system.worlds.find((w) => w.moon < 0 && system.facts.planets[w.planet].slot === wet)!
      Object.assign(ship, { x: world.x + world.r, y: world.y, vx: world.vx, vy: world.vy })
      ship.feel(system)
      landings.begin(world, 0, 0)
      answerGround()
      until(() => land.phase === 'foot')
      expect([land.news.mode, land.news.rung]).toEqual([1, 0])
      expect(land.news.turn).toBeGreaterThan(SLEEP.brink + SLEEP.slack)
      land.phase = 'aboard'
      land.board.enter()
      for (let k = 0; k < 20; k++) {
        pump()
      }
      const { keys, fresh } = s.input as never as { keys: Set<string>; fresh: Set<string> }
      const sleepOn = (): void => {
        keys.add('Space')
        fresh.add('Space')
        until(() => landings.asleep)
        keys.clear()
        fresh.clear()
        until(() => !landings.asleep)
      }
      sleepOn()
      expect(land.board.sleep.woke).toMatchObject({ what: 'age', age: AGE.life })
      expect(land.news.turn).toBeGreaterThan(SLEEP.brink + SLEEP.slack)
      for (let k = 0; k < 120; k++) {
        pump()
      }
      sleepOn()
      expect(land.board.sleep.woke).toMatchObject({ what: 'sun', slot: HERE })
      expect([land.news.prep?.cls, land.news.mode]).toEqual(['temperate', 1])
      expect(land.news.turn).toBeGreaterThan(0)
      expect(land.news.turn).toBeLessThanOrEqual(SLEEP.brink + SLEEP.slack)
    } finally {
      page.leave()
    }
  }, 400000)

  test('a village on a world with no life of its own too, before the star burns it', () => {
    const bare = found.facts.planets.find((p) => p.state.cls === 'barren')!
    const civLights = new Float64Array(CIV_LIGHT_COLUMNS)
    civLights[COLONY_AT.host] = found.facts.starId
    civLights[COLONY_AT.slot] = bare.slot
    const newsOf = (lights: Float64Array) => {
      const told = { ...frame, civLights: lights, civRows: new Float64Array(0), lifeRows: new Float64Array(0) }
      const watch = new StarWatch(() => told, seed, found.facts, found.since)
      return new WorldNews(() => told, watch, { look: () => null, isKnown: () => false, rowOf: () => null } as never).of(bare.slot, -1)
    }
    const settled = newsOf(civLights)
    expect([settled.mode, settled.rung]).toEqual([0, 0])
    expect(settled.turn).toBeGreaterThan(1e9)
    expect(settled.turns).toEqual([settled.turn!])
    const empty = newsOf(new Float64Array(0))
    expect([empty.turn, empty.turns]).toEqual([null, []])
  })
})
