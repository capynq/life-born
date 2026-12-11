import { describe, expect, test } from 'bun:test'
import { formClassOf, formSeedOf, formSpecOf } from '../src/render/galaxyForm'
import { buildFormSprite } from '../src/render/galaxyFormSprite'
import { FormTrack, easeLog, pairsOf, type FormInput, type PairItem } from '../src/render/galaxyFormTrack'
import { paintShareAt } from '../src/render/galaxyFormDraw'
import { CLASS_LATCH_S, FADE_FROM_PX, FADE_TO_PX } from '../src/render/galaxyForm.constants'

function input(over: Partial<FormInput> = {}): FormInput {
  return { cls: 'spiral2', cx: 0, cy: 0, xx: 100, yy: 60, xy: 10, spread: 10, mass: 1000, ...over }
}

describe('galaxy form spec', () => {
  test('the same key gives the same form, field for field', () => {
    const seed = formSeedOf(42)
    expect(formSeedOf(42)).toBe(seed)
    expect(formSpecOf(seed, 'spiral4')).toEqual(formSpecOf(seed, 'spiral4'))
    const a = buildFormSprite(seed, 'barred', 38)
    const b = buildFormSprite(seed, 'barred', 38)
    expect(Array.from(a.tone)).toEqual(Array.from(b.tone))
    expect(Array.from(a.knot)).toEqual(Array.from(b.knot))
    expect(formSpecOf(formSeedOf(43), 'spiral2')).not.toEqual(formSpecOf(seed, 'spiral2'))
  })

  test('each tracked morphology maps to a painted class', () => {
    const seed = formSeedOf(7)
    expect(formClassOf('ELLIPTICAL', seed)).toBe('elliptical')
    expect(formClassOf('IRREGULAR', seed)).toBe('irregular')
    expect(formClassOf('BARRED SPIRAL', seed)).toBe('barred')
    expect(['spiral2', 'spiral4']).toContain(formClassOf('SPIRAL', seed))
    expect(formClassOf('DISC', seed)).toBe(formClassOf('SPIRAL', seed))
  })

  test('a sprite has light at its centre and none at its corners', () => {
    for (const cls of ['spiral2', 'spiral4', 'barred', 'elliptical', 'irregular'] as const) {
      const s = buildFormSprite(formSeedOf(3), cls, 48)
      expect(s.tone[24 * 48 + 24]).toBeGreaterThan(0.3)
      expect(s.tone[0]).toBe(0)
    }
  })
})

describe('galaxy form easing', () => {
  test('the class latch does not flip on a noisy sequence', () => {
    const t = new FormTrack(1, formSeedOf(1), input({ cls: 'elliptical' }))
    const noisy = ['irregular', 'elliptical', 'irregular', 'irregular', 'elliptical', 'irregular'] as const
    for (let k = 0; k < 600; k++) {
      t.step(input({ cls: noisy[k % noisy.length] }), 0.1)
      expect(t.cls).toBe('elliptical')
    }
  })

  test('a class held long enough latches and fades in', () => {
    const t = new FormTrack(1, formSeedOf(1), input({ cls: 'elliptical' }))
    const steps = Math.ceil(CLASS_LATCH_S / 0.1) + 2
    for (let k = 0; k < steps; k++) {
      t.step(input({ cls: 'spiral2' }), 0.1)
    }
    expect(t.cls).toBe('spiral2')
    expect(t.from).toBe('elliptical')
    expect(t.fade).toBeLessThan(1)
    for (let k = 0; k < 40; k++) {
      t.step(input({ cls: 'spiral2' }), 0.1)
    }
    expect(t.from).toBeNull()
  })

  test('the size eases monotonically toward a step and never overshoots', () => {
    const t = new FormTrack(1, formSeedOf(1), input({ spread: 10 }))
    const start = t.radius
    let last = start
    for (let k = 0; k < 600; k++) {
      t.step(input({ spread: 20 }), 1 / 60)
      expect(t.radius).toBeGreaterThanOrEqual(last)
      last = t.radius
    }
    expect(last).toBeLessThanOrEqual(2 * start + 1e-9)
    expect(last).toBeGreaterThan(1.9 * start)
    expect(easeLog(Math.log(10), 20, 0, 8)).toBe(Math.log(10))
  })

  test('a size jumping 20% every two seconds moves the drawn size far less', () => {
    const t = new FormTrack(1, formSeedOf(1), input({ spread: 10 }))
    let lo = Infinity
    let hi = 0
    for (let k = 0; k < 60 * 40; k++) {
      t.step(input({ spread: Math.floor(k / 120) % 2 === 0 ? 10 : 12 }), 1 / 60)
      if (k > 60 * 20) {
        lo = Math.min(lo, t.radius)
        hi = Math.max(hi, t.radius)
      }
    }
    expect(hi / lo).toBeLessThan(1.1)
  })

  test('the angle holds still while the members are round', () => {
    const t = new FormTrack(1, formSeedOf(1), input({ xx: 100, yy: 30, xy: 0 }))
    const angle = t.angle
    for (let k = 0; k < 300; k++) {
      t.step(input({ xx: 100, yy: 100, xy: k % 2 === 0 ? 3 : -3 }), 1 / 30)
    }
    expect(Math.abs(t.angle - angle)).toBeLessThan(0.05)
  })
})

describe('merging pairs', () => {
  const item = (uid: number, x: number, r: number, partner: number | null = null): PairItem => ({ uid, x, y: 0, r, partner })

  test('two overlapping forms pair, a far one does not', () => {
    const pairs = pairsOf([item(1, 0, 10), item(2, 10, 10), item(3, 200, 10)])
    expect(pairs.get(1)).toBe(2)
    expect(pairs.get(2)).toBe(1)
    expect(pairs.has(3)).toBe(false)
  })

  test('a pair holds out to the leave distance and parts beyond it', () => {
    expect(pairsOf([item(1, 0, 10), item(2, 15, 10)]).size).toBe(0)
    expect(pairsOf([item(1, 0, 10, 2), item(2, 15, 10, 1)]).get(1)).toBe(2)
    expect(pairsOf([item(1, 0, 10, 2), item(2, 20, 10, 1)]).size).toBe(0)
  })

  test('each form takes one partner, the closest', () => {
    const pairs = pairsOf([item(1, 0, 10), item(2, 8, 10), item(3, -11, 10)])
    expect(pairs.get(1)).toBe(2)
    expect(pairs.has(3)).toBe(false)
  })
})

describe('paint share by size', () => {
  test('whole while small, gone when large, falling in between', () => {
    expect(paintShareAt(10)).toBe(1)
    expect(paintShareAt(FADE_FROM_PX)).toBe(1)
    expect(paintShareAt(FADE_TO_PX)).toBe(0)
    const mid = paintShareAt(Math.sqrt(FADE_FROM_PX * FADE_TO_PX))
    expect(mid).toBeGreaterThan(0.3)
    expect(mid).toBeLessThan(0.7)
  })
})
