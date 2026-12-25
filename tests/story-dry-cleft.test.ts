import { describe, expect, test } from 'bun:test'
import { Finds, noFinds } from '../src/story/hands/finds'
import { HULK } from '../src/story/hands/yard/wreck.constants'
import { furnish } from '../src/story/hands/yard/yard'
import { nearestEven } from '../src/story/land/footing'
import { groundWorldOf } from '../src/story/land/ground/groundWorld'
import { FORE, FRAME, MIDDLE, WET } from '../src/story/land/ground/ground.constants'
import type { Ground } from '../src/story/land/ground/ground'
import { landingCell } from '../src/story/land/ground/shore'
import { Here, type Cell } from '../src/story/land/here'
import { STEP_UP } from '../src/story/land/pilot/pilot.constants'
import { footSpots } from '../src/story/land/view/ship/lander'
import { SHIP } from '../src/story/land/land.constants'
import { pullOf } from '../src/story/leap/gravity'
import { makeField } from '../src/render/closer/land/field'
import { TableNoise } from '../src/render/closer/land/noise'
import { WATERS } from '../src/render/closer/mats.constants'
import { CleftPlan } from '../src/story/yonder/ground/cleftPlan'
import { raiseDry } from '../src/story/yonder/ground/dryLand'
import type { OldPrint } from '../src/story/yonder/yonder'
import { afootOn } from './helpers/storyAfoot'
import { farOf, groundOf, pull, prepOf } from './helpers/storyCleft'

const WETS = ([['ocean', 3], ['ocean', 11], ['temperate', 4], ['super-earth', 6], ['lava', 2]] as const).map(([cls, seed]) => {
  const prep = prepOf(cls, seed)
  const cell = landingCell(groundWorldOf(prep, 0), 25 * 128 + seed * 9)
  return { cls, seed, prep, pulls: pullOf(prep), g: groundOf(cls, seed, cell, { south: true, pull: pullOf(prep) }) }
})
const hereOn = (ground: Ground): Here => Object.assign(new Here(), { ground })
const yonderOf = (g: Ground) => {
  if (g.yonder === undefined) {
    throw new Error('no cleft')
  }
  return g.yonder
}

/* Where he comes to on foot, every other cell. */
function afield(g: Ground, from: Cell): (c: Cell) => boolean {
  const here = hereOn(g)
  const [w, h] = [g.w >> 1, g.h >> 1]
  const seen = new Uint8Array(w * h)
  const first = (Math.round(from.row) >> 1) * w + (Math.round(from.col) >> 1)
  const todo = [first]
  seen[first] = 1
  for (let o = todo.pop(); o !== undefined; o = todo.pop()) {
    const [c, r] = [o % w, Math.floor(o / w)]
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [x, y] = [c + i, r + j]
      const q = y * w + x
      if (x > 3 && y > 10 && x < w - 3 && y < h - 3 && seen[q] === 0 && !here.lost(x * 2, y * 2) && here.wet(x * 2, y * 2) < WET.deep && here.height(x * 2, y * 2) - here.height(c * 2, r * 2) <= STEP_UP) {
        seen[q] = 1
        todo.push(q)
      }
    }
  }
  return ({ col, row }) => seen[(Math.round(row) >> 1) * w + (Math.round(col) >> 1)] === 1
}

describe('a cleft where the sea or molten rock would lie', () => {
  test('has the hoops and the way to them on dry land about the landing, and dry islands', () => {
    for (const { g } of WETS) {
      const here = hereOn(g)
      const { hoops, prints, isles, lump } = yonderOf(g)
      const on = afield(g, MIDDLE)
      expect([hoops, ...prints].every(on)).toBe(true)
      expect([hoops, ...prints, ...isles, lump].map((k) => here.wet(k.col, k.row)).every((k) => k < WET.knee)).toBe(true)
      expect([...isles, lump].some(on)).toBe(false)
      const { wreck } = furnish(g, prepOf('barren', 1), { sysId: 5, slot: 1, moon: -1, spot: g.spot }, new Finds({ ...noFinds(null), wreck: { slot: 1, moon: -1, spot: g.spot } }), { owns: () => false } as never)
      const { col, row } = wreck as Cell
      const round = Array.from({ length: 16 }, (_, k) => ({ col: col + Math.cos((k * Math.PI) / 8) * (HULK.round + 9), row: row + Math.sin((k * Math.PI) / 8) * (HULK.round + 9) * FORE }))
      expect(round.filter(on).length).toBeGreaterThan(4)
    }
  }, 30000)

  test('is leapt over to its last rock, from the brink on, as this world pulls', () => {
    for (const { g, pulls } of WETS) {
      const s = afootOn(g, MIDDLE)
      s.afoot.springs.leap.pull = pulls
      const { isles, lump } = yonderOf(g)
      const on = afield(g, MIDDLE)
      const rim: Cell[] = []
      for (let row = 30; row < g.h - 20; row += 4) {
        for (let col = 20; col < g.w - 20; col += 4) {
          if (on({ col, row })) {
            rim.push({ col, row })
          }
        }
      }
      /* From wherever he stood he tries the nearest places first. */
      const goals = [...isles, lump]
      const reached = new Set<Cell>()
      const todo: Cell[] = [MIDDLE]
      for (let from = todo.shift(); from !== undefined && !reached.has(lump); from = todo.shift()) {
        for (const to of goals.filter((k) => !reached.has(k))) {
          const starts = from === MIDDLE ? [...rim].sort((a, b) => farOf(a, to) - farOf(b, to)).slice(0, 3) : [from]
          for (const at of starts) {
            if (farOf(at, to) < 160 && !reached.has(to)) {
              s.pilot.put(at, null)
              pull(s, to)
              if (farOf(s.pilot, to) < 20) {
                reached.add(to)
                todo.push({ col: s.pilot.col, row: s.pilot.row })
              }
            }
          }
        }
      }
      expect(reached.has(lump)).toBe(true)
    }
  }, 60000)
})

describe('about a cleft', () => {
  const g = groundOf('barren', 77, 30 * 128 + 60, { south: false, pull: 133 })
  const here = hereOn(g)

  test('his ship never comes down with a foot over it', () => {
    const feet = footSpots(-Math.PI / 2, SHIP.len)
    const over = yonderOf(g).isles.flatMap(({ col, row }) => [{ col: col + 30, row }, { col: col - 30, row }, { col, row: row + 24 }]).filter((k) => here.lost(k.col, k.row))
    expect(over.length).toBeGreaterThan(3)
    for (const at of over) {
      const down = nearestEven(here, at, feet, () => false)
      expect([down, ...feet.map((k) => ({ col: down.col + k.x, row: down.row + k.y * FORE }))].some((k) => here.lost(k.col, k.row))).toBe(false)
    }
  })
})

test('the iron of an islet is his when he is there and reaches for it', () => {
  const sea = groundOf('temperate', 7, 40 * 128 + 60)
  const islet = (sea.isles ?? []).find((k) => !k.gem)
  if (islet === undefined) {
    throw new Error('no iron on an islet')
  }
  const s = afootOn(sea, islet)
  const { works } = s
  const key = { sysId: 5, slot: 1, moon: -1, spot: sea.spot }
  works.bench.yard = furnish(sea, prepOf('temperate', 7), key, works.bench.finds, works.bench.needs.grown)
  s.run(0.2)
  let fresh = true
  s.input.took = (k) => k === 'KeyE' && fresh && !(fresh = false)
  s.run(1.5)
  expect(works.hands.held.item?.kind).toBe('iron')
})

test('rock rises round the landing and along the old prints each for itself, and nowhere else', () => {
  const plan = new CleftPlan({ south: true, pull: 200 }, 7, new TableNoise(7))
  const [water] = WATERS
  const raised = (trail: OldPrint[]): ((at: Cell) => boolean) => {
    const f = makeField(FRAME)
    f.matTop.fill(water)
    raiseDry(f, Object.assign(Object.create(plan) as CleftPlan, { trail }), new Float32Array(f.w * f.h).fill(-999))
    return ({ col, row }) => !WATERS.has(f.matTop[Math.round(row) * f.w + Math.round(col)])
  }
  const out = { ...plan.trail[0], col: MIDDLE.col + 300, row: MIDDLE.row }
  const [usual, aside] = [raised(plan.trail), raised([out])]
  expect([0, 1, 2, 3].map((k) => ({ col: MIDDLE.col + Math.cos(k * 1.57) * 90, row: MIDDLE.row + Math.sin(k * 1.57) * 90 * FORE })).every(aside)).toBe(true)
  expect([usual({ col: 4, row: 4 }), usual(out), aside(out)]).toEqual([false, false, true])
})
