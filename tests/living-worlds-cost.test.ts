import { describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { SKY_TURN_S } from '../src/render/relief/cloud.constants'
import type { PortraitSurface } from '../src/render/surfaceSlot'
import { bare, settled, slotOf } from './helpers/livingWorlds'

describe('what happens on a world, in time', () => {
  test('it adds little beside a shading of the globe', () => {
    const share = (slot: PortraitSurface): number => {
      const globes = [settled(slot, 200), bare(slot, 200)]
      const fb = new Framebuffer(480, 480)
      const times: number[][] = [[], []]
      for (let i = 0; i < 160; i++) {
        globes.forEach((globe, k) => {
          const from = performance.now()
          globe.draw(fb, 240, 240, 200, slot, { x: 0.7, y: 0.6 }, i / 600, { sky: (40 + i / 6) / SKY_TURN_S })
          times[k].push(performance.now() - from)
        })
      }
      const [on, off] = times.map((t) => t.slice(40).sort((a, b) => a - b))
      return (on[60] - off[60]) / off[60]
    }
    expect(share(slotOf('ocean', 8))).toBeLessThan(0.4)
    expect(share(slotOf('gas-giant', 6))).toBeLessThan(0.4)
  })
})
