import { describe, expect, test } from 'bun:test'
import { Draws } from '../src/render/closer/draws'
import { Gear } from '../src/story/gear/gear'
import { FORE, WET } from '../src/story/land/ground/ground.constants'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { nearestFirm } from '../src/story/land/footing'
import type { Thing } from '../src/story/hands/things/load'
import type { Ground, Tree } from '../src/story/land/ground/ground'
import { lineThing } from '../src/story/land/line/find/find'
import { Drift } from '../src/story/land/line/heavy/drift'
import { LINE } from '../src/story/land/line/line.constants'
import { apart, ringSearch } from '../src/story/village/lay/lie'
import { WINDS } from '../src/story/line/line.constants'
import { groundOf, prepOf } from './helpers/storyCleft'
import { farming, peopleWith } from './helpers/storyGround'
import { madeGround } from './helpers/storyAfoot'
import { lineOn } from './helpers/storyGroundLine'

const ROW = 400
const tree = (col: number, row = ROW): Tree => ({ col, row, high: 30, kind: 0 })
/* Dry land, and deep water between two columns with a shallow rim. */
const strait = (from: number, to: number, trees: Tree[]): Ground => ({
  ...madeGround((col) => ({ wet: col > from + 8 && col < to - 8 ? WET.deep : col > from && col < to ? WET.shallow : 0 })),
  trees,
  isles: [],
})
const flat = (trees: Tree[] = []): Ground => ({ ...madeGround(() => ({})), trees, isles: [] })

function out(g: Ground, col: number, row = ROW) {
  const r = lineOn(g, { col, row })
  Object.assign(r.ship, { col: 300, row: 300 })
  r.pilot.look = 0
  r.run(0.3)
  return r
}
type Out = ReturnType<typeof out>

/* F down for so long with a push, then up until he is down again; how far he came. */
function swings(r: Out, s: number, push = {}): number {
  const from = { col: r.pilot.col, row: r.pilot.row }
  r.run(s, push, true, () => r.line.ride.is === 'flies')
  r.run(6, {}, false, () => !r.line.ride.on)
  return apart(from, r.pilot)
}

describe('F with the line in hand draws him', () => {
  test('to a tree on the other side of water he cannot cross', () => {
    const r = out(strait(700, 840, [tree(862)]), 690)
    expect(r.line.ringed?.is).toBe('fast')
    r.run(4, {}, true, () => r.pilot.col > 840 && !r.line.ride.on)
    r.run(2)
    expect(r.pilot.col).toBeGreaterThan(840)
    expect(r.here.wet(r.pilot.col, r.pilot.row)).toBe(0)
    expect(r.pilot.aloft).toBe(false)
    expect(r.pilot.climb).toBe(0)
  })

  test('and a release in the middle of the swing carries him past it, one that is too early or too late does not', () => {
    const far = (s: number): number => swings(out(flat([tree(760)]), 600), s, { y: 1 })
    const [early, well, late] = [far(0.36), far(1.1), far(9)]
    expect(well).toBeGreaterThan(early * 1.3)
    expect(well).toBeGreaterThan(late * 1.5)
    expect(well).toBeGreaterThan(190)
  })

  test('from one tree to the next with a second shot before he is down', () => {
    const r = out(strait(700, 1000, [tree(852, ROW - 60), tree(1012)]), 690)
    r.run(1.15, { x: 1 }, true)
    r.run(3, { x: 1 }, false, () => r.line.shot.ready || !r.line.ride.on)
    expect(r.line.ride.on).toBe(true)
    r.run(4, { x: 1 }, true, () => !r.line.ride.on)
    r.run(1)
    expect(r.pilot.col).toBeGreaterThan(990)
  })

  test('a bad one ends in the water, and he comes out of it where he can walk', () => {
    const r = out(strait(700, 900, [tree(890)]), 690)
    r.run(0.55, {}, true)
    r.run(12)
    expect(r.here.wet(r.pilot.col, r.pilot.row)).toBeLessThan(WET.deep)
    expect(r.pilot.col).toBeLessThan(712)
    expect(r.afoot.springs.lost).toBe(false)
  })

  test('fast and flat over water he skips on', () => {
    const r = out(strait(700, 1100, [tree(850)]), 690)
    r.run(1.2, { x: 1 }, true)
    const rings = { n: 0, was: 0 }
    r.run(3, { x: 1 }, false, () => {
      const { vz } = r.line.ride.me
      rings.n += vz > rings.was + 30 ? 1 : 0
      rings.was = vz
      return !r.line.ride.on
    })
    expect(rings.n).toBeGreaterThan(0)
  })

  test('F let go while the hook flies calls it home, and it bites nothing any more', () => {
    const r = out(flat([tree(790)]), 600)
    r.run(0.1, {}, true)
    expect(r.line.shot.is).toBe('flies')
    r.run(WINDS.hit + 0.1, {}, false, () => {
      expect(r.line.held).toBeNull()
    })
    expect(r.line.shot.is).toBe('rests')
    expect(r.pilot.col).toBeCloseTo(600, 0)
  })

  test('with nothing about it flies out and comes back empty, slower; F too early clicks', () => {
    const r = out(flat(), 600)
    r.run(0.6, {}, true)
    expect(r.line.held).toBeNull()
    r.step()
    r.step({}, true)
    expect(r.line.shot.clicks).toBeGreaterThan(0)
    r.run(WINDS.hit, {}, false)
    expect(r.line.shot.ready).toBe(false)
    r.run(WINDS.miss, {}, false)
    expect(r.line.shot.ready).toBe(true)
  })

  test('F is never idle on open ground, wherever he looks', () => {
    for (let k = 0; k < 12; k++) {
      const r = out(flat([tree(700)]), 600)
      r.pilot.look = k * 0.52
      r.run(0.2)
      r.step({}, true)
      expect(r.line.shot.goes).toBe(true)
    }
  })
})

describe('what is loose', () => {
  const pulled = (is: 'log' | 'lump', s: number, push = {}): { r: Out; d: Drift; came: number } => {
    const r = out(flat(), 600)
    r.line.drifts.look()
    const d = new Drift(740, ROW, is, 12, 3)
    r.line.drifts.all = [d]
    r.run(0.2)
    r.run(s, push, true)
    return { r, d, came: 740 - d.col }
  }

  test('ore comes into his hands', () => {
    const r = out(flat(), 600)
    r.works.bench.yard.things.push({ kind: 'iron', col: 720, row: ROW, id: 3, shape: 0, air: null })
    r.run(0.2)
    expect(r.line.ringed?.is).toBe('haul')
    r.run(2.5, {}, true, () => r.works.hands.held.item !== null)
    expect(r.works.hands.held.item?.kind).toBe('iron')
  })

  test('a log comes slowly, a lump slower still', () => {
    const [log, lump] = [pulled('log', 1.4).came, pulled('lump', 1.4).came]
    expect(log).toBeGreaterThan(lump * 1.15)
    expect(lump).toBeGreaterThan(12)
    expect(log).toBeLessThan(110)
  })

  test('and drags behind him as he walks away, holding him back', () => {
    const { r, d, came } = pulled('log', 3, { x: -1 })
    expect(came).toBeGreaterThan(40)
    const free = out(flat(), 600)
    free.run(3, { x: -1 })
    expect(600 - r.pilot.col).toBeLessThan((600 - free.pilot.col) * 0.85)
    expect(apart(r.pilot, d)).toBeLessThan(LINE.far)
  })
})

describe('what is on the rope', () => {
  const KEY = { sysId: 5, slot: 2, moon: -1, spot: 7 }
  const iron = (col: number, id = 3): Thing => ({ kind: 'iron', col, row: ROW, id, shape: 0, air: null })
  /* Iron that lies on this ground from the first, on the rope and on its way to him. */
  const drags = (id = 3) => {
    const r = out(flat(), 600)
    const { yard, finds } = r.works.bench
    yard.key = KEY
    yard.things.push(iron(720, id))
    r.run(0.2)
    r.run(2, {}, true, () => yard.things[0].col < 700)
    expect(r.line.held?.what.is).toBe('haul')
    return { ...r, yard, finds, kept: () => r.works.bench.needs.hold.length }
  }

  test('is still that ground\'s when he leaves, and is not in her hold as well', () => {
    const r = drags()
    expect(r.finds.gone(KEY, 3)).toBe(false)
    r.works.leave()
    expect([r.finds.gone(KEY, 3), r.kept(), r.line.held]).toEqual([false, 0, null])
  })

  test('nor when it was let go of and has not come to rest', () => {
    const r = drags()
    r.run(0.05)
    expect(r.line.held).toBeNull()
    expect(r.yard.things[0].air).not.toBeNull()
    r.works.leave()
    expect([r.finds.gone(KEY, 3), r.kept()]).toEqual([false, 0])
  })

  test('and is his once he has it in his hands, or it has flown into her', () => {
    const r = drags()
    r.run(3, {}, true, () => r.works.hands.held.item !== null)
    expect(r.finds.gone(KEY, 3)).toBe(true)
    const far = drags()
    far.works.hands.loose.drop(far.yard.things[0])
    expect(far.finds.gone(KEY, 3)).toBe(true)
  })

  test('hooked in flight it stays on it when he touches down with F kept down', () => {
    const r = out(flat([tree(760)]), 600)
    r.run(1.1, { y: 1 }, true)
    r.run(3, {}, false, () => r.line.shot.ready || !r.line.ride.on)
    expect(r.line.ride.on).toBe(true)
    const { me } = r.line.ride
    r.pilot.look = Math.atan2(me.vy, me.vx)
    const log = new Drift(r.pilot.col + Math.cos(r.pilot.look) * 95, r.pilot.row + Math.sin(r.pilot.look) * 95 * FORE, 'log', 12, 3)
    r.line.drifts.all = [log]
    const seen = { aloft: false, down: 0 }
    r.run(4, {}, true, () => {
      const on = r.line.held?.what.is === 'haul'
      seen.aloft ||= on && r.line.ride.on
      if (seen.aloft && !r.line.ride.on) {
        seen.down++
        expect(on).toBe(true)
      }
      return seen.down > 20
    })
    expect([seen.aloft, seen.down > 20]).toEqual([true, true])
  })
})

describe('F is the line\'s only when he has it in hand', () => {
  const holding = (kind: 'iron' | 'water') => {
    const r = out(flat([tree(700)]), 600)
    r.works.hands.held.raise({ kind, shape: 0, id: -1 }, 600, ROW)
    r.run(1)
    return r
  }

  test('another tool he chose keeps it, on his feet and in flight', () => {
    const r = out(flat([tree(700)]), 600)
    r.gear.choose(0)
    expect(r.gear.chosen).toBe('torch')
    r.run(0.2)
    r.step({}, true)
    expect([r.line.ringed, r.line.shot.goes]).toEqual([null, false])
    r.gear.choose(2)
    r.run(0.1)
    r.run(1, {}, true, () => r.line.ride.is === 'roped')
    r.run(0.3, {}, true)
    r.gear.choose(0)
    r.run(3, {}, false, () => r.line.shot.ready)
    r.step({}, true)
    expect(r.line.shot.goes).toBe(false)
  })

  test('iron in his arms he lays down for it', () => {
    const r = holding('iron')
    expect(r.line.ringed?.is).toBe('fast')
    r.step({}, true)
    expect([r.works.hands.held.item, r.line.shot.goes]).toEqual([null, true])
    expect(r.works.bench.yard.things.map((k) => k.kind)).toEqual(['iron'])
  })

  test('a ball of water he keeps, and shakes his head', () => {
    const r = holding('water')
    expect(r.line.ringed).toBeNull()
    r.step({}, true)
    expect([r.works.hands.held.item?.kind, r.line.shot.goes]).toEqual(['water', false])
    expect(r.pilot.nay).toBeGreaterThan(0)
  })
})

describe('he finds one line and no more', () => {
  test('on the ground only while he has none, worn or hung up, from wherever it came', () => {
    const gear = new Gear()
    expect(lineThing(gear, () => true)).toHaveLength(1)
    gear.wear('line', 'belt2')
    expect(lineThing(gear, () => true)).toHaveLength(0)
    const hung = new Gear()
    hung.wear('line', 'belt2')
    hung.wear('glove', 'belt2')
    expect(hung.hung).toContain('line')
    expect(lineThing(hung, () => true)).toHaveLength(0)
  })
})

describe('whatever he presses', () => {
  const WORLDS = [['temperate', 4242], ['ocean', 11], ['lava', 2], ['frozen', 5], ['temperate', 9], ['desert', 3], ['ocean', 7], ['barren', 6]] as const

  /* Villages by the water, on slopes and among trees; everywhere the old ship lies near where he comes down. */
  const TOWNS = [4775, 4903, 3300, 2900, 5600] as const
  const town = (cell: number): Ground => bakeGround({ prep: prepOf('temperate', 4242), cell, find: false, people: peopleWith([farming(cell)]), light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 })
  const PLACES: readonly (readonly [string, number, () => Ground])[] = [...WORLDS.map(([cls, seed]) => [cls, seed, () => groundOf(cls, seed, 1900 + seed)] as const), ...TOWNS.map((cell) => ['town', cell, () => town(cell)] as const)]

  test('he is never left in deep water, in a wall or where he cannot get away', () => {
    const rode = { ropes: 0, skids: 0, sinks: 0, homes: 0, hulk: 0 }
    for (const [cls, seed, ground] of PLACES) {
      const g = ground()
      for (let run = 0; run < 5; run++) {
        const any = new Draws(seed * 31 + run)
        const r = lineOn(g, { col: 680, row: 378 }, run % 2 === 1)
        Object.assign(r.ship, { col: 680, row: 350 })
        const { works } = r
        works.homes = g.hamlets
        works.bench.yard.wreck = { ...nearestFirm(r.here, { col: 680 + (run % 2 === 0 ? 75 : -75), row: 400 }), heading: 0.4 * run }
        r.pilot.put(ringSearch({ col: 680, row: 378 }, 8, 300, (c) => !r.here.lost(c.col, c.row) && r.here.wet(c.col, c.row) < WET.deep && !works.blocked(c.col, c.row))!, null)
        /* How often he flew or slid against a wall. */
        const wall = works.blocked
        const { ride } = r.line
        let hit = false
        Object.assign(works, { blocked: (col: number, row: number): boolean => {
          const is = wall(col, row)
          hit ||= is && ride.on
          return is
        } })
        let near = false
        let was = 'rests'
        for (let k = 0; k < 70; k++) {
          const push = { x: any.next() < 0.3 ? 0 : any.next() < 0.5 ? -1 : 1, y: any.next() < 0.3 ? 0 : any.next() < 0.5 ? -1 : 1, act: any.next() < 0.1 }
          const f = any.next() < 0.65
          r.run(any.next() * 1.3, push, f, () => {
            if (![r.pilot.col, r.pilot.row, r.pilot.climb].every(Number.isFinite)) {
              throw new Error(`${cls} ${seed} ${run}: nowhere`)
            }
            const { is } = r.line.ride
            rode.ropes += is === 'roped' && was !== is ? 1 : 0
            rode.skids += is === 'skids' && was !== is ? 1 : 0
            rode.sinks += is === 'rests' && was === 'flies' && r.here.wet(r.pilot.col, r.pilot.row) >= WET.deep ? 1 : 0
            was = is
            if (hit && !near) {
              const { col, row } = works.bench.yard.wreck!
              rode[Math.hypot(col - r.pilot.col, row - r.pilot.row) < 60 ? 'hulk' : 'homes']++
            }
            near = hit
            hit = false
          })
        }
        r.run(14)
        const { pilot, here } = r
        const where = `${cls} ${seed} ${run} at ${pilot.col.toFixed(0)},${pilot.row.toFixed(0)}`
        expect([where, here.wet(pilot.col, pilot.row) < WET.deep, here.lost(pilot.col, pilot.row), wall(pilot.col, pilot.row), r.line.ride.on, r.afoot.springs.lost]).toEqual([where, true, false, false, false, false])
        /* From there on foot, or off the edge and out of the water by her. */
        for (let k = 0; k < 24 && r.afoot.springs.stranded; k++) {
          const a = k * 0.7
          r.run(5, { x: Math.cos(a), y: Math.sin(a) })
          r.run(8)
        }
        expect([where, r.afoot.springs.stranded]).toEqual([where, false])
      }
    }
    /* And that he rode, slid and fell in often enough for this to say something. */
    expect([rode.ropes > 200, rode.skids > 60, rode.sinks > 15, rode.homes > 20, rode.hulk > 20]).toEqual([true, true, true, true, true])
  }, 120_000)
})
