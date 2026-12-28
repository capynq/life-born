import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import type { Needs } from '../src/story/flight/needs'
import { Journey } from '../src/story/journey'
import { FUEL } from '../src/story/jump/jump.constants'
import { CHART_KEY, PLACE_KEY, PLACE_S } from '../src/story/keep/keep.constants'
import { Leap } from '../src/story/jump/leap'
import type { StoryState } from '../src/story/keep/storyState'
import { MapScene } from '../src/story/map/mapScene'
import { yearsOf, type Light } from '../src/story/map/stars/reach'
import { Arrival } from '../src/story/start/arrival'
import { starFactsAt } from '../src/story/system/starFacts'
import type { FrameData } from '../src/worker/protocol'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

interface Inside {
  resume(story: StoryState, lastsS: number): boolean
  kept(): { story: StoryState } | null
}

/* What a save asks of the journey, and what one begins again with. */
const inside = (journey: Journey): Inside => journey as unknown as Inside

const free = (r: Rig): boolean => r.journey.stay !== null && r.loop.now === r.journey.stay.landings
const mapOf = (r: Rig): MapScene | null => (r.loop.now instanceof MapScene ? r.loop.now : null)
const hostOf = (r: Rig): number => r.journey.stay?.cradle.hostId ?? -1
const indexOf = (frame: FrameData, id: number): number => frame.id.subarray(0, frame.count).indexOf(id)

function begun(more: Partial<StoryState> = {}, calm = false): Rig {
  const r = storyRig(calm)
  expect(inside(r.journey).resume(keptAt(r, more), 0)).toBe(true)
  expect(r.until(() => free(r))).toBe(true)
  return r
}

test('a story one comes back to has him aboard, and whole', () => {
  const r = storyRig(false)
  const { hurts } = (r.journey as unknown as { ports: { needs: Needs } }).ports.needs
  Object.assign(hurts.marks, { glass: 0.9, sleeve: 0.9, leg: 0.9 })
  hurts.down = true
  const story = keptAt(r)
  expect(inside(r.journey).resume({ ...story, needs: JSON.parse(JSON.stringify({ ...story.needs, hurts: { glass: 0, sleeve: 0.9, leg: 0 } })) }, 0)).toBe(true)
  expect([hurts.any, hurts.down]).toEqual([false, false])
})

function openMap(r: Rig): MapScene {
  r.press('KeyM')
  expect(r.until(() => mapOf(r)?.open === true, 300)).toBe(true)
  return mapOf(r) as MapScene
}

function pointAt(r: Rig, light: Light): void {
  const map = mapOf(r) as MapScene
  r.input.seen = true
  for (let k = 0; k < 40; k++) {
    const { x, y } = map.at(light)
    r.input.mx = x
    r.input.my = y
    r.tick()
  }
}

function leapTo(r: Rig, light: Light): boolean {
  pointAt(r, light)
  r.input.held = true
  const gone = r.until(() => r.loop.now instanceof Leap, 400)
  r.input.held = false
  return gone
}

const firstOpen = (map: MapScene): Light => {
  const light = map.lights.find((l) => l.open)
  expect(light).toBeDefined()
  return light as Light
}

/* How bright the picture is, of 255. */
function lightOf({ screen }: Rig): number {
  let sum = 0
  for (const px of screen.px32) {
    sum += (px & 255) + ((px >> 8) & 255) + ((px >> 16) & 255)
  }
  return sum / screen.px32.length / 3
}

/* A star of the map and its light above and below, as painted. */
function rayOf(r: Rig, light: Light): number[] {
  const { px32, w } = r.screen
  const { x, y } = (mapOf(r) as MapScene).at(light)
  return [...Array(17).keys()].map((k) => px32[(Math.round(y) + k - 8) * w + Math.round(x)])
}

const without = (frame: FrameData, ids: readonly number[]): FrameData => {
  const kind = frame.kind.slice()
  for (const id of ids) {
    kind[indexOf(frame, id)] = Kind.WhiteDwarf
  }
  return { ...frame, kind }
}

describe('a leap', () => {
  test('there and back: it costs fuel and the years, is over in time, and each star keeps what is its own', () => {
    const r = begun()
    r.needs.fuel = 0.9
    const home = r.found.cradle.hostId
    r.journey.stay?.finds.tell('hull')
    const map = openMap(r)
    const to = firstOpen(map)
    const from = r.link.frame?.worldYear ?? 0
    expect(leapTo(r, to)).toBe(true)
    expect(r.until(() => r.loop.now instanceof Arrival, 3000)).toBe(true)
    expect(hostOf(r)).toBe(to.id)
    expect(r.needs.fuel).toBeLessThan(0.9 - FUEL.least + 0.001)
    expect(r.needs.fuel).toBeGreaterThanOrEqual(FUEL.keeps)
    const years = (r.link.frame?.worldYear ?? 0) - from
    expect(years).toBeGreaterThanOrEqual(yearsOf(to.units))
    expect(years).toBeLessThan(yearsOf(to.units) + 60)
    expect(r.until(() => free(r))).toBe(true)
    expect(r.journey.stay?.finds.state.told).toEqual([])
    const back = openMap(r).lights.find((l) => l.id === home) as Light
    expect(back.open).toBe(true)
    expect(leapTo(r, back)).toBe(true)
    expect(r.until(() => free(r), 3000)).toBe(true)
    expect(hostOf(r)).toBe(home)
    expect(r.journey.stay?.finds.state.told).toEqual(['hull'])
    expect(r.journey.voyage.chart.been(to.id)).toBe(true)
  }, 60_000)

  test('takes her dashboard and her window along: they are not made anew at a star', () => {
    const r = begun()
    const cabin = (): unknown => (r.journey.stay?.scene as unknown as { cabin: unknown }).cabin
    const was = cabin()
    expect(was).toBeDefined()
    expect(leapTo(r, firstOpen(openMap(r)))).toBe(true)
    expect(r.until(() => free(r), 3000)).toBe(true)
    expect(cabin()).toBe(was)
  }, 60_000)

  test('puts the button of the map away: it goes dark, sinks, answers nothing, and rises again at the new star', () => {
    const r = begun()
    const map = openMap(r)
    const { chart } = (r.journey.stay as NonNullable<Journey['stay']>).scene.dash
    const { up, lit } = chart as unknown as { up: { x: number }; lit: { x: number } }
    expect(r.until(() => chart.open && up.x > 0.9 && lit.x > 0.9, 200)).toBe(true)
    expect(leapTo(r, firstOpen(map))).toBe(true)
    Object.assign(r.input, { px: chart.at.x, py: chart.at.y })
    for (let k = 0; k < 90; k++) {
      r.tick()
    }
    expect(r.loop.now).toBeInstanceOf(Leap)
    expect([chart.open, chart.over, up.x < 0.02, lit.x < 0.02]).toEqual([false, false, true, true])
    expect(r.until(() => free(r), 3000)).toBe(true)
    const now = (r.journey.stay as NonNullable<Journey['stay']>).scene.dash.chart as unknown as { up: { x: number } }
    expect(r.until(() => now.up.x > 0.9, 300)).toBe(true)
  }, 60_000)

  test('does not end before the years are over, however long they take', () => {
    const r = begun()
    const to = firstOpen(openMap(r))
    expect(leapTo(r, to)).toBe(true)
    const stuck = r.link.frame as FrameData
    r.show((frame) => ({ ...frame, worldYear: stuck.worldYear }))
    expect(r.until(() => !(r.loop.now instanceof Leap), 900)).toBe(false)
    r.show(null)
    expect(r.until(() => r.loop.now instanceof Arrival, 900)).toBe(true)
  }, 60_000)

  test('is never written down between two stars: a save on the way has nothing of her, one before it her old star, one after it the new', () => {
    const r = begun()
    const home = r.found.cradle.hostId
    const map = openMap(r)
    const to = firstOpen(map)
    expect(inside(r.journey).kept()?.story.cradle.hostId).toBe(home)
    expect(leapTo(r, to)).toBe(true)
    while (r.loop.now instanceof Leap) {
      expect(inside(r.journey).kept()).toBeNull()
      r.tick()
    }
    expect(inside(r.journey).kept()?.story.cradle.hostId).toBe(to.id)
  }, 60_000)

  test('to a star that burns out meanwhile brings her back, and with both out she drifts until another is found', () => {
    for (const both of [false, true]) {
      const r = begun()
      const home = r.found.cradle.hostId
      const to = firstOpen(openMap(r))
      expect(leapTo(r, to)).toBe(true)
      r.show((frame) => without(frame, both ? [to.id, home] : [to.id]))
      expect(r.until(() => !(r.loop.now instanceof Leap), 3000)).toBe(true)
      expect(hostOf(r)).toBe(both ? -1 : home)
      expect(r.loop.now).not.toBeNull()
    }
  }, 60_000)

  test('never flashes: from the map to the new star no picture is much brighter or darker than the one before', () => {
    const r = begun()
    expect(leapTo(r, firstOpen(openMap(r)))).toBe(true)
    let was = lightOf(r)
    let most = 0
    for (let k = 0; k < 900 && !free(r); k++) {
      r.tick()
      const now = lightOf(r)
      most = Math.max(most, Math.abs(now - was))
      was = now
    }
    expect(free(r)).toBe(true)
    expect(most).toBeLessThan(6)
  }, 60_000)

  test('is saved for before it begins, the moment light gathers', () => {
    const r = begun()
    const light = firstOpen(openMap(r))
    pointAt(r, light)
    const before = r.saves()
    r.input.held = true
    r.until(() => false, 10)
    expect(r.loop.now).toBeInstanceOf(MapScene)
    expect(r.saves()).toBe(before + 1)
  }, 60_000)

  test('the wheel never opens it: from the ship it ends at her system, on a ground it does nothing', () => {
    const r = begun()
    const { landings, scene } = r.journey.stay ?? {}
    for (let k = 0; k < 120; k++) {
      r.wheel(3)
      r.tick()
    }
    expect(free(r)).toBe(true)
    expect(scene?.flight.whole.x).toBeCloseTo(1, 2)
    r.press('Escape')
    expect(r.until(() => scene?.flight.whole.x === 0, 90)).toBe(true)
    Object.defineProperty(landings, 'down', { get: () => true })
    for (let k = 0; k < 120; k++) {
      r.wheel(3)
      r.tick()
    }
    expect(mapOf(r)).toBeNull()
    expect(scene?.flight.whole.x).toBe(0)
  }, 60_000)

  test('its button opens and shuts it, and she is where she was in the picture', () => {
    const r = begun()
    r.until(() => false, 60)
    const press = (): void => {
      Object.assign(r.input, { seen: true, clicked: true })
      const { x, y } = r.journey.stay?.scene.dash.chart.at ?? { x: 0, y: 0 }
      Object.assign(r.input, { px: x, py: y })
      r.tick()
    }
    const lens = r.journey.stay?.scene.flight.lens
    const [x, y, z] = [lens?.px ?? 0, lens?.py ?? 0, lens?.z]
    press()
    expect(r.until(() => mapOf(r)?.open === true, 40)).toBe(true)
    press()
    expect(r.until(() => free(r), 40)).toBe(true)
    expect(Math.hypot((lens?.px ?? 0) - x, (lens?.py ?? 0) - y)).toBeLessThan(3)
    expect(lens?.z).toBeCloseTo(z ?? 0, 2)
  }, 60_000)

  test('home is open however far it is', () => {
    const r = begun()
    const far = openMap(r).lights.filter((l) => l.kind === Kind.Star).at(-1) as Light
    expect(far.open).toBe(false)
    r.press('KeyM')
    expect(r.until(() => free(r), 400)).toBe(true)
    const [note] = r.journey.voyage.chart.state
    r.journey.voyage.chart.keep({ ...note, id: far.id })
    expect(openMap(r).lights.find((l) => l.id === far.id)?.open).toBe(true)
  }, 60_000)

  test('is not to be had on foot, nor before the ship can', () => {
    for (const r of [begun(), begun({ grown: { jump: false } })]) {
      const { landings } = r.journey.stay ?? {}
      if (r.journey.voyage.grown.jump && landings !== undefined) {
        Object.defineProperty(landings, 'down', { get: () => true })
      }
      r.press('KeyM')
      expect(r.until(() => mapOf(r) !== null, 60)).toBe(true)
      expect(mapOf(r)?.lights.some((l) => l.open)).toBe(false)
    }
  }, 60_000)
})

describe('for calm eyes', () => {
  test('a leap stands still: no way, no spin of the clock, and the new star comes up out of the old picture', () => {
    const r = begun({}, true)
    const map = openMap(r)
    const beside = map.lights.filter((l) => !l.open && map.at(l).x > 20 && map.at(l).x < 700 && map.at(l).y > 20 && map.at(l).y < 350).map((l) => map.at(l))
    const stars = (): number[] => beside.map(({ x, y }) => r.screen.px32[Math.floor(y) * r.screen.w + Math.floor(x)] & 255)
    expect(leapTo(r, firstOpen(map))).toBe(true)
    r.tick()
    const leap = r.loop.now as Leap
    const [still, light] = [stars(), lightOf(r)]
    expect(Math.max(...still)).toBeGreaterThan(80)
    const [view, pose, clock] = [{ ...leap.view }, { ...leap.pose }, r.needs.clock]
    let was = lightOf(r)
    let most = 0
    let changed = 0
    for (let k = 0; k < 900 && !free(r); k++) {
      const before = r.screen.px32.slice()
      r.tick()
      if (r.loop.now === leap) {
        expect(leap.view).toEqual(view)
        expect([leap.pose.x, leap.pose.y, leap.pose.heading]).toEqual([pose.x, pose.y, pose.heading])
        expect(Math.abs(r.needs.clock - clock)).toBeLessThan(0.3)
        expect(Math.abs(lightOf(r) - light)).toBeLessThan(0.6)
        expect(Math.max(...stars().map((v, k) => Math.abs(v - still[k])))).toBeLessThan(40)
      }
      let other = 0
      for (let i = 0; i < before.length; i++) {
        other += Math.abs((before[i] & 255) - (r.screen.px32[i] & 255)) > 60 ? 1 : 0
      }
      changed = Math.max(changed, other / before.length)
      most = Math.max(most, Math.abs(lightOf(r) - was))
      was = lightOf(r)
    }
    expect(free(r)).toBe(true)
    expect(most).toBeLessThan(2)
    expect(changed).toBeLessThan(0.01)
  }, 60_000)

  test('on foot the picture does not run ahead of a leap', () => {
    const ahead = (calm: boolean): number => {
      const afoot = begun({}, calm).journey.stay?.landings.land.afoot
      if (afoot === undefined) {
        throw new Error('no star')
      }
      Object.assign(afoot.springs.leap, { aloft: true })
      afoot.pilot.vx = 60
      return afoot.springs.eye.col - afoot.pilot.col
    }
    expect(ahead(false)).toBeGreaterThan(5)
    expect(ahead(true)).toBe(0)
  }, 60_000)

  test('the map is there at once, and no star on it breathes', () => {
    const r = begun({}, true)
    r.press('KeyM')
    expect(r.until(() => mapOf(r)?.open === true, 3)).toBe(true)
    r.until(() => false, 90)
    const was = rayOf(r, firstOpen(mapOf(r) as MapScene))
    r.until(() => false, 40)
    expect(rayOf(r, firstOpen(mapOf(r) as MapScene))).toEqual(was)
  }, 60_000)
})

describe('what is kept', () => {
  test('of a Story from before the map opens as one that knows no star and cannot leap', () => {
    const r = storyRig()
    const { chart: _, grown: __, ...old } = keptAt(r)
    expect(inside(r.journey).resume(old, 0)).toBe(true)
    expect(r.until(() => free(r))).toBe(true)
    expect(r.journey.voyage.state).toEqual({ grown: { jump: false }, chart: [] })
    expect(openMap(r).place).toBe('stars')
  }, 60_000)

  test('at a star that has fallen into another holds none of its old places', () => {
    const r = storyRig()
    const kept = keptAt(r, { turn: 1.25 })
    expect(inside(r.journey).resume({ ...kept, cradle: { ...kept.cradle, sysId: kept.cradle.sysId + 1 } }, 0)).toBe(true)
    expect(r.journey.stay?.cradle).toEqual({ ...kept.cradle, wet: -1, dead: -1, giant: -1, belt: false })
    expect(r.journey.stay?.finds.state.wreck).toBeNull()
  })

  test('the page notes her place every few seconds, and the stars she knows only when they have changed', () => {
    const r = begun()
    const put: string[] = []
    const real = r.stored.setItem
    r.stored.setItem = (key, value) => {
      put.push(key)
      real(key, value)
    }
    const wait = (): string[] => {
      put.length = 0
      r.until(() => false, 60 * PLACE_S + 5)
      return [...put]
    }
    wait()
    expect(wait()).toEqual([PLACE_KEY])
    expect(JSON.parse(r.stored.getItem(PLACE_KEY) ?? '').story.chart).toBeUndefined()
    r.journey.voyage.chart.read(77, [true], 9)
    expect(wait()).toEqual([CHART_KEY, PLACE_KEY])
    expect(JSON.parse(r.stored.getItem(CHART_KEY) ?? '').chart.map((n: { id: number }) => n.id)).toContain(77)
    r.stored.setItem = real
  }, 60_000)

  test('stars that could not be written are written the next time, and until then no place without them', () => {
    const r = begun()
    r.until(() => false, 60 * PLACE_S + 5)
    const was = r.stored.getItem(PLACE_KEY)
    const real = r.stored.setItem
    r.stored.setItem = (key, value) => {
      if (key === CHART_KEY) {
        throw new Error('full')
      }
      real(key, value)
    }
    r.journey.voyage.chart.read(78, [true], 9)
    r.until(() => false, 60 * PLACE_S + 5)
    expect(r.stored.getItem(PLACE_KEY)).toBe(was)
    const saves = r.saves()
    ;(r.journey as unknown as { keep(): void }).keep()
    expect(r.saves()).toBe(saves + 1)
    r.stored.setItem = real
    r.until(() => false, 60 * PLACE_S + 5)
    expect(JSON.parse(r.stored.getItem(CHART_KEY) ?? '').chart.map((n: { id: number }) => n.id)).toContain(78)
    expect(r.stored.getItem(PLACE_KEY)).not.toBe(was)
  }, 60_000)

  test('holds the stars she knows and what her ship can do, and gives both back', () => {
    const r = begun()
    openMap(r)
    r.journey.voyage.chart.read(77, [true], 9)
    const story = structuredClone(inside(r.journey).kept()?.story) as StoryState
    expect(story.grown?.jump).toBe(true)
    expect(story.chart?.map((n) => n.id).sort()).toEqual([77, r.found.cradle.hostId].sort())
    const again = storyRig()
    expect(inside(again.journey).resume(story, 0)).toBe(true)
    expect(again.journey.voyage.grown.jump).toBe(true)
    expect(again.journey.voyage.chart.state).toEqual(story.chart ?? [])
  }, 60_000)

  test('she can leap once the gleaming lump is welded to her', () => {
    const r = begun({ grown: { jump: false } })
    r.until(() => false, 3)
    expect(r.journey.voyage.grown.jump).toBe(false)
    r.needs.grown.grow('jump')
    r.until(() => false, 3)
    expect(r.journey.voyage.grown.jump).toBe(true)
  }, 60_000)

  test('a place that is no more puts her down before a world of the star, not into its fire', () => {
    const r = storyRig()
    const lost = { t: 0, by: { slot: 77, moon: -1 }, x: 0, y: 0, vx: 0, vy: 0, heading: 0 } as unknown as StoryState['flight']
    expect(inside(r.journey).resume(keptAt(r, { flight: lost }), 0)).toBe(true)
    const flight = r.journey.stay?.scene.flight
    expect(Math.hypot(flight?.ship.x ?? 0, flight?.ship.y ?? 0)).toBeGreaterThan((flight?.system.sunR ?? 0) * 2)
  })

  test('a star without worlds holds her only when she can leap away again', () => {
    const r = storyRig()
    const frame = r.link.frame as FrameData
    const bare = [...frame.id.subarray(0, frame.count)].find((_, i) => frame.kind[i] === Kind.Star && starFactsAt(frame, r.link.seed, i).planets.length === 0) as number
    const cradle = { hostId: bare, sysId: bare, wet: -1, dead: -1, giant: -1, belt: false, stage: 0 }
    expect(inside(r.journey).resume(keptAt(r, { cradle, grown: { jump: false } }), 0)).toBe(false)
    expect(inside(storyRig().journey).resume(keptAt(r, { cradle, grown: { jump: true } }), 0)).toBe(true)
  })
})

describe('the map', () => {
  test('knows the ground she came down on, though she has not looked at the map since', () => {
    const r = begun()
    const { landings, scene, cradle } = r.journey.stay ?? {}
    const slot = scene?.flight.system.facts.planets[0].slot ?? -1
    let on = slot
    Object.defineProperty(landings, 'on', { get: () => on })
    r.tick()
    on = -1
    r.tick()
    expect(r.journey.voyage.chart.of(cradle?.hostId ?? -1)?.stood).toEqual([slot])
  })

  test('gives her hands and her sky back when it closes', () => {
    const r = begun()
    const scene = r.journey.stay?.scene
    const { hands, sky, voice, scout } = scene ?? {}
    expect(voice).toBeTruthy()
    expect(scout).toBeTruthy()
    openMap(r)
    expect(scene?.hands).not.toBe(hands)
    expect(scene?.sky).not.toBe(sky)
    expect([scene?.voice, scene?.scout]).toEqual([null, null])
    r.press('KeyM')
    expect(r.until(() => free(r), 400)).toBe(true)
    expect(scene?.hands).toBe(hands)
    expect(scene?.sky).toBe(sky)
    expect(scene?.voice).toBe(voice as never)
    expect(scene?.scout).toBe(scout as never)
  }, 60_000)

  test('is hinted at once she can leap, and on it the star that is in reach, until she holds on to it', () => {
    const r = begun()
    const acts = (): string[] => (r.loop.now?.cues?.() ?? []).map((k) => k.act)
    expect(acts()).toContain('map')
    r.journey.voyage.grown.jump = false
    expect(acts()).not.toContain('map')
    r.journey.voyage.grown.jump = true
    const map = openMap(r)
    expect(r.done).toContain('map')
    expect(map.place).toBe('map')
    const to = firstOpen(map)
    r.input.seen = false
    r.tick()
    expect(acts()).toEqual(['leap'])
    pointAt(r, to)
    expect(acts()).toEqual(['read', 'leap'])
    expect(map.cues().every((k) => Math.abs(k.x - map.at(to).x) < 1)).toBe(true)
    r.keys.add('KeyQ')
    expect(r.until(() => r.journey.voyage.chart.of(to.id) !== undefined, 200)).toBe(true)
    r.keys.delete('KeyQ')
    r.tick()
    expect(r.done).toContain('read')
    expect(acts()).toEqual(['leap'])
    const shut = map.lights.find((l) => !l.open && map.at(l).x > 0 && map.at(l).x < 720 && map.at(l).y > 0 && map.at(l).y < 400) as Light
    pointAt(r, shut)
    expect(map.on).toBe(shut)
    expect(acts()).toEqual(['read'])
    expect(r.done).not.toContain('leap')
    expect(leapTo(r, to)).toBe(true)
    expect(r.done).toContain('leap')
  }, 60_000)

  test('has the stars breathe that she can leap to, and none while she cannot', () => {
    for (const jump of [true, false]) {
      const r = begun({ grown: { jump } })
      openMap(r)
      const [own] = r.journey.voyage.chart.state
      const map = mapOf(r) as MapScene
      const star = map.lights.find((l) => l.kind === Kind.Star && (l.open || !jump) && map.at(l).x > 20 && map.at(l).x < 700 && map.at(l).y > 20 && map.at(l).y < 350) as Light
      r.journey.voyage.chart.keep({ ...own, id: star.id, worlds: [true] })
      r.until(() => false, 90)
      const was = rayOf(r, star)
      r.until(() => false, 40)
      expect(rayOf(r, star).join() === was.join()).toBe(!jump)
    }
  }, 60_000)

  test('paints a star read to have no worlds unlike the same star unread, and unlike one with worlds', () => {
    const r = begun({}, true)
    const map = openMap(r)
    const star = map.lights.find((l) => l.open && l.kind === Kind.Star && map.at(l).x > 20 && map.at(l).x < 700 && map.at(l).y > 20 && map.at(l).y < 350) as Light
    r.input.seen = false
    r.until(() => false, 5)
    const unread = rayOf(r, star)
    r.journey.voyage.chart.read(star.id, [], 9)
    r.until(() => false, 5)
    const bare = rayOf(r, star)
    expect(bare).not.toEqual(unread)
    const sum = (px: number[]): number => px.reduce((all, v) => all + (v & 255) + ((v >> 8) & 255) + ((v >> 16) & 255), 0)
    expect(sum(bare)).toBeLessThan(sum(unread) * 0.9)
  }, 60_000)

  test('Escape pressed while there is nothing to shut does nothing later either', () => {
    const r = begun()
    const { flight } = (r.journey.stay as NonNullable<Journey['stay']>).scene
    r.press('Escape')
    r.tick()
    r.wheel(10)
    for (let k = 0; k < 120; k++) {
      r.tick()
    }
    expect(flight.whole.x).toBeGreaterThan(0.9)
    r.press('Escape')
    expect(r.until(() => flight.whole.x === 0, 200)).toBe(true)
  }, 60_000)

  test('taken away while it is open does not open again by itself', () => {
    const r = begun()
    openMap(r)
    expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
    expect(r.until(() => free(r))).toBe(true)
    for (let k = 0; k < 120; k++) {
      r.tick()
      expect(mapOf(r)).toBeNull()
    }
  }, 60_000)

  test('reads the place of a star of the simulation once a frame, not once for every other', () => {
    const r = begun()
    openMap(r)
    const { matter } = r.link
    const real = matter.of.bind(matter)
    let calls = 0
    matter.of = (id) => {
      calls++
      return real(id)
    }
    r.tick()
    expect(calls).toBeLessThan(20)
  }, 60_000)
})
