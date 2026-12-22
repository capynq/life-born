import { describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { drawFarLight, farViewStats } from '../src/render/holeSky'
import { C } from '../src/render/palette'
import { InfoCard } from '../src/ui/infoCard'
import type { StarLook } from '../src/ui/starPortrait'

function sky(shadowPx: number, axis = 0.3): Framebuffer {
  const fb = new Framebuffer(200, 150)
  fb.clear(C.void)
  drawFarLight(fb, { cx: 100, cy: 75, shadowPx, axis, time: 0.6, share: 1 })
  return fb
}

describe('the far light round quiet holes', () => {
  test('holes of different sizes drawn in turn keep their views, with the same pixels', () => {
    const first = [sky(8).pixels.slice(), sky(12).pixels.slice()]
    const before = farViewStats().builds
    for (let k = 0; k < 5; k++) {
      expect(sky(8).pixels).toEqual(first[0])
      expect(sky(12).pixels).toEqual(first[1])
    }
    expect(farViewStats().builds).toBe(before)
  })

  test('what is kept stays bounded through a zoom', () => {
    for (let r = 7; r < 100; r *= 1.07) {
      sky(r)
      expect(farViewStats().kept).toBeLessThanOrEqual(4)
      expect(farViewStats().kept === 1 || farViewStats().cells <= 1_200_000).toBe(true)
    }
  })
})

describe('the portrait of a compact card', () => {
  test('is not drawn while hidden, and is drawn the moment the card opens again', () => {
    let drawn = 0
    let forgotten = 0
    const canvas = { hidden: true }
    const card = Object.assign(Object.create(InfoCard.prototype) as object, {
      compact: false,
      dom: { root: { classList: { toggle: () => {} } }, closeRow: { hidden: false } },
      starPortrait: { canvas, show: () => drawn++, forget: () => forgotten++ },
    }) as unknown as InfoCard
    const look: StarLook = { kind: 'white', tempK: 9000, radius: 3 }
    card.setStarPortrait(look, 1)
    expect([drawn, canvas.hidden]).toEqual([1, false])
    card.setSelfClose(true)
    card.setStarPortrait(look, 2)
    card.setSelfClose(true)
    expect([drawn, canvas.hidden]).toEqual([1, true])
    expect(forgotten).toBeGreaterThan(0)
    card.setStarPortrait(look, 3)
    card.setSelfClose(false)
    expect([drawn, canvas.hidden]).toEqual([2, false])
    card.setStarPortrait(null)
    card.setSelfClose(true)
    card.setSelfClose(false)
    expect([drawn, canvas.hidden]).toEqual([2, true])
  })
})
