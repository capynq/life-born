import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { INKS } from '../src/story/land/pilot/pilot.constants'
import { SMALL } from '../src/story/station/look/figures.constants'
import { paintSmallPilot } from '../src/story/station/view/pilotPose'
import type { Walker } from '../src/story/station/walk/walker'

const him = (mode: string, left: boolean): Walker => ({ body: { mode, x: 0, y: 0, vx: 0, vy: 0 }, left, turn: 0, gait: 0, crouch: 0, nay: 0 }) as unknown as Walker

describe('the pilot from afar', () => {
  test.each([[1 / 2, SMALL.half], [1 / 3, SMALL.third]] as const)('at %p keeps helmet, visor, collar and pack', (g, figure) => {
    for (const mode of ['stand', 'air']) {
      const rows = mode === 'stand' ? figure.stand : figure.float
      expect(rows.length % 2).toBe(1)
      for (const left of [false, true]) {
        const s = new Screen()
        s.size(60, 60, false)
        paintSmallPilot(s, him(mode, left), 30, 40, g)
        const [w, top] = [rows[0].length, 40 - rows.length]
        rows.forEach((row, j) => [...row].forEach((letter, i) => {
          if (letter === 'r' || letter === 'P' || letter === 'w') {
            const x = 30 + (left ? -1 : 1) * (i - (w - 1) / 2)
            const at = s.px32[(top + j) * s.w + x]
            INKS[letter].forEach((v, c) => expect(Math.abs(((at >> (c * 8)) & 255) - v)).toBeLessThan(60))
          }
        }))
      }
    }
  })
})
