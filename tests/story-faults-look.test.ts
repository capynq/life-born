import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { brokenOf } from '../src/story/station/faults/faultPlan'
import { STING } from '../src/story/station/faults/faults.constants'
import { cableAt } from '../src/story/station/faults/rhythm'
import type { Room } from '../src/story/station/plans/plan'
import { PLANS } from '../src/story/station/plans/plans'
import { paintUnease } from '../src/story/station/unease/paintUnease'
import { runsAt, type Stirring } from '../src/story/station/unease/unease'
import { PIPE } from '../src/story/station/unease/unease.constants'
import { cellsAbout, mean, onBroken, wrong, type DeadKind } from './helpers/brokenRig'
import { standInPage } from './helpers/storyRig'

let away: () => void
beforeAll(() => {
  away = standInPage()
})
afterAll(() => away())

const EYES = [false, true] as const

describe('nothing flashes', () => {
  for (const calm of EYES) {
    test(`a cable that spits comes up and dies away in the picture, ${calm ? 'calm' : 'wide'} eyes`, () => {
      const { f, faults } = onBroken('relay', (b) => b.faults[0].is === 'cable', calm)
      const { at } = wrong(faults, 'cable')
      Object.assign(f.scene.walker.body, { mode: 'stand', x: at.x + 30, y: 26 })
      f.go(1.6, [], () => cableAt(faults.t).f > 0.9)
      let was = cellsAbout(f, at, 34)
      const dark = mean(was)
      let [most, leap, bright] = [0, 0, 0]
      for (let k = 0; k < 4.8 * 60; k++) {
        f.go(1 / 60)
        const now = cellsAbout(f, at, 34)
        most = Math.max(most, Math.abs(mean(now) - mean(was)))
        leap = Math.max(leap, now.reduce((n, v, i) => Math.max(n, Math.abs(v - was[i])), 0))
        bright = Math.max(bright, mean(now) - dark)
        was = now
      }

      expect(most).toBeLessThan(calm ? 2 : 8)
      /* What floats by there moves from cell to cell. */
      expect(leap).toBeLessThan(calm ? 60 : 90)
      /* It is seen all the same. */
      expect(bright).toBeGreaterThan(calm ? 4 : 10)
    })

    test(`the lamp of him who is struck goes down and comes up softly, ${calm ? 'calm' : 'wide'} eyes`, () => {
      const { f, faults } = onBroken('relay', (b) => b.faults[0].is === 'cable', calm)
      const { at } = wrong(faults, 'cable')
      f.go(8, [], () => {
        Object.assign(f.scene.walker.body, { mode: 'air', x: at.x, y: at.y + 8, vx: 0, vy: 0 })
        return faults.harms.dimS > 0
      })
      expect(faults.harms.dimS).toBeGreaterThan(0)
      let [was, leap, low] = [faults.harms.dim, 0, 0]
      f.go(STING.dimS * 3, [], () => {
        leap = Math.max(leap, Math.abs(faults.harms.dim - was))
        was = faults.harms.dim
        low = Math.max(low, was)
        return false
      })
      expect(leap * 2).toBeLessThan(calm ? 0.03 : 0.06)
      expect(low).toBeGreaterThan(0.9)
      expect(was).toBe(0)
    })
  }
})

describe('one sees what a room weighs', () => {
  test('all that lies about rises as the weight goes, and comes down as it comes', () => {
    const { f, faults } = onBroken('relay', (b) => b.faults[0].is === 'weight')
    const { crumbs, parts: [part] } = faults
    const { loose, walker } = f.scene
    Object.assign(walker.body, { mode: 'stand', x: 46, y: 26 })
    const until = (now: 'full' | 'none'): void => f.go(12, [], () => part.now === now)
    const up = (): number => (crumbs?.all ?? []).filter((k) => k.floor - k.y > 6).length
    const lies = (): number => loose.all.filter((k) => walker.on.hard(k.x, k.y + k.r + 2)).length
    expect(crumbs?.all.length).toBeGreaterThan(40)
    until('full')
    f.go(2.2)
    expect(up()).toBe(0)
    expect(lies()).toBeGreaterThan(loose.all.length / 2)
    const ys = loose.all.map((k) => k.y)
    until('none')
    f.go(1.5)
    expect(up()).toBeGreaterThan((crumbs?.all.length ?? 0) * 0.8)
    expect(loose.all.filter((k, n) => ys[n] - k.y > 8).length).toBeGreaterThan(1)
    /* None of it leaves its room. */
    for (const k of loose.all) {
      expect(walker.on.hard(k.x, k.y)).toBe(false)
    }
    faults.mend(wrong(faults, 'weight'))
    f.go(9)
    expect(part.now).toBe('full')
    expect(up()).toBe(0)
  })
})

describe('what he looks for is seen', () => {
  const inside = ({ x, y }: { x: number; y: number }, kind: DeadKind): boolean => PLANS[kind].rooms.some((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1)

  test('a cell can always be found in the rooms he can come to from the start', () => {
    for (const kind of ['watch', 'relay'] as const) {
      for (let n = 0; n < 300; n++) {
        const { cells, faults } = brokenOf(PLANS[kind], n)
        const door = faults.find((k) => k.is === 'door')
        expect(cells.length === 0 || cells.some((c) => inside(c, kind) && (door === undefined || c.x < door.box.x0))).toBe(true)
      }
    }
  })

  test('a dead box leads him to a cell, and no longer once it is fed', () => {
    const { f, faults } = onBroken('relay', (b) => b.faults[0].is === 'lamp')
    const { at } = wrong(faults, 'lamp')
    f.scene.walker.put(at.x, 20)
    f.go(2)
    expect(faults.cells.leads.a).toBe(1)
    expect(faults.broken.cells).toContainEqual(expect.objectContaining({ x: faults.cells.leads.to?.x, y: faults.cells.leads.to?.y }))
    faults.mend(wrong(faults, 'lamp'))
    f.go(3)
    expect(faults.cells.leads.a).toBe(0)
  })

  test('a pipe that blows stays in its room and away from him', () => {
    const { f } = onBroken('watch', () => true)
    const { walker } = f.scene
    walker.put(60, 54)
    f.go(0.5)
    const room = PLANS.watch.rooms.find((r) => 60 > r.x0 && 60 < r.x1) as Room
    const now: Stirring = { is: 'pipe', t: 0, at: { x: room.x1 - 14, y: -44 }, room, rows: { y0: -50, y1: -39 }, side: 1 }
    const seen = (t: number): { x0: number; x1: number; y1: number } => {
      const s = new Screen()
      s.size(720, 450, false)
      paintUnease(s, 360, 225, { now: { ...now, t }, seen: 1 } as never, { calm: false, open: 1 })
      const box = { x0: 999, x1: -999, y1: -999 }
      s.px32.forEach((c, i) => {
        if ((c & 0xffffff) !== 0) {
          const [x, y] = [i % s.w - 360, Math.floor(i / s.w) - 225]
          Object.assign(box, { x0: Math.min(box.x0, x), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) })
        }
      })
      return box
    }
    expect(seen(PIPE.comesS / 2).x1).toBe(-999)
    const { x0, x1, y1 } = seen(PIPE.comesS + PIPE.blowsS * 0.7)
    expect(x1 - x0).toBeGreaterThan(12)
    expect(x1).toBeLessThanOrEqual(room.x1)
    expect(y1).toBeLessThan(walker.middle.y - 12)
    expect(runsAt({ ...now, t: 0 })).toBeLessThan(now.at.x - 60)
    expect(runsAt({ ...now, t: PIPE.comesS })).toBe(now.at.x)
  })
})
