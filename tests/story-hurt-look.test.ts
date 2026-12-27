import { expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { MARK, MARKS, MOMENT, WHERE, type Cause, type Mark } from '../src/story/hurt/hurt.constants'
import { Hurts } from '../src/story/hurt/hurts'
import { crackAt } from '../src/story/hurt/paint/near'
import { paintMoment, paintSign } from '../src/story/hurt/paint/moment'
import { paintPilot } from '../src/story/land/pilot/paintPilot'
import type { Pilot } from '../src/story/land/pilot/pilot'
import type { Facing } from '../src/story/land/pilot/pilot.constants'
import { madeGround } from './helpers/storyAfoot'
import { lineOn } from './helpers/storyGroundLine'

const SKY = 0xff406080

function him(how: (q: Pilot) => void = () => undefined) {
  const { pilot, works } = lineOn({ ...madeGround(() => ({ top: 0 })), trees: [], isles: [] }, { col: 640, row: 400 })
  const { hurts } = works.bench.needs
  pilot.hurts = hurts
  const p = new Screen()
  p.size(120, 90, false)
  const { here } = works.bench
  Object.assign(here.view, { cx: 640, cy: 400, sx: 60, sy: 60, z: 1 })
  return (face: Facing, marks: Partial<Record<Mark, number>>): Uint32Array => {
    pilot.face = face
    how(pilot)
    Object.assign(hurts.marks, { glass: 0, sleeve: 0, leg: 0 }, marks)
    p.px32.fill(SKY)
    paintPilot(p, pilot, here, 0, null)
    return p.px32.slice()
  }
}
const differ = (a: Uint32Array, b: Uint32Array): number => a.reduce((n, c, k) => n + (c === b[k] ? 0 : 1), 0)

test('each mark is seen on him from every side it can be, a large one more than a small', () => {
  const draw = him()
  for (const face of ['front', 'side', 'back'] as const) {
    const well = draw(face, {})
    expect(differ(well, draw(face, {}))).toBe(0)
    for (const k of MARKS) {
      const [small, large] = [0.3, 0.9].map((much) => differ(well, draw(face, { [k]: much })))
      expect(small).toBeGreaterThanOrEqual(4)
      expect(large).toBeGreaterThan(small)
      expect(large).toBeGreaterThanOrEqual(9)
    }
  }
})

test('bent down over his knees he still shows them', () => {
  const draw = him((q) => (q.spent = true))
  for (const face of ['front', 'side', 'back'] as const) {
    const well = draw(face, {})
    for (const k of MARKS) {
      expect(differ(well, draw(face, { [k]: 0.9 }))).toBeGreaterThanOrEqual(4)
    }
  }
})

/* The moment alone on an empty picture, `s` seconds after it. */
const moment = (cause: Cause, s: number, calm = false): Uint32Array => {
  const p = new Screen()
  p.size(120, 90, false)
  p.px32.fill(SKY)
  const hurts = new Hurts()
  hurts.calm = calm
  hurts.struck(cause, 0.7)
  hurts.step(s)
  paintMoment(p, hurts, { x: 60, y: 60, out: 1 })
  paintSign(p, hurts, { x: 60, y: 60 })
  return p.px32.slice()
}
const CAUSES = Object.keys(WHERE) as Cause[]
const EMPTY = new Uint32Array(120 * 90).fill(SKY)

test('each thing that strikes him has a picture of its own, for as long as it is told and no longer', () => {
  const shown = CAUSES.map((c) => moment(c, 1.5))
  shown.forEach((a, i) => {
    expect(differ(a, EMPTY)).toBeGreaterThan(150)
    shown.slice(i + 1).forEach((b) => expect(differ(a, b)).toBeGreaterThan(20))
    expect(differ(moment(CAUSES[i], MOMENT.told + 0.01), EMPTY)).toBe(0)
  })
})

test('what flies is there at once and gone soon, and with calm eyes there is less of it', () => {
  for (const c of CAUSES) {
    const [first, later] = [0.1, MOMENT.flies + 0.1].map((s) => differ(moment(c, s), EMPTY))
    expect(first).toBeGreaterThan(later)
    expect(differ(moment(c, 0.5, true), EMPTY)).toBeLessThan(differ(moment(c, 0.5), EMPTY))
  }
})

test('he is thrown together by it, and not for long', () => {
  const draw = him((q) => {
    q.hurts!.since = at
  })
  let at = Infinity
  const still = draw('front', { leg: 0.7 })
  at = 0
  const struck = draw('front', { leg: 0.7 })
  at = MOMENT.told
  expect(differ(struck, still)).toBeGreaterThan(100)
  expect(differ(draw('front', { leg: 0.7 }), still)).toBe(0)
})

test('as he is made whole a light goes over him, and it leaves nothing behind', () => {
  const paints = (s: number): number => {
    const p = new Screen()
    p.size(120, 90, false)
    p.px32.fill(SKY)
    const hurts = new Hurts()
    hurts.marks.leg = 0.9
    hurts.mend()
    hurts.step(s)
    paintMoment(p, hurts, { x: 60, y: 60, out: 1 })
    return differ(p.px32, EMPTY)
  }
  expect(paints(MOMENT.rises / 2)).toBeGreaterThan(40)
  expect(paints(MARK.glad * 0.7)).toBeGreaterThan(10)
  expect(paints(MARK.glad)).toBe(0)
})

test('from near the crack is lines in the glass, not a white pane', () => {
  const lit = (much: number): number => {
    let n = 0
    for (let u = -1; u <= 1; u += 0.05) {
      for (let l = -1; l <= 1; l += 0.05) {
        n += crackAt(l, u, much) === null ? 0 : 1
      }
    }
    return n / 41 ** 2
  }
  expect(lit(0)).toBe(0)
  expect(lit(0.3)).toBeGreaterThan(0.005)
  expect(lit(0.9)).toBeGreaterThan(lit(0.3))
  expect(lit(0.9)).toBeLessThan(0.6)
})
