import { describe, expect, test } from 'bun:test'
import { PaceControl, SLOWER_DWELL_MS } from '../src/app/paceControl'
import { VisualClock, DECOR_TURN_S, CARRY_MS, worldSecondsOf } from '../src/app/visualClock'
import { RUNG_SCALE, type Rung } from '../src/worker/pace'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { parseRung } from '../src/ui/params'

function control(forced: Rung | null = null): { pace: PaceControl; sent: number[]; ask: { wish: Rung; autopilot: boolean } } {
  const sent: number[] = []
  const ask = { wish: 'cosmic' as Rung, autopilot: false }
  const pace = new PaceControl({ send: (scale) => sent.push(scale), wish: () => ask.wish, autopilot: () => ask.autopilot }, forced)
  return { pace, sent, ask }
}

describe('pace control', () => {
  test('in the default game nothing asks for a slower rung, so nothing is ever sent', () => {
    const { pace, sent } = control()
    for (let at = 0; at < 20000; at += 16) {
      pace.step(at, true)
    }
    expect(pace.current).toBe('cosmic')
    expect(sent).toEqual([])
  })

  test('a slower rung is asked for only after a one second dwell, a faster one at once', () => {
    const { pace, sent, ask } = control()
    ask.wish = 'world'
    pace.step(0, true)
    pace.step(SLOWER_DWELL_MS - 1, true)
    expect(pace.current).toBe('cosmic')
    pace.step(SLOWER_DWELL_MS, true)
    expect(pace.current).toBe('world')
    expect(sent).toEqual([RUNG_SCALE.world])
    ask.wish = 'galaxy'
    pace.step(SLOWER_DWELL_MS + 16, true)
    expect(pace.current).toBe('galaxy')
    ask.wish = 'cosmic'
    pace.step(SLOWER_DWELL_MS + 32, true)
    expect(pace.current).toBe('cosmic')
    expect(sent).toEqual([RUNG_SCALE.world, RUNG_SCALE.galaxy, RUNG_SCALE.cosmic])
  })

  test('a wish that flickers never reaches the dwell', () => {
    const { pace, sent, ask } = control()
    for (let at = 0; at < 10000; at += 400) {
      ask.wish = (at / 400) % 2 === 0 ? 'system' : 'cosmic'
      pace.step(at, true)
    }
    expect(sent).toEqual([])
  })

  test('the autopilot never slows the clock', () => {
    const { pace, sent, ask } = control()
    ask.wish = 'world'
    ask.autopilot = true
    for (let at = 0; at < 10000; at += 16) {
      pace.step(at, true)
    }
    expect(sent).toEqual([])
    ask.autopilot = false
    pace.step(10016, true)
    pace.step(10016 + SLOWER_DWELL_MS, true)
    expect(pace.current).toBe('world')
    ask.autopilot = true
    pace.step(12000, true)
    expect(pace.current).toBe('cosmic')
  })

  test('a forced rung holds at cosmic until the universe is past the bang, then applies at once', () => {
    const { pace, sent } = control('world')
    pace.step(0, false)
    expect(sent).toEqual([])
    pace.step(16, true)
    expect(sent).toEqual([RUNG_SCALE.world])
    pace.force('system')
    pace.step(32, true)
    expect(sent).toEqual([RUNG_SCALE.world, RUNG_SCALE.system])
    pace.force(null)
    pace.step(48, true)
    expect(pace.current).toBe('cosmic')
  })

  test('the rung param reads the four rungs and nothing else', () => {
    expect(parseRung('?rung=world')).toBe('world')
    expect(parseRung('?seed=3&rung=galaxy')).toBe('galaxy')
    expect(parseRung('?rung=slow')).toBeNull()
    expect(parseRung('')).toBeNull()
  })
})

describe('visual clock', () => {
  const frame = (worldYear: number, paceScale: number, speed = 1, epochTime = 5) => ({ epochTime, worldYear, paceScale, speed })

  test('at the cosmic rung it passes the played epoch time through untouched', () => {
    const clock = new VisualClock()
    for (let k = 0; k < 50; k++) {
      expect(clock.step(frame(123, 1), 5 + k * 0.01, k * 16)).toBe(5 + k * 0.01)
    }
    expect(clock.spin).toBe(0)
    expect(worldSecondsOf(frame(123, 1))).toBe(5)
  })

  test('below it the orbit time is the world-year in game seconds', () => {
    const clock = new VisualClock()
    clock.step(frame(0, 1), 9, 0)
    const world = 5e6
    let last = 0
    for (let k = 0; k < 600; k++) {
      last = clock.step(frame(world, RUNG_SCALE.world), 9, 16 + k * 16)
    }
    expect(last).toBeCloseTo(world / YEARS_PER_GAME_SECOND, 6)
    expect(worldSecondsOf(frame(world, RUNG_SCALE.world))).toBeCloseTo(world / YEARS_PER_GAME_SECOND, 9)
  })

  test('when the rung changes the visual clock does not jump, and the lag decays', () => {
    const clock = new VisualClock()
    const played = 40
    const before = clock.step(frame(0, 1), played, 0)
    const worldGameS = 40.5
    const first = clock.step(frame(worldGameS * YEARS_PER_GAME_SECOND, 0.5), played, 16)
    expect(first).toBeCloseTo(before, 6)
    let at = 16
    let value = first
    for (; at < 16 + 12 * CARRY_MS; at += 16) {
      value = clock.step(frame(worldGameS * YEARS_PER_GAME_SECOND, 0.5), played, at)
    }
    expect(value).toBeCloseTo(worldGameS, 3)
  })

  test('the decorative spin turns at about one turn a minute at the slowest rung, fades in, and holds when paused or still', () => {
    const clock = new VisualClock()
    clock.step(frame(1, 1e-7), 0, 0)
    for (let k = 1; k <= 600; k++) {
      clock.step(frame(1, 1e-7), 0, k * 100)
    }
    const turns = clock.spin / (Math.PI * 2)
    expect(turns).toBeGreaterThan(0.9 * (60 / DECOR_TURN_S) * 0.99 - 0.1)
    expect(turns).toBeLessThan(1.01 * (60 / DECOR_TURN_S))
    const held = clock.spin
    clock.step(frame(1, 1e-7, 0), 0, 70000)
    clock.step(frame(1, 1e-7, 1), 0, 70100, true)
    expect(clock.spin).toBe(held)
    const eased = new VisualClock()
    eased.step(frame(1, 0.99), 0, 0)
    eased.step(frame(1, 0.99), 0, 100)
    expect(eased.spin).toBeLessThan(clock.spin / 1000)
  })
})
