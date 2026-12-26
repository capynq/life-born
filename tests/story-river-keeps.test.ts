import { describe, expect, test } from 'bun:test'
import { MAT_AT } from '../src/render/closer/light/lut'
import { M } from '../src/render/closer/mats.constants'
import { samplePlanet } from '../src/surface'
import { Deeds } from '../src/story/deeds/deeds'
import { Answerers } from '../src/story/force/answerers'
import type { By } from '../src/story/force/force'
import type { Ground, GroundAsk } from '../src/story/land/ground/ground'
import { FORE, MIDDLE } from '../src/story/land/ground/ground.constants'
import { Here } from '../src/story/land/here'
import { Tracks } from '../src/story/land/view/tracks'
import { SHIP } from '../src/story/land/land.constants'
import { footSpots } from '../src/story/land/view/ship/lander'
import { Lean } from '../src/story/river/answer/lean'
import { RiverAnswers } from '../src/story/river/answer/riverAnswers'
import { Shores } from '../src/story/river/folk/shores'
import type { Course } from '../src/story/river/keep/course'
import { RiverLog } from '../src/story/river/keep/log'
import { KEEP } from '../src/story/river/river.constants'
import type { Stream } from '../src/story/river/run/stream'
import { Folk } from '../src/story/village/folk/folk'
import { apart } from '../src/story/village/lay/lie'
import { rootedOf } from '../src/story/village/lay/stands'
import type { Hut } from '../src/story/village/village'
import { farming, greenPrep, peopleWith } from './helpers/storyGround'
import { at, bake, keyOf, wild } from './helpers/storyRiver'

const cold = { ...greenPrep, planet: samplePlanet('frozen', 4242), cls: 'frozen' as const, tempK: 220 }
/* Its river comes down a steep rim. */
const STEEP = 6996
const course = (lake: boolean, col = 100): Course => ({ legs: [[col, 100, col + 10, 104, col + 24, 110]], pools: [], pond: 2, flood: 0, lake })
const ground = (spot: number, slot = 2) => ({ sysId: 5, slot, moon: -1, spot })
const lakesOf = (log: RiverLog, slot = 2): number => log.on(ground(0, slot)).filter((k) => k.runs.some((r) => r.course.lake)).length

/* The stone or the ice is taken from before the lake, and all its water runs. */
function drained(cell: number, over: Partial<GroundAsk> = {}, seconds = 45) {
  const g = bake(cell, over)
  const all = wild(g)
  const stone = all.rivers.stone!
  const mouth = { ...stone.at }
  all.go(3.2, () => stone.hit({ force: stone.ice ? 'heat' : 'push', at: mouth, dir: { x: 1, y: 0 }, reach: 19, strength: 1, by: 'pilot' }, 1 / 30))
  all.go(seconds)
  return { ...all, g }
}

describe('what is kept of rivers', () => {
  test('takes no place from what else was done', () => {
    const log = new RiverLog()
    const deeds = new Deeds()
    for (let k = 0; k < 80; k++) {
      log.add(ground(k), k, course(true))
    }
    for (const what of ['hurt', 'burnt', 'saved'] as const) {
      deeds.add({ ground: ground(1), col: 100, row: 50, what, by: 'pilot', year: 90, size: 1 })
    }
    expect(deeds.state).toHaveLength(3)
  })
  test('is one place for a ground, however many arms and pools it has, and its lake stays gone', () => {
    const log = new RiverLog()
    log.add(ground(7), 1, course(true))
    for (let k = 0; k < 200; k++) {
      log.add(ground(7), 2, course(false, 100 + k))
    }
    const [row, ...more] = log.on(ground(7))
    expect(more).toEqual([])
    expect(row.runs).toHaveLength(KEEP.runs)
    expect(row.runs[0].course.lake).toBe(true)
  })
  test('has its bounds on each world, beyond which a lake still never comes back', () => {
    const log = new RiverLog()
    log.add(ground(3, 4), 0, course(true))
    for (let k = 0; k < 120; k++) {
      log.add(ground(k), k, course(true))
      log.add(ground(1000 + k), k, course(false))
    }
    expect(lakesOf(log)).toBe(120)
    expect(lakesOf(log, 4)).toBe(1)
    const long = log.on(ground(0)).filter((k) => k.runs.some((r) => r.course.legs.length > 0))
    expect(long).toHaveLength(KEEP.lakes + KEEP.grounds)
    const lost = log.on(ground(0)).find((k) => k.ground.spot === 0)!
    expect(lost.runs[0].course.legs).toEqual([])
    const again = new RiverLog()
    again.restore(structuredClone(log.state))
    expect(again.state).toEqual(log.state)
    expect(again.add(ground(5), 1, course(false)).id).toBe(log.add(ground(5), 1, course(false)).id)
  })
  test('goes on for a river that runs from the very place where another has come to rest', () => {
    const { g, rivers, log, here, said } = drained(STEEP)
    const row = log.state![0]
    said.year = 5
    const arm = log.add(keyOf(g), 5, { ...row.runs[0].course, lake: false })
    const [{ s }] = rivers.live
    Object.assign(s, { water: 60, over: false })
    Object.assign(rivers.live[0], { run: arm })
    const next = bake(g.spot, { find: false, rivers: rivers.asked(keyOf(g)) })
    here.ground = next
    rivers.arrive(next, keyOf(g), false)
    expect(next.laid).toEqual([row.runs[0].id])
    expect(rivers.live.map((k) => k.s === s)).toEqual([true])
  })
})

describe('a river from a steep rim', () => {
  const { g, rivers, course: kept } = drained(STEEP)
  const next = bake(g.spot, { find: false, rivers: [{ id: 1, course: kept(), spot: g.spot, years: 0 }] })
  /* The most it goes up from any place before. */
  const climbs = (on: Ground): number => {
    const { s } = rivers.live[0]
    let low = Infinity
    let most = 0
    s.way.forEach((k, n) => {
      low = s.breaks.includes(n) ? Infinity : low
      const high = on.floor[at(on, k)]
      most = Math.max(most, high - low)
      low = Math.min(low, high)
    })
    return most
  }
  test('never climbs, as it runs and when its ground is made anew', () => {
    expect(climbs(g)).toBeLessThan(2)
    expect(climbs(next)).toBeLessThan(2)
  })
})

test('no flower is drawn down a slope as a streak', () => {
  const { g, course: kept } = drained(962)
  for (const on of [g, bake(g.spot, { find: false, rivers: [{ id: 1, course: kept(), spot: g.spot, years: 200 }] })]) {
    const rows = new Map<number, number>()
    on.tones.forEach((k, p) => k >> MAT_AT === M.blossom && rows.set(on.cell[p], (rows.get(on.cell[p]) ?? 0) + 1))
    expect(rows.size).toBeGreaterThan(100)
    expect([...rows.values()].filter((n) => n > 2)).toEqual([])
  }
})

test('the river itself keeps off the place where she comes down, however its ground lies', () => {
  const { g, rivers } = drained(13461, { prep: cold })
  const { way } = rivers.live[0].s
  expect(way.length).toBeGreaterThan(200)
  expect(Math.min(...way.map((k) => apart(k, MIDDLE)))).toBeGreaterThan(20)
  for (const f of [{ x: 0, y: 0 }, ...footSpots(0, SHIP.len)]) {
    expect(g.wet[at(g, { col: MIDDLE.col + f.x, row: MIDDLE.row + f.y * FORE })]).toBe(0)
  }
})

/* Whether water comes to where a house stood. */
const isWet = (g: Ground, h: Hut): boolean => g.wet.some((k, o) => k > 0 && apart({ col: o % g.w, row: Math.floor(o / g.w) }, h) < h.r + 1)

describe('a village whose ground is made anew with a river', () => {
  test('stays where it stands, all but what the water has taken', () => {
    for (const cell of [1393, 4410]) {
      const ask = { prep: cold, people: peopleWith([farming(cell, { size: 0.3 })]) }
      const { g, course: kept } = drained(cell, ask)
      const [home] = g.hamlets
      const river = { id: 1, course: kept(), spot: g.spot, years: 0 }
      const makings = [{ known: g.hamlets.map(rootedOf) }, { rivers: [{ ...river, homes: g.hamlets.map(rootedOf) }] }]
      for (const over of makings) {
        const next = bake(cell, { ...ask, find: false, rivers: [river], ...over })
        const [now] = next.hamlets
        expect(apart(now.hearth, home.hearth)).toBeLessThan(0.1)
        const gone = home.huts.filter((h) => !now.huts.some((k) => k.seed === h.seed && apart(k, h) < 0.1))
        expect(gone.filter((h) => !isWet(next, h))).toEqual([])
        expect(gone.length).toBeLessThan(home.huts.length / 2)
        expect(home.plots.filter((k) => now.plots.some((q) => apart(q, k) < 0.1)).length).toBeGreaterThan(0)
      }
    }
  })
})

test('a flood that still runs through a house as the ground is made anew is one wrong, not two', () => {
  const spot = 6413
  const people = peopleWith([farming(spot + 1)])
  const ask = { find: false, people }
  const here = new Here()
  const folk = new Folk(here, new Tracks())
  const wronged: By[] = []
  const shores = new Shores(here, folk, (_, by) => void wronged.push(by))
  const settles = (g: Ground): void => {
    here.ground = g
    folk.arrive(g, people)
  }
  const first = bake(spot, ask)
  settles(first)
  const [hut] = first.hamlets[0].huts
  const way = Array.from({ length: 24 }, (_, k) => ({ col: hut.col - 12 + k, row: hut.row }))
  const s = { way, head: way[23], runs: true, flood: 0 } as unknown as Stream
  const goes = (): void => {
    for (let k = 0; k < 60; k++) {
      shores.step(1 / 30, [{ s, by: 'pilot' }])
    }
  }
  goes()
  const many = wronged.length
  settles(bake(spot, { ...ask, known: first.hamlets.map(rootedOf) }))
  goes()
  expect(many).toBeGreaterThan(0)
  expect(wronged).toHaveLength(many)
})

test('running water does not open the lake of another', () => {
  const { here, rivers } = wild(bake(STEEP))
  const answerers = new Answerers()
  answerers.add(new RiverAnswers(here, rivers, new Lean(here)))
  const { at: stands } = rivers.stone!
  const push = { force: 'push', at: { ...stands }, dir: { x: 1, y: 0 }, reach: 9, strength: 30, by: 'pilot' } as const
  const pushes = (flows: boolean): boolean => {
    for (let k = 0; k < 120; k++) {
      answerers.send(flows ? { ...push, flows } : push)
      answerers.step(1 / 30)
    }
    return rivers.stone!.open
  }
  expect([pushes(true), pushes(false)]).toEqual([false, true])
})
