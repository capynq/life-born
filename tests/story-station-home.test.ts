import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { PLANS } from '../src/story/station/plans/plans'
import { yardPlan } from '../src/story/station/plans/yard'
import { DOCK, SLIP, STEPS } from '../src/story/station/plans/yard.constants'
import { Solid } from '../src/story/station/walk/solid'
import { BODY } from '../src/story/station/walk/walk.constants'
import { hullOf, newYard, type Hull } from '../src/story/station/yard/growth'
import { YARD } from '../src/story/station/yard/growth.constants'
import { LEAVES } from '../src/story/station/yard/yard.constants'
import { onFoot, type OnFoot } from './helpers/stationRig'
import { standInPage } from './helpers/storyRig'
import { canBeLost, withoutWay } from './helpers/wayHome'
import { asFirst, FIRST, onYard, TAKES, type OnYard } from './helpers/yardRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const FLOOR = SLIP.down - SLIP.half - 3
const BARE: Hull = { ship: 0, grown: 0, bays: 0, on: new Set() }
const yardAt = (grown: number): Solid => Solid.of(yardPlan(asFirst, () => (grown === 0 ? BARE : hullOf(newYard(3, 0), YARD.after + TAKES * grown, asFirst))))

/* One click on his ship, and nothing else. */
function sentHome(r: OnFoot, s = 90): number {
  const { x, y } = r.scene.plan.dock
  r.click(x, y)
  r.go(s, [], () => r.home() > 0)
  return r.home()
}

describe('from everywhere there is a way home', () => {
  const all: [string, () => Solid][] = [
    ['the dark post', () => Solid.of(PLANS.watch)], ['the relay', () => Solid.of(PLANS.relay)],
    ['the yard while no ship lies there', () => yardAt(0)], ['the yard at its first ribs', () => yardAt(0.05)], ['the yard with a ship half done', () => yardAt(0.5)], ['the yard with one that is done', () => yardAt(0.999)],
  ]
  test.each(all)('%s: walking and leaping, or off a last ledge and home on the hook', (_, of) => {
    const on = of()
    const left = withoutWay(on)
    expect(left.length).toBeLessThan(6)
    expect(left.filter((p) => !canBeLost(on, p))).toEqual([])
  }, 60_000)

  test('no step of the way up is over the one before it', () => {
    for (const { x0, x1, y } of STEPS) {
      for (let x = x0 + BODY.half; x < x1 - BODY.half; x++) {
        expect(yardAt(0).free(x, y)).toBe(true)
      }
    }
  })

  test('one click on his ship takes him there from the lower way of the slip, wherever he stands on it', () => {
    for (const x of [SLIP.low + 2, 440, 530, 760, 1200, SLIP.to - 4]) {
      const r = onYard(0.6)
      r.scene.walker.put(x, FLOOR)
      r.go(0.3)
      expect(r.scene.walker.body.y).toBeCloseTo(FLOOR, 0)
      expect(sentHome(r, 150)).toBe(1)
      expect(r.kept.spent).toBe(false)
    }
  }, 60_000)
})

describe('she leaves with him on her back', () => {
  /* As if his last plate were on: she waits, backs out and is gone. */
  const leaves = (r: OnYard): void => {
    const [seat] = r.yard.seats
    r.yard.plates.take({ x: 700, y: -260 })
    r.yard.plates.set(seat)
    r.go(2)
    r.yard['fast'](seat)
    while (r.yard.leaving?.ready === false) {
      r.yard.paints(1000)
    }
  }

  test.each([[640, -2], [640, 0.2], [820, -0.6], [1010, -0.6], [1010, 3], [1240, 0.05], [1460, -0.6], [1460, 1.5]])('from her back at %i, %f s from when she lets go, he gets home whatever he does', (x, from) => {
    const r = onYard(0.9999)
    for (const g = r.yard.make({ x: 0.4, y: -0.7 }); g.next().done !== true;);
    r.scene.walker.put(x, Math.floor(FIRST.ridge(x)))
    r.go(0.4)
    leaves(r)
    expect(r.yard.leaving).not.toBeNull()
    r.go(LEAVES.waits + from)
    /* In the air, walking, or standing. */
    if (x % 3 === 0) {
      r.go(1.5, ['Space', 'KeyD'])
    } else if (x % 3 === 1) {
      r.go(1.5, ['KeyA'])
    }
    r.go(4)
    expect(sentHome(r, 150)).toBe(1)
  }, 60_000)
})

describe('the lamp from his ship', () => {
  /* A ledge under the third deck, from where he neither walks nor leaps home. */
  const LEDGE = { x: 19, y: 80 } as const

  test('comes for him where he stands and cannot get to her, and turns back when he goes on by himself', () => {
    const r = onYard(0.5)
    const { walker, fetcher } = r.scene
    walker.put(LEDGE.x, LEDGE.y)
    r.go(0.3)
    expect(walker.body.mode).toBe('stand')
    r.click(DOCK.x, DOCK.y)
    r.go(30, [], () => fetcher.state === 'comes')
    expect(fetcher.state).toBe('comes')
    expect(walker.body.mode).toBe('stand')
    r.go(0.05, ['KeyD'])
    r.go(0.1)
    expect(fetcher.state).not.toBe('comes')
    r.go(5, [], () => fetcher.state === 'waits')
    expect(sentHome(r)).toBe(1)
  })

  test('sets him down where he stood twice, and then takes him home', () => {
    const r = onYard(0.5)
    const { walker, plan } = { walker: r.scene.walker, plan: r.scene.plan }
    const ends: { x: number; y: number }[] = []
    for (let k = 0; k < 3; k++) {
      if (k === 0) {
        walker.put(SLIP.low, FLOOR)
      }
      r.go(0.2)
      Object.assign(walker.body, { mode: 'air', vx: -40, vy: 0 })
      r.go(5, [], () => walker.body.mode === 'lost')
      r.go(30, [], () => walker.body.mode !== 'lost')
      ends.push({ x: walker.body.x, y: walker.body.y })
    }
    expect(Math.abs(ends[0].x - SLIP.low)).toBeLessThan(3)
    expect(Math.abs(ends[1].x - SLIP.low)).toBeLessThan(3)
    expect(Math.abs(ends[2].x - plan.wayOut.x)).toBeLessThan(3)
  })

  test('is not long about it, however far off he is', () => {
    const r = onYard(0.5)
    const { walker } = r.scene
    walker.put(SLIP.to - 2, FLOOR)
    r.go(0.2)
    Object.assign(walker.body, { mode: 'air', vx: 60, vy: 0 })
    r.scene.errands.goal = 'ship'
    let s = 0
    r.go(60, [], () => { s += 1 / 120; return walker.body.mode === 'stand' })
    expect(s).toBeLessThan(18)
    r.go(30, [], () => r.home() > 0)
    expect(r.home()).toBe(1)
  })
})

test('sent on while he hangs on a wall under a ceiling, he lets go of it and comes there', () => {
  const r = onFoot()
  const { walker, walker: { on } } = r.scene
  const { box: { left, top, w, h } } = on.plan
  let tried = 0
  for (let x = left + 10; x < left + w - 10; x += 1) {
    for (let y = top + 30; y < top + h - 10; y++) {
      const under = on.free(x, y) && !on.free(x, y - 1) && on.free(x, y + 6) && !on.holds({ x, y })
      const side = [-1, 1].find((q) => !on.free(x + q, y) && !on.free(x + q, y + 6))
      if (!under || side === undefined || tried > 5) {
        continue
      }
      tried++
      walker.start()
      Object.assign(walker.body, { mode: 'hold', x, y, vx: 0, vy: 0, edge: NaN, side })
      walker.go(on.plan.dock.out - 6, on.plan.dock.sole)
      r.go(4, [], () => walker.body.mode !== 'hold')
      expect([x, y, walker.body.mode]).not.toEqual([x, y, 'hold'])
    }
  }
  expect(tried).toBeGreaterThan(0)
})
