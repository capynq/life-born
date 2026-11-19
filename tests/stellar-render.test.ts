import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { BURST_GROW_S, Effects, EFFECT_CAP, EFFECT_TIMINGS, effectsFor, type Effect } from '../src/render/effects'
import { pulsarPeriod } from '../src/render/stars'

function burst(born: number): Effect {
  return { kind: 'burst', x: 0, y: 0, born, duration: EFFECT_TIMINGS.burst, radius: 12, color: 8 }
}

function jet(born: number, holeId: number): Effect {
  return { kind: 'jet', x: 0, y: 0, born, duration: EFFECT_TIMINGS.jet, angle: 0, holeId }
}

describe('Effects lifecycle', () => {
  test('an effect is created, ages and expires after its duration', () => {
    const effects = new Effects()
    effects.add(burst(0))
    effects.update(EFFECT_TIMINGS.burst * 0.5)
    expect(effects.list).toHaveLength(1)
    effects.update(EFFECT_TIMINGS.burst)
    expect(effects.list).toHaveLength(0)
  })

  test('the cap of 32 drops the oldest effect', () => {
    const effects = new Effects()
    for (let i = 0; i < EFFECT_CAP + 8; i++) {
      effects.add(burst(i * 0.01))
    }
    expect(effects.list).toHaveLength(EFFECT_CAP)
    expect(effects.list[0].born).toBeCloseTo(8 * 0.01, 9)
    expect(effects.list[EFFECT_CAP - 1].born).toBeCloseTo((EFFECT_CAP + 7) * 0.01, 9)
  })

  test('at most one jet per black hole; the newest replaces the old', () => {
    const effects = new Effects()
    effects.add(jet(0, 5))
    effects.add(jet(0.1, 6))
    effects.add(jet(0.2, 5))
    const jets = effects.list.filter((e) => e.kind === 'jet')
    expect(jets.map((e) => e.born)).toEqual([0.1, 0.2])
  })

  test('supernova, nebula and jet timings match the brief', () => {
    expect(BURST_GROW_S).toBeLessThan(EFFECT_TIMINGS.burst)
    expect(EFFECT_TIMINGS.shell).toBe(3)
    expect(EFFECT_TIMINGS.haze).toBe(5)
    expect(EFFECT_TIMINGS.jet).toBe(0.6)
  })
})

describe('effectsFor', () => {
  test('a supernova yields a flash and a shell', () => {
    const event: SimEvent = {
      type: 'starDied',
      time: 0,
      id: 1,
      x: 2,
      y: 3,
      mass: 20,
      end: 'blackHole',
      remnantId: 2,
      ejectaMass: 1,
      supernova: true,
    }
    expect(effectsFor(event, 1).map((e) => e.kind)).toEqual(['burst', 'shell'])
  })

  test('a white dwarf death yields a planetary nebula haze', () => {
    const event: SimEvent = {
      type: 'starDied',
      time: 0,
      id: 1,
      x: 0,
      y: 0,
      mass: 2,
      end: 'whiteDwarf',
      remnantId: 2,
      ejectaMass: 1,
      supernova: false,
    }
    expect(effectsFor(event, 1).map((e) => e.kind)).toEqual(['haze'])
  })

  test('a black-hole jet yields one jet keyed by the hole', () => {
    const event: SimEvent = { type: 'blackHoleJet', time: 0, id: 3, x: 0, y: 0, angle: 0.5, mass: 1 }
    const effects = effectsFor(event, 1)
    expect(effects).toHaveLength(1)
    expect(effects[0].kind === 'jet' && effects[0].holeId).toBe(3)
  })

  test('other events yield no effects', () => {
    expect(effectsFor({ type: 'bang', time: 0, count: 1 }, 0)).toEqual([])
  })
})

describe('pulsar period', () => {
  test('is deterministic per id and inside [1.2, 2.6] seconds', () => {
    for (let id = 0; id < 2000; id++) {
      const period = pulsarPeriod(id)
      expect(period).toBeGreaterThanOrEqual(1.2)
      expect(period).toBeLessThanOrEqual(2.6)
      expect(pulsarPeriod(id)).toBe(period)
    }
  })
})
