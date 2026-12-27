import { describe, expect, test } from 'bun:test'
import { Airlock } from '../src/story/station/lock/airlock'
import { TURNS } from '../src/story/station/lock/lock.constants'
import { onYard, type OnYard } from './helpers/yardRig'

const stands = (r: OnYard, x: number): boolean => {
  const { body, bound } = r.scene.walker
  return !bound && body.mode === 'stand' && Math.abs(body.x - x) < 8
}

describe('the lock of a living yard', () => {
  test('never has both its doors open, and lets no air out', () => {
    const lock = new Airlock()
    const walks = [...Array.from({ length: 700 }, (_, k) => -160 + k * 0.4), ...Array.from({ length: 700 }, (_, k) => 120 - k * 0.4)]
    let [most, came] = [0, false]
    for (const x of walks) {
      lock.step(1 / 60, { x, y: -20 })
      most = Math.max(most, Math.min(lock.outer, lock.inner))
      came ||= lock.air === 1
      expect(lock.outer === 0 || lock.air === 0).toBe(true)
      expect(lock.inner === 0 || lock.air === 1).toBe(true)
    }
    expect(most).toBe(0)
    expect(came).toBe(true)
  })

  test('its marks run the way he is going, before the doors have turned to it', () => {
    const lock = new Airlock()
    const walks = (from: number, to: number): void => {
      for (let k = 0; k <= 90; k++) {
        lock.step(1 / 60, { x: from + ((to - from) * k) / 90, y: -10 })
      }
    }
    walks(-90, -20)
    expect(lock.heads).toBe(1)
    walks(-20, 60)
    expect(lock.heads).toBe(1)
    walks(60, -20)
    expect([lock.goal, lock.heads]).toEqual(['in', 0])
    /* One step back is no turning round. */
    walks(-20, -18)
    expect(lock.heads).toBe(0)
  })

  test('gives him his weight back only once the air is there', () => {
    const lock = new Airlock()
    lock.step(1 / 60, { x: -20, y: -10 })
    expect(lock.weight).toBe('none')
    for (let t = 0; t < TURNS.airS + 1; t += 1 / 60) {
      lock.step(1 / 60, { x: -20, y: -10 })
    }
    expect(lock.weight).toBe('full')
    expect(lock.inner).toBe(1)
  })

  test('he walks in from the dock to the bridge, and out again', () => {
    const r = onYard(0.4)
    r.go(18, ['KeyD'], () => r.scene.walker.body.x > 300)
    expect(r.scene.walker.body.x).toBeGreaterThan(300)
    expect(r.scene.walker.inside).toBe(true)
    expect(r.yard.home.open).toBe(1)
    r.go(22, ['KeyA'], () => r.scene.walker.body.x < -140)
    expect(r.scene.walker.body.x).toBeLessThan(-140)
    r.go(2)
    expect(r.yard.home.open).toBe(0)
  })

  test('sent to his ship from the bridge, he waits in the lock and goes on by himself', () => {
    const r = onYard(0.4)
    r.go(18, ['KeyD'], () => r.scene.walker.body.x > 200)
    const { dock } = r.scene.plan
    r.click(dock.x, dock.y)
    r.go(30, [], () => stands(r, dock.out - 6))
    expect(r.scene.walker.body.x).toBeLessThan(-190)
  })
})
