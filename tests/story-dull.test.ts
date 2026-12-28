import { describe, expect, test } from 'bun:test'
import { Dull } from '../src/story/hints/echo/dull'
import { NAY } from '../src/story/land/pilot/pilot.constants'

function stands() {
  const pilot = { climb: 0, sits: false, nay: 0 }
  const hands = { ringed: null as object | null, busy: false, errand: null as object | null, homeward: false, held: { item: null as object | null }, gear: { suit: { wears: (_: string) => false } }, bench: { needs: { hurts: { well: 0 } } } }
  const land = { phase: 'foot', afoot: { pilot }, works: { hands } }
  return { land, pilot, hands, dull: new Dull(land as never) }
}

describe('a key that does nothing where he is', () => {
  test('is E where nothing was for his hands before and after it', () => {
    const { dull, hands } = stands()
    dull.step()
    expect(dull.on('e')).toBe(false)
    dull.step()
    expect(dull.on('e')).toBe(true)
    hands.ringed = {}
    dull.step()
    expect(dull.on('e')).toBe(false)
    hands.ringed = null
    dull.step()
    expect(dull.on('e')).toBe(false)
  })
  test('is not E while his hands are at something, bear something or make him well', () => {
    for (const change of [{ busy: true }, { errand: {} }, { homeward: true }, { held: { item: { kind: 'rod' } } }, { bench: { needs: { hurts: { well: 1 } } } }]) {
      const { dull, hands } = stands()
      Object.assign(hands, change)
      dull.step()
      dull.step()
      expect(dull.on('e')).toBe(false)
    }
  })
  test('is not E with the mask on, which E held takes off', () => {
    const { dull, hands } = stands()
    hands.gear.suit.wears = (kind) => kind === 'mask'
    dull.step()
    dull.step()
    expect(dull.on('e')).toBe(false)
  })
  test('is F as he begins to shake his head, and no other key', () => {
    const { dull, pilot } = stands()
    expect(dull.on('f')).toBe(false)
    pilot.nay = NAY.s
    expect([dull.on('f'), dull.on('q')]).toEqual([true, false])
    pilot.nay = NAY.s / 2
    expect(dull.on('f')).toBe(false)
  })
  test('is none in her, and out there E or F as he shakes his head', () => {
    const { dull, land, pilot } = stands()
    land.phase = 'low'
    pilot.nay = NAY.s
    dull.step()
    dull.step()
    expect([dull.on('e'), dull.on('f')]).toEqual([false, false])
    const out = { walker: { nay: NAY.s } }
    expect([Dull.out(out, 'e'), Dull.out(out, 'f'), Dull.out(out, 'q'), Dull.out({ walker: { nay: 0 } }, 'e')]).toEqual([true, true, false, false])
  })
})
