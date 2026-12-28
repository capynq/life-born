import { describe, expect, test } from 'bun:test'
import { Turns } from '../src/story/flight/first/turns'
import type { World } from '../src/story/system/storySystem'

const DT = 1 / 60
const FINS = { swing: 1, lame: 1, side: 0 }
const world = { x: 0, y: 0, r: 40, vx: 0, vy: 0 } as World
const guide = { learns: true, first: world } as Parameters<Turns['step']>[4]
const lies = (x: number, heading: number) => ({ x, y: 0, vx: 0, vy: 0, heading, turn: 0, field: { vx: 0, vy: 0 } })

describe('the turning stop of the first flight', () => {
  test('she stands on the course until the nose is moved well off it, key or no key', () => {
    const turns = new Turns()
    const s = lies(-2000, -0.4)
    for (let k = 0; k < 300 && !turns.stands; k++) {
      s.turn = 2 * turns.step(DT, 1, s, FINS, guide)
      s.heading += s.turn * DT
    }
    expect(turns.stands).toBe(true)
    expect(Math.abs(s.heading)).toBeLessThan(0.3)
    s.turn = 0
    turns.step(DT, 0, s, FINS, guide)
    expect(turns.stands).toBe(true)
    s.heading = 2.7
    turns.step(DT, 0, s, FINS, guide)
    expect(turns.stands).toBe(false)
  })

  test('within reach of the world a key turns her at full speed from the first moment', () => {
    expect(new Turns().step(DT, 1, lies(-50, 2.8), FINS, guide)).toBe(1)
  })
})
