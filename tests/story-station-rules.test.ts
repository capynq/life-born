import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Screen } from '../src/story/base/screen'
import type { Cabin } from '../src/story/play/cabin'
import { WANT } from '../src/story/flight/breath.constants'
import { Needs } from '../src/story/flight/needs'
import { noFinds } from '../src/story/hands/finds'
import { leftAt } from '../src/story/jump/there'
import { Leap } from '../src/story/jump/leap'
import { CHART_KEY } from '../src/story/keep/keep.constants'
import { OLD } from '../src/story/map/map.constants'
import { MapScene } from '../src/story/map/mapScene'
import type { Light } from '../src/story/map/stars/reach'
import { noMarks, type StarNote } from '../src/story/map/stars/chart'
import { noteOf } from '../src/story/map/stars/noted'
import { spaceSights, worldOf } from '../src/story/scan/space/spaceSights'
import { PLACE } from '../src/story/station/berth.constants'
import { GIVES } from '../src/story/station/loads/carry.constants'
import { setInto } from '../src/story/station/ofStar'
import { PLANS } from '../src/story/station/plans/plans'
import type { Post } from '../src/story/station/post'
import { Faraway } from '../src/story/station/view/faraway'
import { Sheets } from '../src/story/station/view/sheets'
import { SHOWS_S } from '../src/story/station/view/view.constants'
import { stationSlot } from '../src/story/station/where'
import type { StorySystem, World } from '../src/story/system/storySystem'
import { alongside, begun, beside, inside, outside, postOf, stayOf, storyOf } from './helpers/postRig'
import { DOCK } from './helpers/stationRig'
import { standInPage, type Rig } from './helpers/storyRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

describe('while the pilot is out', () => {
  test('neither his keys nor his mouse move the ship, and the map stays shut', () => {
    const { r, post } = outside()
    const { flight } = stayOf(r).scene
    const { ship } = flight
    const off = (): number[] => [ship.x - post.berth.x, ship.y - post.berth.y, ship.heading, flight.t]
    const lay = off()
    r.keys.add('KeyW')
    r.press('KeyM')
    r.wheel(-8)
    Object.assign(r.input, { mx: 700, my: 40, seen: true, held: true })
    for (let k = 0; k < 90; k++) {
      r.tick()
      expect(r.loop.now).toBe(stayOf(r).landings)
    }
    expect(off()).toEqual(lay)
    expect(post.berth.state).toBe('held')
    expect(post.out).toBe(true)
  }, 30000)

  test('she is not taken to other worlds, however these have changed, until he is aboard', () => {
    const { r, post } = outside()
    const stay = stayOf(r)
    stay.watch.against = () => 'others'
    inside(r.journey).refresh()
    expect(r.journey.stay).toBe(stay)
    post.out = false
    inside(r.journey).refresh()
    expect(r.journey.stay).not.toBe(stay)
  }, 30000)
})

describe('thin air beside a station', () => {
  const corner = (r: Rig, post: Post, want: number): number => {
    const { screen: s, needs } = r
    needs.breath.want = want
    post.paint(s, 0)
    let sum = 0
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const c = s.px32[y * s.w + x]
        sum += (c & 0xff) + ((c >>> 8) & 0xff) + ((c >>> 16) & 0xff)
      }
    }
    return sum
  }

  test('out of her he uses up the air as on the ground, and wants it as slowly', () => {
    const { r, post } = outside()
    const { needs } = r
    needs.air = WANT.from
    const { air, fuel } = needs
    const twin = new Needs()
    twin.restore(needs.state)
    for (let k = 0; k < 600; k++) {
      post.step(1 / 60)
      twin.step(1 / 60, 0, 0)
    }
    expect(needs.air).toBeLessThan(air)
    expect(needs.air).toBeCloseTo(twin.air, 9)
    expect(needs.breath.want).toBeCloseTo(twin.breath.want, 9)
    needs.air = 0
    post.step(WANT.comes)
    expect(needs.breath.want).toBe(1)
    expect(needs.fuel).toBe(fuel)
    needs.give({ air: 1, fuel: 0 })
    post.step(1)
    expect(needs.breath.want).toBe(0)
  }, 30_000)

  test('her frozen and broken window fades as he goes out, laid out once and not at each step', () => {
    const { scene } = stayOf(outside().r)
    const { needs } = scene.flight
    const { glass } = (scene as unknown as { cabin: Cabin }).cabin
    needs.air = 0.05
    needs.shown.window.put(0.2)
    const laid = { frost: 0, broken: 0 }
    const spied = glass as unknown as { layMist(...a: number[]): void; broken: { lay(...a: unknown[]): void } }
    const [frost, broken] = [spied.layMist.bind(glass), spied.broken.lay.bind(spied.broken)]
    spied.layMist = (...a) => (laid.frost++, frost(...a))
    spied.broken.lay = (...a) => (laid.broken++, broken(...a))
    const sums = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1].map((share) => {
      const s = new Screen()
      s.size(320, 200, false)
      s.px32.fill(0xff201008)
      scene.share = share
      scene.sill(s)
      return s.px32.reduce((sum, c) => sum + (c & 255) + ((c >>> 8) & 255), 0)
    })
    expect(laid).toEqual({ frost: 1, broken: 1 })
    expect(sums).toEqual([...sums].sort((a, b) => a - b))
    expect(sums[6]).toBeGreaterThan(sums[0] * 1.1)
    expect(sums[3] - sums[0]).toBeGreaterThan((sums[6] - sums[0]) * 0.3)
  })

  test('it closes in about him though her sill is down', () => {
    const { r, post } = outside()
    for (let k = 0; k < 120; k++) {
      r.tick()
    }
    expect(stayOf(r).scene.share).toBe(0)
    expect(corner(r, post, 1)).toBeLessThan(corner(r, post, 0) * 0.7)
  }, 30_000)
})

describe('from the ship', () => {
  const click = (r: Rig, x: number, y: number): void => {
    const { lens } = stayOf(r).scene.flight
    Object.assign(r.input, { mx: lens.px + x - DOCK.x, my: lens.py + y - DOCK.y, seen: true, clicked: true })
    r.tick()
    Object.assign(r.input, { clicked: false })
  }

  test('a click on the hull lets him out, one past it lets her go', () => {
    const [on, by] = [begun(), begun()]
    const [out, gone] = [alongside(on), alongside(by)]
    click(on, 0, -53)
    expect(out.out).toBe(true)
    click(by, 0, 150)
    expect(gone.out).toBe(false)
    expect(gone.berth.state).toBe('free')
  }, 30000)

  test('the station goes round with its world', () => {
    const r = begun()
    const { berth } = beside(r, 3)
    const from = { x: berth.world.x, y: berth.world.y }
    for (let k = 0; k < 200; k++) {
      r.tick()
    }
    const { x, y, r: wide, vx, vy } = berth.world
    expect(Math.hypot(x - from.x, y - from.y)).toBeGreaterThan(0)
    expect([berth.x, berth.y, berth.vx, berth.vy]).toEqual([x + PLACE.x * wide, y + PLACE.y * wide, vx, vy])
  }, 30000)

  test('her light finds the station from afar, and not when she lies at it', () => {
    const r = begun()
    const { flight } = stayOf(r).scene
    const found = (): boolean => {
      const { lens } = flight
      const sight = spaceSights(flight, { x: lens.px, y: lens.py, dir: 0, aim: null, reach: 400 }).find((s) => s.id === 'station')
      expect(sight === undefined || worldOf(flight.system, sight) === undefined).toBe(true)
      return sight !== undefined
    }
    beside(r, 1.4)
    r.tick()
    expect(found()).toBe(true)
    alongside(r)
    expect(found()).toBe(false)
  }, 30000)
})

describe('one station in a Story', () => {
  const other = (r: Rig): StorySystem => {
    const { system } = stayOf(r).scene.flight
    return { ...system, facts: { ...system.facts, starId: system.facts.starId + 1, sysId: system.facts.sysId + 1 } }
  }
  const burntOut = (r: Rig): void => {
    const id = stayOf(r).cradle.hostId
    r.show((f) => {
      const kind = f.kind.slice()
      kind[f.id.indexOf(id)] = Kind.WhiteDwarf
      return { ...f, kind }
    })
    r.tick()
  }

  test('no other star has a post while the first shines on: the next one has the relay', () => {
    const r = begun()
    expect(r.journey.voyage.placed(other(r), noFinds(null)).station?.kind).toBe('relay')
  }, 30000)

  test('lost with its chart, the next star has it, chart and all; without it, it is gone', () => {
    const [lost, read] = [begun(), begun()]
    const { voyage } = read.journey
    voyage.learn(stayOf(read).cradle.hostId, 1)
    for (const r of [lost, read]) {
      burntOut(r)
    }
    const next = other(lost)
    expect(lost.journey.voyage.placed(next, noFinds(null)).station).toMatchObject({ kind: 'watch', got: [] })
    expect(lost.journey.voyage.grown.station).toEqual({ star: next.facts.starId, sys: next.facts.sysId, taken: false })
    expect(voyage.placed(other(read), noFinds(null)).station?.kind).toBe('relay')
  }, 30000)

  test('a star that shines on with the worlds of another has lost it', () => {
    const r = begun()
    const { cradle, since, finds } = storyOf(r)
    const was = { cradle, since, turn: null, finds: finds ?? null }
    expect(leftAt(cradle.sysId, was).finds?.station).toBeDefined()
    expect(leftAt(cradle.sysId + 1, was).finds?.station).toBeUndefined()
    expect(postOf(r)?.berth.world.moon).toBe(-1)
  }, 30000)
})

describe('where it goes', () => {
  /* Its worlds have not been moved yet: all of them are at the star. */
  const system = (sysId: number, orbits: readonly number[]): StorySystem => {
    const planets = orbits.map((_, planet) => ({ x: 0, y: 0, r: 10, moon: -1, planet, parent: null }) as unknown as World)
    const moons = orbits.map((orbit, planet) => ({ x: 0, y: 0, r: 2, moon: 0, planet, orbit, parent: planets[planet] }) as unknown as World)
    return { worlds: [...planets, ...moons], facts: { sysId, planets: orbits.map((_, slot) => ({ slot })) } } as unknown as StorySystem
  }

  test('no moon passes through it, whether or not the worlds have been moved', () => {
    const slots = Array.from({ length: 40 }, (_, k) => stationSlot(system(k * 31 + 5, [18, 60, 22, 45])))
    expect(new Set(slots)).toEqual(new Set([1, 3]))
    expect(stationSlot(system(5, [18]))).toBe(0)
    expect(stationSlot(system(5, []))).toBeNull()
  })
})

describe('what is set into her', () => {
  test('each does its own work', () => {
    const needs = new Needs()
    needs.fuel = 0.1
    let learned = 0
    let heard = 0
    const set = (load: Parameters<typeof setInto>[0]): void => setInto(load, needs, { learn: () => { learned++ }, hear: () => { heard++ } })
    set('fuel')
    expect(needs.fuel).toBeCloseTo(0.1 + GIVES.fuel, 6)
    const hold = [...needs.hold]
    set('small')
    expect([needs.hold, learned]).toEqual([hold, 0])
    set('iron')
    expect(needs.hold).toEqual([...hold, GIVES.shape])
    expect(needs.lit.hull).toBe(1)
    set('chart')
    expect([learned, heard]).toEqual([1, 0])
    set('tip')
    expect([learned, heard]).toEqual([1, 1])
  })
})

describe('what an old chart said of a star', () => {
  test('is forgotten once she has seen it herself', () => {
    const { cradle, since, scene, finds } = stayOf(begun())
    const { facts } = scene.flight.system
    const heard: StarNote = { id: cradle.hostId, year: 5, worlds: [false], marks: { ...noMarks(), water: true, people: true } }
    const seen = { cradle, since, turn: null, facts, finds, dead: false, year: 900, on: -1, peopled: () => false }
    const note = noteOf(seen, heard)
    expect([note.year, note.marks.people, note.marks.water]).toEqual([900, false, false])
    expect(note.worlds.length).toBe(facts.planets.length)
    const own = { ...note, marks: { ...note.marks, people: true } }
    expect(noteOf({ ...seen, year: 950 }, own).marks.people).toBe(true)
  }, 30000)
})

test('the map does open for one who is aboard', () => {
  const r = begun()
  alongside(r)
  r.press('KeyM')
  expect(r.until(() => r.loop.now instanceof MapScene, 60)).toBe(true)
}, 30000)

describe('the old chart, once it is set into her', () => {
  const known = (r: Rig): number => r.journey.voyage.chart.state.length
  const learn = (r: Rig): void => r.journey.voyage.learn(stayOf(r).cradle.hostId, 1)

  test('is read a star a frame, for to look one up is dear', () => {
    const r = begun()
    const was = known(r)
    learn(r)
    for (let k = 0; k < 8; k++) {
      expect(known(r)).toBe(was)
      r.tick()
    }
    expect(r.until(() => known(r) > was + 3, OLD.among + 2)).toBe(true)
  }, 30000)

  test('is not lost when the page is hidden before it was read', () => {
    const r = begun()
    const was = known(r)
    learn(r)
    r.tick()
    ;(r.journey as unknown as { leave(): void }).leave()
    expect(known(r)).toBeGreaterThan(was + 3)
    const kept = JSON.parse(r.stored.getItem(CHART_KEY) ?? '') as { chart: unknown[] }
    expect(kept.chart.length).toBe(known(r))
  }, 30000)

  test('nor when she leaps before it was read', () => {
    const r = begun({ grown: { jump: true } })
    r.press('KeyM')
    expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
    const map = r.loop.now as MapScene
    const to = map.lights.find((l) => l.open) as Light
    for (let k = 0; k < 40; k++) {
      const { x, y } = map.at(to)
      Object.assign(r.input, { mx: x, my: y, seen: true })
      r.tick()
    }
    const was = known(r)
    r.input.held = true
    expect(r.until(() => {
      if (r.loop.now === map) {
        learn(r)
      }
      return r.loop.now instanceof Leap
    }, 400)).toBe(true)
    expect(known(r)).toBeGreaterThan(was + 3)
  }, 30000)
})

describe('from afar', () => {
  test('the station comes out of the dark, once it is painted, and does not stand there at a stroke', () => {
    const r = begun()
    const post = beside(r, 4)
    const seen: number[] = []
    Object.assign((post as unknown as { far: object }).far, { paint: (_s: unknown, _x: number, _y: number, _g: number, a: number) => void seen.push(a) })
    expect(r.until(() => seen.at(-1) === 1, 900)).toBe(true)
    expect(seen[0]).toBeLessThan(0.05)
    expect(seen.length).toBeGreaterThan(SHOWS_S * 50)
    expect(Math.max(...seen.slice(1).map((a, k) => a - seen[k]))).toBeLessThan(0.05)
  }, 30000)

  test('its lamp breathes, and is still for calm eyes', () => {
    const far = new Faraway(new Sheets(PLANS.watch))
    const lamps = (calm: boolean): Set<number> => new Set([0, 0.4, 0.9, 1.7, 2.6].map((t) => {
      const s = new Screen()
      s.size(200, 120, false)
      far.lamp(s, 100, 60, 0.1, 1, { t, calm, at: PLANS.watch.lamp })
      return s.px32.reduce((sum, px) => sum + (px & 255), 0)
    }))
    expect(lamps(true).size).toBe(1)
    expect(lamps(false).size).toBeGreaterThan(3)
  })
})

describe('a click on the station', () => {
  /* She stands so many radii from it on that side, and has for so many frames. */
  const off = (r: Rig, radii: number, way: number, frames = 90): Post => {
    const post = beside(r, radii)
    const { berth } = post
    Object.assign(stayOf(r).scene.flight.ship, { x: berth.x + Math.cos(way) * radii * berth.world.r, y: berth.y + Math.sin(way) * radii * berth.world.r })
    for (let k = 0; k < frames; k++) {
      r.tick()
    }
    return post
  }
  const press = (r: Rig, x: number, y: number, frames: number): void => {
    Object.assign(r.input, { mx: x, my: y, seen: true, held: true, clicked: true })
    for (let k = 0; k < frames; k++) {
      r.tick()
      Object.assign(r.input, { clicked: false })
    }
    r.input.held = false
  }

  test('brings her to lie at it, from whichever side', () => {
    const slow: string[] = []
    for (const [radii, way] of [[0.5, 0.2], [0.5, 3.35], [1.1, 1.8], [1.1, 4.9]]) {
      const r = begun()
      const { lens, pilot } = stayOf(r).scene.flight
      const { berth } = off(r, radii, way, 1)
      expect(berth.near).toBeLessThan(0.05)
      const at = berth.middle(lens.z)
      press(r, lens.x(at.x), lens.y(at.y), 1)
      expect(pilot.goal?.close).toBe(true)
      if (!r.until(() => berth.state === 'held', 60 * 9)) {
        slow.push(`${radii} radii off, way ${way}`)
      }
    }
    expect(slow).toEqual([])
  }, 60000)

  test('still means it when the button is held for half a second and it has moved on', () => {
    const r = begun()
    const { lens, pilot } = stayOf(r).scene.flight
    const { berth } = off(r, 1.4, 2.3)
    const at = berth.middle(lens.z)
    press(r, lens.x(at.x), lens.y(at.y), 30)
    expect(pilot.goal?.close).toBe(true)
  }, 60000)

  test('is one on whichever is drawn nearer the pointer, it or the world it hangs over', () => {
    const r = begun()
    const { lens, pilot } = stayOf(r).scene.flight
    const { berth } = off(r, 14, 2.3)
    const { world } = berth
    const at = berth.middle(lens.z)
    press(r, lens.x(at.x) - 12, lens.y(at.y) - 12, 1)
    expect(pilot.goal?.close).toBe(true)
    let both = 0
    for (let way = 0; way < 6.28; way += 0.157) {
      const x = world.x + Math.cos(way) * world.r * 0.96
      const y = world.y + Math.sin(way) * world.r * 0.96
      if (berth.gap(x, y, lens.z) < Infinity) {
        both++
        press(r, lens.x(x), lens.y(y), 1)
        expect([pilot.goal?.world, pilot.goal?.close]).toEqual([world, undefined])
      }
    }
    expect(both).toBeGreaterThan(1)
  }, 60000)
})
