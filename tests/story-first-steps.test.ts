import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { FIRST_LOOK } from '../src/story/hints/hints.constants'
import { GroundCues } from '../src/story/hints/groundCues'
import { FirstLook } from '../src/story/hints/near/firstLook'
import { Irons } from '../src/story/hints/near/irons'
import { Beacon } from '../src/story/hints/road/beacon'
import { BEACON, QUIET, STANDS } from '../src/story/hints/road/road.constants'
import { Road } from '../src/story/hints/road/road'
import { canLand } from '../src/story/land/ground/groundWorld'
import type { Phase } from '../src/story/land/landScene'
import { PLACE_KEY } from '../src/story/keep/keep.constants'
import { Lore } from '../src/story/lore/lore'
import type { World } from '../src/story/system/storySystem'
import { landing, withWorker } from './helpers/storyGround'
import { openPage, storyAt, wakeStory } from './helpers/storyPage'
import { firstStar, openAge600 } from './helpers/storyStar'

const DT = 1 / 30
const { frame, seed } = openAge600()
const found = firstStar(frame, seed)
let page: ReturnType<typeof openPage>
beforeAll(() => {
  page = openPage()
})
afterAll(() => page.leave())
beforeEach(() => page.storage.removeItem(PLACE_KEY))

/* The glows of a picture: what is ringed has one about it. */
function ringed(paint: (s: Screen) => void): { x: number; y: number }[] {
  const s = new Screen()
  s.size(720, 450, false)
  const glow = spyOn(s, 'glow')
  paint(s)
  return glow.mock.calls.map(([x, y]) => ({ x, y }))
}

describe('the ring round the world to go to first', () => {
  const beacon = (lore: Lore, calm = false) => {
    const s = wakeStory(frame, seed, storyAt(found))
    s.step(5)
    const flight = s.journey.stay?.scene.flight
    if (flight === undefined) {
      throw new Error('no star')
    }
    const { system, ship } = flight
    const grounds = system.worlds.filter((w) => canLand(rigPrepsOf(system)[w.id].prep))
    const off = (w: World): number => Math.hypot(w.x - ship.x, w.y - ship.y) - w.r
    const by = (w: World, radii: number): void => void Object.assign(ship, { x: w.x + w.r * radii, y: w.y })
    return { s, flight, grounds, off, by, b: new Beacon(flight, lore, calm) }
  }
  const go = (b: Beacon, secs = 3, his = true): void => {
    for (let t = 0; t < secs; t += DT) {
      b.step(DT, his)
    }
  }

  test('is there while he flies her, until he stood on a ground', () => {
    const lore = new Lore()
    const { b } = beacon(lore)
    go(b, 3, false)
    expect(b.to).toBeNull()
    expect(ringed((s) => b.paint(s, 1))).toHaveLength(0)
    go(b)
    expect(b.to).not.toBeNull()
    expect(ringed((s) => b.paint(s, 1))).toHaveLength(1)
    lore.did('land')
    go(b)
    expect(b.to).toBeNull()
    expect(ringed((s) => b.paint(s, 1))).toHaveLength(0)
  })

  test('is round the nearest one that has a ground, and stays with it while she passes others', () => {
    const { b, grounds, off, by } = beacon(new Lore())
    go(b)
    const first = b.to as World
    expect(first).toBe([...grounds].filter((w) => w.moon < 0).sort((p, q) => off(p) - off(q))[0])
    const other = grounds.find((w) => w !== first && w.moon < 0) as World
    by(other, 6)
    go(b, BEACON.long * 0.8)
    expect(b.to).toBe(first)
    by(first, 14)
    go(b, 1)
    by(other, 6)
    go(b, BEACON.long * 0.8)
    expect(b.to).toBe(first)
  })

  test('goes over to another only once he has flown there and is there for a while', () => {
    const { b, grounds, by } = beacon(new Lore())
    go(b)
    const other = grounds.find((w) => w !== b.to && w.moon < 0) as World
    by(other, 2)
    go(b, BEACON.long + 1)
    expect(b.to).toBe(other)
  })

  test('is not over the world she hangs over, whose key stands there', () => {
    const { b, grounds, by } = beacon(new Lore())
    by(grounds[0], 0.5)
    go(b)
    expect(b.to).toBe(grounds[0])
    expect(ringed((s) => b.paint(s, 1))).toHaveLength(0)
  })

  test('is in the picture wherever that world is', () => {
    const { s, b, grounds, flight } = beacon(new Lore())
    for (const far of [3, 12, 60, 400]) {
      Object.assign(flight.ship, { x: grounds[0].x + grounds[0].r * far, y: grounds[0].y + grounds[0].r * far * 0.3, vx: grounds[0].vx, vy: grounds[0].vy })
      s.step(1)
      go(b)
      const [at] = ringed((p) => b.paint(p, 1))
      expect(at.x).toBeGreaterThan(-60)
      expect(at.x).toBeLessThan(780)
      expect(at.y).toBeGreaterThan(-60)
      expect(at.y).toBeLessThan(510)
    }
  })
})

test('once her engine burns the next tip comes at once, and any other waits its time', () => {
  const lore = new Lore()
  const road = new Road(lore)
  const cue = (act: 'light' | 'go') => ({ act, x: 9, y: 9 })
  const until = (place: 'cold' | 'fly', act: 'light' | 'go'): number => {
    for (let t = 0; t < 30; t += DT) {
      road.step(DT, { place, busy: false, cues: [cue(act)] })
      if (road.tip?.act === act) {
        return t
      }
    }
    return Infinity
  }
  expect(until('cold', 'light')).toBeLessThan(QUIET.place + 0.2)
  lore.did('light')
  road.did('light')
  expect(until('fly', 'go')).toBeLessThan(QUIET.calm + 0.2)
  expect(STANDS.stays).toBeGreaterThan(QUIET.done)
})

test('a ground is counted as he stands on it, once each time she came down', () => {
  withWorker((worker) => {
    const { scene, go, input } = landing(worker)
    const done: string[] = []
    const cues = new GroundCues(scene, input, (act) => done.push(act))
    const lands = (): number => done.filter((act) => act === 'land').length
    const until = (phase: Phase): void => go(60, () => {
      cues.step(DT)
      return scene.phase === phase
    })
    until('set')
    expect(lands()).toBe(0)
    until('foot')
    cues.step(DT)
    expect(lands()).toBe(1)
    for (const phase of ['in', 'aboard', 'set', 'foot'] as const) {
      scene.phase = phase
      cues.step(DT)
    }
    expect(lands()).toBe(1)
    for (const phase of ['aboard', 'low', 'set', 'low', 'set'] as const) {
      scene.phase = phase
      cues.step(DT)
    }
    expect(lands()).toBe(1)
    scene.phase = 'foot'
    cues.step(DT)
    expect(lands()).toBe(2)
  })
})

describe('his first steps on a ground', () => {
  const steps = (calm = false) => withWorker((worker) => {
    const { scene, go } = landing(worker)
    go(60, () => scene.phase === 'foot' && scene.afoot.pilot.climb === 0)
    const parts = scene.works.hands.spots.wanting.length * FIRST_LOOK.each
    const lore = scene.ports.finds.lore
    const irons = new Irons(scene)
    const look = new FirstLook(scene, { times: (act) => (act === 'take' ? taken : lore.times(act)) }, irons, calm)
    let taken = 0
    const pass = (secs: number): void => {
      for (let t = 0; t < secs; t += DT) {
        look.step(DT)
      }
    }
    const { pilot } = scene.afoot
    scene.works.bench.yard.things.splice(0, 99, { kind: 'iron', col: pilot.col + 60, row: pilot.row + 12, air: null } as never)
    return { scene, look, irons, pass, pilot, parts, take: () => void taken++ }
  })

  test('show what is broken of her, one part after the other, then the iron', () => {
    const { scene, look, pass } = steps()
    const { near, here, works: { hands: { spots } } } = scene
    expect(spots.wanting.length).toBeGreaterThan(0)
    for (const k of spots.wanting) {
      pass(FIRST_LOOK.each / 2)
      expect(scene.look).toBeNull()
      expect(ringed((s) => look.paint(s))).toEqual([{ x: near.across(here.x(spots.at(k).x)), y: near.down(here.flat(spots.at(k).y)) }])
      pass(FIRST_LOOK.each / 2)
    }
    pass(FIRST_LOOK.iron / 2)
    expect(scene.look).not.toBeNull()
    expect(look.on).toBe(true)
    const [iron, ...more] = ringed((s) => look.paint(s))
    expect(more).toHaveLength(0)
    expect(iron.x).toBeCloseTo(near.across(here.x(scene.works.bench.yard.things[0].col)))
    pass(FIRST_LOOK.iron / 2 + 0.1)
    expect(look.on).toBe(false)
    expect(scene.look).toBeNull()
    expect(ringed((s) => look.paint(s))).toHaveLength(1)
  })

  test('wait while his last air runs out, for then the water goes first', () => {
    const { scene, look, pass } = steps()
    scene.ports.needs.air = 0.05
    pass(1)
    expect(look.on).toBe(false)
    expect(ringed((s) => look.paint(s))).toHaveLength(0)
    scene.ports.needs.air = 0.9
    pass(1)
    expect(look.on).toBe(true)
  })

  test('ring no iron that no way leads to, but the next', () => {
    const { scene, look, irons, pass, pilot, parts } = steps()
    const { near, here, works: { bench: { yard: { things } } } } = scene
    things.push({ kind: 'iron', col: pilot.col - 90, row: pilot.row + 12, air: null } as never)
    irons.passes(things[0])
    pass(parts + FIRST_LOOK.iron + 0.1)
    const [iron, ...more] = ringed((s) => look.paint(s))
    expect(more).toHaveLength(0)
    expect(iron.x).toBeCloseTo(near.across(here.x(things[1].col)))
  })

  test('end as he goes, and the ring on the iron as he takes some', () => {
    const { scene, look, pass, pilot, take, parts } = steps()
    pass(parts + 0.4)
    pilot.col += FIRST_LOOK.steps + 1
    pass(DT)
    expect(look.on).toBe(false)
    expect(scene.look).toBeNull()
    expect(ringed((s) => look.paint(s))).toHaveLength(1)
    take()
    pass(DT)
    expect(ringed((s) => look.paint(s))).toHaveLength(0)
  })

  test('are looked at once on each ground, and the ring on the iron comes back', () => {
    const { scene, look, pass, parts } = steps()
    const { yard } = scene.works.bench
    const again = (): void => {
      scene.phase = 'in'
      pass(DT)
      expect(ringed((s) => look.paint(s))).toHaveLength(0)
      scene.phase = 'foot'
      pass(parts / 2)
    }
    expect(yard.key).not.toBeNull()
    pass(parts / 2)
    expect(look.on).toBe(true)
    again()
    expect(look.on).toBe(false)
    expect(scene.look).toBeNull()
    expect(ringed((s) => look.paint(s))).toHaveLength(1)
    pass(parts)
    expect(scene.look).toBeNull()
    yard.key = { sysId: 5, slot: 2, moon: -1, spot: 77 }
    again()
    expect(look.on).toBe(true)
  })

  test('turn no view with reduced motion, and the rings are there all the same', () => {
    const { scene, look, pass, parts } = steps(true)
    pass(parts + 0.4)
    expect(scene.look).toBeNull()
    expect(ringed((s) => look.paint(s))).toHaveLength(1)
  })
})
