import { describe, expect, test } from 'bun:test'
import type { By } from '../src/story/force/force'
import { GroundCues } from '../src/story/hints/groundCues'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { Tracks } from '../src/story/land/view/tracks'
import { Here } from '../src/story/land/here'
import type { Stream } from '../src/story/river/run/stream'
import { Shores } from '../src/story/river/folk/shores'
import { FLOODS } from '../src/story/river/folk/shores.constants'
import { apart } from '../src/story/village/lay/lie'
import { Folk } from '../src/story/village/folk/folk'
import type { Person } from '../src/story/village/folk/person'
import { farming, greenPrep, landing, peopleWith, withWorker } from './helpers/storyGround'

/* A village at midday, and water that runs where the test says. */
function village() {
  const spot = 6413
  const people = peopleWith([farming(spot + 1)])
  const g = bakeGround({ prep: greenPrep, cell: spot, find: false, people, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, ship: { col: 680, row: 350 } })
  const here = new Here()
  here.ground = g
  const folk = new Folk(here, new Tracks())
  folk.arrive(g, people)
  const wronged: By[] = []
  const shores = new Shores(here, folk, (_, by) => void wronged.push(by))
  const [hamlet] = g.hamlets
  const stream = (row: number, runs: boolean, long = 160): Stream => {
    const way = Array.from({ length: long }, (_, k) => ({ col: hamlet.hearth.col - long / 2 + k, row }))
    return { way, head: way[way.length - 1], runs, flood: 0 } as unknown as Stream
  }
  const go = (seconds: number, s: Stream | null, seen: (who: readonly Person[]) => void = () => undefined): void => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      shores.step(1 / 30, s === null ? [] : [{ s, by: 'pilot' }])
      folk.step(1 / 30, { ship: { col: -900, row: -900 }, aloft: false, pilot: null, table: { laid: [], take: (k) => k, give: () => undefined, forget: () => undefined }, bears: null, aims: null })
      seen(folk.all)
    }
  }

  go(3, null)
  /* The nearest row below the fire that goes through no house. */
  let by = hamlet.hearth.row + 40
  while (hamlet.huts.some((h) => Math.abs(h.row - by) < h.r + 6)) {
    by++
  }
  return { hamlet, folk, wronged, stream, go, by }
}

describe('water that comes to a village', () => {
  test('brings them running to its bank, where they drink and are glad', () => {
    const { by: row, folk, stream, go, wronged } = village()
    const did = { ran: 0, drank: new Set<number>(), waved: new Set<number>() }
    go(26, stream(row, false), (all) => all.filter((k) => k.called).forEach((k) => {
      did.ran = Math.max(did.ran, all.filter((o) => o.called).length)
      if (k.does === 'draw' && Math.abs(k.row - row) < 22) {
        did.drank.add(k.id)
      }
      if (k.waves) {
        did.waved.add(k.id)
      }
    }))
    expect(did.ran).toBeGreaterThan(folk.all.length / 3)
    expect(did.drank.size).toBeGreaterThan(1)
    expect(did.waved.size).toBeGreaterThan(1)
    expect(wronged).toEqual([])
  })
  test('brings them once, and lets each go home', () => {
    const { by, folk, stream, go } = village()
    const s = stream(by, false)
    go(50, s)
    expect(folk.all.filter((k) => k.called || k.waves)).toHaveLength(0)
    go(10, s)
    expect(folk.all.filter((k) => k.called)).toHaveLength(0)
  })
  test('leaves them alone from far off', () => {
    const { hamlet, folk, stream, go } = village()
    go(6, stream(hamlet.hearth.row + 400, false))
    expect(folk.all.filter((k) => k.called)).toHaveLength(0)
  })
  test('is a wrong of his where it goes through a house, once for each, and nobody dances', () => {
    const { hamlet, folk, stream, go, wronged } = village()
    const hut = hamlet.huts[0]
    const s = stream(hut.row, false, 400)
    const drowned = hamlet.huts.filter((h) => s.way.some((k) => apart(k, h) < h.r - FLOODS.wall))
    go(20, s)
    expect(wronged).toEqual(drowned.map(() => 'pilot' as const))
    expect(folk.all.some((k) => k.waves)).toBe(false)
  })
  test('is run from where it comes at one', () => {
    const { folk, stream, go } = village()
    const who = folk.all.find((k) => !k.hidden)!
    const s = stream(who.row, true, 16)
    Object.assign(s, { head: { col: who.col + 8, row: who.row } })
    const from = apart(who, s.head)
    go(0.5, s)
    expect(who.called).toBe(true)
    go(2.5, s)
    expect(apart(who, s.head)).toBeGreaterThan(from + 15)
  })
})

describe('a river set free', () => {
  test('is a deed of its own by each way: his push, his spark on the ice, her fire from the air', () => withWorker((worker) => {
    const { scene, go, input } = landing(worker)
    go(20, () => scene.phase === 'foot')
    const did: string[] = []
    const cues = new GroundCues(scene, input, (act) => void did.push(act))
    const { rivers } = scene
    const frees = (lake: object | null, ice: boolean): string[] => {
      did.length = 0
      Object.assign(rivers, { stone: { ice } })
      rivers.live.push({ lake } as never)
      cues.step(1 / 30)
      return did.filter((k) => k !== 'walk')
    }
    expect([frees({}, false), frees({}, true), frees(null, true)]).toEqual([['turn'], ['crack'], ['lead']])
    rivers.live.length = 0
  }))
})

describe('the hint of her fire', () => {
  test('is drawn under her over ice alone, and goes while she burns', () => withWorker((worker) => {
    const { scene, go, input } = landing(worker)
    go(20, () => scene.phase === 'foot')
    scene.phase = 'low'
    const cues = new GroundCues(scene, input, () => undefined)
    const acts = (): string[] => cues.cues().map((k) => k.act)
    expect(acts()).not.toContain('lead')
    Object.assign(scene.rivers, { overIce: () => true })
    expect(acts()[0]).toBe('lead')
    Object.assign(scene.fire, { on: true })
    expect(acts()).toEqual([])
  }))
})
