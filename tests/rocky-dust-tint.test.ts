import { describe, expect, test } from 'bun:test'
import { isRockyDust } from '../src/features/rockyDust'
import { Camera } from '../src/render/camera'
import { DustLayer } from '../src/render/dust'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_HEX, RAMP } from '../src/render/palette'
import { Kind } from '../src/sim/bodies'
import type { BodyView } from '../src/render/view'

function idOf(rocky: boolean): number {
  for (let id = 1; ; id++) {
    if (isRockyDust(id) === rocky) {
      return id
    }
  }
}

function paintedIndices(layer: DustLayer, id: number): Set<number> {
  const fb = new Framebuffer(64, 48)
  const cam = new Camera()
  cam.setView(64, 48)
  fb.clear(C.void)
  const bodies: BodyView = { count: 1, kind: [Kind.Dust], x: [0], y: [0], radius: [0.5], id: [id] }
  layer.draw(fb, bodies, cam)
  return new Set(Array.from(fb.pixels).filter((index) => index !== C.void))
}

describe('rocky dust tint', () => {
  test('a rocky id is painted with the rocky palette ramp, not the gas ramp', () => {
    const rockyId = idOf(true)
    const painted = paintedIndices(new DustLayer(true), rockyId)
    expect(painted.size).toBeGreaterThan(0)
    for (const index of painted) {
      expect(RAMP.rockyDust as readonly number[]).toContain(index)
    }
    expect(RAMP.rockyDust as readonly number[]).toContain(C.rockyDust)
    expect(paintedIndices(new DustLayer(), rockyId).size).toBe(0)
  })

  test('a gas id is painted by the gas layer only, with gas palette indices', () => {
    const gasId = idOf(false)
    const painted = paintedIndices(new DustLayer(), gasId)
    expect(painted.size).toBeGreaterThan(0)
    for (const index of painted) {
      expect(RAMP.dust as readonly number[]).toContain(index)
    }
    expect(paintedIndices(new DustLayer(true), gasId).size).toBe(0)
  })

  test('the rocky entry is greyer and browner than the gas dust colours', () => {
    const hex = PALETTE_HEX[C.rockyDust]
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    expect(r).toBeGreaterThan(g)
    expect(g).toBeGreaterThan(b)
    expect(r - b).toBeLessThan(60)
    expect(r + g + b).toBeLessThan(3 * 160)
  })
})
