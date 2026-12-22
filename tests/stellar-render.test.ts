import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { Effects, EFFECT_CAP, effectsFor, type Effect } from '../src/render/effects'

const FLASH_S = 2

function flash(born: number): Effect {
  return { kind: 'flash', x: 0, y: 0, born, duration: FLASH_S, radius: 12, color: 8 }
}

describe('Effects lifecycle', () => {
  test('an effect is created, ages and expires after its duration', () => {
    const effects = new Effects()
    effects.add(flash(0))
    effects.update(FLASH_S * 0.5)
    expect(effects.list).toHaveLength(1)
    effects.update(FLASH_S)
    expect(effects.list).toHaveLength(0)
  })

  test('the cap of 32 drops the oldest effect', () => {
    const effects = new Effects()
    for (let i = 0; i < EFFECT_CAP + 8; i++) {
      effects.add(flash(i * 0.01))
    }
    expect(effects.list).toHaveLength(EFFECT_CAP)
    expect(effects.list[0].born).toBeCloseTo(8 * 0.01, 9)
    expect(effects.list[EFFECT_CAP - 1].born).toBeCloseTo((EFFECT_CAP + 7) * 0.01, 9)
  })
})

describe('effectsFor', () => {
  test('a supernova yields one death, shaped by the black hole it left', () => {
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
    expect(effectsFor(event, 1)).toMatchObject([{ kind: 'death', shape: 'hole', mass: 20, bodyId: 2, born: 1 }])
  })

  test('a white dwarf death yields one of the four nebulae', () => {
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
    const [death] = effectsFor(event, 1)
    expect(death.kind === 'death' && ['ring', 'lobes', 'hourglass', 'eye'].includes(death.shape)).toBe(true)
  })

  test('a black-hole jet leaves its drawing to the hole', () => {
    const event: SimEvent = { type: 'blackHoleJet', time: 0, id: 3, x: 0, y: 0, angle: 0.5, mass: 1 }
    expect(effectsFor(event, 1)).toEqual([])
  })

  test('other events yield no effects', () => {
    expect(effectsFor({ type: 'bang', time: 0, count: 1 }, 0)).toEqual([])
  })
})
