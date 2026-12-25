import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { selfTarget } from '../src/render/closeSelfSize'
import { DEEP_MAX_PX, Z0 } from '../src/render/closeup'
import type { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { COMPANION_SALT } from '../src/render/pairs'
import { NO_MARKS, starMarks, type StarMarks } from '../src/render/rare/markBook'
import { touchLookOf } from '../src/render/touchingLook'
import { contactSeparation } from '../src/systems/contact'
import { apart, closeView, H, inkOf, pair, SKINS_IN, W, type CloseView } from './helpers/touchingScene'

/* The close-up of two stars that touch (LB-144 step B). */

const BIG = 6 * Z0
/* More drawn frames than a close-up's own skins take. */
const FINE_IN = 420

const lastOf = (view: CloseView, frames: number): Framebuffer => Array.from({ length: frames }, () => view.frame()).at(-1)!

/* How tall the picture is where the two meet. */
function seamOf(fb: Framebuffer, { suns: { at, r } }: CloseView): number {
  const x = Math.round((at.ax + r[0] + at.bx - r[1]) / 2)
  return Array.from({ length: H }, (_, y) => (fb.get(x, y) === C.void ? 0 : 1) as number).reduce((sum, n) => sum + n)
}

function wear(id: number, marks: Partial<StarMarks>): void {
  starMarks.aim(new Map([id, id ^ COMPANION_SALT].map((sun) => [sun, { ...NO_MARKS, ...marks }])))
  starMarks.step(0)
}

beforeEach(() => starMarks.clear())
afterEach(() => starMarks.clear())

describe('the one body of a close-up', () => {
  test('stands in for the two stars once its skins are made: two balls meet in a notch, one body in a neck', () => {
    const view = closeView(pair(), { id: 1001, zoom: BIG })
    const two = seamOf(view.frame(), view)
    const one = seamOf(lastOf(view, SKINS_IN), view)
    expect(two).toBeGreaterThan(20)
    expect(one).toBeGreaterThan(two + 8)
  })

  test('comes in softly', () => {
    const view = closeView(pair(), { id: 1002, zoom: BIG })
    let last = view.frame()
    let most = 0
    for (let k = 0; k < SKINS_IN; k++) {
      const next = view.frame()
      const whole = next.pixels.reduce((n, ink, i) => n + (ink === last.pixels[i] ? 0 : 1), 0) / inkOf(next)
      most = Math.max(most, whole)
      last = next
    }
    expect(most).toBeGreaterThan(0.01)
    expect(most).toBeLessThan(0.12)
  })

  test('takes both surfaces of the close-up, made once in the one kind they share, as soon as they are there', () => {
    const p = pair()
    const view = closeView(p, { id: 1003, zoom: BIG })
    const { kind } = touchLookOf(p, 1003, false)
    lastOf(view, FINE_IN)
    expect(view.rigs.suns.map((sun) => sun.sheetOf(kind) !== null)).toEqual([true, true])
    const builds = view.rigs.suns.map((sun) => sun.builds)
    const fine = lastOf(view, 40)
    expect(view.rigs.suns.map((sun) => sun.builds)).toEqual(builds)
    /* Another view of the same pair has the map's small skins, whole, but not yet those. */
    const small = closeView(p, { id: 1003, zoom: BIG }).frame()
    const other = small.pixels.reduce((n, ink, i) => n + (ink === fine.pixels[i] ? 0 : 1), 0)
    expect(other).toBeGreaterThan(0.05 * inkOf(fine))
  })

  test('leaves the soot and all else its stars wore behind', () => {
    const view = closeView(pair(), { id: 1004, zoom: BIG })
    const bare = lastOf(view, FINE_IN)
    wear(1004, { soot: 1, dust: 1, bow: 1, bowX: 1, bowY: 0 })
    expect(view.frame().pixels).toEqual(bare.pixels)
    const two = closeView(pair(), { id: 1004, zoom: BIG, joined: 0 })
    const sooty = two.frame()
    starMarks.clear()
    expect(two.frame().pixels).not.toEqual(sooty.pixels)
  })
})

describe('the two stars as they join, close up', () => {
  test('lose their soot as the body comes in', () => {
    const sootAt = (joined: number): number => {
      const view = closeView(pair(), { id: 1009, zoom: BIG, joined })
      const plain = lastOf(view, SKINS_IN)
      wear(1009, { soot: 1 })
      const sooty = closeView(pair(), { id: 1009, zoom: BIG, joined })
      const dark = lastOf(sooty, SKINS_IN)
      starMarks.clear()
      return Array.from(dark.pixels).filter((ink, i) => ink !== plain.pixels[i] && plain.pixels[i] === C.void).length
    }
    const [none, some] = [sootAt(0), sootAt(0.3)]
    expect(none).toBeGreaterThan(20)
    expect(some).toBeLessThan(0.7 * none)
  })

  test('pass upper in front, where they already lean over', () => {
    const hotAndCool = pair(0.25, { mA: 60, mB: 8, sep: contactSeparation(60, 8, 0.25) })
    for (const way of [Math.PI / 2, -Math.PI / 2]) {
      /* Its skins are not made yet, so these are the two stars, one half over the other. */
      const { suns: { at, r }, frame } = closeView(hotAndCool, { id: 1010, zoom: BIG, joined: 0.99, way })
      const fb = frame()
      const inkAt = (x: number, y: number): number => fb.get(Math.round(x), Math.round(y))
      const inks = (x: number, y: number, size: number, up: number): Set<number> => new Set(Array.from({ length: 9 }, (_, k) => inkAt(x + (k - 4) * 0.12 * size, y + up * size * 0.4)))
      const [upper, lower] = at.ay < at.by ? [[at.ax, at.ay, r[0]], [at.bx, at.by, r[1]]] : [[at.bx, at.by, r[1]], [at.ax, at.ay, r[0]]]
      const [hers, his] = [inks(upper[0], upper[1], upper[2], -1), inks(lower[0], lower[1], lower[2], 1)]
      const lens = inkAt((at.ax + at.bx) / 2, (upper[1] + upper[2] + lower[1] - lower[2]) / 2)
      expect([hers.has(lens), his.has(lens)]).toEqual([true, false])
    }
  })
})

describe('the middle of its view', () => {
  const middle = ({ suns: { at }, facts: { suns } }: CloseView): number => {
    const share = suns[0].mass / (suns[0].mass + suns[1].mass)
    return at.ax * share + at.bx * (1 - share)
  }

  test('is the star itself while they are two, and what they share once they are one, so that nothing swings', () => {
    for (const sun of [0, 1] as const) {
      const of = (joined: number, way: number): CloseView => closeView(pair(), { id: 1006, sun, joined, way, zoom: BIG })
      for (const way of [0, 1.1, 2.5]) {
        const { at } = of(0, way).suns
        expect(sun === 0 ? at.ax : at.bx).toBeCloseTo(W / 2, 6)
        expect(sun === 0 ? at.ay : at.by).toBeCloseTo(H / 2, 6)
        expect(middle(of(1, way))).toBeCloseTo(W / 2, 0)
        const { offset } = of(1, way)
        expect(Math.hypot(offset.dx, offset.dy)).toBeCloseTo(0, 6)
      }
      const [none, half] = [of(0, 0).offset.dx, of(0.5, 0).offset.dx]
      expect(Math.abs(none)).toBeGreaterThan(0.001)
      expect(Math.abs(half)).toBeGreaterThan(0)
      expect(Math.abs(half)).toBeLessThan(Math.abs(none))
    }
  })

  test('leads to the same picture from either star', () => {
    const [a, b] = ([0, 1] as const).map((sun) => closeView(pair(), { id: 1007, sun, way: 0.6, zoom: BIG }))
    for (const key of ['ax', 'ay', 'bx', 'by'] as const) {
      expect(a.suns.at[key]).toBeCloseTo(b.suns.at[key], 6)
    }
  })

  test('is framed so that both fit, whichever star it is of; two apart are framed by the one star', () => {
    const targetOf = (p: ReturnType<typeof pair>, sun: 0 | 1) => {
      const { facts } = closeView(p, { id: 1008, sun })
      return { facts, target: selfTarget({ kind: 'star', giant: false, protostar: false, disc: null, mass: 20, pair: facts }) }
    }
    const reach = ([0, 1] as const).map((sun) => {
      const { facts, target } = targetOf(pair(), sun)
      const { at, r } = closeView(pair(), { id: 1008, sun, zoom: Z0 }).suns
      const outer = Math.max(W / 2 - at.ax + r[0], at.bx + r[1] - W / 2)
      expect(target.basePx).toBe(facts.suns[sun].base)
      expect(target.basePx * target.ringOuter).toBeGreaterThanOrEqual(outer - 0.5)
      expect(target.basePx * target.ringOuter).toBeLessThan(outer * 1.3)
      expect(target.deepPx! * target.ringOuter).toBeCloseTo(DEEP_MAX_PX, 6)
      return target.basePx * target.ringOuter
    })
    expect(reach[0]).toBeCloseTo(reach[1], 6)
    expect(targetOf(apart(), 0).target.ringOuter).toBe(0)
  })
})
