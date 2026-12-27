import { describe, expect, test } from 'bun:test'
import { turnTo } from '../src/story/base/math'
import { wayTo } from '../src/story/beasts/herd/beast'
import { kindsOf } from '../src/story/beasts/herd/place'
import { BARS, CAUGHT, DEN, LEAP, NIGHTS, STALK } from '../src/story/hunters/hunters.constants'
import { kinOf } from '../src/story/hunters/kin'
import { caught } from '../src/story/hunters/ways/caught'
import { Leap } from '../src/story/hunters/ways/leap'
import { huntOf } from '../src/story/hunters/ways/plan'
import type { Stalk } from '../src/story/hunters/ways/stalk'
import { apart, offBy } from '../src/story/village/lay/lie'
import { ALONE, hunted, NONE, TOGETHER } from './helpers/storyHunters'

type Rig = ReturnType<typeof hunted>
const [FIRST_DAY, DUSK] = [215, 36]
const pack = (r: Rig) => r.hunters.pack!
const nearest = (r: Rig): number => Math.min(...pack(r).beasts.map((k) => apart(k, r.pilot)))
const brightOf = (c: number): number => Math.max(c & 255, (c >>> 8) & 255, (c >>> 16) & 255)
/* The hunt goes on till one crouches for its leap. */
const winds = (r: Rig, stalk: Stalk): void => {
  expect(r.run(60, () => stalk.leap !== null)).toBe(true)
}

describe('the hunters of a world', () => {
  test('most worlds have some, half of those one alone, and the same each time', () => {
    const all = Array.from({ length: 1200 }, (_, k) => kinOf(k + 1))
    const some = all.filter((k) => k !== null)
    expect(some.length / all.length).toBeCloseTo(0.75, 1)
    expect(some.filter((k) => k.many === 1).length / some.length).toBeCloseTo(0.5, 1)
    expect(Math.max(...some.map((k) => k.many))).toBe(3)
    expect(kinOf(ALONE)).toEqual(kinOf(ALONE))
  })

  test('they are kin of the beasts there, darker than those and as dark as any', () => {
    for (let world = 1; world < 400; world++) {
      const kin = kinOf(world)
      if (kin === null) {
        continue
      }
      const [prey] = kindsOf(world)
      const { stuffs: { coat } } = kin.kind
      expect(brightOf(coat[2])).toBeLessThan(Math.max(70, brightOf(prey.stuffs.coat[2])))
      expect(brightOf(coat[2])).toBeLessThan(130)
      expect(kin.kind.glow).toBeNull()
    }
  })

  test('their den lies far from her and from the herd, and they sleep before it by day', () => {
    const r = hunted(TOGETHER)
    const { den, beasts } = pack(r)
    expect(beasts.length).toBe(3)
    expect(apart(den, r.ship)).toBeGreaterThan(DEN.ship)
    expect(apart(den, r.herd.home)).toBeGreaterThan(DEN.herd)
    r.alone()
    r.run(20)
    expect(beasts.map((k) => [k.does, apart(k, den) < DEN.r * 3])).toEqual(beasts.map(() => ['lie', true]))
    expect([r.hunters.evening.hour, r.hunters.threats]).toEqual(['day', []])
  })

  test('a world without any has no evening and no den', () => {
    const r = hunted(NONE)
    expect(r.hunters.pack).toBeNull()
    r.run(FIRST_DAY + DUSK)
    expect([r.hunters.evening.hour, r.hunters.t, r.beasts.strays]).toEqual(['day', 0, []])
  }, 30_000)
})

describe('when they come', () => {
  test('not before he bears a thing that answers them, nor where no sun burns', () => {
    const bare = hunted()
    bare.gear.wears = () => false
    const cold = hunted(ALONE, { sunny: false })
    for (const r of [bare, cold]) {
      r.run(FIRST_DAY + 5)
      expect(r.hunters.evening.hour).toBe('day')
    }
  }, 30_000)

  test('with the first dusk, and with day they go home and sleep', () => {
    const r = hunted()
    r.alone()
    expect(r.run(FIRST_DAY, () => r.hunters.evening.hour === 'dusk')).toBe(true)
    expect(r.hunters.hunt).toBeNull()
    expect(r.run(DUSK, () => r.hunters.hunt !== null)).toBe(true)
    expect(r.hunters.evening.dark).toBeGreaterThan(0.5)
    Object.assign(r.hunters.evening, { hour: 'dawn', s: 0, lasts: 34 })
    r.run(3)
    expect(r.hunters.hunt).toBeNull()
    expect(r.run(120, () => pack(r).mood === 'den')).toBe(true)
  }, 30_000)

  test('some nights they stay in, but never the first', () => {
    const r = hunted()
    r.run(0.1)
    const goes = (world: number, nights: number) => huntOf(r.hunters.field, pack(r), { world, nights }, { takes: () => undefined, kills: () => undefined })
    const share = (nights: number): number => Array.from({ length: 300 }, (_, k) => goes(k, nights)).filter((k) => k !== null).length / 300
    expect(share(1)).toBe(1)
    expect(share(2)).toBeCloseTo(1 - NIGHTS.none, 1)
    expect(new Set(Array.from({ length: 60 }, (_, k) => goes(k, 1)?.of))).toEqual(new Set(['him', 'herd']))
    pack(r).rests = 2
    expect([goes(1, 3), goes(1, 4), pack(r).rests]).toEqual([null, null, 0])
  })

  test('he sleeps: they lie before their den, and it is day', () => {
    const r = hunted()
    r.stalked()
    r.run(8)
    r.state.asleep = true
    r.step()
    expect([r.hunters.hunt, r.hunters.evening.hour, pack(r).mood]).toEqual([null, 'day', 'den'])
    expect(apart(pack(r).beasts[0], pack(r).den)).toBeLessThan(DEN.r * 3)
  })
})

describe('after him', () => {
  test('nothing leaps in the first while, and each draws near on its ring first', () => {
    const r = hunted(TOGETHER)
    const stalk = r.stalked()
    let least = Infinity
    r.run(STALK.least - 0.5, () => {
      least = Math.min(least, nearest(r))
      expect(stalk.creeps ?? stalk.leap).toBeNull()
    })
    expect(least).toBeGreaterThan(STALK.near - 12)
    expect(nearest(r)).toBeLessThan(STALK.far)
  })

  test('nor so soon as he steps out', () => {
    const r = hunted()
    const stalk = r.stalked()
    r.state.out = false
    r.step()
    r.state.out = true
    expect(r.run(STALK.out - 1, () => stalk.creeps !== null || stalk.leap !== null)).toBe(false)
    expect(r.run(40, () => stalk.leap !== null)).toBe(true)
  })

  test('one he looks at stands still, then goes round him and comes no nearer than its ring', () => {
    const r = hunted()
    const stalk = r.stalked()
    const [who] = pack(r).beasts
    let stood = 0
    r.run(30, () => {
      r.look(who)
      stood += who.speed < 1 ? 1 : 0
      expect(stalk.leap).toBeNull()
      expect(apart(who, r.pilot)).toBeGreaterThan(STALK.near - 3)
    })
    expect(stood).toBeGreaterThan(300)
  })

  test('none begins to creep while he looks at it, however long', () => {
    const r = hunted()
    const stalk = r.stalked()
    const [who] = pack(r).beasts
    expect(r.run(40, () => {
      r.look(who)
      return stalk.creeps !== null
    })).toBe(false)
  })

  test('their prints fade, and there are never more than so many', () => {
    const r = hunted()
    r.stalked()
    pack(r).prints.push(...Array.from({ length: DEN.most * 2 }, () => ({ at: { col: 1, row: 1 }, yaw: 0, s: 0 })))
    r.step()
    expect(pack(r).prints.length).toBeLessThanOrEqual(DEN.most)
    pack(r).prints.forEach((k) => (k.s = DEN.fades))
    r.step()
    expect(pack(r).prints.length).toBeLessThan(2)
  })

  test('it comes on from behind him', () => {
    const r = hunted()
    const stalk = r.stalked()
    expect(r.run(40, () => stalk.creeps !== null)).toBe(true)
    const { creeps } = stalk
    expect(Math.abs(turnTo(r.pilot.look, wayTo(r.pilot, creeps!)))).toBeGreaterThan(Math.PI / 2)
    expect(r.hunters.near).toBe(creeps)
  })

  test('he turns round to it, and it falls back', () => {
    const r = hunted()
    const stalk = r.stalked()
    r.run(40, () => stalk.creeps !== null)
    const who = stalk.creeps!
    const { pluck } = pack(r)
    r.look(who)
    r.run(0.1)
    expect([stalk.creeps, stalk.leap]).toEqual([null, null])
    expect(pack(r).pluck).toBeLessThan(pluck)
    const was = apart(who, r.pilot)
    r.run(1.5, () => void r.look(who))
    expect(apart(who, r.pilot)).toBeGreaterThanOrEqual(was - 1)
  })
})

describe('the leap', () => {
  test('is seen coming: it crouches, the same place in its eyes, and only then is off the ground', () => {
    const r = hunted()
    const stalk = r.stalked()
    winds(r, stalk)
    const leap = stalk.leap!
    const to = { ...leap.to }
    let s = 0
    r.run(3, () => {
      s += leap.phase === 'winds' ? 1 / 60 : 0
      expect(leap.phase === 'winds' ? leap.who.up : 0).toBe(0)
      return leap.phase === 'flies'
    })
    expect(s).toBeCloseTo(LEAP.winds, 1)
    expect(leap.to).toEqual(to)
  })

  test('a few steps aside and it flies past; three such and they have had enough', () => {
    const r = hunted()
    const stalk = r.stalked()
    let dodged = 0
    for (let n = 0; n < 3; n++) {
      winds(r, stalk)
      const { who } = stalk.leap!
      const a = wayTo(who, r.pilot)
      const at = { col: r.pilot.col, row: r.pilot.row }
      let s = 0
      r.run(6, () => {
        /* His own pace, across its way. */
        s = Math.min(16, s + 26 / 60)
        Object.assign(r.pilot, offBy(at, Math.cos(a + Math.PI / 2) * s, Math.sin(a + Math.PI / 2) * s))
        dodged += r.hunters.dodged ? 1 : 0
        r.hunters.dodged = false
        return stalk.leap === null
      })
      expect(r.pilot.down).toBe(0)
    }
    expect(dodged).toBe(3)
    expect([r.hunters.hunt, pack(r).mood]).toEqual([null, 'home'])
    expect(pack(r).rests).toBeGreaterThan(0)
  })

  test('it leaps to where he will be if he walks on, so one who only runs straight on is no safer', () => {
    const r = hunted()
    const him = { at: { ...r.pilot, vx: 20, vy: 0 }, speed: 20 } as never
    const { to } = new Leap(pack(r).beasts[0], him, () => undefined)
    expect(to.col - r.pilot.col).toBeCloseTo(20 * (LEAP.winds + LEAP.air) * LEAP.leads, 5)
  })

  test('who stays is thrown down, loses some air and what he bears, and is left alone after', () => {
    const r = hunted(TOGETHER)
    const stalk = r.stalked()
    const { needs, yard } = r.works.bench
    needs.air = 0.8
    r.works.hands.held.item = { kind: 'iron', shape: 0, id: -1 } as never
    winds(r, stalk)
    let falls = 0
    let was = 0
    r.run(60, () => {
      falls += r.pilot.down > was ? 1 : 0
      was = r.pilot.down
    })
    expect(falls).toBe(1)
    expect(needs.air).toBeCloseTo(0.8 - CAUGHT.air, 5)
    expect([r.works.hands.held.item === null, yard.things.some((k) => k.kind === 'iron')]).toEqual([true, true])
    expect([r.hunters.hunt, r.hunters.dodged]).toEqual([null, false])
  })

  test('it never takes the last of his air', () => {
    const r = hunted()
    winds(r, r.stalked())
    r.works.bench.needs.air = CAUGHT.least + 0.01
    r.run(4)
    expect(r.works.bench.needs.air).toBe(CAUGHT.least)
    r.works.bench.needs.air = CAUGHT.least / 2
    caught(r.works.hands)
    expect(r.works.bench.needs.air).toBe(CAUGHT.least / 2)
  })

  test('never while he lies on the ground already', () => {
    const r = hunted()
    const stalk = r.stalked()
    expect(r.run(40, () => {
      r.pilot.down = 1
      return stalk.creeps !== null || stalk.leap !== null
    })).toBe(false)
  })
})

test('what the herd sees of them: it draws together and lifts its heads, and the one before them is not dull to it', () => {
  const r = hunted()
  r.stalked()
  const { herd } = r
  const wide = (): number => {
    const mid = herd.middle()
    return herd.beasts.reduce((n, k) => n + apart(k, mid), 0) / herd.beasts.length
  }
  herd.beasts.forEach((k, n) => Object.assign(k, offBy(herd.home, (n - 2) * 26, (n % 2) * 40)))
  const was = wide()
  const [who] = pack(r).beasts
  const at = offBy(herd.home, 0, -95)
  r.run(8, () => void Object.assign(who, { col: at.col, row: at.row }))
  expect(wide()).toBeLessThan(was)
  expect(herd.beasts.some((k) => k.heeds !== null || k.does === 'watch')).toBe(true)
  expect(BARS.friend).toBeLessThan(STALK.near)
})
