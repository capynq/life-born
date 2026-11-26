import { describe, expect, test } from 'bun:test'
import type { Fate } from '../src/features/fate'
import { FinaleGuide } from '../src/app/finaleGuide'
import { finaleEnd, finaleStart, RIP_RIDE_S } from '../src/app/finaleTiming'
import { FrameClock, type FrameSource } from '../src/render/frameClock'

function endOf(fate: Fate): number {
  const end = finaleEnd(fate)
  if (end === null) {
    throw new Error('no end')
  }
  return end
}

describe('the view after an end (LB-46)', () => {
  test.each(['crunch', 'rip'] as const)('the %s guide gives one pose from the end on, whatever the camera does', (fate) => {
    const guide = new FinaleGuide(fate)
    const from = finaleStart(fate) ?? 0
    const start = { x: 120, y: -40, zoom: 2 }
    guide.pose(from + RIP_RIDE_S + 0.5, start)
    const end = endOf(fate)
    const at = guide.pose(end, { x: 1, y: 2, zoom: 3 })
    expect(at).not.toBeNull()
    for (const later of [end + 0.1, end + 60, end + 10000]) {
      expect(guide.pose(later, { x: -9, y: 9, zoom: 0.1 })).toEqual(at)
    }
  })

  test.each(['crunch', 'rip'] as const)('the %s guide stays on the image of the box the camera was wrapped to', (fate) => {
    const period = 5167
    const guide = new FinaleGuide(fate)
    const from = finaleStart(fate) ?? 0
    const start = { x: 1625, y: 2349, zoom: 0.08 }
    guide.pose(from + RIP_RIDE_S + 0.5, start, period)
    const end = endOf(fate)
    const wrapped = { x: 1625, y: 2349 - period, zoom: 0.08 }
    const free = new FinaleGuide(fate)
    free.pose(from + RIP_RIDE_S + 0.5, start)
    const raw = free.pose(end - 1, wrapped)
    const held = guide.pose(end - 1, wrapped, period)
    expect(raw === null || Math.abs(raw.y - wrapped.y) > period / 2).toBe(true)
    expect(held).not.toBeNull()
    expect(Math.abs((held?.y ?? 1e9) - wrapped.y)).toBeLessThanOrEqual(period / 2)
    expect(Math.abs((held?.x ?? 1e9) - wrapped.x)).toBeLessThanOrEqual(period / 2)
  })

  test('a halted stream of frames holds every body still for as long as the clock is sampled', () => {
    const clock = new FrameClock()
    const frame = (time: number, x: number, rate: number): FrameSource => ({
      time,
      epochTime: time,
      effectiveSpeed: rate,
      count: 2,
      id: new Uint32Array([1, 2]),
      x: new Float64Array([x, -x]),
      y: new Float64Array([x / 2, 3]),
      period: 1e6,
    })
    let now = 0
    for (let k = 0; k < 20; k++) {
      clock.push(frame(k / 30, 1000 - 40 * k, 4))
      clock.sample(now)
      now += 33
    }
    const lastTime = 19 / 30
    const lastX = 1000 - 40 * 19
    for (let k = 0; k < 10; k++) {
      clock.push(frame(lastTime, lastX, 0))
      clock.sample(now)
      now += 16
    }
    let held: { x: number[]; y: number[] } | null = null
    for (let k = 0; k < 600; k++) {
      if (k % 7 === 0) {
        clock.push(frame(lastTime, lastX, 0))
      }
      const sample = clock.sample(now)
      expect(sample).not.toBeNull()
      const shown = { x: Array.from(sample?.x.subarray(0, 2) ?? []), y: Array.from(sample?.y.subarray(0, 2) ?? []) }
      if (held === null) {
        held = shown
      }
      expect(shown).toEqual(held)
      now += 16
    }
    expect(held?.x[0]).toBe(lastX)
  })
})
