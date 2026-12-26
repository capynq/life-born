import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Input } from '../src/story/flight/input'
import { Voyage } from '../src/story/jump/voyage'
import { Camera } from '../src/story/land/craft/camera'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import { Near } from '../src/story/land/near/near'
import { FINE_FROM, NEAR, NEAREST } from '../src/story/land/near/near.constants'
import { NearScreen } from '../src/story/land/near/nearScreen'
import { resample } from '../src/story/land/near/resample'
import { seenAt } from '../src/story/hands/bench'
import { seenFrom } from '../src/story/hints/placing'
import { OVER } from '../src/story/land/aboard/aboard.constants'
import { Page } from '../src/story/land/aboard/view/page'
import { Giftbook } from '../src/story/village/gifts'
import { WHO } from '../src/story/village/meet/meet.constants'
import { afootOn, DT, madeGround } from './helpers/storyAfoot'
import { FIRE, living } from './helpers/storyVillage'

const WIDE = 720
const HIGH = 450
const FLAT = madeGround(() => ({}))
const AT = { col: MIDDLE.col + 40, row: MIDDLE.row + 30 }

function nearOf(first: number = NEAR.first): Near {
  const near = new Near(first)
  near.fit(WIDE, HIGH)
  return near
}

function run(near: Near, seconds: number, most: number = NEAREST.foot): number[] {
  return Array.from({ length: Math.round(seconds / DT) }, () => {
    near.step(DT, most)
    return near.z
  })
}

const settled = (z: number): Near => {
  const near = nearOf(z)
  run(near, 3)
  return near
}

/* An input without a page: the pointer is put by hand. */
function pointed(x: number, y: number): Input {
  return Object.assign(Object.create(Input.prototype), { px: x, py: y, mx: x, my: y, byMouse: true, lens: { z: 1, x: 0, y: 0 } })
}

describe('the wheel brings the view to him', () => {
  test('from the whole ground to where he is a quarter of the picture high, and no further', () => {
    const near = settled(NEAREST.far)
    expect([near.z, near.w, near.h, near.fx, near.fy]).toEqual([1, WIDE, HIGH, 0, 0])
    for (let k = 0; k < 40; k++) {
      near.turn(-1)
      run(near, 0.05)
    }
    run(near, 2)
    expect(near.z).toBe(NEAREST.foot)
    expect((18 * near.z) / HIGH).toBeGreaterThan(0.25)
    expect((18 * near.z) / HIGH).toBeLessThan(0.34)
    for (let k = 0; k < 60; k++) {
      near.turn(1)
      run(near, 0.05)
    }
    run(near, 2)
    expect(near.z).toBe(1)
  })

  test('without a jump, and comes to rest on whole points in the direction of the last turn', () => {
    for (const [from, notch] of [[1, -1], [2, -1], [3, 1], [7, 1]]) {
      const near = settled(from)
      near.turn(notch)
      const all = [from, ...run(near, 2)]
      const steps = all.slice(1).map((z, k) => Math.abs(Math.log(z / all[k])))
      expect(Math.max(...steps)).toBeLessThanOrEqual(NEAR.fastest * DT + 1e-9)
      expect(Number.isInteger(near.z)).toBe(true)
      expect(Math.sign(near.z - from)).toBe(-notch)
    }
  })

  test('starts a landing nearer than the whole ground, and what one chose is kept for the next', () => {
    const near = nearOf()
    expect(near.z).toBe(1)
    run(near, 2)
    expect(near.z).toBe(NEAR.first)
    near.turn(-6)
    run(near, 2)
    const chosen = near.z
    expect(chosen).toBeGreaterThan(NEAR.first)
    run(near, 2, NEAREST.far)
    expect(near.z).toBe(1)
    near.turn(5)
    run(near, 2)
    expect(near.z).toBe(chosen)
  })

  test('and never leads away from the ground', () => {
    const near: number[] = []
    const whole: number[] = []
    const voyage = { asked: () => ({ turned: 9, home: false }) }
    const of = (down: boolean): void => Reflect.get(Voyage.prototype, 'draws').call(voyage, {
      landings: { down, land: { near: { turn: (n: number) => near.push(n) } } }, scene: { flight: { whole: { turn: (n: number) => whole.push(n) } } },
    })
    of(true)
    expect([near, whole]).toEqual([[9], []])
    of(false)
    expect([near, whole]).toEqual([[9], [9]])
  })
})

describe('from near', () => {
  test('what is under the pointer is what a click means, at rest and while the view moves', () => {
    const { here } = afootOn(FLAT, AT)
    const camera = new Camera()
    camera.put(AT)
    for (const z of [1, 2, 3.37, 5, 6.2, 7]) {
      const near = settled(1)
      Object.assign(near, { z })
      Reflect.get(Near.prototype, 'size').call(near)
      for (let k = 0; k < 240; k++) {
        camera.follow(DT, AT, AT, near)
      }
      camera.look(here, near, 0, 0)
      for (const [dc, dr] of [[0, 0], [9, -4], [-20, 12]]) {
        /* The middle of a cell of the ground, where it is in the picture. */
        const x = near.across(here.x(AT.col + dc) + 0.5)
        const y = near.down(here.y(AT.row + dr, AT.col + dc) + 0.5)
        const input = pointed(x - 0.5, y - 0.5)
        input.see(near.z, near.fx, near.fy)
        expect(input.mx - here.x(AT.col + dc)).toBeCloseTo(0, 6)
        expect(input.my - here.y(AT.row + dr, AT.col + dc)).toBeCloseTo(0, 6)
      }
    }
  })

  test('the view stays with him as he walks, and he does not tremble in it', () => {
    const { here } = afootOn(FLAT, AT)
    const near = settled(7)
    const camera = new Camera()
    camera.put(AT)
    const on = { ...AT }
    const seen: number[] = []
    for (let k = 0; k < 360; k++) {
      on.col += 38 * DT
      camera.follow(DT, on, AT, near)
      camera.look(here, near, 0, 0)
      const x = near.across(here.x(on.col))
      expect(Math.abs(x - WIDE / 2)).toBeLessThan(WIDE * 0.32)
      seen.push(x)
    }
    const late = seen.slice(-120)
    expect(Math.max(...late) - Math.min(...late)).toBeLessThan(4)
  })

  test('a sheet with one point a cell comes out as it is', () => {
    const sheet = new NearScreen()
    sheet.open(40, 30, 1)
    const out = new Screen()
    out.size(40, 30, false)
    for (let k = 0; k < sheet.px32.length; k++) {
      sheet.px32[k] = 0xff000000 | (k * 7919)
    }
    resample(sheet, out, 1, 0, 0)
    expect([...out.px32]).toEqual([...sheet.px32])
  })

  test('lights and veils lie at the same place on a fine sheet as on a coarse one', () => {
    const coarse = new Screen()
    coarse.size(24, 24, false)
    const fine = new NearScreen()
    fine.open(24, 24, 6)
    fine.px32.fill(0xff000000)
    for (const p of [coarse, fine]) {
      p.shed(4, 4, 12, 12, [255, 255, 255], (x, y) => (Math.hypot(x - 8, y - 8) < 3.2 ? 1 : 0))
    }
    const middle = (px: Uint32Array, wide: number, much: number): number[] => {
      let [n, sx, sy] = [0, 0, 0]
      px.forEach((c, o) => {
        if ((c & 255) > 100) {
          n++
          sx += ((o % wide) + 0.5) / much
          sy += (Math.floor(o / wide) + 0.5) / much
        }
      })
      return [sx / n, sy / n]
    }
    expect(middle(coarse.px32, 24, 1)).toEqual([8.5, 8.5])
    expect(middle(fine.px32, 144, 6).map((v) => Math.round(v * 10) / 10)).toEqual([8.5, 8.5])
  })

  test('the one he gives to is hit where he is seen, and a hint hides neither of them', () => {
    const { here, folk, go } = living(new Giftbook())
    go(20, {})
    const who = folk.all.filter((k) => !k.hidden && !k.looks.child).sort((a, b) => Math.hypot(a.col - FIRE.col, a.row - FIRE.row) - Math.hypot(b.col - FIRE.col, b.row - FIRE.row))[0]
    const at = { col: who.col, row: who.row }
    const camera = new Camera()
    camera.put(at)
    for (const z of [1, 2, 4, 7]) {
      const near = settled(z)
      for (let k = 0; k < 240; k++) {
        camera.follow(DT, at, at, near)
      }
      camera.look(here, near, 0, 0)
      const { view } = here
      const place = (dx: number, dy: number): number[] => [near.across(who.col - view.cx + view.sx + dx + 0.5) - 0.5, near.down(seenAt(here, who) - view.cy + view.sy + dy + 0.5) - 0.5]
      const found = (dx: number, dy: number): unknown => {
        const input = pointed(place(dx, dy)[0], place(dx, dy)[1])
        input.see(near.z, near.fx, near.fy)
        return folk.at(input.mx - view.sx + view.cx, input.my - view.sy + view.cy)?.at
      }
      expect(found(0, -WHO.up)).toBe(who)
      expect(found(WHO.half - 1, -WHO.up)).toBeDefined()
      expect(found(0, -WHO.up - WHO.high - 40)).not.toBe(who)
      const cue = seenFrom(near, { act: 'give', x: 100, y: 90, hang: 94, clear: [{ x: 100, y: 90, half: 6, high: 17 }] })
      expect(cue.clear).toEqual([{ x: cue.x, y: cue.y, half: 6 * z, high: 17 * z }])
      expect((cue.hang ?? 0) - cue.y).toBeCloseTo(4 * z, 6)
    }
  })

  test('sleep lies over a fine sheet as over a coarse one, and the view is drawn back before the ground is gone', () => {
    const page = new Page()
    page.px.forEach((_, k) => (page.px[k] = 0xff000000 | (k * 7919)))
    const view = { cx: 500, cy: 300, sx: 20, sy: 15, z: 1 }
    const coarse = new Screen()
    coarse.size(40, 30, false)
    const fine = new NearScreen()
    fine.open(40, 30, 3)
    for (const p of [coarse, fine]) {
      p.px32.fill(0xff336699)
      page.over(p, view, 0.4)
    }
    expect([...fine.px32].every((c, o) => c === coarse.px32[Math.floor(o / 360) * 40 + Math.floor((o % 120) / 3)])).toBe(true)
    const near = settled(NEAREST.ship)
    run(near, OVER.come * 0.9, NEAREST.far)
    expect(near.z).toBeLessThan(FINE_FROM)
  })
})
