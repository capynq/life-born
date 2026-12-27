import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { MOVES } from '../src/story/flight/keys.constants'
import { canLand } from '../src/story/land/ground/groundWorld'
import { MapScene } from '../src/story/map/mapScene'
import type { BeltPost } from '../src/story/belt/beltPost'
import type { Post } from '../src/story/station/post'
import { beltOf, by } from './helpers/beltRig'
import { alongside, begun, free, inside, postOf, stayOf, storyOf } from './helpers/postRig'
import { onFoot } from './helpers/stationRig'
import { afootOn, DT, madeGround } from './helpers/storyAfoot'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'
import { MAKERS, TAKES } from './helpers/yardRig'
import { YARD } from '../src/story/station/yard/growth.constants'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const BELT = { kind: 'asteroid', x0: 0.55, x1: 0.9, count: 300 } as const
type Kind = 'station' | 'yard'

/* A star with all a star can have at once: what stands there, a belt, and worlds. */
function star(kind: Kind): Rig {
  const r = storyRig()
  r.journey.first = { facts: (is) => ({ ...is, spec: { ...is.spec, belts: [BELT] } }), put: () => undefined }
  if (kind === 'yard') {
    r.journey.makersOf = () => ({ ...MAKERS, risen: -(YARD.after + TAKES * 0.6) })
  }
  expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
  expect(r.until(() => free(r))).toBe(true)
  if (kind === 'station') {
    const story = storyOf(r)
    const finds = r.journey.voyage.placed(stayOf(r).scene.flight.system, story.finds as never)
    expect(inside(r.journey).resume({ ...story, finds, grown: { ...r.journey.voyage.grown } }, 0)).toBe(true)
    expect(r.until(() => free(r))).toBe(true)
  }
  return r
}

type Method = (...args: unknown[]) => unknown
type Took = { took(code: string): boolean; forget(): void }

/* Which places ask for the hand's key or the way off, over some frames. */
function watched(r: Rig): () => string[] {
  const { landings } = stayOf(r)
  const asked = new Set<string>()
  let at = ''
  const wrap = (of: object, method: string, name: string): void => {
    const on = of as Record<string, Method>
    const was = on[method].bind(of)
    on[method] = (...args) => {
      at = name
      try {
        return was(...args)
      } finally {
        at = ''
      }
    }
  }
  wrap(postOf(r) as Post, 'mind', 'post')
  wrap(postOf(r) as Post, 'step', 'post')
  wrap(beltOf(r), 'mind', 'rock')
  wrap(beltOf(r), 'step', 'rock')
  wrap((landings as unknown as { touch: object }).touch, 'step', 'world')
  const input = r.input as unknown as Took
  const took = input.took.bind(input)
  input.took = (code) => {
    if (at !== '' && (code === 'KeyE' || code.startsWith('Shift'))) {
      asked.add(at)
    }
    return took(code)
  }
  return () => {
    asked.clear()
    for (let k = 0; k < 10; k++) {
      r.tick()
    }
    return [...asked]
  }
}

const ticks = (r: Rig, frames: number): void => {
  for (let k = 0; k < frames; k++) {
    r.tick()
  }
}

/* Shift pressed afresh and held till its ring is full. */
function leaves(r: Rig): void {
  r.press('ShiftLeft')
  r.keys.add('ShiftLeft')
  ticks(r, 60)
  r.keys.delete('ShiftLeft')
}

describe('of the places of one star only the one he is in, or whose thing is ringed, reads its keys', () => {
  for (const kind of ['station', 'yard'] as const) {
    test(`${kind}, belt rock, world under her and map`, () => {
      const r = star(kind)
      const post = alongside(r)
      const belt = beltOf(r)
      const who = watched(r)
      expect(post.yard !== null).toBe(kind === 'yard')
      expect(who()).toEqual(['post'])

      r.press('KeyM')
      expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
      r.press('KeyE')
      r.press('ShiftLeft')
      r.keys.add('ShiftLeft')
      expect(who()).toEqual([])
      ticks(r, 60)
      r.keys.delete('ShiftLeft')
      ;(r.input as unknown as Took).forget()
      r.press('Escape')
      expect(r.until(() => free(r), 300)).toBe(true)
      expect([post.berth.state, post.out]).toEqual(['held', false])

      leaves(r)
      expect(post.berth.state).toBe('free')

      /* Set beside it anew each frame till the hooks hold: the rock turns, and its side with it. */
      const great = belt.mooring.family.find((k) => k.lodes.length > 0) as BeltPost['mooring']['family'][number]
      expect(r.until(() => {
        if (belt.mooring.state === 'free') {
          by(r, great, 1)
        }
        return belt.mooring.state === 'held' && belt.rock !== null
      }, 500)).toBe(true)
      ticks(r, 30)
      expect(who()).toEqual(['rock'])
      leaves(r)
      expect(belt.mooring.state).toBe('free')

      const { scene: { flight }, landings } = stayOf(r)
      const preps = rigPrepsOf(flight.system)
      const under = flight.system.worlds.filter((w) => canLand(preps[w.id].prep)).find((w) => {
        flight.put(w, { u: 0.3, v: 0 }, 0)
        ticks(r, 90)
        flight.put(w, { u: 0.3, v: 0 }, 0)
        ticks(r, 1)
        return !post.calls.lit && post.berth.state === 'free' && belt.mooring.state === 'free'
      })
      expect(under).toBeDefined()
      expect(who()).toEqual(['world'])
      r.press('KeyE')
      r.tick()
      expect(landings.down).toBe(true)
    }, 200_000)
  }
})

describe('a press of E on what is ringed', () => {
  for (const held of MOVES) {
    test(`sends her to the station with ${held} already down, and a fresh press calls it off`, () => {
      const r = begun()
      const post = alongside(r)
      const { scene: { flight } } = stayOf(r)
      post.berth.loose()
      const { berth } = post
      const put = (): void => void Object.assign(flight.ship, { x: berth.x - 0.6 * berth.world.r, y: berth.y, vx: berth.vx + 0.2 * berth.world.r, vy: berth.vy })
      for (let k = 0; k < 90; k++) {
        put()
        r.tick()
      }
      expect(post.calls.lit).toBe(true)
      r.keys.add(held)
      r.press('KeyE')
      ticks(r, 2)
      expect(flight.pilot.goal?.by).toBe(berth)
      r.keys.delete(held)
      r.tick()
      r.keys.add(held)
      r.press(held)
      r.tick()
      expect(flight.pilot.goal).toBeNull()
    }, 100_000)
  }

  test('sends him to one who asks, or home, while he walks', () => {
    for (const what of ['ask', 'home'] as const) {
      const rig = afootOn(madeGround(() => ({})), { col: 1000, row: 600 })
      const { ship, works, input } = rig
      /* He is on his way home. */
      const going = (): boolean => (rig.afoot as unknown as { home: { on: boolean } }).home.on
      const keys = new Set<string>()
      const fresh = new Set<string>()
      Object.assign(input, { down: (a: string, b = a) => (keys.has(a) || keys.has(b) ? 1 : 0), took: (c: string) => fresh.delete(c) })
      /* Home: he is by the foot of her ladder. */
      Object.assign(ship, what === 'home' ? { col: 1004, row: 585 } : { col: 1400, row: 600 })
      let asked = 0
      if (what === 'ask') {
        const who = { at: { col: 1006, row: 600 }, near: 24 }
        const folk = works.hands.bench.folk as unknown as Record<string, unknown>
        folk.owedBy = () => who
        folk.answers = folk.ask = folk.asks = () => {
          asked++
          return null
        }
      }
      const will = { x: -1 }
      keys.add('KeyA')
      rig.run(0.1, will)
      expect([what, works.hands.ringed !== null]).toEqual([what, true])
      fresh.add('KeyE')
      rig.step(will)
      /* One who is near at hand is asked at once; else he is on his way to it. */
      const { errand } = works.hands
      expect([what, errand !== null || going() || asked > 0]).toEqual([what, true])

      /* While he is on his way nothing is ringed, and E does nothing. */
      rig.step(will)
      if (errand !== null && works.hands.errand === errand) {
        expect(works.hands.ringed).toBeNull()
        fresh.add('KeyE')
        rig.step(will)
        expect(works.hands.errand).toBe(errand)
      }
      let home = false
      for (let k = 0; k < 4 / DT && !home && asked === 0; k++) {
        home = rig.step(will)
      }
      expect([what, what === 'home' ? home : asked > 0]).toEqual([what, true])
    }
  }, 100_000)

  test('is called off on foot by a walking key pressed anew', () => {
    const rig = afootOn(madeGround(() => ({})), { col: 1000, row: 600 })
    const { ship, input } = rig
    const going = (): boolean => (rig.afoot as unknown as { home: { on: boolean } }).home.on
    const keys = new Set<string>()
    const fresh = new Set<string>()
    Object.assign(input, { down: (a: string, b = a) => (keys.has(a) || keys.has(b) ? 1 : 0), took: (c: string) => fresh.delete(c) })
    Object.assign(ship, { col: 1004, row: 585 })
    keys.add('KeyA')
    rig.run(0.1, { x: -1 })
    fresh.add('KeyE')
    rig.step({ x: -1 })
    expect(going()).toBe(true)
    keys.delete('KeyA')
    rig.step()
    expect(going()).toBe(true)
    keys.add('KeyA')
    rig.step({ x: -1 })
    expect(going()).toBe(false)
  }, 100_000)

  test('sends him up to what floats over him on a hull while he walks, and a fresh press calls it off', () => {
    const at = onFoot()
    const { walker, errands } = at.scene
    /* Out of his ship's reach. */
    at.go(4, ['KeyA'])
    at.kept.small = { x: walker.middle.x - 4, y: walker.middle.y - 40 }
    at.go(0.01, ['KeyA'])
    at.go(0.02, ['KeyA', 'KeyE'])
    expect(errands.goal).toBe('small')
    at.go(0.08, ['KeyA'])
    expect(errands.goal).toBe('small')
    at.go(0.02)
    at.go(0.02, ['KeyA'])
    expect(errands.goal).toBeNull()
  })

  test('his hand closes on it as he comes by, though the key of his walk is held all the way', () => {
    const at = onFoot()
    const { walker, carry } = at.scene
    at.go(4, ['KeyA'])
    at.kept.small = { x: walker.middle.x - 4, y: walker.middle.y - 40 }
    at.go(0.01, ['KeyA'])
    at.go(0.02, ['KeyA', 'KeyE'])
    at.go(2, ['KeyA'])
    expect(carry.has('small')).toBe(true)
  })
})

describe('on the map', () => {
  test('W charges no leap, Space does', () => {
    const r = storyRig()
    expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
    expect(r.until(() => free(r))).toBe(true)
    r.press('KeyM')
    expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
    const map = r.loop.now as MapScene
    const light = map.lights.find((k) => k.open) as MapScene['lights'][number]
    Object.assign(r.input, { mx: map.at(light).x, my: map.at(light).y, seen: true })
    ticks(r, 5)
    const share = (): number => (map as unknown as { filling: { charge: { share: number } } }).filling.charge.share
    r.keys.add('KeyW')
    r.press('KeyW')
    ticks(r, 20)
    expect(share()).toBe(0)
    r.keys.delete('KeyW')
    Object.assign(r.input, { mx: map.at(light).x, my: map.at(light).y })
    ticks(r, 5)
    r.keys.add('Space')
    r.press('Space')
    ticks(r, 20)
    expect(share()).toBeGreaterThan(0)
  }, 100_000)
})
