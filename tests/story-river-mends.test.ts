import { describe, expect, test } from 'bun:test'
import { MAT_AT } from '../src/render/closer/light/lut'
import { M } from '../src/render/closer/mats.constants'
import { LAND_RUNG } from '../src/surface/lifeGate'
import type { Screen } from '../src/story/base/screen'
import type { Input } from '../src/story/flight/input'
import { BLOWS } from '../src/story/force/force.constants'
import type { Placing } from '../src/story/hints/placing'
import { Puffs } from '../src/story/land/craft/puffs'
import type { Ground } from '../src/story/land/ground/ground'
import { FORE, MIDDLE } from '../src/story/land/ground/ground.constants'
import { Here } from '../src/story/land/here'
import type { LandScene } from '../src/story/land/landScene'
import { Lands } from '../src/story/land/lands'
import { PLACE, SHORE } from '../src/story/land/aboard/ages/ages.constants'
import type { Ages } from '../src/story/land/aboard/ages/ages'
import { bakeAges } from '../src/story/land/aboard/ages/bakeAges'
import type { Pilot } from '../src/story/land/pilot/pilot'
import type { Will } from '../src/story/land/will'
import { Lean } from '../src/story/river/answer/lean'
import { Stone } from '../src/story/river/answer/stone'
import { dam } from '../src/story/river/hints/cues'
import { longOf, type Course, type KeptRiver } from '../src/story/river/keep/course'
import { DRAIN, PLUG, SITE, TARN } from '../src/story/river/river.constants'
import { FALL, greenPrep, landing, quietNews, withWorker } from './helpers/storyGround'
import { bake, groundWhere, keyOf, largest, shove, wild } from './helpers/storyRiver'

const GRASS = new Set<number>([M.reed, M.grassA, M.grassB, M.moss, M.blossom])
const LAKED = groundWhere(6666, (g) => g.lake !== undefined && !g.lake.ice)
const lakeOf = () => bake(LAKED).lake!
/* A lake that was let run for so long. */
const run = (seconds: number) => {
  const g = bake(LAKED)
  const all = wild(g)
  all.opens()
  all.go(seconds)
  return { ...all, g }
}
/* Its ground as the worker makes it anew: with all that the book has of it, or with what the page asks for. */
const anew = ({ rivers, g }: ReturnType<typeof run>, rows: readonly KeptRiver[] = rivers.asked(keyOf(g))) => bake(LAKED, { rivers: rows.map(({ id, course, spot, years }) => ({ id, course, spot, years })) })

describe('a lake that ran out', () => {
  test('is laid as it was seen, whether he left it as it sank or once it had', () => {
    for (const seconds of [TARN.seconds * 0.45, 40]) {
      const all = run(seconds)
      const { g, rivers, course } = all
      const { col, row } = lakeOf()
      const near = (o: number): boolean => Math.hypot((o % g.w) - col, Math.floor(o / g.w) - row) < 50
      const seen = g.wet.slice()
      rivers.leave()
      const next = bake(LAKED, { rivers: [{ id: 1, course: course(), spot: g.spot, years: 0 }] })
      const was = seen.reduce((n, k, o) => n + (k > 0 && near(o) ? 1 : 0), 0)
      const is = next.wet.reduce((n, k, o) => n + (k > 0 && near(o) ? 1 : 0), 0)
      expect([seconds, Math.abs(is / was - 1) < 0.06]).toEqual([seconds, true])
    }
  })
  test('has no dry island in its river that a new making floods', () => {
    for (const cell of [LAKED, 6458, 1780]) {
      const g = bake(cell)
      const all = wild(g)
      all.opens()
      all.go(60)
      const next = bake(g.spot, { find: false, rivers: [{ id: 1, course: all.course(), spot: g.spot, years: 0 }] })
      expect(largest(g, (o) => g.wet[o] === 0 && next.wet[o] > 0)).toBeLessThan(90)
    }
  })
  test('leaves its stone where the water took it, on each making and each visit', () => {
    const all = run(40)
    const { g, rivers, here } = all
    const lies = { ...rivers.stone!.at }
    expect(Math.hypot(lies.col - lakeOf().mouth.col, lies.row - lakeOf().mouth.row)).toBeGreaterThan(20)
    const next = anew(all)
    for (const fresh of [false, true]) {
      here.ground = next
      rivers.arrive(next, keyOf(g), fresh)
      expect(rivers.standing({} as Screen).map((k) => Math.round(k.row))).toEqual([Math.round(lies.row)])
    }
  })
})

test('grass comes to it on a green world and on one of mats alone, and is there still when that ground is made anew', () => {
  const greens = (g: Ground, way: readonly { col: number; row: number }[]): number => {
    const seen = way.flatMap((k) => [-9, -8, 8, 9].map((d) => Math.round(k.row) * g.w + Math.round(k.col) + d)).filter((o) => g.wet[o] === 0)
    return seen.filter((o) => GRASS.has(g.tones[o - g.floor[o] * g.w] >> MAT_AT)).length / seen.length
  }
  for (const life of [LAND_RUNG, 1]) {
    const prep = { ...greenPrep, look: { ...greenPrep.look!, life } }
    const g = bake(LAKED, { prep })
    const all = wild(g, undefined, life === 1 ? undefined : [])
    all.opens()
    all.go(40)
    const { way } = all.rivers.live[0].s
    const next = bake(LAKED, { prep, rivers: all.rivers.asked(keyOf(g)).map(({ id, course, spot, years }) => ({ id, course, spot, years })) })
    expect([life, greens(g, way) > 0.5, greens(next, way) > 0.5]).toEqual([life, true, true])
  }
})

test('what seeps from a lake leads away from it and never back up to it', () => {
  for (let k = 14; k < 19; k++) {
    const { lake } = bake(200 + k * 431)
    if (lake === undefined) {
      continue
    }
    let most = 0
    const back = longOf(lake.trail).map((q) => {
      const d = Math.hypot(q.col - lake.col, (q.row - lake.row) / FORE)
      most = Math.max(most, d)
      return most - d
    })
    expect([k, Math.max(...back) < SITE.back + DRAIN.side]).toEqual([k, true])
  }
})

test('no boulder comes to lie on the rim of a lake that has run out', () => {
  for (let k = 0, left = 4; k < 24 && left > 0; k++) {
    const g = bake(200 + k * 431)
    if (g.lake === undefined || g.lake.ice) {
      continue
    }
    left--
    const { col, row, mouth } = g.lake
    const course: Course = { legs: [[mouth.col, mouth.row, mouth.col + 1, mouth.row]], pools: [], pond: 0, flood: 0, lake: true }
    const next = bake(200 + k * 431, { rivers: [{ id: 1, course, spot: g.spot, years: 0 }] })
    const by = (all: Ground['stones']) => all.filter((q) => Math.hypot(q.col - col, (q.row - row) / FORE) < SITE.r + SITE.more).length
    expect([k, next.lake, by(next.stones)]).toEqual([k, undefined, by(g.stones)])
  }
})

test('the pictures of a sleep have the river that still runs, and are asked for again once it is at rest', () => withWorker((worker) => {
  const runs = { deed: 1, spot: 0, years: 0, course: { legs: [], pools: [] } } as unknown as KeptRiver
  let rests = false
  const lands = new Lands(new Here(), { landed: () => undefined, slept: () => undefined, dried: () => undefined, rivers: (_, all) => (all || rests ? [runs] : []), worked: () => [] })
  lands.open(FALL, 1, { find: true, home: 1, marks: true }, quietNews())
  const desk = worker()
  desk.answer()
  const ages = (): number[] => desk.asked.splice(0).filter((k) => k.kind === 'ages').map((k) => k.rivers!.length)
  lands.board(MIDDLE)
  expect(ages()).toEqual([1])
  const step = () => lands.step(1 / 30, null, MIDDLE, null)
  step()
  expect(ages()).toEqual([])
  rests = true
  step()
  step()
  expect(ages()).toEqual([1])
}))

test('the tide of a sleep comes and goes in the sea alone, never in the lake or the river', () => {
  const { g, rivers } = run(20)
  const [course] = rivers.asked(keyOf(g), true)
  const dreamt = (kept: readonly KeptRiver[]) => bakeAges({ prep: greenPrep, cell: g.spot, people: null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, ship: MIDDLE, from: MIDDLE, rivers: kept })
  const ways = ({ place }: Ages) => Array.from(place, (at) => ((at >>> PLACE.shore) & 255) - SHORE.zero)
  const [was, now] = [ways(dreamt([])), ways(dreamt([course]))]
  const count = (is: (way: number, o: number) => boolean): number => now.filter(is).length
  const still = count((way, o) => way === -SHORE.most && was[o] !== way)
  const tidal = count((way, o) => way !== was[o] && way < 0 && way !== -SHORE.most)
  expect(still).toBeGreaterThan(200)
  expect([still, tidal]).toEqual([still, 0])
})

describe('a ground made anew while its lake runs out', () => {
  test('ends neither the river nor the lake', () => {
    const calm = run(45).rivers.live[0].s.way.length
    const all = run(1)
    const { rivers, g, here } = all
    const { s } = rivers.live[0]
    const long = s.way.length
    const next = anew(all)
    here.ground = next
    rivers.arrive(next, keyOf(g), false)
    expect(rivers.live.map((k) => k.s)).toEqual([s])
    expect(rivers.stone!.open).toBe(true)
    all.go(44)
    expect(s.way.length).toBeGreaterThan(long)
    expect(Math.abs(s.way.length / calm - 1)).toBeLessThan(0.15)
    expect(rivers.live[0].lake!.level).toBeLessThan(lakeOf().level - 1)
    expect(rivers.live).toHaveLength(1)
  })
})

describe('her fire', () => {
  test('is felt by the ground at once, and by the living only once it has wound up', () => withWorker((worker) => {
    const { scene, go, input } = landing(worker)
    go(20, () => scene.phase === 'foot')
    scene.phase = 'low'
    scene.ship.z.x = 40
    go(1)
    let t = 0
    const first: Record<string, number> = {}
    const one = (harms: boolean) => ({ at: scene.ship, off: 0, stand: scene.ship, near: () => true, harms, hit: () => void (first[harms ? 'living' : 'ground'] ??= t) })
    scene.works.hands.answerers.add({ aim: () => null, around: (force) => (force === 'heat' ? [one(false), one(true)] : []) })
    const { ship, here } = scene
    const burns = (seconds: number): void => {
      Object.assign(input, { mx: here.x(ship.col), my: here.y(ship.row, ship.col), clicked: true, held: true })
      for (const until = t + seconds; t < until; t += 1 / 30) {
        go(1 / 60)
        Object.assign(input, { clicked: false })
      }
      Object.assign(input, { held: false })
      go(0.1)
    }
    burns(3)
    expect(first.living - first.ground).toBeGreaterThan(BLOWS.windup - 0.1)
  }))
})

describe('a lake that is still closed', () => {
  test('is not moved by another river, even one that runs right by it', () => {
    const lake = lakeOf()
    for (const [x, y] of [[-34, 0], [34, 0], [0, 26], [0, -26]]) {
      const course: Course = { legs: [[lake.col + x - 30, lake.row + y, lake.col + x, lake.row + y, lake.col + x + 30, lake.row + y + 4]], pools: [], pond: 0, flood: 0, lake: false }
      const { lake: still } = bake(LAKED, { rivers: [{ id: 1, course, spot: bake(LAKED).spot, years: 0 }] })
      expect(still).toEqual(lake)
    }
  })
  const pilotBy = (lean: Lean, stone: Stone): Pilot => ({ ...lean.stand(stone.at, stone.at), goal: null, stop: () => undefined, turn: () => undefined }) as unknown as Pilot
  test('is hinted at only while his hands are free to lean', () => {
    const { rivers, here } = wild(bake(LAKED))
    const pilot = pilotBy(new Lean(here), rivers.stone!)
    const placing = { byThing: () => ({ act: 'turn' }), led: () => null } as unknown as Placing
    const says = (item: object | null): boolean => dam({ rivers, afoot: { pilot }, works: { hands: { held: { item } } } } as unknown as LandScene, placing) !== null
    expect([says(null), says({})]).toEqual([true, false])
  })
  test('is leant on by walking into it: not by walking away, and not by his hands', () => {
    const { rivers, here } = wild(bake(LAKED))
    const stone = rivers.stone!
    const leansBy = (will: Partial<Will>, down: readonly string[] = []): boolean => {
      const lean = new Lean(here)
      const input = { held: false, down: (...keys: string[]) => (keys.some((k) => down.includes(k)) ? 1 : 0), took: () => false } as unknown as Input
      return lean.step(1 / 30, stone, { click: null, keys: false, x: 0, y: 0, ...will } as unknown as Will, input, pilotBy(lean, stone))
    }
    const at = new Lean(here).stand(stone.at, stone.at)
    const to = { x: stone.at.col - at.col, y: stone.at.row - at.row }
    expect([leansBy({ keys: true, ...to }), leansBy({ keys: true, x: -to.x, y: -to.y }), leansBy({}, ['KeyE']), leansBy({}, ['KeyF'])]).toEqual([true, false, false, false])
  })

})

test('a stone of ice floats off and melts before his eyes, down to nothing', () => {
  const stone = new Stone({ col: 100, row: 100 }, true, new Puffs())
  let drawn = 0
  const p = new Proxy({}, { get: () => () => void drawn++ }) as Screen
  const here = { x: (c: number) => c, y: (r: number) => r, height: () => 0, wet: () => 0 } as never
  const paints = (): boolean => {
    drawn = 0
    stone.paint(p, here, 0)
    return drawn > 0
  }
  for (let k = 0; k < 90; k++) {
    stone.hit({ ...shove(stone.at), force: 'heat' }, 1 / 30)
  }
  expect([stone.open, paints()]).toEqual([true, true])
  for (let k = 0; k < (PLUG.floats + 1) * 30; k++) {
    stone.step(1 / 30, null)
  }
  expect(paints()).toBe(false)
})
