import { expect, test } from 'bun:test'
import { DASH } from '../src/story/hurt/hurt.constants'
import { dashes, struckBy } from '../src/story/hurt/blow'
import type { Tree } from '../src/story/land/ground/ground'
import { madeGround } from './helpers/storyAfoot'
import { lineOn } from './helpers/storyGroundLine'

const ROW = 400
const tree = (col: number): Tree => ({ col, row: ROW, high: 30, kind: 0 })

function out(top: (col: number) => number, trees: Tree[], col: number) {
  const r = lineOn({ ...madeGround((c) => ({ top: top(c) })), trees, isles: [] }, { col, row: ROW })
  Object.assign(r.ship, { col: 300, row: 300 })
  r.pilot.look = 0
  r.run(0.3)
  return { ...r, hurts: r.works.bench.needs.hurts }
}

test('an ordinary ride on the line leaves nothing on him', () => {
  const r = out(() => 0, [tree(760)], 640)
  let rode = false
  r.run(1.1, {}, true, () => {
    rode ||= r.line.ride.on
  })
  r.run(5)
  expect(rode).toBe(true)
  expect(r.hurts.any).toBe(false)
})

test('drawn at full speed against a wall his glass cracks', () => {
  const r = out(() => 0, [tree(760)], 640)
  let met = false
  r.run(3, { x: 1 }, true, () => {
    if (r.line.ride.speed > DASH.wall + 20) {
      Object.assign(r.works, { blocked: () => (met = true) })
    }
    return r.hurts.any
  })
  expect(met).toBe(true)
  expect(r.hurts.marks.glass).toBeGreaterThan(0)
  expect(r.hurts.marks.leg).toBe(0)
})

test('from this speed on it hurts, and the faster the more', () => {
  const r = out(() => 0, [], 640)
  const { hands } = r.works
  const after = (cause: 'fall' | 'wall', fast: number): number => {
    r.hurts.mend()
    dashes(hands, cause, fast)
    return Math.max(...Object.values(r.hurts.marks))
  }
  for (const [cause, from] of [['fall', DASH.lands], ['wall', DASH.wall]] as const) {
    expect(after(cause, from - 1)).toBe(0)
    expect(after(cause, from)).toBeCloseTo(DASH.least)
    expect(after(cause, DASH.most)).toBeCloseTo(DASH.hard)
  }
})

test('lightning cracks his glass, a spark only a little', () => {
  const r = out(() => 0, [], 640)
  struckBy(r.works.hands, 0.1)
  const small = r.hurts.marks.glass
  r.hurts.mend()
  struckBy(r.works.hands, 1)
  expect(small).toBeGreaterThan(0)
  expect(r.hurts.marks.glass).toBeGreaterThan(small)
})
