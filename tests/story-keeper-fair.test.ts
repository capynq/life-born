import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Soft } from '../src/story/base/soft'
import type { Cue } from '../src/story/hints/cue'
import { keyWay } from '../src/story/hints/manner'
import { FADES, MANNERS, SIGNS } from '../src/story/hints/hints.constants'
import { Life } from '../src/story/station/faults/life'
import { HullCues } from '../src/story/station/hullCues'
import { GREETS, GRIP, HIDE } from '../src/story/station/keeper/keeper.constants'
import type { Keeper } from '../src/story/station/keeper/keeper'
import { HEAD } from '../src/story/station/keeper/look/body.constants'
import { KeeperPaint } from '../src/story/station/keeper/look/paintKeeper'
import type { Ways } from '../src/story/station/keeper/ways/ways'
import { stands, withKeeper, type Kept } from './helpers/keeperRig'
import { standInPage } from './helpers/storyRig'

let away: () => void
beforeAll(() => {
  away = standInPage()
})
afterAll(() => away())

const KINDS = ['relay', 'watch'] as const
const cuesOf = (k: Kept): readonly Cue[] => new HullCues(k.f.scene).all()
const waysOf = ({ keeper: { ways } }: Kept): Ways => {
  if (ways === null) {
    throw new Error('no ways')
  }
  return ways
}
/* It holds its lamp on his legs, wherever it is. */
const lights = ({ keeper: { mind, home } }: Kept, x: number): void => {
  mind.left = x < mind.x
  mind.way = Math.atan2(home.floor - 4 - mind.lamp.y, x - mind.lamp.x)
}
/* It stands so far from him, turned to him or away, and does the first of its chores there for a while. */
const by = ({ keeper: { mind } }: Kept, x: number, left: boolean): void => {
  mind.x = x
  mind.left = left
  mind.way = left ? 2.4 : 0.7
}

describe('once it has him', () => {
  test('it always sets him out, from wherever it stood and whichever way it looked', () => {
    for (const kind of KINDS) {
      const [from, to] = withKeeper(kind).keeper.home.track
      for (let seed = 1; seed <= 24; seed++) {
        const k = withKeeper(kind, { seed })
        const { mind, grip } = k.keeper
        const at = seed <= 4 ? from : from + ((seed * 7919) % 100) / 100 * (to - from)
        by(k, at, seed % 2 === 0)
        stands(k, at + (seed % 3) * 5)
        grip.takes(k.f.scene.walker)
        mind.begins('bears')
        let s = 0
        k.f.go(20, [], () => { s += 1 / 120; return k.guard.caught > 0 })
        expect(k.guard.caught).toBe(1)
        expect(mind.left).toBe(true)
        expect(s).toBeLessThan(GRIP.most)
      }
    }
  })

  test('and if it cannot get to the door it sets him out all the same', () => {
    const k = withKeeper()
    const { mind, grip } = k.keeper
    stands(k, 50)
    grip.takes(k.f.scene.walker)
    mind.begins('bears')
    k.f.go(GRIP.most + GRIP.out + 0.5, [], () => { mind.x = 50; return k.guard.caught > 0 })
    expect(k.guard.caught).toBe(1)
  })
})

describe('behind a thing', () => {
  const [, far] = withKeeper('relay').keeper.home.hides
  /* It is after him and at his side, his legs hang out. */
  const caughtIn = (lit: boolean): number => {
    const k = withKeeper()
    const { mind, hiding } = k.keeper
    stands(k, far.x)
    k.keeper.hides()
    hiding.legs = 0.9
    let s = 0
    k.f.go(4, [], () => {
      s += 1 / 120
      by(k, 58, false)
      Object.assign(mind, { does: 'after', sure: 1, unseenS: 0 })
      Object.assign(mind.last, k.f.scene.walker.middle)
      if (lit) {
        lights(k, far.x - 8)
      } else {
        mind.way = -1.2
      }
      return k.keeper.has
    })
    return k.keeper.has ? s : Infinity
  }

  test('it gets him only by light on his legs, and then he has a full second to draw them in', () => {
    expect(caughtIn(false)).toBe(Infinity)
    expect(caughtIn(true)).toBeGreaterThan(HIDE.litS)
    expect(caughtIn(true)).toBeLessThan(HIDE.litS + 0.5)
  })

  test('who lets them hang out is got behind every one of them in the end, and who draws them in never', () => {
    for (const kind of KINDS) {
      for (const hide of withKeeper(kind).keeper.home.hides) {
        for (const draws of [false, true]) {
          const k = withKeeper(kind)
          stands(k, hide.x)
          k.keeper.hides()
          k.f.go(90, [], () => {
            k.keeper.hiding.legs = draws ? 0 : k.keeper.hiding.legs
            return k.keeper.has
          })
          expect([kind, hide.x, k.keeper.has]).toEqual([kind, hide.x, !draws])
        }
      }
    }
  }, 20000)

  test('with mouse control a click on it draws his legs in, and one elsewhere brings him out and on his way there', () => {
    const k = withKeeper()
    const { hiding, home, mind } = k.keeper
    mind.x = 33
    stands(k, far.x)
    k.keeper.hides()
    hiding.legs = 0.3
    k.f.click(far.x, home.floor - 8)
    k.f.go(0.02)
    expect([hiding.at, hiding.legs < 0.1]).toEqual([far, true])
    k.f.click(45, home.floor - 4)
    k.f.go(1)
    expect(hiding.at).toBeNull()
    expect(k.f.scene.walker.middle.x).toBeLessThan(far.x - 5)
  })

  test('without it the button draws them in wherever the pointer is', () => {
    const k = withKeeper()
    const { hiding } = k.keeper
    stands(k, far.x)
    k.keeper.hides()
    hiding.legs = 0.3
    k.f.hand(45, 20, true)
    k.f.go(0.02)
    expect([hiding.at, hiding.legs < 0.1]).toEqual([far, true])
  })

  test('the way out is drawn while there is nothing else to press', () => {
    const k = withKeeper()
    stands(k, far.x)
    k.keeper.hides()
    k.f.go(0.05)
    const cues = cuesOf(k)
    expect(cues.map((c) => [c.act, c.first?.key, c.need])).toEqual([['out', 'ad', undefined]])
    expect(keyWay(cues[0])).toEqual({ key: 'ad', how: 'press' })
    k.keeper.hiding.legs = 0.9
    expect(cuesOf(k).map((c) => [c.act, c.need])).toEqual([['take', 'now']])
    k.keeper.hiding.legs = 0
    waysOf(k).bottle.take()
    expect(cuesOf(k).map((c) => c.act)).toEqual(['fling'])
  })
})

describe('what his hand does first by a hide', () => {
  /* He stands at the relay's fuel, the pipes a little behind it. */
  const byFuel = (it: { x: number; left: boolean }): Kept => {
    const k = withKeeper()
    stands(k, 13)
    k.f.scene.lying.all.push({ load: 'fuel', is: 'fuel', x: 13, y: k.f.scene.walker.middle.y, turn: 0 } as never)
    waysOf(k).bottle.gone = true
    by(k, it.x, it.left)
    return k
  }

  test('it takes what is nearer while the old one looks away, and hides him once that could see him', () => {
    expect(byFuel({ x: 33, left: false }).f.scene.errands.reach).toBe('fuel')
    expect(byFuel({ x: 33, left: true }).f.scene.errands.reach).toBe('hide')
    const wary = byFuel({ x: 33, left: false })
    wary.keeper.mind.begins('looks')
    expect(wary.f.scene.errands.reach).toBe('hide')
    const close = byFuel({ x: 33, left: false })
    stands(close, 20)
    expect(close.f.scene.errands.reach).toBe('hide')
  })

  test('and does so in time, before it turns to him by itself', () => {
    const k = byFuel({ x: 33, left: false })
    const { mind } = k.keeper
    let since = NaN
    let s = 0
    k.f.go(60, [], () => {
      s += 1 / 120
      stands(k, 13)
      if (!mind.left && k.f.scene.errands.reach === 'hide') {
        since = Number.isNaN(since) ? s : since
      } else if (!mind.left) {
        since = NaN
      }
      return mind.left
    })
    expect(mind.left).toBe(true)
    expect(s - since).toBeGreaterThan(1)
    expect(s - since).toBeLessThan(HIDE.soonS + 1)
  })

  test('the key does what is drawn, and to hide has a picture of its own', () => {
    const near = byFuel({ x: 33, left: false })
    expect(cuesOf(near).filter((c) => c.far !== true).map((c) => [c.act, c.bears])).toEqual([['take', 'fuel']])
    const hides = byFuel({ x: 33, left: true })
    const [cue, ...more] = cuesOf(hides)
    expect(more).toEqual([])
    expect([cue.act, cue.first, cue.need]).toEqual(['out', { key: 'e', sign: 'cover' }, 'now'])
    expect(SIGNS.cover.rows).not.toEqual(SIGNS[MANNERS.take.sign ?? 'up'].rows)
    hides.f.go(0.02, ['KeyE'])
    expect(hides.keeper.hiding.at).toBe(hides.keeper.home.hides[0])
  })
})

describe('the ways past it and his hands', () => {
  test('with a full rod by it his hand still takes, and its key is drawn; F is the spark', () => {
    const k = withKeeper('relay', { wears: ['rod'] })
    by(k, 33, true)
    stands(k, 60)
    k.f.go(0.02)
    const ways = waysOf(k)
    expect([ways.sparks, ways.busy]).toEqual([true, false])
    expect(cuesOf(k)[0]).toMatchObject({ act: 'take', far: false })
    k.f.go(0.02, ['KeyE'])
    expect(ways.dark).toBe(true)
    k.f.go(0.02, ['KeyF'])
    expect(k.keeper.mind.does).toBe('down')
  })

  test('with the bottle in it, it pulls the lever, or puts the bottle down without a sound', () => {
    const k = withKeeper()
    const ways = waysOf(k)
    const { bottle } = ways
    by(k, 33, true)
    stands(k, 60)
    bottle.take()
    k.f.go(0.02)
    expect(cuesOf(k).map((c) => c.act)).toEqual(['take', 'fling'])
    k.f.go(0.02, ['KeyE'])
    expect([ways.dark, bottle.his]).toEqual([true, true])
    stands(k, 50)
    k.f.go(0.02)
    const { heard } = k.keeper
    k.f.go(0.02, ['KeyE'])
    expect([bottle.his, bottle.rests, k.keeper.heard]).toEqual([false, true, heard])
    expect(k.keeper.home.floor - bottle.y).toBeLessThan(4)
    k.f.go(0.1)
    k.f.go(0.02, ['KeyE'])
    expect(bottle.his).toBe(true)
  })

  test('a bottle it does not mind does not count for the one it picks up', () => {
    const { keeper, guard } = withKeeper()
    const rings = (k: Keeper, does: 'after' | 'round'): number => {
      k.mind.does = does
      if (k.ways !== null) {
        k.ways.bottle.fresh = true
      }
      Object.assign(k.noise, { hears: () => ({ x: 50, y: 20, glass: true }) })
      ;(k as unknown as { hears(ways: Ways | null): void }).hears(k.ways)
      return guard.thrown ?? 0
    }
    expect(rings(keeper, 'after')).toBe(0)
    expect(rings(keeper, 'round')).toBe(1)
  })
})

describe('when the light of its house is back', () => {
  const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

  test('it sees him in the midst of its light and lets him be, and there is nothing to hide from', () => {
    for (const kind of KINDS) {
      const k = withKeeper(kind, { mended: ALL, wears: ['rod', 'line'] })
      const { keeper, keeper: { mind, home } } = k
      expect(withKeeper(kind).keeper.warm).toBe(false)
      expect(keeper.warm).toBe(true)
      let hunted = false
      k.f.go(40, [], () => {
        stands(k, home.hides[home.hides.length - 1].x)
        hunted ||= !['round', 'greets'].includes(mind.does) || mind.sight !== 'warm' || k.f.scene.errands.reach === 'hide'
        return hunted
      })
      expect([hunted, k.guard.caught]).toEqual([false, 0])
      expect([waysOf(k).sparks, waysOf(k).prey, cuesOf(k).some((c) => c.first?.sign === 'cover')]).toEqual([false, null, false])
    }
  })

  test('it lets go of him if it has him just then', () => {
    const k = withKeeper()
    const { keeper: { mind, grip, home } } = k
    const { faults } = k.f.scene
    stands(k, 50)
    grip.takes(k.f.scene.walker)
    mind.begins('bears')
    k.f.go(0.3)
    expect(grip.has).toBe(true)
    for (const dead of faults?.broken.dead ?? []) {
      ;(faults as unknown as { lives: Life[] }).lives.push(new Life(dead, 1e3))
    }
    k.f.go(1)
    expect([grip.has, mind.does === 'round' || mind.does === 'greets', k.guard.caught]).toEqual([false, true, 0])
    expect(home.floor - k.f.scene.walker.body.y).toBeLessThan(3)
  })

  test('as he comes by it turns to him and lifts its lantern, once, and goes on with its round', () => {
    const k = withKeeper('relay', { mended: ALL })
    const { mind } = k.keeper
    let most = 0
    let times = 0
    let was = mind.does
    let lamp = Infinity
    const watch = (): boolean => {
      times += mind.does === 'greets' && was !== 'greets' ? 1 : 0
      was = mind.does
      most = Math.max(most, mind.lifts)
      if (mind.lifts > 0.99) {
        lamp = Math.min(lamp, mind.lamp.y)
        expect(mind.left).toBe(k.f.scene.walker.middle.x < mind.x)
      }
      return false
    }
    const low = mind.lamp.y
    stands(k, 60)
    k.f.go(GREETS.s + 3, [], watch)
    expect([times, most]).toEqual([1, 1])
    expect(low - lamp).toBeCloseTo(-HEAD.lifts.y, 5)
    k.f.go(30, [], watch)
    expect(times).toBe(1)
    expect(mind.lifts).toBe(0)
  })
})

describe('what is painted over the room', () => {
  const touched = (s: Screen): { n: number; mid: number } => {
    let [n, sum] = [0, 0]
    for (let o = 0; o < s.px.length; o += 4) {
      if (s.px[o] + s.px[o + 1] + s.px[o + 2] > 0) {
        n++
        sum += (o / 4) % s.w
      }
    }
    return { n, mid: sum / n }
  }
  const blank = (): Screen => {
    const s = new Screen()
    s.size(400, 300, false)
    s.px.fill(0)
    return s
  }

  test('the key of the spark is as large near by as from farther off, and over the old one', () => {
    const { keeper, f } = withKeeper('relay')
    const paint = new KeeperPaint(keeper, f.scene.sheets)
    Object.assign(paint as unknown as { spark: Soft }, { spark: new Soft(1, FADES) })
    const [near, far] = [2, 1].map((z) => {
      const s = blank()
      paint.strikes(s, (x, y) => ({ x: 200 + (x - keeper.mind.x) * z, y: 250 + (y - keeper.home.floor) * z }), 1)
      return touched(s)
    })
    expect(near.n).toBeGreaterThan(50)
    expect(near.n).toBe(far.n)
    expect(Math.abs(near.mid - 200)).toBeLessThan(20)
  })

  test('it is painted once: before the glass while it holds up its lantern, else behind that', () => {
    const { keeper, f } = withKeeper('relay')
    const paint = new KeeperPaint(keeper, f.scene.sheets)
    const v = { open: 1, lamp: { x: 0, y: 0, z: 5, r: 10, a: 1, c: [255, 255, 255] as const }, share: null, dark: false }
    const count = (lifts: number, by: 'greets' | 'over'): number => {
      const s = blank()
      keeper.mind.lifts = lifts
      paint[by](s, 150, 200 - keeper.home.floor, v)
      return touched(s).n
    }
    expect(count(0, 'greets')).toBe(0)
    expect(count(0.5, 'greets')).toBeGreaterThan(200)
    expect(count(0, 'over') - count(0.5, 'over')).toBeGreaterThan(200)
  })
})
