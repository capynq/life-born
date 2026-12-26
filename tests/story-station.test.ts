import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { HELD_S } from '../src/story/base/press.constants'
import { Coming } from '../src/story/jump/coming'
import { fold } from '../src/story/jump/fold/fold'
import { thereAt, type There } from '../src/story/jump/there'
import { Leap } from '../src/story/jump/leap'
import { MapScene } from '../src/story/map/mapScene'
import type { StoryState } from '../src/story/keep/storyState'
import { OLD } from '../src/story/map/map.constants'
import { Chart, noMarks } from '../src/story/map/stars/chart'
import { chartAge, oldLight, type Charted } from '../src/story/map/stars/oldLight'
import { newPose } from '../src/story/paint/shipPaint'
import { newStation } from '../src/story/station/kept'
import { GIVES } from '../src/story/station/loads/carry.constants'
import type { Post } from '../src/story/station/post'
import { signAt } from '../src/story/view/whole'
import { starFactsAt } from '../src/story/system/starFacts'
import type { FrameData } from '../src/worker/protocol'
import { alongside, begun, beside, free, inside, outside, postOf, stayOf, storyOf } from './helpers/postRig'
import { atBelt, by, hung } from './helpers/beltRig'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

/* The left button goes down at a place of the picture and stays there for so long with a still hand. */
function hold(r: Rig, at: { x: number; y: number }, seconds: number): void {
  Object.assign(r.input, { mx: at.x, my: at.y, seen: true, byMouse: true, held: true, clicked: true })
  for (let t = 0; t < seconds; t += 1 / 60) {
    r.tick()
  }
}

/* She hangs over the planet of the station, between its middle and the clamp. */
function overPlanet(): { r: Rig; post: Post } {
  const r = begun()
  const post = postOf(r) as Post
  const { berth: { world, x, y } } = post
  const far = Math.hypot(x - world.x, y - world.y) / world.r
  const { flight } = stayOf(r).scene
  Object.assign(flight.ship, { x: world.x + ((x - world.x) / far) * 1.2, y: world.y + ((y - world.y) / far) * 1.2, vx: world.vx, vy: world.vy })
  flight.look(720, 450)
  return { r, post }
}

describe('a button held on a place beside a world', () => {
  test('sends her to the station as a short press does, and leaves the planet behind it alone', () => {
    for (const seconds of [HELD_S * 0.5, HELD_S + 0.13, 1]) {
      const { r, post: { berth } } = overPlanet()
      const { scene: { flight, scout }, finds } = stayOf(r)
      const { lens, ship, pilot, system } = flight
      const mid = berth.middle(lens.z)
      expect(Math.hypot(ship.x - berth.world.x, ship.y - berth.world.y)).toBeLessThan(berth.world.r * 1.5)
      hold(r, { x: lens.x(mid.x), y: lens.y(mid.y) }, seconds)
      expect([seconds, pilot.goal?.by === berth, pilot.looks, scout?.ray.sight ?? null]).toEqual([seconds, true, null, null])
      r.input.held = false
      expect(r.until(() => berth.state === 'held', 900)).toBe(true)
      expect(finds.scanned(system.facts.planets[berth.world.planet].slot, -1)).toBe(false)
    }
  }, 30000)

  test('does so by its sign in the view of the whole system, and at a rock of a belt', () => {
    const { r, post: { berth } } = overPlanet()
    berth.known = true
    const { flight } = stayOf(r).scene
    r.wheel(10)
    expect(r.until(() => flight.whole.x > 0.95, 200)).toBe(true)
    hold(r, signAt(berth, flight.lens), 0.6)
    expect([flight.pilot.goal?.by === berth, flight.pilot.looks]).toEqual([true, null])

    const { r: q, belt: { mooring: { family } } } = atBelt()
    const g = family.find((k) => k.lodes.length > 0) as (typeof family)[number]
    by(q, g, 14)
    q.tick()
    const { lens, pilot } = stayOf(q).scene.flight
    hold(q, { x: lens.x(g.x), y: lens.y(g.y) }, 0.6)
    expect([pilot.goal?.by !== undefined, pilot.goal?.world, pilot.looks]).toEqual([true, null, null])
  }, 30000)
})

describe('what a gauge shows of the look that finds what helps', () => {
  test('has a key only where that key looks: none where she is moored, and with the whole system in view only the button', () => {
    const r = begun()
    const { scene } = stayOf(r)
    const key = (byMouse: boolean) => {
      Object.assign(r.input, { byMouse })
      return scene.voice?.guide.key() ?? null
    }
    expect([key(true), key(false)]).toEqual(['left', 'q'])
    r.wheel(10)
    expect(r.until(() => scene.flight.whole.x > 0.9, 200)).toBe(true)
    expect([key(true), key(false)]).toEqual(['left', null])
    const at = begun()
    alongside(at)
    const { voice } = stayOf(at).scene
    const rock = stayOf(hung().r).scene.voice
    expect([voice?.guide.key(), rock?.guide.key()]).toEqual([null, null])
  }, 30000)
})

describe('the ship at a dark station', () => {
  test('she is drawn to it when she comes slowly, steps apart when told, and is not caught again at once', () => {
    const r = begun()
    const post = beside(r, 0.06)
    expect(r.until(() => post.berth.state === 'held', 300)).toBe(true)
    r.press('KeyW')
    r.keys.add('KeyW')
    r.tick()
    expect([post.berth.state, (post as unknown as { leaving: { pulse: number } }).leaving.pulse]).toEqual(['held', 1])
    r.keys.clear()
    r.press('ShiftLeft')
    r.keys.add('ShiftLeft')
    expect(r.until(() => post.berth.state === 'free', 200)).toBe(true)
    r.keys.clear()
    for (let k = 0; k < 30; k++) {
      r.tick()
    }
    expect(post.berth.state).toBe('free')
  })

  test('it leaves alone who only flies by', () => {
    const r = begun()
    const post = beside(r, 0.5)
    const { ship } = stayOf(r).scene.flight
    ship.vx += post.berth.world.r * 5
    for (let k = 0; k < 40; k++) {
      r.tick()
      expect(post.berth.state).toBe('free')
    }
    expect(post.berth.near).toBeLessThan(0.1)
  })

  test('the map opens from there as from anywhere: her system closes to a point, and all is as before when it shuts', () => {
    const r = begun()
    const post = alongside(r)
    const { flight } = stayOf(r).scene
    const { z } = flight.lens
    const zooms: number[] = []
    r.press('KeyM')
    expect(r.until(() => { zooms.push(flight.lens.z); return r.loop.now instanceof MapScene && r.loop.now.open }, 400)).toBe(true)
    for (let k = 0; k < 200; k++) {
      r.tick()
      zooms.push(flight.lens.z)
    }
    expect(flight.lens.z * post.berth.world.r).toBeLessThan(1)
    expect(zooms.slice(1).every((v, k) => v <= zooms[k] * 1.001)).toBe(true)
    r.press('KeyM')
    expect(r.until(() => free(r), 600)).toBe(true)
    r.tick()
    expect(flight.lens.z).toBeCloseTo(z, 6)
  })

  test('with the whole system in view the way out only brings the view home, and the next one is the way out', () => {
    const r = begun()
    const post = alongside(r)
    const { flight } = stayOf(r).scene
    for (const code of ['KeyE']) {
      r.wheel(10)
      expect(r.until(() => post.berth.zoom.whole(false), 200)).toBe(true)
      r.wheel(10)
      expect(r.until(() => flight.whole.x > 0.9, 120)).toBe(true)
      r.press(code)
      expect(r.until(() => post.out || flight.lens.all === 0, 200)).toBe(true)
      expect([code, post.out, post.berth.state]).toEqual([code, false, 'held'])
    }
    /* One notch of the wheel, and a click on her before the view is open: it is spent on the way home. */
    r.wheel(1)
    expect(r.until(() => flight.lens.all > 0.02, 20)).toBe(true)
    Object.assign(r.input, { mx: flight.lens.px, my: flight.lens.py, seen: true, clicked: true })
    r.tick()
    expect(r.until(() => post.out || flight.lens.all === 0, 200)).toBe(true)
    r.tick()
    expect([post.out, post.berth.state]).toEqual([false, 'held'])
    r.press('KeyE')
    r.tick()
    expect(post.out).toBe(true)
  }, 30000)

  test('one she has not found is not in the view of the whole system, however small that is', () => {
    const r = storyRig()
    r.journey.first = { facts: (is) => ({ ...is, planets: is.planets.slice(0, 1), spec: { ...is.spec, planets: is.spec.planets.slice(0, 1), belts: [] } }), put: () => undefined }
    expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
    expect(r.until(() => free(r))).toBe(true)
    const story = storyOf(r)
    const finds = r.journey.voyage.placed(stayOf(r).scene.flight.system, story.finds as NonNullable<StoryState['finds']>)
    expect(inside(r.journey).resume({ ...story, finds, grown: { ...r.journey.voyage.grown } }, 0)).toBe(true)
    expect(r.until(() => free(r))).toBe(true)
    const post = postOf(r) as Post
    const { far } = (post as unknown as { standing: { is: { far: { ready: boolean; paint: (s: unknown, X: number, Y: number, g: number, a: number) => void } } } }).standing.is
    const { flight } = stayOf(r).scene
    expect(r.until(() => far.ready, 600)).toBe(true)
    const seen: number[] = []
    const real = far.paint.bind(far)
    far.paint = (s, X, Y, g, a) => {
      if (flight.whole.x > 0.9) {
        seen.push(a)
      }
      real(s, X, Y, g, a)
    }
    /* The star map draws her whole system together: what is on that picture is not found by it. */
    r.press('KeyM')
    expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 400)).toBe(true)
    r.press('KeyM')
    expect(r.until(() => free(r), 600)).toBe(true)
    r.tick()
    r.wheel(10)
    for (let k = 0; k < 120; k++) {
      r.tick()
    }
    expect(flight.whole.x).toBeGreaterThan(0.9)
    expect([post.berth.known, seen.filter((a) => a > 0)]).toEqual([false, []])
    post.berth.known = true
    r.tick()
    expect(seen.at(-1)).toBe(1)
  }, 30000)

  test('the pilot steps out, and what he brings home fills her and is kept', () => {
    const { r, post } = outside()
    r.needs.fuel = 0.2
    const known = r.journey.stay === null ? 0 : (storyOf(r).chart ?? []).length
    const hold = r.needs.hold.length
    const before = r.saves()
    for (const load of ['chart', 'iron', 'fuel'] as const) {
      post.station.carry.take(load, post.station.walker.body.x, -30, 0)
    }
    r.press('KeyE')
    expect(r.until(() => post.station.carry.behind.length === 0 && post.station.carry.going === null && r.needs.hold.length > hold, 300)).toBe(true)
    for (let k = 0; k < OLD.among + 2; k++) {
      r.tick()
    }
    const story = storyOf(r)
    expect(story.finds?.station?.got.sort()).toEqual(['chart', 'fuel', 'iron'])
    expect(r.needs.hold.at(-1)).toBe(GIVES.shape)
    expect(r.needs.lit.hull).toBeGreaterThan(0)
    expect(r.needs.fuel).toBeCloseTo(0.2 + GIVES.fuel, 1)
    expect(story.grown?.station).toEqual({ star: stayOf(r).cradle.hostId, sys: stayOf(r).cradle.sysId, taken: true })
    expect((story.chart ?? []).length).toBeGreaterThan(known + 3)
    expect(r.saves()).toBeGreaterThan(before)
    r.press('KeyE')
    r.tick()
    expect(post.out).toBe(false)
    const again = storyRig()
    expect(inside(again.journey).resume(story, 0)).toBe(true)
    expect(postOf(again)?.station.lying.all).toEqual([])
    expect(again.journey.voyage.grown.station).toEqual(story.grown?.station)
  })
})

describe('what becomes of the star while he is out', () => {
  test('it burns out: he is let finish, and finds it out as he comes aboard', () => {
    const { r, post } = outside()
    const { stay } = r.journey
    const id = stay?.cradle.hostId as number
    r.show((f) => {
      const kind = f.kind.slice()
      kind[f.id.indexOf(id)] = Kind.WhiteDwarf
      return { ...f, kind }
    })
    inside(r.journey).refresh()
    r.tick()
    expect(r.journey.stay).toBe(stay)
    expect(post.out).toBe(true)
    r.press('KeyE')
    r.tick()
    expect(post.out).toBe(false)
    expect(r.journey.stay).toBeNull()
  }, 30000)

  test('nothing: she still lies there with the same worlds', () => {
    const { r, post } = outside()
    const { stay } = r.journey
    r.press('KeyE')
    r.tick()
    expect(post.out).toBe(false)
    expect(r.journey.stay).toBe(stay)
    expect(post.berth.state).toBe('held')
  }, 30000)
})

describe('a star that has lost all its worlds', () => {
  const bare = (r: Rig): There => {
    const frame = r.link.frame as FrameData
    const index = frame.id.subarray(0, frame.count).findIndex((_, i) => frame.kind[i] === Kind.Star && starFactsAt(frame, r.link.seed, i).planets.length === 0)
    const there = thereAt(frame, r.link.seed, frame.id[index], undefined) as There
    return { ...there, finds: { ...there.finds, station: newStation(0) } }
  }

  test('has no station either, for one who wakes there and for one who comes back', () => {
    const [woken, back] = [storyRig(), storyRig()]
    const there = bare(woken)
    const state = keptAt(woken, { cradle: there.cradle, since: there.since, finds: there.finds, grown: { jump: true, station: { star: there.cradle.hostId, sys: there.cradle.sysId, taken: false } } })
    expect(inside(woken.journey).resume(state, 0)).toBe(true)
    inside(back.journey).reach(bare(back), { u: 0.5, v: 0.5, box: 1 }, newPose(), new Coming(fold, { x: 0, y: 0, way: 0, len: 12, t: 0, clock: 0, ink: [255, 255, 255], seed: 0 }))
    for (const r of [woken, back]) {
      expect(postOf(r)).toBeNull()
      expect(r.until(() => free(r), 1500)).toBe(true)
    }
  }, 30000)
})

describe('where one stands', () => {
  test('the first star she leaps to has the post, she comes to rest beside its world, the next one has the relay, and the one after that none', () => {
    const r = storyRig()
    expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
    expect(r.until(() => free(r))).toBe(true)
    expect(postOf(r)).toBeNull()
    for (const want of ['watch', 'relay', undefined]) {
      const from = r.journey.stay?.cradle.hostId
      r.press('KeyM')
      expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
      const map = r.loop.now as MapScene
      const light = map.lights.find((l) => l.open && !r.journey.voyage.chart.been(l.id))
      expect(light).toBeDefined()
      r.input.seen = true
      for (let k = 0; k < 40; k++) {
        const { x, y } = map.at(light as NonNullable<typeof light>)
        Object.assign(r.input, { mx: x, my: y })
        r.tick()
      }
      r.input.held = true
      expect(r.until(() => r.loop.now instanceof Leap, 400)).toBe(true)
      r.input.held = false
      r.needs.give({ air: 1, fuel: 1 })
      expect(r.until(() => free(r) && r.journey.stay?.cradle.hostId !== from, 3000)).toBe(true)
      expect(postOf(r)?.station.plan.kind).toBe(want as 'watch')
      if (want !== undefined) {
        const { flight } = stayOf(r).scene
        const { world } = (postOf(r) as Post).berth
        expect(Math.hypot(flight.ship.x - world.x, flight.ship.y - world.y)).toBeLessThan(world.r * 6)
      }
    }
  }, 30000)
})

describe('the old chart', () => {
  const near: Charted[] = Array.from({ length: 30 }, (_, k) => ({ id: 100 + k, age: k % 5 === 0 ? 1e6 : 9e9, worlds: [false, true], water: k % 7 === 3 }))
  const YEAR = 1.2e10

  test('knows no star that burns only since it was drawn, and is as old as the station', () => {
    const notes = oldLight(near, YEAR, 5)
    expect(notes.length).toBe(OLD.stars)
    expect(notes.some((n) => (n.id - 100) % 5 === 0)).toBe(false)
    expect(notes.every((n) => n.year === YEAR - chartAge(YEAR, 5))).toBe(true)
    expect(notes.filter((n) => n.marks.people).length).toBe(1)
  })

  test('has worlds that are lost by now, on some stars and always the same', () => {
    const lost = (seed: number): number[] => oldLight(near, YEAR, seed).filter((n) => n.worlds.length > 2).map((n) => n.id)
    expect(lost(5)).toEqual(lost(5))
    const many = Array.from({ length: 20 }, (_, k) => lost(k).length)
    expect(Math.max(...many)).toBeGreaterThan(0)
    expect(Math.max(...many)).toBeLessThan(OLD.stars)
  })

  test('does not write over what she saw herself, and what she sees later writes over it', () => {
    const own = { id: 101, year: YEAR, worlds: [true], marks: noMarks() }
    const chart = new Chart()
    chart.keep(own)
    expect(chart.learn(oldLight(near, YEAR, 5))).toBe(true)
    expect(chart.of(101)?.year).toBe(YEAR)
    expect(chart.learn(oldLight(near, YEAR, 5))).toBe(false)
    chart.keep({ ...own, id: 102 })
    expect(chart.of(102)?.year).toBe(YEAR)
  })
})
