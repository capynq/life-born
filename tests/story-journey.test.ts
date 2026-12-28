import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { packSave } from '../src/save/packed'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { oldWorldOf } from '../src/story/glint/oldWorld'
import { bedsOf } from '../src/story/grow/places'
import { GlobeDesk } from '../src/story/globes/globeDesk'
import { ARRIVE } from '../src/story/start/start.constants'
import { starFactsAt } from '../src/story/system/starFacts'
import { globeTime, type StorySystem } from '../src/story/system/storySystem'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { groundWorldOf } from '../src/story/land/ground/groundWorld'
import { SAVE_INTERVAL_MS } from '../src/save/persist'
import { Kind } from '../src/sim/bodies'
import { PLACE_KEY } from '../src/story/keep/keep.constants'
import type { StoryState } from '../src/story/keep/storyState'
import { Joins } from '../src/story/hints/echo/joins'
import { GroundCues } from '../src/story/hints/groundCues'
import { LINES } from '../src/story/hints/hints.constants'
import { DrySpark } from '../src/story/adrift/drySpark'
import { Kindle } from '../src/story/adrift/kindle'
import { KINDLE } from '../src/story/adrift/adrift.constants'
import { Seam } from '../src/story/hands/weld/seam'
import { Lore } from '../src/story/lore/lore'
import { Landings } from '../src/story/play/landings'
import { Opening } from '../src/story/start/opening'
import { partOf } from '../src/story/scan/scan.constants'
import { spaceSights, worldOf } from '../src/story/scan/space/spaceSights'
import { MARK } from '../src/story/land/aboard/aboard.constants'
import { LAND_RUNG } from '../src/surface/lifeGate'
import { updateSettings } from '../src/ui/settingsModel'
import { browserStorage } from '../src/ui/storage'
import type { FrameData } from '../src/worker/protocol'
import type { Fall } from '../src/story/land/ports'
import { pullOf } from '../src/story/leap/gravity'
import { PULL } from '../src/story/leap/leap.constants'
import type { Person } from '../src/story/village/folk/person'
import { answerGround, openPage, StillWorker, storyAt, wakeStory } from './helpers/storyPage'
import { firstStar, openAge600 } from './helpers/storyStar'

const { host, frame, seed } = openAge600()
const found = firstStar(frame, seed)
const { hostId, wet } = found.cradle
const at = frame.id.subarray(0, frame.count).indexOf(hostId)
let page: ReturnType<typeof openPage>
beforeAll(() => {
  page = openPage()
})
afterAll(() => page.leave())
beforeEach(() => page.storage.removeItem(PLACE_KEY))

/* The same frame with her star burnt out. */
function burntOut(): FrameData {
  const kind = frame.kind.slice()
  kind[at] = Kind.WhiteDwarf
  return { ...frame, kind }
}

/* The same frame with woods on her first world. */
const wooded = (): FrameData => ({ ...frame, lifeRows: new Float64Array([...frame.lifeRows, hostId, wet | (1 << 3) | (LAND_RUNG << 5), 0, -1]) })
const news = { type: 'lifeRose', hostId } as never

/* Woken, arrived, and free to fly. */
function awake(story: StoryState = storyAt(found)) {
  const s = wakeStory(frame, seed, story)
  s.step(5)
  const { stay } = s.journey
  if (stay === null || s.loop.now !== stay.landings) {
    throw new Error('she did not come to her star')
  }
  return { ...s, stay }
}

/* And down on her first world, he on his feet. */
function landed(speed = 0) {
  const s = awake()
  const { landings, scene } = s.stay
  const { system, ship } = scene.flight
  const world = system.worlds.find((w) => w.moon < 0 && system.facts.planets[w.planet].slot === wet)
  if (world === undefined) {
    throw new Error('no wet world')
  }
  ship.x = world.x + world.r
  ship.y = world.y
  ship.vx = world.vx + speed
  ship.vy = world.vy
  ship.feel(system)
  const fast = ship.speed
  landings.begin(world, 0, 0)
  const ground = answerGround()
  s.step(12)
  expect(landings.land.phase).toBe('foot')
  return { ...s, landings, land: landings.land, fast, ground }
}

test('on the back of a beast the keys are those of riding: it leaps, he gets off, and there is none for what he wears', () => {
  const s = landed()
  const { land, landings } = s
  const keys = (): string[] => LINES[landings.place].map((k) => k.key)
  s.step(0.1)
  expect([landings.place, keys().includes('f'), keys().includes('space')]).toEqual(['foot', true, false])
  land.afoot.pilot.sits = true
  landings.step(1 / 60)
  expect(landings.place).toBe('rides')
  expect(new Joins(new Lore()).line('rides').map((k) => k.key)).toEqual(['wasd', 'space', 'e'])
  expect(keys()).not.toContain('f')
  land.afoot.pilot.sits = false
  landings.step(1 / 60)
  expect(landings.place).toBe('foot')
})

describe('what her gauges tell in flight', () => {
  const told = (s: ReturnType<typeof awake>) => {
    const { voice } = s.stay.scene
    if (voice === null) {
      throw new Error('she has no voice')
    }
    voice.answers.press({ mx: 0, my: 0, seen: false })
    s.step(0.4)
    expect([voice.answers.of, voice.card.open > 0.5]).toEqual(['air', true])
    return voice
  }

  test('is over once she lands, and does not come back when she rises', () => {
    const s = awake()
    const voice = told(s)
    const { landings, scene } = s.stay
    const world = scene.flight.system.worlds.find((w) => w.moon < 0 && scene.flight.system.facts.planets[w.planet].slot === wet)
    landings.begin(world as NonNullable<typeof world>, 0, 0)
    answerGround()
    s.step(0.1)
    expect([voice.answers.of, voice.answers.answer, voice.card.open]).toEqual([null, null, 0])
  })

  test('is over once he walks outside', () => {
    const s = awake()
    const voice = told(s)
    const { landings } = s.stay
    const ports = Reflect.get(landings, 'ports') as object
    const station = { walker: {}, afloat: { lies: false }, line: { shot: { goes: false }, rescues: false, tool: null } }
    Reflect.set(landings, 'ports', { ...ports, post: { busy: true, out: true, step: () => undefined, station, yard: null } })
    landings.step(1 / 60)
    expect([voice.answers.of, voice.card.open]).toEqual([null, 0])
  })
})

describe('the cleft', () => {
  test('is there for a story kept before it was, on a world where she can come down, with its place', () => {
    const { finds, scene } = awake().stay
    const { rift } = finds
    expect(rift).not.toBeNull()
    expect(rift?.spot).toBeGreaterThanOrEqual(0)
    const { planets } = scene.flight.system.facts
    expect(scene.flight.system.worlds.some((w) => planets[w.planet].slot === rift?.slot && w.moon === rift.moon)).toBe(true)
  })

  test('lies where she comes down on its world, and he leaps there as it pulls', () => {
    const s = awake()
    const { landings, scene, finds } = s.stay
    const { system, ship } = scene.flight
    const { rift } = finds
    const world = system.worlds.find((w) => system.facts.planets[w.planet].slot === rift?.slot && w.moon === rift?.moon)
    if (rift === null || world === undefined) {
      throw new Error('no cleft')
    }
    Object.assign(ship, { x: world.x + world.r, y: world.y, vx: world.vx, vy: world.vy })
    ship.feel(system)
    landings.begin(world, 0, 0)
    const ground = answerGround()
    expect(ground.spot).toBe(rift.spot)
    expect(ground.yonder?.isles.length).toBeGreaterThan(1)
    s.step(12)
    const { land } = landings
    expect(land.afoot.springs.leap.pull).toBeCloseTo(pullOf((land as unknown as { fall: Fall }).fall.prep), 6)
    expect(land.afoot.springs.leap.pull).not.toBe(PULL.earth)
    expect(land.here.ground?.yonder).toEqual(ground.yonder)
  })
})

/* He lies down, and the years run. */
function asleep() {
  const s = landed()
  const { sleep } = s.land.board
  const lie = { act: true, rest: true, held: false, click: null } as never
  s.land.phase = 'aboard'
  s.land.board.enter()
  for (let k = 0; k < 600 && !sleep.asleep; k++) {
    sleep.step(1 / 60, lie, false, s.land.news)
  }
  expect(s.landings.asleep).toBe(true)
  expect(s.client.last('runTo')?.[0]).toBeGreaterThan(frame.worldYear)
  return s
}

const IRON = (shape: number) => ({ kind: 'iron', shape, id: -1 }) as const
const placed = (): StoryState => JSON.parse(page.storage.getItem(PLACE_KEY) ?? 'null').story

describe('a Story goes on', () => {
  test('at the star it was kept at, with the clock at rest and the save on its way', () => {
    const { client, stay, link, loop } = awake()
    expect(loop.now).toBeInstanceOf(Landings)
    expect(stay.cradle).toEqual(found.cradle)
    expect(link.watching).toBe(false)
    expect(client.last('rest')).toEqual([true])
    expect(client.last('runTo')).toEqual([null])
    expect(client.last('autosave')).toEqual([SAVE_INTERVAL_MS])
    expect(client.last('save')).toEqual([])
  })

  test('with what she carried and he knew, whether that star still shines or not', () => {
    const story = storyAt(found)
    Object.assign(story.needs, { fuel: 0.31, hold: [2, 0], parts: { ...story.needs.parts, legs: 0.77 } })
    story.lore = { kinds: ['ground/iron'], acts: { weld: 2 } }
    for (const now of [frame, burntOut()]) {
      const { needs, lore, step } = wakeStory(now, seed, story)
      step(0.1)
      expect(needs.fuel).toBeCloseTo(0.31, 2)
      expect(needs.parts.legs).toBeCloseTo(0.77, 2)
      expect(needs.hold).toEqual([2, 0])
      expect(lore.state).toEqual(story.lore)
    }
  })

  test('and keeps itself though Explore is told not to', () => {
    const settings = browserStorage()
    updateSettings(settings, { autosave: false })
    const { client } = awake()
    updateSettings(settings, { autosave: true })
    expect(client.last('autosave')).toEqual([SAVE_INTERVAL_MS])
  })

  test('without a star when that one is burnt out: the light of the universe again', () => {
    const { journey, loop, step, link, client } = wakeStory(burntOut(), seed, storyAt(found))
    step(0.1)
    expect(journey.stay).toBeNull()
    expect(loop.now).toBeInstanceOf(Opening)
    expect(link.watching).toBe(true)
    expect(client.last('autosave')).toEqual([0])
  })
})

describe('the years he sleeps', () => {
  for (const [what, go] of [
    ['the page is hidden', () => page.doc.dispatchEvent(new Event('visibilitychange'))],
    ['the page loses the keys', () => page.page.dispatchEvent(new Event('blur'))],
    ['the page goes', () => page.page.dispatchEvent(new Event('pagehide'))],
  ] as const) {
    test(`stop when ${what}`, () => {
      const s = asleep()
      go()
      expect(s.landings.asleep).toBe(false)
      expect(s.client.last('runTo')).toEqual([null])
    })
  }

  test('take what his hands work at with them, when nobody is at the page', () => {
    for (const go of [() => page.doc.dispatchEvent(new Event('visibilitychange')), () => page.page.dispatchEvent(new Event('blur'))]) {
      const s = asleep()
      const { hands } = s.land.works
      const at = { col: 0, row: 0 }
      hands.wield({ use: { piece: 'torch', force: 'heat' }, target: { at, off: 0, stand: at, near: () => true, hit: () => undefined } }, null)
      go()
      expect(hands.busy).toBe(false)
    }
  })

  test('stop when she leaves this star, and its workers go with it', () => {
    const s = asleep()
    s.land.close()
    expect(s.client.last('runTo')).toEqual([null])
    expect(StillWorker.of('ground.worker').closed).toBe(true)
  })

  test('stop when the world under him is no more', () => {
    const s = asleep()
    const lost = { ...s.land.news, prep: null }
    Object.assign(s.land.ports, { news: () => lost })
    s.land.step(1 / 60)
    expect(s.land.board.sleep.asleep).toBe(false)
    expect(s.client.last('runTo')).toEqual([null])
  })

  test('change no picture until he wakes', () => {
    const s = asleep()
    const { facts } = s.stay.scene.flight.system
    s.client.latest = wooded()
    s.client.events.push(news)
    s.link.step(0.01)
    s.journey.step(1)
    expect(s.stay.scene.flight.system.facts).toBe(facts)
    s.landings.wake()
    s.link.step(0.01)
    s.client.events.push(news)
    s.link.step(0.01)
    s.journey.step(1)
    const now = s.stay.scene.flight.system.facts
    expect(now).not.toBe(facts)
    expect(now.planets.find((p) => p.slot === wet)?.look.life).toBe(LAND_RUNG)
  })
})

/* The same frame when so long has passed that her first world lies under cloud, as the star's own facts have it. */
function grownHot(): FrameData {
  for (let years = 1e9; years < 2e10; years += 2.5e8) {
    const age = Float32Array.from(frame.age)
    age[at] += years / YEARS_PER_GAME_SECOND
    const aged = { ...frame, age, worldYear: frame.worldYear + years }
    if (starFactsAt(aged, seed, at).planets.find((p) => p.slot === wet)?.state.cls === 'greenhouse') {
      return aged
    }
  }
  throw new Error('her first world never grew hot')
}

/* A world from space, as the globe's own desk draws it once nothing is owed. */
function pictured(desk: GlobeDesk, orders: ReturnType<typeof rigPrepsOf>, id: number, anew: boolean): Uint8Array {
  desk.system(found.facts.look, orders, true, anew, null)
  desk.sort([id])
  const ask = () => desk.globe({ id, r: 40, lx: 1, ly: 0, time: globeTime(found.since, ARRIVE.lastsS), buffer: null }, 0)
  let picture = ask()
  for (let k = 0; k < 40; k++) {
    while (desk.work()) {
      continue
    }
    picture = ask()
  }
  return new Uint8Array(picture.buffer)
}

const unlike = (a: Uint8Array, b: Uint8Array): number => a.reduce((n, v, k) => n + (v === b[k] ? 0 : 1), 0) / a.length

describe('a world that grew too hot while he was down on it', () => {
  test('is pictured from space as the ground under him has it', () => {
    const s = asleep()
    const was = s.stay.scene.flight.system
    const id = was.worlds.findIndex((w) => w.moon < 0 && was.facts.planets[w.planet].slot === wet)
    const desk = new GlobeDesk()
    const green = pictured(desk, rigPrepsOf(was), id, true)
    const { globes } = Reflect.get(s.journey, 'ports') as { globes: { renew(system: StorySystem): void } }
    const renewed = spyOn(globes, 'renew')
    s.client.latest = grownHot()
    s.landings.wake()
    s.client.events.push(news)
    s.link.step(0.01)
    s.journey.step(1)
    s.land.step(1 / 60)
    const under = s.land.news.prep!
    expect(under.cls).toBe('greenhouse')
    const orders = rigPrepsOf(renewed.mock.calls.at(-1)![0])
    const space = pictured(desk, orders, id, false)
    const want = pictured(new GlobeDesk(), orders.map((k) => (k.id === id ? { id, prep: under } : k)), id, true)
    expect(unlike(green, want)).toBeGreaterThan(0.1)
    expect(unlike(space, want)).toBeLessThan(0.02)
  })

  test('every living world of this star is read ahead, not the one under him alone', () => {
    const s = asleep()
    const other = found.facts.planets.find((p) => p.slot !== wet)!.slot
    const rowOf = (slot: number): number[] => [hostId, slot | (1 << 3) | (LAND_RUNG << 5), 0, -1]
    const told = (rows: number[], after: number): readonly number[] => {
      s.client.latest = { ...frame, lifeRows: new Float64Array(rows), worldYear: frame.worldYear + after }
      s.link.step(0.01)
      s.land.step(1 / 60)
      return s.land.news.turns
    }
    const one = told(rowOf(wet), 1)
    expect(one).toEqual([s.land.news.turn!])
    expect(told([...rowOf(wet), ...rowOf(other)], 2).length).toBe(2)
  })
})

describe('what is kept of her', () => {
  test('has every plate: in the hold, in his hands, in an open seam and on its way to her', () => {
    const { needs, land, client, puts } = landed()
    const { hands } = land.works
    needs.hold.splice(0, needs.hold.length, 3)
    hands.held.raise(IRON(1), 300, 200)
    hands.spots.seams.push(new Seam('fins', IRON(2)))
    page.page.dispatchEvent(new Event('pagehide'))
    expect([...(placed().needs.hold ?? [])].sort()).toEqual([1, 2, 3])
    client.onSave(packSave(host.takeSave(0)) as never)
    return Bun.sleep(20).then(() => {
      expect(puts.length).toBe(1)
      expect(puts[0].mode).toBe('story')
      expect([...(puts[0].page.story?.needs.hold ?? [])].sort()).toEqual([1, 2, 3])
    })
  })

  test('has all the pilot has learned, and it is there again', () => {
    const { lore } = awake()
    lore.note('ground', 'iron')
    lore.note('sky', 'gas')
    lore.did('weld')
    page.page.dispatchEvent(new Event('pagehide'))
    const kept = placed()
    expect(kept.lore).toEqual(lore.state)
    const again = awake(kept).lore
    expect(again).not.toBe(lore)
    expect(again.state).toEqual({ kinds: ['ground/iron', 'sky/gas'], acts: { weld: 1 } })
  })

  test('is nothing between two stars', async () => {
    const { client, puts, step } = wakeStory(burntOut(), seed, storyAt(found))
    step(0.1)
    client.onSave(packSave(host.takeSave(0)) as never)
    await Bun.sleep(20)
    expect(puts).toEqual([])
  })
})

describe('her star burns out', () => {
  test('while he stands on a world he stays there; once she is up she drifts on, and no plate is lost', () => {
    const s = landed()
    const { hands } = s.land.works
    s.needs.hold.splice(0, s.needs.hold.length, 3)
    hands.spots.seams.push(new Seam('fins', IRON(2)))
    s.client.latest = burntOut()
    s.client.events.push(news)
    s.step(1.5)
    expect(s.journey.stay).toBe(s.stay)
    expect(s.loop.now).toBe(s.landings)
    hands.held.raise(IRON(1), 300, 200)
    s.land.ports.done(null)
    expect(s.journey.stay).toBeNull()
    expect(s.loop.now).toBeInstanceOf(Opening)
    expect([...s.needs.hold].sort()).toEqual([1, 2, 3])
    expect(StillWorker.of('ground.worker').closed).toBe(true)
    /* The wheel is the opening's now, not the map's. */
    const { zoom } = s.loop.now as Opening
    const was = zoom.share
    s.canvas.dispatchEvent(Object.assign(new Event('wheel'), { deltaY: -200, deltaMode: 0 }))
    s.step(0.5)
    expect(zoom.share).toBeGreaterThan(was * 1.2)
  })
})

describe('he climbs out', () => {
  const aboard = () => {
    const s = landed()
    s.land.phase = 'aboard'
    s.land.board.enter()
    s.step(0.1)
    return s
  }
  const press = (s: ReturnType<typeof aboard>, x: number, y: number): void => {
    Object.assign(s.input, { mx: x, my: y, clicked: true })
    s.step(1 / 60)
  }
  const key = (kind: 'keydown' | 'keyup', code: string): void => void page.page.dispatchEvent(Object.assign(new Event(kind), { code }))

  test('toward the place that was clicked', () => {
    const s = aboard()
    const { here, ship } = s.land
    press(s, here.x(ship.col + 90), here.y(ship.row + 40, ship.col + 90))
    s.step(3)
    expect(s.land.phase).toBe('foot')
    s.step(6)
    expect(Math.abs(s.land.afoot.pilot.col - ship.col)).toBeGreaterThan(50)
  })

  test('to the ladder alone when a key sends him, whatever was clicked before', () => {
    const s = aboard()
    const { here, ship } = s.land
    press(s, here.x(ship.col), here.y(ship.row, ship.col) - 10)
    expect(s.land.phase).toBe('aboard')
    key('keydown', 'KeyE')
    s.step(1 / 60)
    key('keyup', 'KeyE')
    s.step(3)
    expect(s.land.phase).toBe('foot')
    expect(s.land.afoot.pilot.goal).toBeNull()
  })

  test('on the next world without a thought of the mark that took her off the last one', () => {
    const s = aboard()
    const { here, ship } = s.land
    press(s, here.x(ship.col), here.y(ship.row, ship.col) - ship.z.x - MARK.up)
    expect(s.land.phase).toBe('up')
    s.step(20)
    expect(s.landings.down).toBe(false)
    const { system } = s.stay.scene.flight
    s.landings.begin(system.worlds.find((w) => w.moon < 0 && system.facts.planets[w.planet].slot === wet)!, 0, 0)
    answerGround()
    s.step(12)
    expect(s.land.phase).toBe('foot')
    const { pilot } = s.land.afoot
    const { col, row } = pilot
    s.step(3)
    expect([pilot.goal, pilot.col, pilot.row]).toEqual([null, col, row])
  })
})

describe('her engine', () => {
  const cold = () => {
    const s = awake()
    let lit = 0
    s.loop.go(new Kindle({ flight: s.stay.scene, input: s.input, spark: new DrySpark(), calm: true, lit: () => void lit++, done: () => undefined }))
    return { s, lit: () => lit }
  }

  test('lights by itself for one who asks nothing of it, and not before', () => {
    const { s, lit } = cold()
    s.step(KINDLE.selfS - 0.5)
    expect(lit()).toBe(0)
    s.step(KINDLE.holdS + 1)
    expect(lit()).toBe(1)
  })
})

describe('coming down', () => {
  test('gently harms nothing; in a dash her legs take it', () => {
    const soft = landed()
    expect(soft.fast).toBeLessThan(260)
    const whole = soft.needs.parts.legs
    const hard = landed(560)
    expect(hard.fast).toBeGreaterThan(500)
    expect(whole - hard.needs.parts.legs).toBeGreaterThan(0.5)
  })

  test('and up again: she is where he went down', () => {
    const s = landed()
    const { flight } = s.stay.scene
    Object.assign(flight.ship, { vx: 999, vy: 999 })
    s.land.ports.done({ u: 0.5, v: -0.25 })
    expect(s.landings.down).toBe(false)
    const world = flight.system.worlds.find((w) => w.moon < 0 && flight.system.facts.planets[w.planet].slot === wet)
    expect([flight.ship.x, flight.ship.y]).toEqual([world!.x + world!.r * 0.5, world!.y - world!.r * 0.25])
    expect([flight.ship.vx, flight.ship.vy]).toEqual([world!.vx, world!.vy])
  })
})

describe('the lens of the old ship', () => {
  test.each(['arms', 'seam'] as const)('in his %s outlives a closed tab', (put) => {
    const lens = { kind: 'lens', shape: 0, id: 900 } as const
    const { hands } = landed().land.works
    if (put === 'arms') {
      hands.held.raise(lens, 0, 0)
    } else {
      hands.spots.seams.push(new Seam('eye', lens))
    }
    page.page.dispatchEvent(new Event('pagehide'))
    expect(awake(placed()).needs.grown.pieces).toEqual(['lens'])
  })
})

describe('the old ship has her place', () => {
  const down = (old: boolean) => {
    const s = awake()
    const { finds, scene: { flight: { system } } } = s.stay
    const own = oldWorldOf(system, finds)!
    const beds = bedsOf(groundWorldOf(rigPrepsOf(system)[own.id].prep, 0))
    const worker = StillWorker.of('globe.worker')
    const { gen } = worker.sent.filter((k) => k.type === 'globe').at(-1)!
    const world = old ? own : system.worlds.find((w) => w !== own)!
    worker.answer({ gen, picture: { id: world.id, r: 3, size: 2, made: true, turn: 0, buffer: new ArrayBuffer(16), beds } })
    expect(finds.place?.spot).toBe(-1)
    s.stay.landings.begin(world, 0, 0)
    const ask = StillWorker.of('ground.worker').sent.filter((k) => k.kind === 'ground').at(-1)
    return { beds, home: ask?.home, spot: finds.place?.spot }
  }

  test('before he comes down on her world, and it is there that he comes down', () => {
    const { beds, home, spot } = down(true)
    expect(beds).toContain(spot!)
    expect(home).toBe(spot)
  })

  test('not when he comes down on another', () => {
    expect(down(false)).toMatchObject({ home: null, spot: -1 })
  })
})

test('a click comes down by a mark only once she can see the marks', () => {
  const s = landed()
  const w = s.stay.scene.flight.system.worlds[0]
  const marked = (): unknown => {
    s.landings.begin(w, 0, 0)
    return StillWorker.of('ground.worker').sent.filter((k) => k.kind === 'ground').at(-1)?.marks
  }
  expect(marked()).toBe(false)
  s.needs.grown.grow('eye')
  expect(marked()).toBe(true)
})

describe('the light of her nose', () => {
  test('makes a world known once it has lain on it long enough, and is known again after a reload', () => {
    const s = awake()
    const { lens, system } = s.stay.scene.flight
    const w = system.worlds.find((k) => k !== oldWorldOf(system, s.stay.finds))!
    const { slot } = system.facts.planets[w.planet]
    s.stay.scene.flight.berth(w, 720, 450)
    s.stay.scene.flight.needs.grown.grow('eye')
    const look = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        Object.assign(s.input, { aim: true, mx: lens.x(w.x), my: lens.y(w.y) })
        s.step(1 / 120)
      }
    }
    expect(s.stay.finds.scanned(slot, w.moon)).toBe(false)
    const part = partOf(spaceSights(s.stay.scene.flight, { x: 0, y: 0, dir: 0, aim: null, reach: Infinity }).find((k) => worldOf(system, k) === w) ?? {})
    look(part * 0.6)
    expect(s.stay.finds.scanned(slot, w.moon)).toBe(false)
    look(part)
    expect(s.stay.finds.scanned(slot, w.moon)).toBe(true)
    expect(s.lore.state.kinds.some((k) => k.startsWith('sky/'))).toBe(true)
    page.page.dispatchEvent(new Event('pagehide'))
    expect(awake(placed()).stay.finds.scanned(slot, w.moon)).toBe(true)
  })
})

describe('how he steers', () => {
  test('with the mouse until a key steers, and with the mouse again when it moves', () => {
    const { input } = awake()
    const key = (code: string) => page.page.dispatchEvent(Object.assign(new Event('keydown'), { code }))
    const move = (x: number) => page.page.dispatchEvent(Object.assign(new Event('mousemove'), { clientX: x, clientY: 0 }))
    move(100)
    key('KeyQ')
    expect(input.byMouse).toBe(false)
    input.mouse = true
    move(101)
    move(140)
    expect(input.byMouse).toBe(true)
    move(100)
    key('KeyW')
    expect(input.byMouse).toBe(false)
    move(100.5)
    expect(input.byMouse).toBe(false)
    move(140)
    expect(input.byMouse).toBe(true)
    expect(input.down('KeyW')).toBe(1)
    page.page.dispatchEvent(new Event('blur'))
    expect(input.down('KeyW')).toBe(0)
  })
})

test('on foot the nearest water is shown from afar once her air is low, and only then', () => {
  const s = landed()
  const seen = (air: number) => {
    s.needs.air = air
    const cues = new GroundCues(s.land, s.input, () => undefined)
    cues.step(1 / 60)
    return cues.cues().find((k) => k.act === 'scoop')
  }
  const { pilot } = s.land.afoot
  pilot.goal = null
  expect(seen(0.9)).toBeUndefined()
  const cue = seen(0.3)
  expect(cue?.far).toBe(true)
  /* It asks for him only once his first mending is over, or with his last air. */
  expect(seen(0.12)?.need).toBeUndefined()
  expect(seen(0.05)?.need).toBeUndefined()
  expect(seen(0.02)?.need).toBe('soon')
  s.lore.did('weld')
  expect(seen(0.12)?.need).toBeUndefined()
  s.lore.did('rise')
  expect(seen(0.12)?.need).toBe('soon')
  const { here } = s.land
  expect(Math.hypot((cue?.x ?? 0) - here.x(pilot.col), (cue?.y ?? 0) - here.y(pilot.row, pilot.col))).toBeGreaterThan(10)
  const { folk } = s.land.villages
  const one = { hidden: false, bears: null, col: pilot.col + 40, row: pilot.row, looks: { child: false } } as unknown as Person
  Object.defineProperty(folk, 'all', { configurable: true, get: () => [one] })
  expect(seen(0.3)).toBeUndefined()
  Object.assign(one, { col: pilot.col + 300 })
  expect(seen(0.3)).toBeDefined()
  Object.assign(one, { bears: { kind: 'jar', shape: 0, id: 990 } })
  expect(seen(0.3)).toBeUndefined()
  Reflect.deleteProperty(folk, 'all')
  expect(seen(0.3)?.clear?.length).toBeGreaterThan(0)
  s.land.works.bench.water = () => null
  expect(seen(0.3)).toBeUndefined()
})

describe('what he wears and what he has done', () => {
  test('come back with a kept Story, reach the ground under him, and are written down again', () => {
    const gear = { worn: { hand: 'torch', belly: 'hooks' }, stage: { torch: 2 }, hatch: ['saw'] }
    const deeds = [{ ground: { sysId: 1, slot: 0, moon: -1, spot: 7 }, col: 3, row: 4, what: 'hurt' as const, by: 'pilot' as const, year: 12, size: 3 }]
    const s = awake({ ...storyAt(found), gear, deeds })
    const { land } = s.stay.landings
    /* The hooks are built into her: worn all the same, and not written down. */
    const written = { ...gear, worn: { hand: 'torch' } }
    expect(land.works.hands.gear.at('belly')).toBe('hooks')
    expect(land.works.hands.gear.state).toEqual(written)
    expect(land.deeds.state).toEqual(deeds)
    page.page.dispatchEvent(new Event('pagehide'))
    expect(placed()).toMatchObject({ deeds })
    expect((placed() as { gear: unknown }).gear).toEqual(written)
  })
})
