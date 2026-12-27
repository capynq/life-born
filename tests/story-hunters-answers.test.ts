import { describe, expect, test } from 'bun:test'
import type { Blow, Force } from '../src/story/force/force'
import { FORE, WET } from '../src/story/land/ground/ground.constants'
import { BARS, FED, NIGHTS, PLUCK, PULLED, RAID } from '../src/story/hunters/hunters.constants'
import { Raid, raided } from '../src/story/hunters/ways/raid'
import type { Stalk } from '../src/story/hunters/ways/stalk'
import { clearOf } from '../src/story/hunters/ways/sneak'
import { apart, offBy } from '../src/story/village/lay/lie'
import { PIECES, ROW } from '../src/story/gear/pieces.constants'
import { LINE_PLACE } from '../src/story/line/line.constants'
import { LAMPS } from '../src/story/evening/evening.constants'
import { lightsOf } from '../src/story/evening/lamps'
import { seenAt } from '../src/story/hands/bench'
import { FLARE } from '../src/story/hands/hands.constants'
import { toolDeed } from '../src/story/hands/press/tool'
import { Seam } from '../src/story/hands/weld/seam'
import { DT, madeGround } from './helpers/storyAfoot'
import { ALONE, hunted, TOGETHER } from './helpers/storyHunters'

type Rig = ReturnType<typeof hunted>
const pack = (r: Rig) => r.hunters.pack!
const nearest = (r: Rig): number => Math.min(...pack(r).beasts.map((k) => apart(k, r.pilot)))
const things = (r: Rig) => r.works.bench.yard.things
/* So long till one creeps up or leaps. */
const comes = (r: Rig, stalk: Stalk, s: number, each: () => void = () => undefined, f = false): boolean => r.run(s, () => {
  each()
  return stalk.creeps !== null || stalk.leap !== null
}, f)
const struck = (r: Rig, force: Force, strength: number): void => {
  const [who] = pack(r).beasts
  const blow: Blow = { force, at: { col: who.col - 10, row: who.row }, dir: { x: 1, y: 0 }, reach: 60, strength, by: 'pilot' }
  r.works.hands.answerers.around(force, who, 1).forEach((k) => k.hit(blow, 1 / 60))
}
const lays = (r: Rig, at: { col: number; row: number }, id = 900): void => {
  things(r).push({ kind: 'gourd', shape: 0, id, col: Math.round(at.col), row: Math.round(at.row), air: null, laid: true })
}
/* The torch from its place in his gear; F is held from the next step on. */
const takesTorch = (r: Rig): void => r.gear.choose(ROW.indexOf('hand'))
const comesWith = { time: 0, first: false }

describe('fire', () => {
  test('while his torch burns they stay out of its light and none comes on', () => {
    const r = hunted(TOGETHER)
    const stalk = r.stalked()
    takesTorch(r)
    r.run(12, undefined, true)
    expect(comes(r, stalk, 30, () => expect(nearest(r)).toBeGreaterThan(BARS.torch - 2), true)).toBe(false)
  })

  test('his torch holds them off a herd as well: whatever they are after, they stay out of its light', () => {
    const r = hunted()
    r.stalked()
    takesTorch(r)
    r.step(true)
    expect(r.hunters.field.bars).toContainEqual({ at: r.pilot, r: BARS.torch })
  })

  test('a torch lit before the leap calls it off', () => {
    const r = hunted()
    const stalk = r.stalked()
    r.run(60, () => stalk.leap !== null)
    takesTorch(r)
    r.run(0.1, undefined, true)
    expect([stalk.leap, r.pilot.down]).toEqual([null, 0])
  })

  test('F lights the torch in the open by dusk and night, for as long as it is held, and never by day', () => {
    const r = hunted()
    const { hands } = r.works
    const lit = (hour: string, f: boolean): boolean => {
      Object.assign(r.hunters.evening, { hour, s: 1, lasts: 1e4 })
      r.step(f)
      return hands.flame !== null
    }
    r.alone()
    takesTorch(r)
    expect([lit('day', true), r.pilot.nay > 0]).toEqual([false, true])
    r.step()
    r.pilot.nay = 0
    expect([lit('dusk', true), lit('night', true), lit('night', true), r.pilot.nay]).toEqual([true, true, true, 0])
    expect(lightsOf({ ...r, here: r.works.bench.here, afoot: true, ship: r.ship as never, burning: [], brands: [] })[0].much).toBe(LAMPS.torch.much)
    expect(lit('night', false)).toBe(false)
    expect([lit('night', true), lit('day', true)]).toEqual([true, false])
  })

  test('it is held toward the pointer while that leads, and by the way keys without it', () => {
    const r = hunted()
    const { hands, bench } = r.works
    r.alone()
    takesTorch(r)
    const blow = { force: 'heat', at: r.pilot, dir: { x: 1, y: 0 }, reach: 20, strength: 1, by: 'pilot', lead: { x: 0, y: 0, wx: 1, wy: 0, mouse: false } } as Blow
    hands.pointer = { x: r.pilot.col - 60, y: seenAt(bench.here, r.pilot) - FLARE.up }
    hands.flare.hit(blow, DT)
    expect(Math.cos(r.pilot.look)).toBeLessThan(-0.9)
    hands.pointer = null
    hands.flare.hit(blow, DT)
    expect(Math.cos(r.pilot.look)).toBeGreaterThan(0.9)
  })

  test('near her an open plate goes before it: F walks him there', () => {
    const r = hunted()
    const { hands } = r.works
    r.alone()
    takesTorch(r)
    Object.assign(r.hunters.evening, { hour: 'night', s: 1, lasts: 1e4 })
    Object.assign(r.ship, offBy(r.pilot, 70, 0))
    r.step()
    expect(toolDeed(hands).does).toBe('light')
    hands.spots.seams.push(new Seam('engine', { kind: 'iron', shape: 1, id: -1 }))
    expect(toolDeed(hands).does).toBe('goes')
  })

  test('with another tool in his hand F lights nothing', () => {
    const r = hunted()
    r.alone()
    Object.assign(r.hunters.evening, { hour: 'night', s: 1, lasts: 1e4 })
    r.run(0.5, () => expect(r.works.hands.flame).toBeNull(), true)
  })

  test('beside her they do not come to him', () => {
    const r = hunted()
    const stalk = r.stalked()
    Object.assign(r.ship, offBy(r.pilot, -14, 0))
    r.run(12)
    const [who] = pack(r).beasts
    r.run(40, () => {
      expect(apart(who, r.ship)).toBeGreaterThan(BARS.ship - 3)
      expect(stalk.leap).toBeNull()
    })
  })

  test('a place in the light is moved out to its rim', () => {
    const bar = { at: { col: 100, row: 100 }, r: 40 }
    expect(apart(clearOf([bar], { col: 110, row: 100 }), bar.at)).toBeCloseTo(40 + BARS.clear, 5)
    expect(clearOf([bar], { col: 190, row: 100 })).toEqual({ col: 190, row: 100 })
  })
})

describe('his tools', () => {
  test('two pushes of the glove, or two shocks, and they have had enough; none is dead', () => {
    for (const force of ['push', 'shock'] as const) {
      const r = hunted(TOGETHER)
      r.stalked()
      const { length } = pack(r).beasts
      struck(r, force, 1)
      const [who] = pack(r).beasts
      expect(who.led).not.toBeNull()
      expect(pack(r).pluck).toBeCloseTo(PLUCK.all - PLUCK[force], 5)
      expect(r.run(20, () => who.led === null)).toBe(true)
      expect(r.hunters.hunt).not.toBeNull()
      struck(r, force, 1)
      r.step()
      expect([r.hunters.hunt, pack(r).rests, pack(r).beasts.length]).toEqual([null, NIGHTS.beaten, length])
    }
  })

  test('a push sends one away from him', () => {
    const r = hunted()
    r.stalked()
    const [who] = pack(r).beasts
    const { col } = who
    struck(r, 'push', PIECES.glove.strength)
    r.run(1)
    expect(who.col).toBeGreaterThan(col + 5)
  })

  test('the rod itself finds one of them', () => {
    const r = hunted()
    r.stalked()
    const [who] = pack(r).beasts
    Object.assign(who, offBy(r.pilot, 40, 0))
    const at = { col: who.col, row: who.row }
    r.look(at)
    r.run(1.2, () => void Object.assign(who, at), true)
    r.step()
    expect(who.down).toBe(true)
    expect(pack(r).pluck).toBeLessThan(PLUCK.all)
  })

  test('a weak spark and water only wear them down', () => {
    const r = hunted()
    r.stalked()
    struck(r, 'shock', 0.1)
    struck(r, 'water', 1)
    expect(pack(r).beasts[0].led).toBeNull()
    expect(pack(r).pluck).toBeCloseTo(PLUCK.all - PLUCK.spark - PLUCK.water, 5)
  })

  test('shot with the line it is drawn along, braces itself, tears loose with a snap, and never comes to his feet', () => {
    for (const off of [58, 130]) {
      const r = hunted()
      r.stalked()
      const [who] = pack(r).beasts
      r.hunters.hunt = null
      r.line.living = { folk: () => [], boats: () => [], beasts: () => [...r.hunters.hauls()] }
      r.gear.choose(ROW.indexOf(LINE_PLACE))
      r.herd.beasts.length = 0
      Object.assign(who, offBy(r.pilot, off, 0))
      r.look(who)
      r.run(0.4, () => void Object.assign(who, offBy(r.pilot, off, 0)))
      expect(r.run(2, () => r.line.held !== null, true)).toBe(true)
      expect([r.line.held!.what.is, who.down]).toEqual(['haul', true])
      let [least, up, braced] = [Infinity, 0, 0]
      let sparks = 0
      expect(r.run(3, () => {
        least = Math.min(least, apart(who, r.pilot))
        braced += !who.down && r.line.held !== null ? DT : 0
        up += DT
        sparks = r.line.bits.all.length
        return r.line.held === null
      }, true)).toBe(true)
      expect([who.led?.is, who.down]).toEqual(['rest', false])
      expect(braced).toBeGreaterThan(PULLED.braces - 0.1)
      expect(up).toBeLessThan(2)
      expect(sparks).toBeGreaterThan(0)
      expect(least).toBeGreaterThan(33)
      expect(least).toBeLessThan(off - 8)
      r.run(PULLED.gets + 0.2, undefined, true)
      expect(who.led).toBeNull()
    }
  })

  test('the line pulls it off its feet, and let go it finds them again', () => {
    const r = hunted()
    r.stalked()
    const [who] = pack(r).beasts
    const [{ haul }] = [...r.hunters.hauls()]
    haul.begins()
    expect([who.led?.is, who.down]).toEqual(['rope', true])
    const at = { col: who.col, row: who.row }
    r.run(1)
    expect([who.col, who.row, haul.lasts()]).toEqual([at.col, at.row, true])
    haul.goes(at.col - 8, at.row, 0, 0, 0.02)
    expect(who.col).toBe(at.col - 8)
    haul.ends(0, 0)
    expect([haul.lasts(), who.led?.is]).toEqual([false, 'rest'])
    r.run(3)
    expect([who.led, who.down]).toEqual([null, false])
    expect(pack(r).pluck).toBeCloseTo(PLUCK.all - PLUCK.rope, 1)
  })
})

test('deep water between: it goes round and never through', () => {
  const pool = { col: 264, row: 264 }
  const off = (col: number, row: number): number => Math.hypot(col - pool.col, (row - pool.row) / FORE)
  const wet = { ...madeGround((col, row) => (off(col, row) > 22 && off(col, row) < 46 ? { wet: WET.deep } : {})), bears: true, airless: false }
  const r = hunted(ALONE, { ground: wet })
  const stalk = r.stalked()
  expect(apart(r.pilot, pool)).toBeLessThan(20)
  const [who] = pack(r).beasts
  expect(r.run(60, () => {
    expect(r.here.wet(who.col, who.row)).toBeLessThanOrEqual(WET.shallow)
    return stalk.leap !== null
  })).toBe(false)
})

describe('beasts of his', () => {
  test('one that knows him stands by, and none comes on; the same while he rides', () => {
    for (const how of ['by', 'under'] as const) {
      const r = hunted()
      const stalk = r.stalked()
      const [mine] = r.herd.beasts.filter((k) => !k.young)
      mine.fed = mine.needs
      if (how === 'under') {
        Object.defineProperty(r.beasts, 'ridden', { get: () => mine, configurable: true })
      }
      expect(comes(r, stalk, 40, () => void Object.assign(mine, how === 'by' ? offBy(r.pilot, 10, 4) : {}))).toBe(false)
    }
  })
})

describe('food', () => {
  const content = (r: Rig): void => {
    const [who] = pack(r).beasts
    lays(r, offBy(who, 18, 0), 900 + pack(r).fed)
    const was = pack(r).fed
    expect(r.run(60, () => pack(r).fed > was)).toBe(true)
  }

  test('draws one aside from him; it eats, and they go home content', () => {
    const r = hunted()
    r.stalked()
    content(r)
    r.step()
    expect([r.hunters.hunt, pack(r).fed, things(r).length]).toEqual([null, 1, 0])
    expect(pack(r).rests).toBeGreaterThan(0)
  })

  test('only what he laid down: what lies about by itself does not draw them', () => {
    const r = hunted()
    r.stalked()
    const [who] = pack(r).beasts
    lays(r, offBy(who, 18, 0))
    things(r)[0].laid = undefined
    r.run(3, () => expect(who.led).toBeNull())
  })

  test('it does not eat at his feet', () => {
    const r = hunted()
    r.stalked()
    lays(r, offBy(r.pilot, 5, 0))
    r.run(20, () => {
      expect(pack(r).fed).toBe(0)
    })
  })

  test('fed so often, the first goes with him; it hunts him no more, and stands by him', () => {
    const r = hunted(TOGETHER)
    for (let n = 0; n < FED.needs; n++) {
      expect(pack(r).friend).toBeNull()
      r.stalked(3, n + 1)
      content(r)
      r.run(6)
    }
    const { friend } = pack(r)
    expect(friend).not.toBeNull()
    expect(friend!.tame).toBe(true)
    r.stand(offBy(friend!, -90, 0))
    things(r).length = 0
    expect(r.run(30, () => apart(friend!, r.pilot) < FED.beside + 6)).toBe(true)
    expect(r.hunters.field.him?.friend).toBe(true)
    struck(r, 'push', 1)
    expect([pack(r).friend, pack(r).fed]).toEqual([null, FED.needs - 2])
  }, 60_000)

  test('the world knows how often he fed them when he comes back', () => {
    const r = hunted()
    r.stalked()
    content(r)
    r.hunters.arrive(ALONE, 5, r.ship, comesWith)
    expect(pack(r).fed).toBe(1)
    r.hunters.arrive(ALONE, 6, r.ship, comesWith)
    expect(pack(r)?.fed ?? 0).toBe(0)
  })

  test('however much he gives them in one night, or by flying off and back, it counts once', () => {
    const r = hunted()
    r.stalked()
    content(r)
    const { feeds } = r.hunters as unknown as { feeds(): void }
    feeds.call(r.hunters)
    r.hunters.arrive(ALONE, 5, r.ship, comesWith)
    feeds.call(r.hunters)
    expect(pack(r).fed).toBe(1)
    r.hunters.evening.nights++
    feeds.call(r.hunters)
    expect(pack(r).fed).toBe(2)
  })
})

describe('a herd by night', () => {
  const raid = (r: Rig, seed: number): { raid: Raid; dead: number } => {
    const out = { raid: null as never as Raid, dead: 0 }
    r.stalked()
    pack(r).beasts.forEach((k, n) => Object.assign(k, offBy(r.herd.home, -140, n * 12)))
    r.stand(offBy(r.herd.home, 0, 420 * FORE))
    out.raid = new Raid(r.herd, seed, (herd, who) => {
      out.dead++
      herd.loses(who)
    })
    r.hunters.hunt = out.raid
    return out
  }

  test('they watch it, one rushes at the one that strayed, and now and then it has it', () => {
    let wins = 0
    for (let seed = 1; seed < 13; seed++) {
      const r = hunted()
      const many = r.herd.beasts.length
      const out = raid(r, seed)
      const seen: string[] = []
      r.run(RAID.most * 2, () => {
        if (seen.at(-1) !== out.raid.phase) {
          seen.push(out.raid.phase)
        }
        return r.hunters.hunt === null
      })
      expect(seen.slice(0, 4)).toEqual(['comes', 'watches', 'creeps', 'rushes'])
      expect([out.dead, r.herd.beasts.length]).toEqual(seen.includes('eats') ? [1, many - 1] : [0, many])
      wins += out.dead
    }
    expect(wins).toBeGreaterThan(0)
    expect(wins).toBeLessThan(9)
  }, 120_000)

  test('never the one that goes after him, nor one with a beast of his in it', () => {
    const { herd } = hunted()
    expect(raided([herd], herd.home)).toEqual([herd])
    const [first] = herd.beasts
    herd.leader = { led: first } as never
    expect(raided([herd], herd.home)).toEqual([])
    herd.leader = null
    Object.defineProperty(first, 'tame', { get: () => true })
    expect(raided([herd], herd.home)).toEqual([])
  })

  test('he comes near, and they leave it', () => {
    const r = hunted()
    const out = raid(r, 3)
    r.run(60, () => out.raid.phase === 'watches')
    r.stand(offBy(pack(r).beasts[0], 20, 0))
    r.step()
    r.step()
    expect([r.hunters.hunt, out.dead]).toEqual([null, 0])
  })
})
