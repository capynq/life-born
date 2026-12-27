import { describe, expect, test } from 'bun:test'
import { WET } from '../src/story/land/ground/ground.constants'
import type { LandScene, Phase } from '../src/story/land/landScene'
import { withWorker } from './helpers/storyGround'
import { aboard } from './helpers/storyLow'

const WAYS = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] } as const

/* The place of this ground that is deep and furthest from any shore. */
function deepest(scene: LandScene): { col: number; row: number; off: number } {
  const { here } = scene
  const { w, h } = here.ground!
  let best = { col: 0, row: 0, off: -1 }
  for (let row = 100; row < h - 60; row += 20) {
    for (let col = 70; col < w - 70; col += 20) {
      if (here.wet(col, row) >= WET.deep) {
        const to = scene.even({ col, row })
        const off = Math.hypot(to.col - col, (to.row - row) / 0.75)
        best = off > best.off ? { col, row, off } : best
      }
    }
  }
  return best
}

describe('low over the land', () => {
  test('any of the four keys lifts her at once, and that way she goes', () => {
    withWorker((worker) => {
      for (const [code, [x, y]] of Object.entries(WAYS)) {
        const { scene, go, press } = aboard(worker)
        const { ship } = scene
        const from = { col: ship.col, row: ship.row }
        press(code)
        go(0.1)
        expect(scene.phase).toBe('low')
        go(1.5)
        expect(ship.z.x).toBeGreaterThan(15)
        expect((ship.col - from.col) * x + (ship.row - from.row) * y).toBeGreaterThan(40)
      }
    })
  }, 60_000)

  test('Space sets her down where she is; over deep water at the nearest shore, however far', () => {
    withWorker((worker) => {
      const { scene, go, press, free } = aboard(worker)
      const { ship, here } = scene
      press('KeyD')
      go(1)
      free()
      go(2)
      const over = { col: ship.col, row: ship.row }
      const near = scene.even(over)
      press('Space')
      go(20, () => scene.phase === 'foot')
      expect(Math.hypot(ship.col - near.col, ship.row - near.row)).toBeLessThan(6)

      const far = deepest(scene)
      expect(far.off).toBeGreaterThan(170)
      scene.lands.board(ship)
      scene.phase = 'low'
      ship.col = far.col
      ship.row = far.row
      free()
      press('Space')
      go(40, () => scene.phase === 'foot')
      expect(scene.phase as Phase).toBe('foot')
      expect(here.wet(ship.col, ship.row)).toBe(0)
    })
  }, 60_000)

  test('only a held Shift takes her to space', () => {
    withWorker((worker) => {
      const { scene, go, press, free } = aboard(worker)
      for (const code of [...Object.keys(WAYS), 'KeyE']) {
        press(code)
        go(12)
        free()
        expect(['low', 'aboard']).toContain(scene.phase)
      }
      press('ShiftLeft')
      go(0.3)
      expect(scene.leave.share).toBeGreaterThan(0.3)
      free()
      go(0.5)
      expect(scene.phase).toBe('low')
      press('ShiftLeft')
      go(0.8)
      expect(scene.phase).toBe('up')
    })
  }, 60_000)

  test('it takes little fuel, and an empty tank only makes her slow', () => {
    withWorker((worker) => {
      const { scene, go, press, free } = aboard(worker)
      const { ship, ports: { needs } } = scene
      const full = needs.fuel
      press('KeyA')
      go(60)
      expect(full - needs.fuel).toBeLessThan(0.02)
      free()
      needs.fuel = 0
      const { col } = ship
      press('KeyD')
      go(8)
      expect(ship.col - col).toBeGreaterThan(80)
      free()
      press('Space')
      go(40, () => scene.phase === 'foot')
      expect(scene.phase as Phase).toBe('foot')
    })
  }, 60_000)
})
