import type { Cue } from '../src/story/hints/cue'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { HullCues } from '../src/story/station/hullCues'
import { copyOf } from '../src/story/station/kept'
import { Space } from '../src/story/station/keeper/house/space'
import { Eye } from '../src/story/station/keeper/eye'
import { TOUCH } from '../src/story/station/keeper/keeper.constants'
import { toolOut } from '../src/story/station/line/tool'
import type { Does } from '../src/story/station/keeper/mind'
import { BOTTLE, DARKNESS, DOWN, PICKS, SPARK } from '../src/story/station/keeper/ways/ways.constants'
import type { Ways } from '../src/story/station/keeper/ways/ways'
import { inBox } from '../src/story/station/plans/plan'
import { PLANS } from '../src/story/station/plans/plans'
import { CHEST } from '../src/story/station/keeper/look/body.constants'
import { stands, withKeeper, type Kept } from './helpers/keeperRig'
import { standInPage } from './helpers/storyRig'

let away: () => void
beforeAll(() => {
  away = standInPage()
})
afterAll(() => away())

const KINDS = ['relay', 'watch'] as const

const waysOf = (k: Kept): Ways => {
  if (k.keeper.ways === null) {
    throw new Error('no ways')
  }
  return k.keeper.ways
}
const cuesOf = (k: Kept): readonly Cue[] => new HullCues(k.f.scene).all()
const drawn = (k: Kept): readonly string[] => cuesOf(k).map((c) => `${c.act}${c.far === true ? ' far' : ''}`)
/* So long, or until that is so; behind a thing he draws his legs in again and again. */
const waits = (k: Kept, most: number, till: () => boolean = () => false): number => {
  let s = 0
  if (k.keeper.hiding.at !== null && !till()) {
    k.f.go(0.02, ['KeyE'])
  }
  while (s < most && !till()) {
    k.f.go(Math.min(1.5, most - s), [], () => { s += 1 / 120; return till() })
    if (k.keeper.hiding.at !== null && !till()) {
      k.f.go(0.02, ['KeyE'])
    }
  }
  return s
}
/* Until it is about that; the seconds that took. */
const until = (k: Kept, does: Does, most = 30): number => {
  const s = waits(k, most, () => k.keeper.mind.does === does)
  expect(k.keeper.mind.does).toBe(does)
  return s
}
/* He is out of its light behind the first thing, his legs drawn in, with the bottle in his hand. */
const hidden = (k: Kept): void => {
  stands(k, k.keeper.home.hides[0].x)
  k.f.go(0.05)
  k.keeper.hides()
  k.f.go(0.05)
}
/* Some steps from it, where the room is. */
const beside = (k: Kept, off: number): void => stands(k, k.keeper.mind.x + (k.keeper.mind.x < 46 ? off : -off))

interface Body { there: Uint8Array; box: { left: number; top: number; w: number; h: number } }
/* Which cells the old one's own body takes, and how the picture is at a place of the station: red, green, blue. */
const seen = (k: Kept): { body: Body; at(x: number, y: number): readonly [number, number, number] } => {
  k.f.paint()
  const { px, w } = k.f.paint()
  const { body } = (k.f.scene as unknown as { picture: { old: { self: { body: Body } } } }).picture.old.self
  return { body, at(x, y) {
    const p = k.f.scene.onPicture(x + 0.5, y + 0.5)
    const o = (Math.floor(p.y) * w + Math.floor(p.x)) * 4
    return [px[o], px[o + 1], px[o + 2]]
  } }
}
const bright = ([r, g, b]: readonly [number, number, number]): number => r * 0.3 + g * 0.59 + b * 0.11

describe('at a glance', () => {
  test('its body is much lighter than the wall about it, also from behind and out of his light', () => {
    for (const kind of KINDS) {
      for (const left of [false, true]) {
        const k = withKeeper(kind)
        const { mind } = k.keeper
        hidden(k)
        /* The wall has opened by then. */
        k.f.go(1.5)
        Object.assign(mind, { x: 50, left, way: left ? Math.PI - 0.6 : 0.6 })
        k.keeper.eye.looks(mind.lamp, mind.looksTo)
        const { at, body: { there, box } } = seen(k)
        const { floor } = k.keeper.home
        const [on, about]: [number[], number[]] = [[], []]
        for (let j = 2; j < box.h - 2; j++) {
          for (let i = 2; i < box.w - 2; i++) {
            const o = j * box.w + i
            const [x, y] = [50 + box.left + i, floor + box.top + j]
            const v = bright(at(x, y))
            if (there[o] === 1) {
              on.push(v)
            } else if (box.top + j < -4 && [2, -2].some((d) => there[o + d] === 1 || there[o + d * box.w] === 1) && !k.keeper.eye.lit(x, y)) {
              about.push(v)
            }
          }
        }
        const mean = (a: number[]): number => a.reduce((t, v) => t + v, 0) / a.length
        expect(on.length).toBeGreaterThan(250)
        expect(about.length).toBeGreaterThan(15)
        expect(mean(on)).toBeGreaterThan(95)
        expect(mean(on)).toBeGreaterThan(mean(about) * 4)
      }
    }
  })

  test('what burns in its chest breathes, and stands still for calm eyes', () => {
    for (const calm of [false, true]) {
      const k = withKeeper('relay', { calm })
      const { keeper } = k
      hidden(k)
      /* For calm eyes one picture melts into the next. */
      k.f.go(1.5)
      k.f.paint()
      k.f.go(1.5)
      keeper.mind.x = 50
      const vs = [0, 0.25, 0.5, 0.75].map((f) => {
        keeper.t = f * CHEST.everyS
        const { at } = seen(k)
        let best = 0
        for (let j = -26; j < -6; j++) {
          for (let i = -12; i < 12; i++) {
            const [r, , b] = at(50 + i, keeper.home.floor + j)
            best = Math.max(best, r - b)
          }
        }
        return best
      })
      expect(Math.min(...vs)).toBeGreaterThan(100)
      const wide = Math.max(...vs) - Math.min(...vs)
      if (calm) {
        expect(wide).toBeLessThan(2)
      } else {
        expect(wide).toBeGreaterThan(12)
      }
    }
  })

  test('where he hides one sees him: his outline and his visor over what he is behind', () => {
    for (const kind of KINDS) {
      const k = withKeeper(kind)
      k.keeper.mind.x = 60
      hidden(k)
      k.f.go(1.5)
      const { hides: [{ x }], floor } = k.keeper.home
      const { at } = seen(k)
      let n = 0
      for (let j = -24; j < 0; j++) {
        for (let i = -9; i <= 9; i++) {
          const c = at(x + i, floor + j)
          n += c[2] > c[0] + 25 && bright(c) > 60 ? 1 : 0
        }
      }
      expect(n).toBeGreaterThan(30)
    }
  })
})

describe('the bottle', () => {
  test('lies on the deck by the way in, and his hand takes it before what lies farther', () => {
    for (const kind of KINDS) {
      const k = withKeeper(kind)
      const { bottle } = waysOf(k)
      const { x, y } = k.keeper.home.bottle
      const { on } = k.f.scene.walker
      expect(on.within(x, y - 1) && !on.hard(x, y)).toBe(true)
      expect(on.hard(x, y + BOTTLE.r + 1)).toBe(true)
      k.f.scene.walker.put(x, on.floorUnder(x, y - 12, 24) ?? y)
      k.f.go(0.2)
      expect(drawn(k)[0]).toBe('take')
      k.f.go(0.05, ['KeyE'])
      expect(bottle.his).toBe(true)
      expect(k.f.did).toContain('take')
      expect(k.f.given).toEqual([])
      expect(drawn(k)).toEqual(['fling'])
    }
  })

  test('thrown it is heard where it strikes, twice; the third time it is picked up and kept', () => {
    for (const kind of KINDS) {
      const k = withKeeper(kind)
      const { bottle } = waysOf(k)
      for (let n = 1; n <= PICKS.after; n++) {
        bottle.take()
        k.keeper.mind.x = 50
        hidden(k)
        k.f.scene.walker.left = false
        k.f.go(0.05, ['KeyF'])
        expect(bottle.his).toBe(false)
        until(k, 'looks')
        expect(k.guard.thrown).toBe(n)
        if (n < PICKS.after) {
          until(k, 'round', 40)
          expect(bottle.loose).toBe(true)
        }
      }
      expect(k.guard.keeps).toBeUndefined()
      until(k, 'picks')
      waits(k, 8, () => k.keeper.mind.atS > 0.1)
      /* It bends to one side, and does not turn about over it. */
      const { left } = k.keeper.mind
      let turns = 0
      waits(k, PICKS.bends + PICKS.holds - 0.3, () => { turns += k.keeper.mind.left === left ? 0 : 1; return false })
      expect(bottle.held).toBe(true)
      expect(k.guard.keeps).toBe(true)
      until(k, 'round')
      expect(turns).toBe(0)
      expect(bottle.gone).toBe(true)
      expect(k.guard.caught).toBe(0)
      const kept = copyOf(k.f.kept).guard
      expect(kept).toEqual({ hunts: true, caught: 0, thrown: PICKS.after, keeps: true })
      expect(waysOf(withKeeper(kind, { guard: kept })).bottle.gone).toBe(true)
    }
  })

  test('it goes to where the bottle struck, not to him', () => {
    const k = withKeeper('relay')
    waysOf(k).bottle.take()
    hidden(k)
    k.f.scene.walker.left = false
    k.f.go(0.05, ['KeyF'])
    until(k, 'looks')
    expect(k.keeper.mind.last.x).toBeGreaterThan(k.f.scene.walker.middle.x + 15)
  })

  test('by the mouse it flies to where the pointer is, by the keys the way he looks; it stays in the room', () => {
    for (const kind of KINDS) {
      const { floor, track } = withKeeper(kind).keeper.home
      const { x0, x1, y0, y1 } = PLANS[kind].rooms[withKeeper(kind).keeper.home.rooms[0]]
      for (const x of [track[0] + 6, track[1] - 6]) {
        const k = withKeeper(kind)
        const { bottle } = waysOf(k)
        k.keeper.mind.x = x < (track[0] + track[1]) / 2 ? track[1] : track[0]
        stands(k, (track[0] + track[1]) / 2)
        bottle.take()
        k.f.go(0.1)
        k.f.hand(x, floor - 4, true)
        k.f.go(0.01)
        expect(bottle.his).toBe(false)
        let near = Infinity
        k.f.go(4, [], () => {
          near = Math.min(near, Math.hypot(bottle.x - x, bottle.y - (floor - 4)))
          expect(bottle.x > x0 && bottle.x < x1 && bottle.y > y0 && bottle.y < y1).toBe(true)
          return bottle.rests
        })
        expect(near).toBeLessThan(5)
      }
    }
  })

  test('out of the lock he does not carry it, and it is where he found it', () => {
    const k = withKeeper('relay')
    const { bottle } = waysOf(k)
    bottle.take()
    const { dock } = PLANS.relay
    k.f.scene.walker.put(dock.x, dock.y)
    k.f.go(0.1)
    expect(bottle.his).toBe(false)
    expect(bottle.x).toBeCloseTo(k.keeper.home.bottle.x)
    /* His hand was in the wall just then: not lost either. */
    bottle.take()
    Object.assign(bottle, { x: dock.x, y: dock.y })
    bottle.drops()
    expect(bottle.x).toBeCloseTo(k.keeper.home.bottle.x)
  })
})

describe('the breaker', () => {
  test('one pull and it is dark for both, until the old one has felt its way to it', () => {
    for (const kind of KINDS) {
      const k = withKeeper(kind)
      const ways = waysOf(k)
      const { eye, home, mind } = k.keeper
      stands(k, home.breaker - 5)
      k.f.go(0.05)
      const lamp = k.keeper.shades
      expect(drawn(k)[0]).toBe('take')
      k.f.go(0.05, ['KeyE'])
      expect(ways.dark).toBe(true)
      k.f.go(0.5)
      expect(k.keeper.shines).toBe(0)
      expect(k.keeper.shades).toBeLessThan(lamp / 2)
      expect(mind.does).toBe('gropes')
      const { x0, x1, y0, y1 } = eye.box
      for (let y = y0; y < y1; y += 3) {
        for (let x = x0; x < x1; x += 3) {
          expect(eye.lit(x, y)).toBe(false)
        }
      }
      /* It stands still at first; he may stand before its very lamp. */
      stands(k, mind.x + 14)
      mind.hears({ x: mind.x + 20, y: mind.shoulder.y })
      expect(mind.does).toBe('gropes')
      k.f.go(DARKNESS.stops)
      expect(mind.sure).toBe(0)
      hidden(k)
      expect(until(k, 'looks')).toBeGreaterThan(0.5)
      expect(ways.dark).toBe(false)
      k.f.go(0.5)
      expect(k.keeper.shines).toBe(1)
      expect(eye.dark).toBe(false)
      expect(k.guard.caught).toBe(0)
    }
  })
})

describe('the spark rod', () => {
  test('one spark, it sinks down for some seconds and does nothing, and then there is none for a while', () => {
    for (const kind of KINDS) {
      const k = withKeeper(kind, { wears: ['rod'] })
      const { mind } = k.keeper
      const off = kind === 'relay' ? 25 : 12
      beside(k, off)
      k.f.go(0.05)
      expect(waysOf(k).sparks).toBe(true)
      k.f.go(0.05, ['KeyF'])
      expect(mind.does).toBe('down')
      expect(waysOf(k).bolt(false)).toBeGreaterThan(0.5)
      stands(k, mind.x + TOUCH.wide - 1)
      mind.hears({ x: mind.x + 20, y: mind.shoulder.y })
      k.f.go(DOWN.shock - 0.4)
      expect(mind.does).toBe('down')
      expect(k.keeper.has).toBe(false)
      expect(waysOf(k).sparks).toBe(false)
      hidden(k)
      until(k, 'round')
      beside(k, off)
      k.f.go(0.05, ['KeyF'])
      expect(mind.does).not.toBe('down')
      hidden(k)
      waits(k, SPARK.fillsS)
      until(k, 'round')
      beside(k, off)
      k.f.go(0.05, ['KeyF'])
      expect(mind.does).toBe('down')
    }
  })

  test('it stands up just where it fell, and its lamp is over the deck all the while', () => {
    const k = withKeeper('relay', { wears: ['rod', 'line'] })
    const { mind, home } = k.keeper
    beside(k, 25)
    k.f.go(0.05)
    const { x } = mind
    k.f.go(0.05, ['KeyF'])
    k.f.go(DOWN.shock, [], () => {
      expect(mind.lamp.y).toBeLessThan(home.floor)
      return mind.does !== 'down'
    })
    expect(mind.x).toBeCloseTo(x, 0)
  })
})

describe('his line', () => {
  const thrown = (off: number): Kept & { was: number; him: number } => {
    const k = withKeeper('relay', { wears: ['line'] })
    const from = off > 0 ? 33 : 63
    k.keeper.mind.x = from
    stands(k, from + off)
    k.f.scene.walker.left = off > 0
    k.f.go(0.06)
    expect(k.f.scene.line.ringed?.is).toBe('guard')
    expect(drawn(k)).toContain('line')
    const was = k.keeper.mind.x
    k.f.go(1.5, ['KeyF'], () => k.keeper.mind.does === 'down')
    expect(k.keeper.mind.does).toBe('down')
    return { ...k, was, him: from + off }
  }

  test('it is ringed, and thrown off its feet towards him, from either side', () => {
    for (const off of [28, -28]) {
      const k = thrown(off)
      const { mind, eye, home } = k.keeper
      expect(k.f.did).toContain('line')
      k.f.go(1.5, [], () => {
        expect(mind.lamp.y).toBeLessThan(home.floor)
        expect(Math.abs(eye.at.x - mind.lamp.x)).toBeLessThan(3)
        return false
      })
      expect(Math.abs(mind.over)).toBeGreaterThan(0.9)
      expect(Math.sign(mind.x - k.was)).toBe(Math.sign(k.him - k.was))
      expect(Math.abs(mind.x - k.was)).toBeGreaterThan(4)
    }
  })

  test('a while after that it stands firm: no hook finds it', () => {
    const k = thrown(28)
    hidden(k)
    until(k, 'looks')
    expect(waysOf(k).prey).toBeNull()
    k.f.go(DOWN.steady + 0.5)
    expect(k.keeper.mind.steadyS).toBe(0)
  })

  test('with rod and line the full spark goes first, and then the line', () => {
    const k = withKeeper('relay', { wears: ['rod', 'line'] })
    k.keeper.mind.x = 33
    stands(k, 61)
    k.f.scene.walker.left = true
    k.f.go(0.06)
    expect([waysOf(k).sparks, drawn(k).includes('line')]).toEqual([true, false])
    k.f.go(0.05, ['KeyF'])
    expect(k.keeper.mind.does).toBe('down')
    expect(k.f.scene.line.shot.is).toBe('rests')
    hidden(k)
    until(k, 'round')
    k.keeper.mind.x = 33
    stands(k, 61)
    k.f.scene.walker.left = true
    k.f.go(0.06)
    expect([waysOf(k).sparks, drawn(k).includes('line')]).toEqual([false, true])
  })
})

describe('what the tool key is for, as the line of keys tells it', () => {
  const tool = (k: Kept): string | null => toolOut({ station: k.f.scene, yard: null })?.chosen ?? null

  test('the bottle while he has it and as he throws it, then nothing', () => {
    const k = withKeeper('relay')
    expect(tool(k)).toBeNull()
    hidden(k)
    waysOf(k).bottle.take()
    k.f.go(0.05)
    expect(tool(k)).toBe('glove')
    k.f.go(0.05, ['KeyF'])
    expect(waysOf(k).bottle.his).toBe(false)
    expect(tool(k)).toBe('glove')
    k.f.go(0.6)
    expect(tool(k)).toBeNull()
  })

  test('the rod beside it, and no rod behind a thing: no key is drawn there that does nothing', () => {
    const k = withKeeper('relay', { wears: ['rod'] })
    beside(k, 18)
    k.f.go(0.02)
    expect([tool(k), waysOf(k).sparks]).toEqual(['rod', true])
    hidden(k)
    expect([tool(k), waysOf(k).sparks]).toEqual([null, false])
    k.f.go(0.05, ['KeyF'])
    expect(waysOf(k).charge).toBe(1)
  })
})

test('where none hunts there is no bottle, no breaker and no spark', () => {
  for (const kind of KINDS) {
    const k = withKeeper(kind, { hunts: false, wears: ['rod'] })
    expect(k.keeper.ways).toBeNull()
    stands(k, k.keeper.home.breaker)
    k.f.go(0.05, ['KeyE'])
    k.f.go(0.05, ['KeyF'])
    expect(k.keeper.mind.does).toBe('round')
    expect(drawn(k)).not.toContain('shock')
  }
})

test('its light ends where the wall does: no cell behind a corner of its room is lit', () => {
  for (const kind of KINDS) {
    const { home, home: { floor } } = withKeeper(kind).keeper
    const eye = new Eye(PLANS[kind], Space.of(PLANS[kind], home))
    for (const x of [35, 50, 62]) {
      for (const way of [-0.6, 0.4, 1.5, 2.6, 3.6]) {
        eye.looks({ x, y: floor - 23 }, way)
        const { box, at } = eye
        for (let y = box.y0; y < box.y1; y += 2) {
          for (let cx = box.x0; cx < box.x1; cx += 2) {
            if (!eye.lit(cx, y)) {
              continue
            }
            /* All but the last few cells of the way there are free. */
            const d = Math.hypot(cx - at.x, y - at.y)
            for (let k = 0; k < d - 8; k += 2) {
              const [px, py] = [Math.floor(at.x + ((cx - at.x) * k) / d), Math.floor(at.y + ((y - at.y) * k) / d)]
              expect(box.has(px, py) && !PLANS[kind].doors.some((q) => inBox(q, px, py))).toBe(true)
            }
          }
        }
      }
    }
  }
})

test('nor any cell behind what stands in the midst of a room', () => {
  const eye = new Eye({ doors: [{ x0: 48, x1: 54, y0: 20, y1: 60 }] }, new Space([{ x0: 0, x1: 100, y0: 0, y1: 60 }]))
  eye.looks({ x: 25, y: 40 }, 0)
  expect(eye.lit(44, 40)).toBe(true)
  for (let y = 25; y < 60; y++) {
    for (let x = 58; x < 100; x++) {
      expect(eye.lit(x, y)).toBe(false)
    }
  }
})
