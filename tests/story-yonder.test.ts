import { describe, expect, test } from 'bun:test'
import { Finds, noFinds, type FindsState } from '../src/story/hands/finds'
import { Needs } from '../src/story/flight/needs'
import { furnish } from '../src/story/hands/yard/yard'
import { bakeGround, clearedBy, layBed } from '../src/story/land/ground/bakeGround'
import { groundWorldOf } from '../src/story/land/ground/groundWorld'
import { landingCell } from '../src/story/land/ground/shore'
import { layWoods } from '../src/story/land/ground/woods'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { MIDDLE, WET } from '../src/story/land/ground/ground.constants'
import type { Ground } from '../src/story/land/ground/ground'
import { Here, type Cell } from '../src/story/land/here'
import { STEP_UP } from '../src/story/land/pilot/pilot.constants'
import { Lands } from '../src/story/land/lands'
import type { Fall, News } from '../src/story/land/ports'
import { Lore } from '../src/story/lore/lore'
import { bakeAges } from '../src/story/land/aboard/ages/bakeAges'
import { M } from '../src/render/closer/mats.constants'
import { TableNoise } from '../src/render/closer/land/noise'
import { CleftPlan } from '../src/story/yonder/ground/cleftPlan'
import { reachOf } from '../src/story/yonder/ground/reach'
import { wreckWorldOf } from '../src/story/play/wreckWorld'
import { cleftWorldOf, withCleft } from '../src/story/yonder/cleftWorld'
import { overEdge } from '../src/story/yonder/edge'
import { CAUGHT, HOOPS_ID, TRAIL_FREE } from '../src/story/yonder/yonder.constants'
import { afootOn, DT } from './helpers/storyAfoot'
import { farOf, groundOf, prepOf, pull } from './helpers/storyCleft'
import { openPage, StillWorker } from './helpers/storyPage'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const CASES = [[77, 30 * 128 + 60, 133, false], [5, 26 * 128 + 3, 200, false], [12, 41 * 128 + 4, 300, true], [10, 20 * 128 + 90, 264, true]] as const
const CLEFTS = CASES.map(([seed, cell, pulls, south]) => ({ pulls, south, seed, cell, g: groundOf('barren', seed, cell, { south, pull: pulls }) }))
const hereOn = (ground: Ground): Here => Object.assign(new Here(), { ground })
const yonderOf = (g: Ground) => {
  if (g.yonder === undefined) {
    throw new Error('no cleft')
  }
  return g.yonder
}

/* Every place he comes to on foot from the landing. */
function walked(g: Ground, from: Cell = MIDDLE): Uint8Array {
  const seen = new Uint8Array(g.w * g.h)
  const here = hereOn(g)
  const todo = [Math.round(from.row) * g.w + Math.round(from.col)]
  seen[todo[0]] = 1
  for (let o = todo.pop(); o !== undefined; o = todo.pop()) {
    const [c, r] = [o % g.w, Math.floor(o / g.w)]
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [x, y] = [c + i, r + j]
      const q = y * g.w + x
      if (x > 6 && y > 20 && x < g.w - 6 && y < g.h - 6 && seen[q] === 0 && !here.lost(x, y) && here.wet(x, y) < WET.deep && here.height(x, y) - here.height(c, r) <= STEP_UP) {
        seen[q] = 1
        todo.push(q)
      }
    }
  }
  return seen
}

/* Places to leap from and to: the islands, and the ground along the edges. */
function places(g: Ground): Cell[] {
  const here = hereOn(g)
  const out: Cell[] = [...yonderOf(g).isles]
  for (let row = 40; row < g.h - 30; row += 14) {
    for (let col = 30; col < g.w - 30; col += 14) {
      const firm = [[0, 0], [8, 0], [-8, 0], [0, 6], [0, -6]].every(([i, j]) => !here.lost(col + i, row + j) && Math.abs(here.height(col + i, row + j) - here.height(col, row)) < STEP_UP)
      if (firm && [[24, 0], [-24, 0], [0, 18], [0, -18]].some(([i, j]) => here.lost(col + i, row + j))) {
        out.push({ col, row })
      }
    }
  }
  return out
}

/* The leaps from one place to another, none longer than `most`. */
function wayBetween(all: Cell[], from: (c: Cell) => boolean, to: Cell, most: number): Cell[] {
  const came = new Map<Cell, Cell | null>(all.filter(from).map((k) => [k, null]))
  const todo = [...came.keys()]
  for (let at = todo.shift(); at !== undefined; at = todo.shift()) {
    if (at === to) {
      const way: Cell[] = []
      for (let k: Cell | null = at; k !== null; k = came.get(k) ?? null) {
        way.unshift(k)
      }
      return way
    }
    for (const k of all) {
      if (!came.has(k) && farOf(at, k) < most) {
        came.set(k, at)
        todo.push(k)
      }
    }
  }
  return []
}

function sprung(g: Ground, at: Cell, pulls: number): ReturnType<typeof afootOn> {
  const s = afootOn(g, { col: at.col, row: at.row })
  s.afoot.springs.leap.pull = pulls
  return s
}

describe('the cleft', () => {
  test('is the same each time, and lies on no other ground', () => {
    const [{ seed, cell, south, pulls, g }] = CLEFTS
    const again = groundOf('barren', seed, cell, { south, pull: pulls })
    expect(again.yonder).toEqual(g.yonder)
    expect(Bun.hash(again.ink.buffer)).toBe(Bun.hash(g.ink.buffer))
    expect(groundOf('barren', seed, cell).yonder).toBeUndefined()
    expect(groundOf('barren', seed, cell).top.every((v) => v >= 0)).toBe(true)
  })

  test('runs another way on another ground', () => {
    const noise = new TableNoise(5)
    const plans = Array.from({ length: 12 }, (_, seed) => new CleftPlan({ south: false, pull: 200 }, seed, noise))
    expect(new Set(plans.map((k) => Math.sign(k.cell(k.lump).col - MIDDLE.col))).size).toBe(2)
    expect(new Set(plans.map((k) => JSON.stringify(k.isles))).size).toBeGreaterThan(8)
  })

  test('bears no stone, nor do its islands and the prints', () => {
    for (const { g } of CLEFTS) {
      const here = hereOn(g)
      const { isles, prints } = yonderOf(g)
      expect(g.stones.length).toBeGreaterThan(5)
      expect(g.stones.filter((k) => here.lost(k.col, k.row) || isles.some((q) => farOf(k, q) < k.r + 12) || prints.some((q) => farOf(k, q) < k.r + 4))).toEqual([])
    }
  })

  test('is as dark in the pictures of a sleep', () => {
    const [{ seed, cell, south, pulls }] = CLEFTS
    const ask = { prep: prepOf('barren', seed), cell, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0, ship: MIDDLE, from: MIDDLE, people: null }
    const dark = [M.crane, M.rubble, M.char, M.ash]
    const shown = (yonder?: { south: boolean; pull: number }): number[] => dark.filter((m) => bakeAges({ ...ask, yonder }).mats.includes(m))
    expect(shown({ south, pull: pulls })).toEqual(dark)
    expect(shown()).toEqual([])
  }, 30000)

  test('cannot be walked across, and leaves room to land and to walk about', () => {
    for (const { g } of CLEFTS) {
      const { isles, hoops, prints } = yonderOf(g)
      const on = walked(g)
      const at = (c: Cell): number => on[Math.round(c.row) * g.w + Math.round(c.col)]
      expect(isles.map(at)).toEqual(isles.map(() => 0))
      expect([hoops, ...prints].map(at)).toEqual([hoops, ...prints].map(() => 1))
      expect(on.reduce((n, v) => n + v, 0)).toBeGreaterThan(g.w * g.h * 0.2)
      const here = hereOn(g)
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2
        expect(here.lost(MIDDLE.col + Math.cos(a) * 60, MIDDLE.row + Math.sin(a) * 45)).toBe(false)
      }
    }
  })

  test('is crossed by leaps: from island to island to the last one and home, and to the far side and home', () => {
    for (const { g, pulls } of CLEFTS) {
      const reach = reachOf(pulls)
      const on = walked(g)
      const near = (c: Cell): boolean => on[Math.round(c.row) * g.w + Math.round(c.col)] === 1
      const all = places(g)
      const { isles } = yonderOf(g)
      const last = isles[isles.length - 1]
      const beyond = all.filter((k) => !near(k) && !isles.includes(k)).sort((a, b) => farOf(a, MIDDLE) - farOf(b, MIDDLE))[0]
      for (const goal of [last, beyond]) {
        const way = wayBetween(all, near, goal, reach + 26)
        expect(way.length).toBeGreaterThan(1)
        const s = sprung(g, way[0], pulls)
        for (const to of [...way.slice(1), ...[...way].reverse().slice(1)]) {
          pull(s, to)
          expect(farOf(s.pilot, to)).toBeLessThan(15)
          expect(hereOn(g).lost(s.pilot.col, s.pilot.row)).toBe(false)
        }
      }
    }
  }, 60000)

  test('gives him back when he leaps short: where he left the ground, with nothing lost', () => {
    for (const { g, pulls } of CLEFTS) {
      const at = yonderOf(g).prints.at(-1) as Cell
      const s = sprung(g, at, pulls)
      const out = { x: 0, y: g.yonder !== undefined && at.row > MIDDLE.row ? 1 : -1 }
      let low = 0
      s.run(0.2)
      for (let k = 0; k < 6 && low > CAUGHT / 2; k++) {
        s.step({ ...out, act: true })
        for (let t = 0; t < 4 && (t === 0 || s.pilot.aloft); t += DT) {
          s.step(t < 0.4 ? out : {})
          low = Math.min(low, s.pilot.climb)
        }
      }
      expect(low).toBeLessThan(CAUGHT / 2)
      expect(s.here.lost(s.pilot.col, s.pilot.row)).toBe(false)
      expect(walked(g)[Math.round(s.pilot.row) * g.w + Math.round(s.pilot.col)]).toBe(1)
    }
  })

  test('has no hold on him any more when he is out of his ship anew', () => {
    const { g, pulls } = CLEFTS[0]
    const s = sprung(g, yonderOf(g).prints.at(-1) as Cell, pulls)
    const { springs } = s.afoot
    springs.fling.begin(s.pilot, s.here, MIDDLE)
    s.step()
    expect(s.pilot.aloft).toBe(true)
    s.afoot.out()
    expect(springs.fling.on).toBe(false)
    s.run(0.1)
    expect([s.pilot.aloft, farOf(s.pilot, s.ship) < 60]).toEqual([false, true])
  })

  test('holds him who walks: no key takes him over the edge', () => {
    for (const { g, pulls, south } of CLEFTS) {
      const s = sprung(g, yonderOf(g).prints.at(-1) as Cell, pulls)
      s.run(4, { x: 0.3, y: south ? 1 : -1 })
      expect(s.here.lost(s.pilot.col, s.pilot.row)).toBe(false)
      expect(overEdge(s.here, s.pilot, reachOf(pulls))).not.toBeNull()
    }
    const { g, pulls } = CLEFTS[0]
    expect(overEdge(hereOn(g), MIDDLE, reachOf(pulls))).toBeNull()
  })
})

describe('the hoops', () => {
  const [{ g, seed }] = CLEFTS
  const KEY = { sysId: 5, slot: 1, moon: 0, spot: g.spot }
  const lies = (finds: Finds): ReturnType<typeof furnish> => furnish(g, prepOf('barren', seed), KEY, finds, new Needs().grown)

  test('stand at the end of the prints, no iron lies on those, and with them on he leaps', () => {
    const finds = new Finds({ ...noFinds(null), cleft: { slot: 1, moon: 0, south: false, spot: g.spot } })
    const { things } = lies(finds)
    const hoops = things.find((k) => k.kind === 'hoops')
    const { prints } = yonderOf(g)
    expect(farOf(hoops as Cell, prints.at(-1) as Cell)).toBeLessThan(12)
    const iron = Array.from({ length: 60 }, (_, k) => furnish(g, prepOf('barren', seed), { ...KEY, spot: k * 31 }, finds, new Needs().grown).things.filter((q) => q.kind === 'iron')).flat()
    expect(iron.length).toBeGreaterThan(60)
    expect(iron.filter((k) => prints.some((q) => Math.hypot(q.col - k.col, q.row - k.row) <= TRAIL_FREE))).toEqual([])

    const s = afootOn(g, { col: (hoops as Cell).col + 8, row: (hoops as Cell).row }, false)
    Object.assign(s.works.bench, { finds, yard: lies(finds) })
    s.works.hands.step(DT, { x: -999, y: -999, held: false, key: false, pressed: false, wx: 0, wy: 0 })
    s.works.hands.step(DT, { x: -999, y: -999, held: false, key: true, pressed: true, wx: 0, wy: 0 })
    expect(finds.lore.grown.springs).toBe(true)
    expect(s.works.hands.held.item).toBeNull()
    expect(finds.gone(KEY, HOOPS_ID)).toBe(true)
    expect(lies(finds).things.some((k) => k.kind === 'hoops')).toBe(false)
    const elsewhere = new Finds(noFinds(null), finds.lore)
    expect(elsewhere.gone(KEY, HOOPS_ID)).toBe(false)
    expect(lies(elsewhere).things.map((k) => k.kind).filter((k) => k === 'hoops' || k === 'gleam')).toEqual(['gleam'])
  })
})

describe('the world of the cleft', () => {
  const { frame, seed } = openAge600()
  const found = firstStar(frame, seed)
  const system = flownSystem(found)
  const wreck = wreckWorldOf(system, found.cradle)

  test('is not the one of the old ship, but where there is no other it is, on the other side of the landing', () => {
    expect(wreck).not.toBeNull()
    if (wreck === null) {
      return
    }
    const { slot, moon, south, spot } = cleftWorldOf(system, wreck)
    expect(spot).toBe(-1)
    expect(south).toBe(slot === wreck.slot && moon === wreck.moon)
    const { planets } = system.facts
    const only = { ...system, worlds: system.worlds.filter((w) => planets[w.planet].slot === wreck.slot && w.moon === wreck.moon) }
    expect(cleftWorldOf(only, wreck)).toEqual({ slot: wreck.slot, moon: wreck.moon, south: true, spot: -1 })
  })

  test('is found for a story kept before there was one, and only under the star of the old ship', () => {
    const old: FindsState = noFinds(wreck)
    expect('cleft' in new Finds(old).state).toBe(false)
    const now = withCleft(old, system, 600)
    expect(now.cleft).toBeDefined()
    expect(withCleft(new Finds(now).state, system, 9000).cleft).toEqual(now.cleft as NonNullable<typeof now.cleft>)
    expect(withCleft(noFinds(null), system, 600).cleft).toBeUndefined()
    const lost = { ...now, cleft: { slot: 91, moon: 3, south: false, spot: 12 } }
    expect(withCleft(lost, system, 600).cleft).toEqual(now.cleft as NonNullable<typeof now.cleft>)
    expect(withCleft(now, system, 600)).toBe(now)
    const lore = new Lore()
    lore.restore({ kinds: ['ground/iron'], acts: { leap: 2 } })
    expect(lore.grown.springs).toBe(false)
  })

  test('the hoops are his for good: a save keeps them', () => {
    const lore = new Lore()
    lore.grown.springs = true
    const again = new Lore()
    again.restore(JSON.parse(JSON.stringify(lore.state)))
    expect(again.grown.springs).toBe(true)
    expect(again.state).toEqual(lore.state)
    expect('grown' in new Lore().state).toBe(false)
  })

  test('its ground made anew is broken open too, and one that had none stays whole', () => {
    const { leave } = openPage()
    try {
      const [{ g, seed, south, pulls }] = CLEFTS
      const yonder = { south, pull: pulls }
      const sent = (ground: Ground): unknown[] => {
        const lands = new Lands(new Here(), { landed: () => undefined, slept: () => undefined, dried: () => undefined, rivers: () => [], worked: () => [] })
        const prep = prepOf('barren', seed)
        lands.open({ prep, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 } as Fall, 1, { find: true, home: 1, marks: true, yonder }, { lived: false, people: null } as News)
        const worker = StillWorker.of('ground.worker')
        worker.answer({ kind: 'ground', key: 1, ground })
        lands.board(MIDDLE)
        lands.step(9, { ...prep, tempK: 900 }, MIDDLE, null)
        return worker.sent.map((k) => [k.kind, k.yonder])
      }
      expect(sent(g)).toEqual([['ground', yonder], ['ages', yonder], ['ground', yonder], ['ages', yonder]])
      expect(sent(groundOf('barren', seed, 3900))).toEqual([['ground', yonder], ['ages', undefined], ['ground', undefined], ['ages', undefined]])
    } finally {
      leave()
    }
  })
})

test('a cleft on the world of the old ship has its place with her, whoever is the first there', () => {
  const place = { slot: 2, moon: 0, spot: -1 }
  const state: FindsState = { ...noFinds(place), cleft: { ...place, south: true } }
  const seen = new Finds(state)
  seen.lies(900)
  expect([seen.place?.spot, seen.rift?.spot]).toEqual([900, 900])
  const stood = new Finds(state)
  expect(stood.hasWreck({ sysId: 1, ...place, spot: 55 })).toBe(true)
  expect([stood.place?.spot, stood.rift?.spot]).toEqual([55, 55])
  const apart = new Finds({ ...state, cleft: { slot: 1, moon: 0, south: false, spot: 7 } })
  apart.lies(900)
  expect(apart.rift?.spot).toBe(7)
})

describe('islets off a shore', () => {
  const SEAS = ([['temperate', 7, 40 * 128 + 60], ['ocean', 5, 26 * 128 + 33], ['temperate', 12, 21 * 128 + 90]] as const).map(([cls, seed, cell]) => groundOf(cls, seed, cell))

  test('lie out of a walk and within a leap on a world like Earth', () => {
    for (const g of SEAS) {
      const isles = g.isles ?? []
      expect(isles.length).toBeGreaterThan(0)
      const here = hereOn(g)
      for (const k of isles) {
        expect(here.wet(k.col, k.row)).toBe(0)
        const own = walked(g, k)
        let least = Infinity
        let last: Cell = k
        for (let o = 0; o < own.length; o++) {
          const at = { col: o % g.w, row: Math.floor(o / g.w) }
          if (own[o] === 0 && at.col > 8 && at.row > 24 && at.col < g.w - 8 && at.row < g.h - 8 && here.wet(at.col, at.row) < WET.deep && farOf(at, k) < least) {
            least = farOf(at, k)
            last = at
          }
        }
        const s = sprung(g, last, 264)
        pull(s, k)
        expect(farOf(s.pilot, k)).toBeLessThan(16)
        pull(s, last)
        expect(own[Math.round(s.pilot.row) * g.w + Math.round(s.pilot.col)]).toBe(0)
      }
    }
  }, 60000)

  test('bear iron or a rare stone, each its own', () => {
    for (const g of SEAS) {
      const key = { sysId: 5, slot: 1, moon: -1, spot: g.spot }
      const { things } = furnish(g, prepOf('temperate', 7), key, new Finds(noFinds(null)), new Needs().grown)
      const on = (g.isles ?? []).map((k) => things.some((q) => q.col === k.col && q.row === k.row && q.kind === 'iron'))
      expect(on).toEqual((g.isles ?? []).map((k) => !k.gem))
      expect(new Set(things.map((k) => k.id)).size).toBe(things.length)
    }
  })
})

test('no tree stands on the old prints or on the islands of a green world', () => {
  const prep = { ...prepOf('temperate', 3), look: { ...NEUTRAL_LOOK, life: 7 } }
  const ask = { prep, cell: landingCell(groundWorldOf(prep, 0), 5000), find: false, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0, people: null, yonder: { south: true, pull: 200 } }
  const { f, land, yonder, villages } = layBed(ask)
  const bare = f.top.slice()
  const spots = [...(yonder?.prints ?? []), ...(yonder?.isles ?? [])].map(({ col, row }) => Math.round(row) * f.w + Math.round(col))
  const grown = (top: ArrayLike<number>): number => spots.filter((o) => top[o] !== bare[o]).length
  expect(grown(bakeGround(ask).top)).toBe(0)
  layWoods(f, land, clearedBy(villages))
  expect(grown(f.top)).toBeGreaterThan(0)
})
