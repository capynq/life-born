import { expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { drawTouchHint, type HintPose } from '../src/render/touch/touchHint'

const POSE: HintPose = { time: 0, hint: 0, nudge: 0, reach: -1, hush: 0, mouse: false, calm: false }

function lit(pose: Partial<HintPose>): number {
  const fb = new Framebuffer(200, 200)
  const empty = fb.pixels.slice()
  drawTouchHint(fb, 100, 100, 60, { ...POSE, ...pose })
  return fb.pixels.reduce((n, v, k) => n + (v === empty[k] ? 0 : 1), 0)
}

test('once Space was pressed the ring goes on filling with his way, long after the key has gone, and fades in the hush', () => {
  const [quarter, half, whole] = [0.25, 0.5, 1].map((reach) => lit({ reach }))
  expect(quarter).toBeGreaterThan(0)
  expect(half).toBeGreaterThan(quarter * 1.5)
  expect(whole).toBeGreaterThan(half * 1.5)
  expect(lit({ reach: 1, hush: 1 })).toBe(0)
  expect(lit({})).toBe(0)
})
