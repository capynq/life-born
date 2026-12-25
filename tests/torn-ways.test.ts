import { beforeEach, describe, expect, test } from 'bun:test'
import { CameraControl } from '../src/app/cameraControl'
import { CloseUp } from '../src/app/closeUp'
import { PairBook, type OwnView } from '../src/app/pairBook'
import { PART_S } from '../src/app/pairBook.constants'
import { EventsPhase } from '../src/app/phases/eventsPhase'
import { SystemWorlds } from '../src/app/systemWorlds'
import { noteTorn, type TornWorldDeps } from '../src/app/tornWorld'
import type { SimEvent } from '../src/engine/events'
import { GAPS_OPEN } from '../src/render/birthDisc/disc.constants'
import { fillLoneDiscs, loneDiscOf } from '../src/render/birthDisc/loneBook'
import { drawStarlitBall, onLoneDisc } from '../src/render/birthDisc/loneDraw'
import { discPlaceOf } from '../src/render/birthDisc/discPlace'
import { fillDiscs } from '../src/render/birthDisc/discBook'
import { Camera } from '../src/render/camera'
import { rogueActor, rogueKey } from '../src/render/closeRogue'
import { CloseRigs } from '../src/render/closeRigs'
import { planetKey } from '../src/render/closeSceneDraw'
import { Framebuffer } from '../src/render/framebuffer'
import { drawnPlanetPx } from '../src/render/planetSize'
import { MemberYield } from '../src/render/memberYield'
import { drawBodies } from '../src/render/sceneBodies'
import { MapHoles } from '../src/render/sceneHoles'
import { lostWorldPx } from '../src/render/smallBodies'
import { bodyPlaceInto } from '../src/render/strays'
import { Kind } from '../src/sim/bodies'
import { drawnOffsetInto, effectiveSpec } from '../src/systems'
import { regimeOf } from '../src/systems/binary'
import type { BodyView } from '../src/render/view'
import { bornFor, giant, id, NOW, ROGUE, SEED, star, system, torn, viewOf, type Row } from './helpers/tornRows'

const STEP = 1 / 60
const SPEED = 9
const LEFT = 99
const ZOOM = 60
/* Where its star stands as it is torn away, far from the middle of the world. */
const AT = { x: 41, y: -17 }
const HOST = ((): number => {
  for (let k = 10; ; k++) {
    if (regimeOf(SEED, k) === 'wide') {
      return k
    }
  }
})()
const orbit = effectiveSpec(system, 0, 0).planets.find(({ index }) => index === giant.index)!
const offAt = (t: number): { dx: number; dy: number } => drawnOffsetInto({ dx: 0, dy: 0 }, orbit.x, orbit.e, orbit.omega, orbit.m0, orbit.period, t)
const FAR = 4

const event = (more: Record<string, unknown> = {}): SimEvent => ({ type: 'planetStripped', time: 0, sysId: id, index: giant.index, rogueId: ROGUE, cause: 'pass', ...AT, ...more }) as unknown as SimEvent

/* A page with a star and its giant in view, as far as a torn world meets it. */
function page(columns: Partial<BodyView> = {}) {
  const book = new PairBook()
  const camera = new Camera()
  camera.setView(400, 260)
  camera.place(AT.x, AT.y, ZOOM)
  let t = NOW
  const passed: unknown[][] = []
  const deps = {
    client: { latest: null as unknown },
    intake: { drawn: null as { systemTime: number; pick: BodyView } | null, pairs: book },
    lookup: { hostAt: () => effectiveSpec(system, 0, 0) },
    closeUp: { worlds: { passOn: (...of: unknown[]) => passed.push(of) } },
  }
  /* `clock` is 0 while the game is paused; the wall goes on. */
  const tick = (rows: readonly Partial<Row>[], clock = STEP): OwnView => {
    const view = { ...viewOf(rows), ...columns } as OwnView
    t += clock
    book.step(view, camera, { seed: SEED, t, wall: STEP, still: false, chosen: ROGUE })
    deps.intake.drawn = { systemTime: t, pick: view }
    return view
  }
  const tear = (rows: readonly Partial<Row>[], e = event()): void => {
    deps.client.latest = viewOf(rows)
    noteTorn(deps as unknown as TornWorldDeps, e)
  }
  return { book, tick, tear, passed, now: () => t }
}

const placeOf = (view: OwnView, i: number) => ({ ...bodyPlaceInto({ x: 0, y: 0 }, view, i) })
const gap = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y)
const FRAMES = Math.ceil(PART_S / STEP) + 3

describe('the way out of its system', () => {
  test('it sets out from where it was drawn beside its star, which goes on while the frames hold it still, and never jumps', () => {
    const p = page()
    const late = 5
    const hostAt = (k: number): number => AT.x + SPEED * k * STEP
    p.tick([star({ ...AT })])
    const off = offAt(p.now())
    const born = { x: hostAt(late) + off.dx * FAR, y: AT.y + off.dy * FAR }
    p.tear([star({ x: hostAt(late), y: AT.y }), torn(born)])
    expect(p.passed).toEqual([[id, giant.index, ROGUE]])
    const held = (k: number) => {
      const view = p.tick([star({ x: hostAt(k), y: AT.y }), torn({ x: born.x + Math.max(0, k - late) * 14 * STEP, y: born.y })])
      return placeOf(view, 1)
    }
    let last = held(1)
    expect(last.x).toBeCloseTo(hostAt(1) + off.dx, 9)
    expect(last.y).toBeCloseTo(AT.y + off.dy, 9)
    const most = 1.5 * Math.hypot(off.dx, off.dy) * (FAR + 1) * (STEP / PART_S) + (SPEED + 14) * STEP
    for (let k = 2; k < FRAMES + 2; k++) {
      const now = held(k)
      expect(gap(now, last)).toBeLessThan(most)
      last = now
    }
    expect(last.x).toBeCloseTo(born.x + (FRAMES + 1 - late) * 14 * STEP, 6)
    expect(last.y).toBeCloseTo(born.y, 6)
  })

  test('at a slow clock, where no frame moves it for minutes, it is on its way at once and does not hop when it moves', () => {
    const p = page()
    const host = star({ ...AT })
    p.tick([host])
    const off = offAt(p.now())
    const born = { x: AT.x + off.dx * FAR, y: AT.y + off.dy * FAR }
    p.tear([host, torn(born)])
    const whole = gap(born, { x: AT.x + off.dx, y: AT.y + off.dy })
    const frames = Array.from({ length: FRAMES }, () => placeOf(p.tick([host, torn(born)]), 1))
    expect(gap(frames[0], born)).toBeCloseTo(whole, 6)
    expect(gap(frames[Math.round(FRAMES / 2)], born)).toBeLessThan(0.55 * whole)
    expect(gap(frames[FRAMES - 1], born)).toBeLessThan(1e-9)
    p.tear([host, torn(born)])
    let last = placeOf(p.tick([host, torn(born)]), 1)
    for (let k = 1; k < FRAMES; k++) {
      const now = placeOf(p.tick([host, torn({ x: born.x + (k >= 60 ? 0.001 : 0), y: born.y })]), 1)
      expect(gap(now, last)).toBeLessThan((2 * whole * STEP) / PART_S)
      last = now
    }
  })

  test('it stands while the game is paused, however long, and goes on from there', () => {
    const p = page()
    const host = star({ ...AT })
    p.tick([host])
    const off = offAt(p.now())
    const rows = [host, torn({ x: AT.x + off.dx * FAR, y: AT.y + off.dy * FAR })]
    p.tear(rows)
    let last = placeOf(p.tick(rows), 1)
    for (let k = 0; k < FRAMES / 3; k++) {
      last = placeOf(p.tick(rows), 1)
    }
    const stands = last
    for (let k = 0; k < 2 * FRAMES; k++) {
      expect(gap(placeOf(p.tick(rows, 0), 1), stands)).toBeLessThan(1e-9)
    }
    const next = [p.tick(rows), p.tick(rows)].map((view) => gap(placeOf(view, 1), stands))
    expect(next[1]).toBeGreaterThan(next[0])
    expect(next[1]).toBeLessThan(0.1 * gap(stands, rows[1] as { x: number; y: number }))
  })

  test('from the first picture it moves in by itself its star no longer draws it along', () => {
    const p = page()
    p.tick([star({ ...AT })])
    const off = offAt(p.now())
    const born = { x: AT.x + off.dx * FAR, y: AT.y + off.dy * FAR }
    p.tear([star({ ...AT }), torn(born)])
    const at = (host: number, moved: number) => placeOf(p.tick([star({ x: AT.x + host, y: AT.y }), torn({ x: born.x + moved, y: born.y })]), 1)
    const first = at(0, 0)
    expect(at(1, 0).x - first.x).toBeGreaterThan(0.9)
    const own = at(1, 0.01)
    expect(gap(at(9, 0.02), own)).toBeLessThan(0.5)
  })

  test.each([
    ['its star blew up', 'supernova', [{ id: LEFT, sysId: -1, kind: Kind.NeutronStar }]],
    ['its star ran into a heavier one', 'merger', [{ id: LEFT, sysId: 5 }]],
    ['a black hole took its star', 'swallowed', [{ id: LEFT, sysId: -1, kind: Kind.BlackHole }]],
    ['its star is gone and nothing is left', 'merger', []],
  ])('it sets out from where it was last drawn, with its globe, when %s', (_, cause, left) => {
    const p = page()
    p.tick([star({ ...AT })])
    const off = offAt(p.now())
    const ahead = { x: AT.x + 1.5, y: AT.y - 0.5 }
    const born = { x: ahead.x + off.dx * FAR, y: ahead.y + off.dy * FAR }
    const rows = [...left.map((row) => ({ ...row, ...ahead })), torn(born)]
    p.tear(rows, event({ cause }))
    expect(p.passed).toEqual([[id, giant.index, ROGUE]])
    let last = { x: AT.x + off.dx, y: AT.y + off.dy }
    const whole = gap(born, last)
    for (let k = 0; k < FRAMES; k++) {
      const view = p.tick(rows)
      const now = placeOf(view, rows.length - 1)
      expect(gap(now, { x: view.x[rows.length - 1], y: view.y[rows.length - 1] })).toBeLessThan(1e-9)
      expect(gap(now, last)).toBeLessThan(k === 0 ? 1e-9 : (1.6 * whole * STEP) / PART_S)
      last = now
    }
    expect(gap(last, born)).toBeLessThan(1e-9)
  })

  test('from a pair it sets out round the middle its worlds were drawn round', () => {
    const p = page({ pairStage: [1, 0], pairMassA: [14, 0], pairMassB: [6, 0], pairSep: [120, 0], radius: [0.5, 0.01], life: [0.3, 0.3] })
    const host = star({ id: HOST, ...AT })
    const middle = { x: 0, y: 0 }
    for (let k = 0; k < 3; k++) {
      const view = p.tick([host])
      Object.assign(middle, { x: view.x[0], y: view.y[0] })
    }
    expect(gap(middle, AT) * ZOOM).toBeGreaterThan(3)
    const off = offAt(p.now())
    const born = torn({ x: AT.x + off.dx * FAR, y: AT.y + off.dy * FAR })
    p.tear([host, born])
    expect(gap(placeOf(p.tick([host, born]), 1), { x: middle.x + off.dx, y: middle.y + off.dy }) * ZOOM).toBeLessThan(0.5)
  })

  test('from a pair one star of which blew up it sets out from where it was drawn, wherever the star that is left is set down', () => {
    const columns: Partial<BodyView> = { pairStage: [1, 0], pairMassA: [14, 0], pairMassB: [6, 0], pairSep: [120, 0], radius: [0.5, 0.01], life: [0.3, 0.3] }
    for (const order of ['pair', 'world']) {
      Object.assign(columns, { pairStage: [1, 0] })
      const p = page(columns)
      const middle = { x: 0, y: 0 }
      for (let k = 0; k < 3; k++) {
        const view = p.tick([star({ id: HOST, ...AT })])
        Object.assign(middle, { x: view.x[0], y: view.y[0] })
      }
      const off = offAt(p.now())
      const rows = [star({ id: HOST, x: AT.x + 2, y: AT.y + 2 }), torn({ x: AT.x + off.dx * FAR, y: AT.y + off.dy * FAR })]
      Object.assign(columns, { pairStage: [0, 0] })
      const ends = (): unknown => p.book.note({ type: 'pairBroken', time: 0, id: HOST, ...AT, cause: 'supernova', regime: 'wide', lost: 1 } as unknown as SimEvent)
      if (order === 'pair') {
        ends()
      }
      p.tear(rows, event({ cause: 'supernova' }))
      if (order === 'world') {
        ends()
      }
      let last = { x: middle.x + off.dx, y: middle.y + off.dy }
      const whole = gap(rows[1] as { x: number; y: number }, last)
      for (let k = 0; k < FRAMES; k++) {
        const now = placeOf(p.tick(rows), 1)
        expect(gap(now, last)).toBeLessThan(k === 0 ? 0.5 / ZOOM : (1.6 * whole * STEP) / PART_S)
        last = now
      }
    }
  })

  test('nothing is set out for one that is no more, or whose star was never drawn', () => {
    const p = page()
    p.tick([])
    p.tear([torn()])
    p.tick([star()])
    p.tear([star(), torn()], event({ rogueId: null }))
    p.tear([star()])
    expect(p.passed).toEqual([])
    expect(placeOf(p.tick([star(), torn({ x: 5 })]), 1)).toEqual({ x: 5, y: 0 })
  })

  test('the page hears of it with every other event', () => {
    const p = page()
    const set: unknown[][] = []
    p.tick([star()])
    const quiet = { noteEvent: () => {} }
    const latest = viewOf([star(), torn()])
    const phase = new EventsPhase({
      client: { latest, drainEvents: () => [event()] },
      intake: { drawn: { systemTime: NOW, pick: viewOf([star()]) }, pairs: { passing: null, note: (e: SimEvent) => e, setOut: (...of: unknown[]) => set.push(of) } },
      scene: { effects: { add: () => {} }, cloudLevel: 'off' },
      lookup: { hostAt: () => effectiveSpec(system, 0, 0) },
      closeUp: { worlds: { passOn: () => {} } },
      galaxyWatch: quiet,
      lifeWatch: quiet,
      civs: quiet,
      civPage: { ...quiet, stepWatch: () => {} },
      hand: quiet,
      feedWiring: quiet,
    } as never)
    phase.playEvents({ at: 0, realTime: 0 } as never)
    expect(set.map(([of]) => of)).toEqual([ROGUE])
  })
})

describe('who goes along with it', () => {
  test('its globe', () => {
    const rigs = new CloseRigs()
    const worlds = new SystemWorlds(rigs, () => null, () => 0)
    const kept = { ready: true } as never
    ;(rigs as unknown as { rigs: Map<string, unknown> }).rigs.set(planetKey(id, 2), { rig: kept, asked: 0, since: 0 })
    worlds.passOn(id, 2, ROGUE)
    worlds.passOn(id, 3, ROGUE + 1)
    expect(rigs.peek(rogueKey(ROGUE))).toBe(kept)
    expect(worlds.peek(id, 2)).toBeNull()
    expect(rigs.peek(rogueKey(ROGUE + 1))).toBeNull()
  })

  const world = (planetIndex: number) => ({ starId: id, planetIndex, moonIndex: null })
  const alone = { starId: ROGUE, planetIndex: null, moonIndex: null }

  test('the focus, a flight that leaves it and one on its way to it, and nothing of its sister worlds', () => {
    const cam = Object.create(CameraControl.prototype) as CameraControl
    const inner = cam as unknown as { anchored: unknown; current: { from: unknown; to: unknown } | null }
    const focus = (planet: number) => ({ kind: 'body', body: world(planet) })
    const free = { kind: 'body', body: alone }
    Object.assign(cam, { anchored: focus(2), current: { from: focus(2), to: focus(3) } })
    cam.passFocus(id, null, ROGUE, 3)
    expect(inner.anchored).toEqual(focus(2))
    expect(inner.current).toEqual({ from: focus(2), to: free })
    cam.passFocus(id, null, ROGUE, 2)
    expect(inner.anchored).toBeNull()
    expect(inner.current).toEqual({ from: free, to: free })
    Object.assign(cam, { anchored: focus(2), current: { from: focus(4), to: focus(2) } })
    cam.passFocus(id, null, ROGUE, 5)
    expect(inner).toMatchObject({ anchored: focus(2), current: { from: focus(4), to: focus(2) } })
  })

  test('the body a close-up glides or travels to, and none of its sister worlds', () => {
    const closeUp = Object.create(CloseUp.prototype) as CloseUp
    const inner = closeUp as unknown as { goalBody: unknown; travel: unknown }
    Object.assign(closeUp, { goalBody: world(2), travel: { to: world(3), close: true } })
    closeUp.passGoal(id, ROGUE, 4)
    expect(inner).toMatchObject({ goalBody: world(2), travel: { to: world(3), close: true } })
    closeUp.passGoal(id, ROGUE, 2)
    expect(inner).toMatchObject({ goalBody: alone, travel: { to: world(3), close: true } })
    closeUp.passGoal(id, ROGUE, 3)
    expect(inner).toMatchObject({ goalBody: alone, travel: { to: alone, close: true } })
  })
})

describe('as it is drawn', () => {
  const PART = Math.min(0.55, GAPS_OPEN[1])
  const bornAt = bornFor(PART)
  const view = viewOf([star({ bornAt, ...AT }), torn({ bornAt, x: AT.x - 3, y: AT.y })])

  beforeEach(() => {
    fillDiscs(viewOf([]), NOW, SEED)
    fillLoneDiscs(viewOf([]), NOW, SEED)
    fillDiscs(view, NOW, SEED)
    fillLoneDiscs(view, NOW, SEED)
  })

  test('it is as large as it was beside its star', () => {
    for (const zoom of [150, 400, 900]) {
      const beside = drawnPlanetPx(system, giant, zoom)
      const close = rogueActor({ acquire: () => null } as never, { rogue: { spec: giant, system, index: giant.index, starSeed: 0, light: { x: 0, y: 1 } } as never, starId: ROGUE, cx: 0, cy: 0, zoom, time: NOW, viewLon: 0 })
      expect(lostWorldPx(view, 1, ROGUE, SEED, zoom)).toBeCloseTo(beside, 9)
      expect(close.r).toBeCloseTo(beside, 9)
    }
  })

  test('its moons keep their gaps in its disc', () => {
    const zoom = 900
    const place = discPlaceOf(system, giant, zoom)!
    const { shape, gaps } = place
    expect(gaps.length).toBeGreaterThan(0)
    const at = (share: number): boolean => {
      const far = shape.inner + (shape.outer - shape.inner) * share
      return onLoneDisc(ROGUE, shape.r, zoom, far * Math.cos(shape.lean), far * Math.sin(shape.lean))
    }
    for (const gap of gaps) {
      expect(at(gap.at)).toBe(false)
    }
    const clear = Array.from({ length: 50 }, (_, k) => (k + 0.5) / 50).filter((share) => gaps.every((gap) => Math.abs(gap.at - share) > gap.wide))
    expect(clear.length).toBeGreaterThan(0)
    expect(clear.every(at)).toBe(true)
  })

  test('its ball is lit by its star, and no more once that light has gone', () => {
    const inked = (age: number): number => {
      fillLoneDiscs(viewOf([star({ bornAt, ...AT }), torn({ bornAt, age, x: AT.x - 3, y: AT.y })]), NOW, SEED)
      const fb = new Framebuffer(60, 60)
      drawStarlitBall(fb, ROGUE, { x: 30, y: 30, r: 9, zoom: ZOOM }, NOW, undefined)
      return fb.pixels.filter((ink) => ink !== fb.pixels[0]).length
    }
    expect(inked(0)).toBeGreaterThan(200)
    expect(inked(100)).toBe(0)
    expect(loneDiscOf(ROGUE)?.turned).toBe(1)
  })

  test('the map asks for its own globe while that light lasts', () => {
    const asked: number[] = []
    const camera = new Camera()
    camera.setView(200, 200)
    camera.place(AT.x - 3, AT.y, 900)
    const loneRig = (one: number): null => {
      asked.push(one)
      return null
    }
    const swarms = { of: () => 0, drew: () => false } as never
    drawBodies(new Framebuffer(200, 200), view, camera, { epoch: 'cosmos', time: NOW, realTime: 0, focusStarId: ROGUE, loneRig } as never, 1, 0, 0, SEED, () => 0, new MapHoles(), new MemberYield(), swarms, new Set())
    expect(asked).toEqual([ROGUE])
  })
})
