import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import { drawRipStreaks, STREAK_MAX_PX } from '../src/render/finaleLook'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'

function scene() {
  const camera = new Camera()
  camera.viewW = 100
  camera.viewH = 100
  camera.x = 0
  camera.y = 0
  camera.zoom = 1
  const fb = new Framebuffer(100, 100)
  const view = { count: 1, kind: Uint8Array.of(Kind.Star), x: Float64Array.of(10), y: Float64Array.of(0), radius: Float64Array.of(1) }
  const look = { level: 1, rate: 1, hubble: 0, vx: Float32Array.of(1000), vy: Float32Array.of(0) }
  return { camera, fb, view, look }
}

describe('rip streaks', () => {
  test('a fast star draws a streak of painted pixels and reports it', () => {
    const { camera, fb, view, look } = scene()
    const stats = drawRipStreaks(fb, view, camera, look)
    expect(stats.count).toBe(1)
    expect(stats.longest).toBe(STREAK_MAX_PX)
    expect(fb.get(60, 50)).toBe(C.mist)
    expect(fb.get(59, 50)).toBe(C.haze)
  })

  test('a still star draws nothing', () => {
    const { camera, fb, view, look } = scene()
    look.vx[0] = 0
    expect(drawRipStreaks(fb, view, camera, look).count).toBe(0)
  })

  test('streaks do not paint over pixels already brighter than the tail colour', () => {
    const { camera, fb, view, look } = scene()
    fb.set(9, 0, C.starPale)
    drawRipStreaks(fb, view, camera, look)
    expect(fb.get(9, 0)).toBe(C.starPale)
  })
})
