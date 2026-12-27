import { describe, expect, test } from 'bun:test'
import { M } from '../src/render/closer/mats.constants'
import type { Blow } from '../src/story/force/force'
import { apart } from '../src/story/village/lay/lie'
import { BANKS, HEARTH_SEEK } from '../src/story/village/village.constants'
import { MAP } from '../src/story/land/spot'
import type { Ground } from '../src/story/land/ground/ground'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import type { Pilot } from '../src/story/land/pilot/pilot'
import { FIRE } from '../src/story/land/land.constants'
import type { Will } from '../src/story/land/will'
import type { Input } from '../src/story/flight/input'
import { Lean } from '../src/story/river/answer/lean'
import { RiverAnswers } from '../src/story/river/answer/riverAnswers'
import { bankAt, longOf, shortOf, stageOf, type KeptRiver } from '../src/story/river/keep/course'
import { layPool, type Bed } from '../src/story/river/keep/layRivers'
import { bareOf, dampOf } from '../src/story/river/run/bank'
import { hollowAt, lakeAt } from '../src/story/river/run/shore'
import { HOLLOW, PLUG, SNOWS } from '../src/story/river/river.constants'
import { farming, landing, peopleWith, withWorker } from './helpers/storyGround'
import { at, bake, bowl, groundWhere, hangs, keyOf, leaves, shove, wetOf, wild } from './helpers/storyRiver'

const LAKED = groundWhere(6925, (g) => g.lake !== undefined && !g.lake.ice)
const DRY = groundWhere(6211, (g) => g.lake === undefined)
/* His river out of the lake, run to its end. */
function flooded() {
  const g = bake(LAKED)
  const dry = wetOf(g)
  const all = wild(g)
  all.opens()
  all.go(40)
  return { ...all, g, dry }
}
/* How far the crown of a tree hangs out from its trunk. */
const CROWN = 12
const FLOODED = flooded()
const { course } = FLOODED
const kept = (years: number): KeptRiver => ({ id: 1, course: course(), spot: FLOODED.g.spot, years })

describe('a lake behind a stone', () => {
  test('holds until one has leaned on it long enough, and settles back where he lets go', () => {
    const { rivers, go } = wild(bake(LAKED))
    const stone = rivers.stone!
    go(PLUG.heaves * 0.6, () => stone.hit(shove(stone.at), 1 / 30))
    expect([stone.open, stone.given > 0.4]).toEqual([false, true])
    go(3)
    expect([stone.given, rivers.live.length]).toEqual([0, 0])
  })
  test('runs down the ground once it goes, never uphill, and wets it', () => {
    const { g, rivers, dry } = FLOODED
    const [{ s }] = rivers.live
    expect(s.way.length).toBeGreaterThan(120)
    expect(s.runs).toBe(false)
    const heights = s.way.map((k) => g.floor[Math.round(k.row) * g.w + Math.round(k.col)])
    expect(heights.at(-1)!).toBeLessThan(heights[0])
    expect(wetOf(g)).toBeGreaterThan(dry + 400)
  })
  test('takes another way where her fire goes from its bank, once it has come to rest', () => {
    const { rivers, go, here, opens } = wild(bake(LAKED))
    opens()
    go(40)
    const { from, along } = leaves(here, rivers.live[0].s.way)
    const fire = { col: from.col, row: from.row }
    let gone = 0
    const blow = (): Blow => ({ force: 'heat', at: { ...fire }, dir: { x: 0, y: 0 }, reach: FIRE.reach, strength: 1, by: 'ship' })
    expect(rivers.overBank(fire)).not.toBeNull()
    go(3, () => {
      gone += 24 / 30
      Object.assign(fire, along(gone))
      rivers.burn(blow(), 1 / 30)
    })
    expect(rivers.live.length).toBe(2)
    go(20)
    const arm = rivers.live[1].s
    expect(Math.hypot(arm.spring.col - from.col, arm.spring.row - from.row)).toBeLessThan(30)
    expect(arm.way.length).toBeGreaterThan(40)
    expect(arm.way.some((k) => Math.hypot(k.col - fire.col, k.row - fire.row) < 14)).toBe(true)
  })
  test('has a shore of its own but where the stone holds it, and keeps as much of it as is left', () => {
    const g = bake(LAKED)
    const lake = g.lake!
    const all = hollowAt(g, lake.row * g.w + lake.col, lake.level)
    const cells = new Set(lakeAt(g, lake))
    const near = (o: number): boolean => Math.hypot((o % g.w) - lake.mouth.col, Math.floor(o / g.w) - lake.mouth.row) < 9
    expect(cells.size).toBeLessThan(all.length * 0.92)
    expect([...all].filter((o) => near(o) && !cells.has(o))).toHaveLength(0)
    const left = course().pools.find((k) => k.mouth !== undefined)!
    const after = lakeAt(g, { ...left, mouth: left.mouth! })
    expect(left.level).toBeLessThan(lake.level)
    expect(after.length).toBeGreaterThan(40)
    expect(after.length).toBeLessThan(cells.size * 0.8)
    const again = bake(LAKED, { rivers: [kept(0)] })
    expect([FLOODED.g, again].map((k) => [...after].filter((o) => k.wet[o] === 0).length)).toEqual([0, 0])
  })
  test('hangs together with the river that ran out of it', () => {
    const { g, rivers: { live: [{ s }] } } = FLOODED
    const left = course().pools.find((k) => k.mouth !== undefined)!
    expect([left, ...s.way].every((k) => g.wet[at(g, k)] > 0)).toBe(true)
    const from = new Set(hangs(g, at(g, left), (o) => g.wet[o] > 0))
    expect(s.way.filter((k) => !from.has(at(g, k)))).toHaveLength(0)
  })
  test('greens the land about it where life is', () => {
    const { rivers, g } = FLOODED
    const k = rivers.live[0].s.way[60]
    expect([8, 9, 10, 11].some((d) => rivers.bed!.brush.bears(Math.round(k.row) * g.w + Math.round(k.col) + d))).toBe(true)
  })
  test('trembles as he comes near, and only then', () => {
    const { rivers } = wild(bake(LAKED))
    const stone = rivers.stone!
    const seen = (guest: { col: number; row: number }): boolean => Array.from({ length: 90 }, () => {
      stone.step(1 / 30, guest)
      return stone.shivers
    }).some((k) => k)
    expect(seen({ col: stone.at.col + 40, row: stone.at.row })).toBe(true)
    expect(seen({ col: stone.at.col + 400, row: stone.at.row })).toBe(false)
  })
  test('is leaned on from dry ground', () => {
    const { here, rivers } = wild(bake(LAKED))
    const stone = rivers.stone!
    const at = new Lean(here).stand(stone.at, { col: stone.at.col, row: stone.at.row - 60 })
    expect(here.wet(at.col, at.row)).toBe(0)
    expect(Math.hypot(at.col - stone.at.col, at.row - stone.at.row)).toBeLessThan(16)
  })
  test('gives way to his shoulder while the press on it is held', () => {
    const { here, rivers } = wild(bake(LAKED))
    const stone = rivers.stone!
    const lean = new Lean(here)
    const pilot = { ...lean.stand(stone.at, stone.at), goal: null, stop: () => undefined, turn: () => undefined } as unknown as Pilot
    const input = { held: true, down: () => 0, took: () => false } as unknown as Input
    const will = (click: Will['click']): Will => ({ click, keys: false }) as unknown as Will
    const on = { x: here.x(stone.at.col), y: here.y(stone.at.row, stone.at.col) - PLUG.r }
    expect(lean.step(0.1, stone, will({ x: on.x + 90, y: on.y }), input, pilot)).toBe(false)
    expect(lean.step(0.1, stone, will(on), input, pilot)).toBe(true)
    expect(stone.given).toBeGreaterThan(0)
  })
})

describe('what a blow finds', () => {
  const answers = (over: object) => new RiverAnswers(FLOODED.here, { stone: null, burn: () => undefined, drench: () => undefined, ...over }, new Lean(FLOODED.here))
  test('a push the stone, and heat the ground; bare snow is never aimed at', () => {
    const { rivers, here } = wild(bake(LAKED))
    const stone = rivers.stone!
    const all = new RiverAnswers(here, rivers, new Lean(here))
    const [x, y] = [stone.at.col, stone.at.row - here.height(stone.at.col, stone.at.row) - PLUG.r]
    expect(all.aim('push', x, y)?.at).toBe(stone.at)
    expect(all.aim('heat', x, y)).toBeNull()
    expect(all.aim('push', x + 60, y)).toBeNull()
  })
  test('of the water only a part of all it reaches: it is heat that burns and water that is drunk', () => {
    const got: string[] = []
    const all = answers({ burn: () => got.push('burn'), drench: () => got.push('drench') })
    for (const force of ['heat', 'water', 'push'] as const) {
      const blow = { ...shove(MIDDLE), force }
      all.around(force, MIDDLE, 9).forEach((t) => t.hit(blow, 0.1))
    }
    expect(got).toEqual(['burn', 'drench'])
  })
})

describe('her fire on ice', () => {
  /* A ground under snow, from a green one. */
  const snowed = (): Ground => {
    const g = bake(DRY)
    const snow = [...SNOWS][0]
    for (let o = 0; o < g.tones.length; o++) {
      g.tones[o] = (snow << 6) | 3
    }
    return g
  }
  test('melts a pool that runs when it is let go, and is no more than warm from high up', () => {
    const { rivers, go, log } = wild(snowed())
    const at = { col: MIDDLE.col, row: MIDDLE.row }
    const fire = (strength: number): Blow => ({ force: 'heat', at, dir: { x: 0, y: 0 }, reach: FIRE.reach, strength, by: 'ship' })
    expect(rivers.overIce(at)).toBe(true)
    go(2, () => rivers.burn(fire(0), 1 / 30))
    expect(rivers.ice.pool).toBeNull()
    go(2.5, () => rivers.burn(fire(1), 1 / 30))
    expect(rivers.ice.pool).not.toBeNull()
    go(12)
    expect(rivers.live).toHaveLength(1)
    expect(rivers.live[0].s.way.length).toBeGreaterThan(20)
    expect(rivers.live[0].by).toBe('ship')
    expect(log.state).toHaveLength(1)
  })
})

describe('water that runs', () => {
  test('is a blow of water where it comes, and a lake takes along what lies loose', () => {
    const { said } = FLOODED
    expect(said.sent.some((b) => b.force === 'water' && b.by === 'world')).toBe(true)
    expect(said.sent.some((b) => b.force === 'push' && b.by === 'pilot')).toBe(true)
  })
})

describe('the banks of a river', () => {
  test('are dark earth with grey pebbles where nothing grows, and snow again a few cells off', () => {
    const many = Array.from({ length: 9000 }, (_, k) => k * 7 + 90000)
    const at = (d: number): Set<number> => new Set(many.map((o) => dampOf(M.snow, o, 1360, d, false)))
    const grey: number[] = [M.cobble, M.ballast, M.stoneDark]
    expect([...at(0.5)].sort()).toEqual([M.mud, ...grey].sort())
    expect([...at(12)]).toEqual([M.snowDark])
    const stones = many.filter((o) => grey.includes(bareOf(o, 1360, 1))).length / many.length
    expect(stones).toBeGreaterThan(0.08)
    expect(stones).toBeLessThan(0.5)
  })
})

describe('a river that is kept', () => {
  test('is small, and comes back where it ran', () => {
    const { rivers: { live: [{ s }] } } = FLOODED
    expect(JSON.stringify(FLOODED.log.state).length).toBeLessThan(2400)
    const back = course().legs.flatMap(longOf)
    const near = s.way.filter((k) => back.some((q) => Math.hypot(q.col - k.col, q.row - k.row) < 3))
    expect(near.length / s.way.length).toBeGreaterThan(0.95)
    expect(shortOf([{ col: 0, row: 0 }, { col: 5, row: 0 }, { col: 9, row: 0 }])).toEqual([0, 0, 9, 0])
  })
  test('lies in the ground that is made anew, wider and greener with the years, and its lake is gone', () => {
    const plain = bake(LAKED)
    const [young, old] = [0, 50000].map((years) => bake(LAKED, { rivers: [kept(years)] }))
    const way = course().legs.flatMap(longOf)
    /* What a crown hangs over is no water to wade in. */
    const share = (g: Ground): number => {
      const open = way.filter((k) => g.trees.every((t) => Math.hypot(t.col - k.col, t.row - k.row) > CROWN))
      expect(open.length).toBeGreaterThan(60)
      return open.filter((k) => g.wet[at(g, k)] > 0).length / open.length
    }
    expect(share(plain)).toBeLessThan(0.4)
    expect(share(young)).toBe(1)
    expect(wetOf(old)).toBeGreaterThan(wetOf(young) + 300)
    expect(plain.lake).toBeDefined()
    expect(young.lake).toBeUndefined()
    expect(bankAt(200, 1)).toBeGreaterThan(bankAt(0, 0))
  })
  test('is kept as its pools stand, also where one still rises or sinks after it has come to rest', () => {
    const { rivers, go, course: told, opens } = wild(bowl(LAKED, 60))
    opens()
    go(60)
    const { s } = rivers.live[0]
    expect(s.pools.length).toBeGreaterThan(0)
    const levels = (): number[] => told().pools.slice(0, s.pools.length).map((k) => k.level)
    expect(s.runs).toBe(false)
    expect(levels()).toEqual(s.pools.map((k) => k.level))
    s.pools[0].to(s.pools[0].level - 1, null)
    go(2)
    expect(levels()).toEqual(s.pools.map((k) => k.level))
  })
  test('lies whole in a hollow that is a little larger with its own bed than one that fills', () => {
    const [w, h] = [200, 150]
    const inside = (_: unknown, o: number): boolean => o % w >= 40 && o % w < 140 && o >= 20 * w && o < 115 * w
    const top = Int16Array.from({ length: w * h }, (_, o) => (inside(_, o) ? 10 : 60))
    const f = { w, h, top, ground: top.slice(), eave: top.slice(), owner: new Uint16Array(w * h), matTop: new Uint8Array(w * h) }
    const bed = { f, far: new Float32Array(w * h).fill(99), wet: new Uint8Array(w * h), bears: true } as unknown as Bed
    expect(100 * 95).toBeGreaterThan(HOLLOW.most)
    expect(layPool(bed, { col: 60, row: 60, level: 24 })).toHaveLength(100 * 95)
  })
  test('goes on over the grounds beside its own, and is on none that it does not come to', () => {
    const { spot } = FLOODED.g
    const dry = wetOf(bake(LAKED))
    expect(wetOf(bake(LAKED, { rivers: [{ ...kept(0), spot: spot + 1 }] }))).not.toBe(dry)
    expect(wetOf(bake(LAKED, { rivers: [{ ...kept(0), spot: spot + 40 }] }))).toBe(dry)
  })
  test('still parts where her fire goes from the water it lies in', () => {
    const g = bake(LAKED, { rivers: [kept(0)] })
    const { rivers, go, here } = wild(g, FLOODED.log)
    expect(rivers.live).toHaveLength(0)
    const way = FLOODED.rivers.live[0].s.way
    const { from, along } = leaves(here, way)
    const fire = { col: from.col, row: from.row }
    let gone = 0
    go(3, () => {
      gone += 24 / 30
      Object.assign(fire, along(gone))
      rivers.burn({ force: 'heat', at: { ...fire }, dir: { x: 0, y: 0 }, reach: FIRE.reach, strength: 1, by: 'ship' }, 1 / 30)
    })
    go(20)
    expect(rivers.live).toHaveLength(1)
    expect(rivers.live[0].s.way.length).toBeGreaterThan(40)
  })
  test('makes another ground only after a sleep', () => {
    expect([0, 9, 60, 900, 1e4, 1e6].map(stageOf)).toEqual([0, 0, 0, 0, 3, 4])
  })
  test('no tree grows in it', () => {
    const g = bake(LAKED, { rivers: [kept(0)] })
    expect(g.trees.length).toBeGreaterThan(10)
    expect(g.trees.filter((k) => g.wet[Math.round(k.row) * g.w + Math.round(k.col)] > 0 && bake(LAKED).wet[Math.round(k.row) * g.w + Math.round(k.col)] === 0)).toHaveLength(0)
  })
  test('goes on as it ran where the same ground is made anew', () => {
    const g = bake(LAKED)
    const all = wild(g)
    all.opens()
    all.go(5)
    const long = all.rivers.live[0].s.way.length
    const next = bake(LAKED)
    all.here.ground = next
    all.rivers.arrive(next, keyOf(next), false)
    expect(all.rivers.live[0].s.way.length).toBe(long)
    const { way } = all.rivers.live[0].s
    all.go(1)
    expect(way.slice(0, long).filter((k) => next.wet[Math.round(k.row) * next.w + Math.round(k.col)] > 0).length / long).toBeGreaterThan(0.9)
    const other = bake(LAKED)
    all.rivers.arrive(other, keyOf(other), true)
    expect(all.rivers.live).toHaveLength(0)
  })
})

describe('on a landing', () => {
  /* She hovers high enough to see her shadow beside her. */
  const hovers = (worker: Parameters<typeof landing>[0]) => {
    const all = landing(worker)
    const { scene, go } = all
    go(20, () => scene.phase === 'foot')
    scene.phase = 'low'
    scene.ship.z.x = 40
    go(1)
    const { ship, here } = scene
    return { ...all, shadow: () => ({ mx: here.x(ship.col), my: here.y(ship.row, ship.col) }) }
  }
  test('a press sets her down at once, whether it is held or not, and never burns', () => withWorker((worker) => {
    const { scene, go, input, shadow } = hovers(worker)
    const from = scene.ship.col
    Object.assign(input, { mx: shadow().mx + 60, my: shadow().my, clicked: true, held: true })
    go(0.05)
    expect(scene.ship.goal !== null || scene.phase !== 'low').toBe(true)
    Object.assign(input, { clicked: false })
    go(1.6)
    expect(scene.fire.on).toBe(false)
    expect(scene.ship.col).toBeGreaterThan(from + 20)
  }))
  test('a press held on her shadow burns low and follows the pointer, and a short one there sets her down', () => withWorker((worker) => {
    const { scene, go, input, shadow } = hovers(worker)
    Object.assign(input, { ...shadow(), clicked: true, held: true })
    go(0.05)
    Object.assign(input, { clicked: false })
    go(0.4)
    expect(scene.fire.on).toBe(true)
    const from = scene.ship.col
    Object.assign(input, { mx: shadow().mx + 60 })
    go(1.6)
    expect(scene.ship.z.x).toBeLessThan(FIRE.from)
    expect(scene.ship.col).toBeGreaterThan(from + 20)
    Object.assign(input, { held: false })
    go(0.1)
    expect(scene.fire.on).toBe(false)
    go(1.5)
    Object.assign(input, { ...shadow(), clicked: true, held: true })
    go(0.05)
    Object.assign(input, { clicked: false, held: false })
    go(0.05)
    expect(scene.fire.on).toBe(false)
    expect(scene.ship.goal !== null || scene.phase !== 'low').toBe(true)
  }))
})

describe('people by a kept river', () => {
  test('lay their fields along it, and new ones their fire beside it', () => {
    const { spot } = FLOODED.g
    const way = course().legs.flatMap(longOf)
    const off = (at: { col: number; row: number }): number => Math.min(...way.map((k) => Math.hypot(k.col - at.col, (k.row - at.row) / 0.75)))
    /* A village that lies within reach of it and yet off it. */
    const homes = [1, 2, 3, 0, -1, -2, -3].flatMap((i) => [0, 1, -1].map((j) => spot + i + j * MAP.cols))
    const cell = homes.find((k) => {
      const [h] = bake(spot, { find: false, people: peopleWith([farming(k)]) }).hamlets
      return h !== undefined && off(h.hearth) > 100 && off(h.hearth) < HEARTH_SEEK.most
    })
    expect(cell).toBeDefined()
    const people = peopleWith([farming(cell!)])
    const [bare, by] = [bake(spot, { find: false, people }), bake(spot, { find: false, people, rivers: [kept(100)] })].map((g) => g.hamlets[0])
    expect(off(bare.hearth)).toBeGreaterThan(100)
    expect(off(by.hearth)).toBeLessThan(70)
    expect(Math.max(...by.plots.map(off))).toBeLessThan(Math.max(...bare.plots.map(off)) - 50)
  })
  test('come to it also where she stands beside it herself, and leave her room', () => {
    const { spot } = FLOODED.g
    const way = course().legs.flatMap(longOf)
    const [h] = bake(spot, { find: false, stood: MIDDLE, people: peopleWith([farming(spot)]), rivers: [kept(100)] }).hamlets
    expect(Math.min(...way.map((k) => apart(k, h.hearth)))).toBeLessThan(BANKS.house)
    expect(apart(h.hearth, MIDDLE)).toBeGreaterThan(BANKS.berth)
    expect(h.huts.filter((k) => apart(k, MIDDLE) < k.r + 20)).toHaveLength(0)
  })
})
