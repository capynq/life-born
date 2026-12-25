import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Input } from '../src/story/flight/input'
import { Screen } from '../src/story/base/screen'
import { Flight } from '../src/story/flight/flight'
import { Needs } from '../src/story/flight/needs'
import type { GlobeClient } from '../src/story/globes/globeClient'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { Glint, gleamAt } from '../src/story/glint/glint'
import { GLEAM, TINY } from '../src/story/glint/glint.constants'
import { oldWorldOf } from '../src/story/glint/oldWorld'
import { bedsOf } from '../src/story/grow/places'
import { Finds, noFinds } from '../src/story/hands/finds'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { groundWorldOf, isPool } from '../src/story/land/ground/groundWorld'
import { hangOf, placeOf } from '../src/story/land/spot'
import { wreckWorldOf } from '../src/story/play/wreckWorld'
import { Scout } from '../src/story/scan/space/scout'
import { spaceSights } from '../src/story/scan/space/spaceSights'
import { globeTime, type StorySystem, type World } from '../src/story/system/storySystem'
import { samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const { frame, seed } = openAge600()
const found = firstStar(frame, seed)

function sky() {
  const flight = new Flight(flownSystem(found), new Needs())
  const finds = new Finds(noFinds(wreckWorldOf(flight.system, found.cradle)))
  const old = oldWorldOf(flight.system, finds)!
  const { prep } = rigPrepsOf(flight.system)[old.id]
  const beds = bedsOf(groundWorldOf(prep, 0))
  const asked: number[] = []
  const globes = {
    bedsOn: () => beds, turnOf: () => 0,
    world: (_: number, r: number) => {
      asked.push(r)
      return { r, size: 2 * r, made: asked.length > 1, cells: new Uint32Array(4 * r * r).fill(0xff336699) }
    },
  } as unknown as GlobeClient
  flight.berth(old, 720, 450)
  const glint = new Glint({ flight, globes, finds, since: 600, calm: false })
  const spotNow = () => placeOf(hangOf(prep, { x: -old.x / Math.hypot(old.x, old.y), y: -old.y / Math.hypot(old.x, old.y) }, 600), finds.place!.spot)
  return { flight, finds, old, prep, beds, glint, asked, spotNow }
}

const lit = (p: Screen): number => p.px32.reduce((n, c) => n + (c === 0xff000000 ? 0 : 1), 0)

test('it gleams seldom and slowly', () => {
  const all = Array.from({ length: 1600 }, (_, k) => gleamAt((k / 200) * GLEAM.every))
  expect(Math.max(...all)).toBeGreaterThan(0.9)
  expect(all.filter((a) => a > 0.02).length / all.length).toBeLessThan(0.25)
  expect(Math.max(...all.slice(1).map((a, k) => Math.abs(a - all[k])))).toBeLessThan(0.2)
})

describe('where the old ship lies', () => {
  test('dry places all over a world, the same each time, and one comes down on them', () => {
    const prep: RigPrep = { planet: samplePlanet('ocean', 31), cls: 'ocean', starSeed: 31, seedIndex: 1, tempK: 290, look: { ...NEUTRAL_LOOK } }
    const world = groundWorldOf(prep, 0)
    const beds = bedsOf(world)
    expect(beds.length).toBeGreaterThan(5)
    expect(bedsOf(world)).toEqual(beds)
    expect(beds.filter((cell) => isPool(world, cell))).toEqual([])
    expect(bakeGround({ prep, people: null, cell: 4000, find: true, home: beds[0], light: { x: 1, y: 0 }, time: 0, turn: 0 }).spot).toBe(beds[0])
  })

  test('is a lit place before her when her world is first near, and stays', () => {
    const { glint, finds, old, beds, spotNow } = sky()
    expect(finds.place?.spot).toBe(-1)
    glint.step()
    const { spot } = finds.place!
    expect(beds).toContain(spot)
    expect([spotNow().front, spotNow().lit > 0.1]).toEqual([true, true])
    finds.lies(5)
    glint.find(old)
    expect(finds.place?.spot).toBe(spot)
    expect(new Finds(finds.state).place?.spot).toBe(spot)
  })
})

test('it is painted on the disc where she lies, and not while the metal is dark', () => {
  const { glint, flight } = sky()
  glint.step()
  const p = new Screen()
  p.size(720, 450, false)
  flight.t = GLEAM.every - 0.5
  glint.paint(p)
  expect(lit(p)).toBe(0)
  flight.t = GLEAM.lasts * 0.35
  glint.paint(p)
  expect(lit(p)).toBeGreaterThan(8)
})

describe('no gleam is seen', () => {
  type Seen = ReturnType<typeof placeOf>
  const shows = (want: (at: Seen) => boolean): boolean => {
    const { glint, finds, flight, old, prep } = sky()
    flight.t = GLEAM.lasts * 0.35
    const far = Math.hypot(old.x, old.y)
    const hang = hangOf(prep, { x: -old.x / far, y: -old.y / far }, globeTime(600, flight.t), 0)
    const { cols, rows } = groundWorldOf(prep, 0).surface
    const cell = Array.from({ length: cols * rows }, (_, k) => k).find((k) => want(placeOf(hang, k)))
    finds.lies(cell!)
    expect(finds.place?.spot).toBe(cell)
    const p = new Screen()
    p.size(720, 450, false)
    glint.paint(p)
    return lit(p) > 0
  }
  const out = ({ x, y }: Seen): number => Math.hypot(x, y)

  test.each([
    ['but on the lit side before her', true, (at: Seen) => at.front && at.lit > 0.3 && out(at) < 0.8],
    ['through the globe', false, (at: Seen) => !at.front && at.lit > 0.3 && out(at) < 0.8],
    ['at night', false, (at: Seen) => at.front && at.lit < -0.1 && out(at) < 0.8],
    ['on the very rim', false, (at: Seen) => at.front && at.lit > 0.3 && out(at) > 0.96],
  ] as const)('%s', (_, seen, want) => {
    expect(shows(want)).toBe(seen)
  })
})

describe('the world she lies on', () => {
  const world = (planet: number, moon: number): World => ({ planet, moon }) as World
  const worlds = [world(0, -1), world(1, -1), world(0, 0), world(1, 0), world(1, 1)]
  const system = { worlds, facts: { planets: [{ slot: 4 }, { slot: 7 }] } } as unknown as StorySystem
  const of = (slot: number, moon: number): World | null => oldWorldOf(system, { place: { slot, moon, spot: -1 } })

  test('is that very moon, and neither its planet nor a sister of it', () => {
    expect([of(7, 1), of(7, 0), of(4, 0)].map((w) => worlds.indexOf(w!))).toEqual([4, 3, 2])
  })

  test('is a planet and none of its moons, or none at all', () => {
    expect([of(7, -1), of(4, -1)].map((w) => worlds.indexOf(w!))).toEqual([1, 0])
    expect([of(4, 1), of(5, -1), oldWorldOf(system, { place: null })]).toEqual([null, null, null])
  })
})

test('the scanner in her nose passes the old ship on until she was seen whole', () => {
  const { flight, finds, old } = sky()
  flight.needs.grown.grow('eye')
  const input = new Input(new EventTarget() as never as HTMLElement, () => 1)
  const scout = new Scout(flight, input, finds)
  const { lens } = flight
  Object.assign(input, { aim: true, mx: lens.x(old.x), my: lens.y(old.y) })
  const model = (): string | undefined => {
    scout.step(1 / 60, true, 450)
    return scout.ray.near.find((k) => k.id === `world${old.id}`)?.model
  }
  expect(model()).toBe('ship')
  finds.known = true
  expect(model()).toBeDefined()
  expect(model()).not.toBe('ship')
})

test('her world answers the scan with her outline and no word, until she was read', () => {
  const { flight, old } = sky()
  const look = { x: flight.lens.px, y: flight.lens.py, dir: 0, aim: null, reach: 400 }
  const of = (w: typeof old | null) => spaceSights(flight, look, w).find((s) => s.id === `world${old.id}`)
  expect(of(old)).toMatchObject({ model: 'ship', word: '' })
  expect(of(null)?.model).not.toBe('ship')
})

test('her world is seen in the empty socket once it was near, asked for only until it is made', () => {
  const { glint, asked } = sky()
  expect(glint.face(0)).toBeNull()
  expect(asked).toEqual([])
  glint.step()
  expect(glint.face(0)).toBeNull()
  expect(glint.face(1)?.r).toBe(TINY)
  expect(glint.face(2)?.r).toBe(TINY)
  expect(asked).toEqual([TINY, TINY])
})
