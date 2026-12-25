import { describe, expect, test } from 'bun:test'
import { PairBook, type OwnView, type Passing } from '../src/app/pairBook'
import { PART_S } from '../src/app/pairBook.constants'
import { heirBody, heirOf } from '../src/app/focus'
import { StarHeirs } from '../src/app/starHeirs'
import type { SimEvent } from '../src/engine/events'
import { Camera } from '../src/render/camera'
import { DEATH_S } from '../src/render/death.constants'
import { follow } from '../src/render/deathHomes'
import { DeathStore, type DeathEffect } from '../src/render/deathStore'
import { GO_S } from '../src/render/linger.constants'
import { bodyPlaceInto, strayAt } from '../src/render/strays'
import { Kind } from '../src/sim/bodies'
import { regimeOf } from '../src/systems/binary'
import type { SunIndex } from '../src/systems/pairStars'

const SEED = 3
const ZOOM = 60
const WALL = 1 / 60
const HEIR = 900
const HOLE = 901
const SEP = 120

const idAfter = (from: number): number => {
  for (let id = from; ; id++) {
    if (regimeOf(SEED, id) === 'wide') {
      return id
    }
  }
}
const ID = idAfter(10)
const OTHER = idAfter(ID + 1)

interface Body {
  id: number
  x?: number
  y?: number
  stage?: number
  kind?: number
}

function viewOf(bodies: readonly Body[]): OwnView {
  const n = bodies.length
  return {
    count: n,
    kind: Uint8Array.from(bodies, (b) => b.kind ?? Kind.Star),
    x: Float64Array.from(bodies, (b) => b.x ?? 0),
    y: Float64Array.from(bodies, (b) => b.y ?? 0),
    radius: new Float64Array(n).fill(0.5),
    mass: new Float64Array(n).fill(20),
    id: Int32Array.from(bodies, (b) => b.id),
    flags: new Uint8Array(n),
    age: new Float64Array(n).fill(100),
    life: new Float64Array(n).fill(0.3),
    pairStage: Uint8Array.from(bodies, (b) => b.stage ?? 0),
    pairMassA: new Float64Array(n).fill(14),
    pairMassB: new Float64Array(n).fill(6),
    pairSep: Float64Array.from(bodies, (b) => (b.stage ? SEP : 0)),
  }
}

function scene(...bodies: Body[]) {
  const camera = new Camera()
  camera.setView(400, 260)
  camera.place(0, 0, ZOOM)
  const book = new PairBook()
  let t = 0
  const tick = (now: readonly Body[], moves = true): OwnView => {
    const view = viewOf(now)
    t += moves ? 1 : 0
    book.step(view, camera, { seed: SEED, t, wall: WALL, still: false, chosen: ID })
    return view
  }
  const first = tick(bodies)
  const star = (id: number, sun: SunIndex) => {
    const at = book.of(id)?.places
    const i = Array.from(first.id ?? []).indexOf(id)
    const { bodyX = 0, bodyY = 0 } = book.of(id) as unknown as { bodyX?: number; bodyY?: number }
    return i < 0 || at === undefined ? { x: NaN, y: NaN } : sun === 0 ? { x: bodyX + at.ax, y: bodyY + at.ay } : { x: bodyX + at.bx, y: bodyY + at.by }
  }
  const note = (e: Record<string, unknown>) => book.note({ time: 1, x: 0, y: 0, ...e } as unknown as SimEvent) as unknown as { x: number; y: number }
  return { camera, book, tick, star, note, first }
}

const placeOf = (view: OwnView, i: number) => ({ ...bodyPlaceInto({ x: 0, y: 0 }, view, i) })
const near = (a: { x: number; y: number }, b: { x: number; y: number }, digits = 9) => {
  expect(a.x).toBeCloseTo(b.x, digits)
  expect(a.y).toBeCloseTo(b.y, digits)
}
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) * ZOOM
const FRAMES = Math.ceil(PART_S / WALL) + 2

describe('the last death of a pair', () => {
  /* The first star is a dwarf (stage 3), and the second dies. */
  test('blast, remnant, dwarf and worlds all go on from where they were', () => {
    const s = scene({ id: ID, stage: 3 })
    const [A, B, worlds] = [s.star(ID, 0), s.star(ID, 1), { x: s.first.x[0], y: s.first.y[0] }]
    near(s.note({ type: 'starDied', id: ID, remnantId: HEIR, end: 'whiteDwarf' }), B)
    expect(s.book.passing).toEqual({ id: ID, to: HEIR, at: 1 })
    const view = s.tick([{ id: HEIR, x: 0.3, y: 0.1 }], false)
    near({ x: view.x[0], y: view.y[0] }, worlds)
    near(placeOf(view, 0), B)
    const [ghost] = strayAt(view, 0)?.ghosts ?? []
    expect(ghost).toMatchObject({ sun: 0, dwarf: true })
    near({ x: view.x[0] + ghost.dx, y: view.y[0] + ghost.dy }, A)
    let [then, largest] = [placeOf(view, 0), 0]
    for (let k = 0; k < FRAMES; k++) {
      const next = s.tick([{ id: HEIR, x: 0.3, y: 0.1 }])
      largest = Math.max(largest, gap(placeOf(next, 0), then))
      then = placeOf(next, 0)
    }
    expect(largest).toBeLessThan((gap(A, B) / FRAMES) * 2)
    near(then, { x: 0.3, y: 0.1 })
    expect(s.book.strays.size).toBe(0)
  })

  test('with reduced motion all are there at once', () => {
    const s = scene({ id: ID, stage: 3 })
    s.note({ type: 'starDied', id: ID, remnantId: HEIR })
    const view = viewOf([{ id: HEIR }])
    s.book.step(view, s.camera, { seed: SEED, t: 9, wall: WALL, still: true, chosen: -1 })
    near(placeOf(view, 0), { x: 0, y: 0 })
    expect(s.book.strays.size).toBe(0)
  })

  /* A supernova breaks the pair, and the star that is left dies in the same frame. */
  test('a pair that broke is forgotten: the death of the star left is not its second', () => {
    const s = scene({ id: ID, stage: 1 })
    s.note({ type: 'starDied', id: ID, which: 0, remnantId: HEIR })
    s.note({ type: 'pairBroken', id: ID, cause: 'supernova', lost: 0 })
    expect(s.note({ type: 'starDied', id: ID, remnantId: HOLE })).toMatchObject({ x: 0, y: 0 })
    expect(s.book.passing).toBeNull()
  })

  test('a lone star that dies is not a pair that ends', () => {
    const s = scene({ id: ID })
    expect(s.note({ type: 'starDied', id: ID, remnantId: HEIR })).toMatchObject({ x: 0, y: 0 })
    expect(s.book.passing).toBeNull()
  })
})

describe('a Type Ia', () => {
  test('hands the worlds over to the star that is left without a step', () => {
    const s = scene({ id: ID, stage: 4 })
    const [A, B, worlds] = [s.star(ID, 0), s.star(ID, 1), { x: s.first.x[0], y: s.first.y[0] }]
    near(s.note({ type: 'typeIa', id: ID, core: 5 }), A)
    s.note({ type: 'pairBroken', id: ID, cause: 'typeIa', lost: 0 })
    let view = s.tick([{ id: ID }], false)
    near({ x: view.x[0], y: view.y[0] }, worlds)
    near(placeOf(view, 0), B)
    let largest = 0
    for (let k = 0; k < FRAMES; k++) {
      const next = s.tick([{ id: ID }])
      largest = Math.max(largest, gap({ x: next.x[0], y: next.y[0] }, { x: view.x[0], y: view.y[0] }))
      view = next
    }
    expect(gap(A, B)).toBeGreaterThan(50)
    expect(largest).toBeLessThan((gap(worlds, { x: 0, y: 0 }) / FRAMES) * 2 + 0.01)
    near({ x: view.x[0], y: view.y[0] }, { x: 0, y: 0 })
  })

  test('leaves its cloud where the dwarf was, going along with the star that is left', () => {
    const s = scene({ id: ID, stage: 4 })
    const [A, B] = [s.star(ID, 0), s.star(ID, 1)]
    const burst = s.note({ type: 'typeIa', id: ID, core: 5 })
    s.note({ type: 'pairBroken', id: ID, cause: 'typeIa', lost: 0 })
    const ride = { x: burst.x, y: burst.y, bodyId: ID, off: 'here' as const, index: -1, home: null, tiedTo: -1, atX: 0, atY: 0 }
    const own = { ...ride, off: null }
    for (let k = 0; k < FRAMES; k++) {
      const view = s.tick([{ id: ID }], k > 0)
      follow([ride, own], view, s.camera, () => undefined)
      const star = placeOf(view, 0)
      near({ x: ride.x - star.x, y: ride.y - star.y }, { x: A.x - B.x, y: A.y - B.y }, 6)
      near(own, star, 6)
    }
  })
})

describe('the older nebula at a pair', () => {
  const death = (at: Partial<DeathEffect>): DeathEffect => ({ kind: 'death', x: 0, y: 0, born: 0, duration: DEATH_S, shape: 'ring', seed: 5, mass: 16, bodyId: ID, fast: false, ...at })
  const run = (store: DeathStore, from: number, to: number) => {
    for (let t = from; t < to; t += WALL) {
      store.update(t, () => 30)
    }
  }

  test('fades when the dwarf it is round bursts, and the new cloud stays', () => {
    const store = new DeathStore()
    store.add(death({ seed: 5 }))
    run(store, 0, 1)
    store.add(death({ seed: 6, shape: 'ia', beside: true }))
    expect(store.list.map((s) => [s.death.seed, s.chosen, s.presence])).toEqual([[5, false, 1], [6, true, 1]])
    run(store, 1, 1 + GO_S / 2)
    expect(store.list[0].presence).toBeCloseTo(0.5, 1)
    expect(store.list[1].presence).toBe(1)
    run(store, 1 + GO_S / 2, 2 + GO_S)
    expect(store.list.map((s) => s.death.seed)).toEqual([6])
  })

  test('goes along with the body the last death leaves', () => {
    const store = new DeathStore()
    store.add(death({ seed: 5 }))
    store.add(death({ seed: 6, bodyId: HEIR, was: ID }))
    expect(store.list.map((s) => [s.death.seed, s.bodyId, s.off])).toEqual([[5, HEIR, 'here'], [6, HEIR, null]])
  })
})

describe('a pair that runs into something', () => {
  test('two pairs become one body: all four stars go over to it', () => {
    const s = scene({ id: ID, stage: 1 }, { id: OTHER, stage: 1, x: 1.5 })
    const A = s.star(ID, 0)
    s.note({ type: 'starCollision', aId: ID, bId: OTHER, heavyId: ID, remnantId: HEIR })
    expect(s.book.passing).toEqual({ id: ID, to: HEIR, at: 0 })
    const view = s.tick([{ id: HEIR, x: 0.7 }], false)
    near(placeOf(view, 0), A)
    expect(strayAt(view, 0)?.ghosts.length).toBe(3)
  })

  test('two that leave nothing fall together where they met', () => {
    const s = scene({ id: ID, stage: 1 }, { id: OTHER, stage: 1, x: 1.5 })
    const A = s.star(ID, 0)
    s.note({ type: 'starCollision', x: 0.7, y: 0.2, aId: ID, bId: OTHER, heavyId: ID, remnantId: -1 })
    expect(s.book.passing).toBeNull()
    s.tick([], false)
    const [first] = s.book.gone
    near({ x: first.dx, y: first.dy }, A)
    expect(s.book.gone.length).toBe(4)
    for (let k = 0; k < FRAMES; k++) {
      s.tick([])
    }
    expect(s.book.gone.length).toBe(0)
  })

  test('a black hole draws both in, and stays where it is', () => {
    const s = scene({ id: ID, stage: 1 }, { id: HOLE, kind: Kind.BlackHole, x: 1 })
    const disc = (v: OwnView, i: number) => strayAt(v, i)?.ghosts.map((g) => g.disc) ?? []
    s.note({ type: 'blackHoleCapture', holeId: HOLE, starId: ID, tidal: false })
    const hole = [{ id: HOLE, kind: Kind.BlackHole, x: 1 }]
    const [first] = [disc(s.tick(hole, false), 0)]
    expect(first.length).toBe(2)
    for (let k = 0; k < FRAMES / 2; k++) {
      const view = s.tick(hole)
      near(placeOf(view, 0), { x: 1, y: 0 })
      disc(view, 0).forEach((d, i) => expect(d).toBeLessThanOrEqual(first[i]))
    }
  })
})

describe('who the choice goes to when a pair becomes one body', () => {
  function heirs(over: { sun?: SunIndex | null; planet?: number | null; kind?: number; chosen?: number }) {
    const calls: string[] = []
    const passing: Passing = { id: 7, to: 90, at: 1 }
    const { sun = null, planet = null, kind = Kind.WhiteDwarf, chosen = 7 } = over
    new StarHeirs({
      intake: { pairs: { passing } },
      client: { latest: { id: Int32Array.of(90), kind: Uint8Array.of(kind), sysId: Int32Array.of(kind === Kind.WhiteDwarf ? 7 : 0), count: 1 } as never },
      selector: { sun, planet, snapshot: () => ({ star: chosen, planet, following: true, galaxy: null }), passTo: (id: number) => calls.push(`to ${id}`), dropSun: () => calls.push('drop') } as never,
      cam: { passFocus: (id: number, s: number | null, to: number) => calls.push(`focus ${id}:${s}>${to}`) } as never,
      closeUp: { passGoal: (id: number, to: number) => calls.push(`goal ${id}>${to}`), easeToCap: (over = false) => calls.push(over ? 'fly' : 'stay'), worlds: { passAll: () => {} } } as never,
    }).note({ type: 'starDied', time: 0, id: 7, remnantId: 90, x: 0, y: 0 } as unknown as SimEvent)
    return calls
  }

  test('from the star that died the view goes on, from the dwarf or the pair it goes over', () => {
    expect(heirs({ sun: 1 })).toEqual(['to 90', 'focus 7:1>90', 'goal 7>90', 'stay'])
    expect(heirs({ sun: 0 })).toEqual(['to 90', 'focus 7:null>90', 'goal 7>90', 'fly'])
    expect(heirs({})).toEqual(['to 90', 'focus 7:null>90', 'goal 7>90', 'fly'])
  })

  test('a world stays chosen where the new body keeps its worlds', () => {
    expect(heirs({ planet: 2 })).toEqual(['to 90', 'focus 7:1>90', 'goal 7>90', 'stay'])
    expect(heirs({ planet: 2, kind: Kind.NeutronStar })).toEqual([])
    expect(heirs({ planet: 2, chosen: 8 })).toEqual([])
  })

  /* The body the pair became has run into another star before the page saw the frame. */
  function chain(then: Record<string, unknown>[]) {
    const calls: string[] = []
    const pairs = { passing: null as Passing | null }
    const h = new StarHeirs({
      intake: { pairs },
      client: { latest: { id: Int32Array.of(92), kind: Uint8Array.of(Kind.Star), sysId: Int32Array.of(92), count: 1 } as never },
      selector: { sun: 1, planet: null, snapshot: () => ({ star: 7, planet: null, following: true, galaxy: null }), passTo: (id: number) => calls.push(`to ${id}`), dropSun: () => calls.push('drop') } as never,
      cam: { passFocus: (id: number, s: number | null, to: number) => calls.push(`focus ${id}:${s}>${to}`) } as never,
      closeUp: { passGoal: (id: number, to: number) => calls.push(`goal ${id}>${to}`), easeToCap: (over = false) => calls.push(over ? 'fly' : 'stay'), worlds: { passAll: () => {} } } as never,
    })
    pairs.passing = { id: 7, to: 90, at: 1 }
    h.note({ type: 'starCollision', time: 0, aId: 7, bId: 8, heavyId: 7, remnantId: 90, x: 0, y: 0 } as unknown as SimEvent)
    pairs.passing = null
    for (const event of then) {
      h.note({ time: 0, x: 0, y: 0, ...event } as unknown as SimEvent)
    }
    return calls
  }

  test('a body used up in the same frame hands the choice on to what became of it', () => {
    const hit = (aId: number, bId: number, remnantId: number) => ({ type: 'starCollision', aId, bId, heavyId: aId, remnantId })
    const passed = ['to 92', 'focus 7:null>92', 'goal 7>92', 'fly']
    expect(chain([hit(90, 5, 92)])).toEqual(passed)
    expect(chain([hit(3, 4, 93), hit(5, 90, 91), hit(91, 6, 92), hit(92, 1, 94)])).toEqual(passed)
    expect(chain([{ type: 'blackHoleCapture', starId: 90, holeId: 92 }])).toEqual(passed)
    expect(chain([hit(90, 5, -1)])).toEqual([])
    expect(chain([])).toEqual([])
  })

  test('the focus on a world or a moon goes along by name', () => {
    const moon = { starId: 7, planetIndex: 2, moonIndex: 1 }
    expect(heirBody(moon, 7, 90)).toEqual({ starId: 90, planetIndex: 2, moonIndex: 1 })
    expect(heirBody(moon, 7, 7)).toBe(moon)
    expect(heirOf({ kind: 'body', body: moon }, 7, 90)).toEqual({ kind: 'body', body: { ...moon, starId: 90 } })
    expect(heirBody({ starId: 7, planetIndex: null, moonIndex: null, sun: 1 }, 7, 90)).toEqual({ starId: 90, planetIndex: null, moonIndex: null })
  })

  test('on a world torn away it goes over to that one, from its moons too, and from no other', () => {
    const alone = { starId: 90, planetIndex: null, moonIndex: null }
    expect(heirBody({ starId: 7, planetIndex: 2, moonIndex: null }, 7, 90, 2)).toEqual(alone)
    expect(heirBody({ starId: 7, planetIndex: 2, moonIndex: 1 }, 7, 90, 2)).toEqual(alone)
    for (const other of [{ starId: 7, planetIndex: 3, moonIndex: null }, { starId: 7, planetIndex: null, moonIndex: null }, { starId: 8, planetIndex: 2, moonIndex: null }]) {
      expect(heirBody(other, 7, 90, 2)).toBe(other)
    }
    expect(heirOf({ kind: 'body', body: { starId: 7, planetIndex: 2, moonIndex: 1 } }, 7, 90, 2)).toEqual({ kind: 'body', body: alone })
    const star = { kind: 'star', id: 7, sun: 1 } as const
    expect(heirOf(star, 7, 90, 2)).toBe(star)
  })
})
