import { afterEach, describe, expect, test } from 'bun:test'
import { wholeAfter } from '../src/ui/artUnit'

/* The card name's pencil (LB-130 smoke): the name ends at a fraction of a pixel, so a margin after it makes up the fraction and the pencil starts on a whole device pixel, redone when the name's box changes. */

const g = globalThis as unknown as { ResizeObserver?: unknown; window?: unknown }
const held = { ResizeObserver: g.ResizeObserver, window: g.window }

afterEach(() => {
  g.ResizeObserver = held.ResizeObserver
  g.window = held.window
})

function setup(ratio: number, textEnd: () => number): { text: { style: { marginRight: string } }; fire(): void } {
  let callback: (() => void) | null = null
  g.window = { devicePixelRatio: ratio }
  g.ResizeObserver = class {
    constructor(cb: () => void) {
      callback = cb
    }
    observe(): void {}
  }
  const text = { style: { marginRight: '' } }
  const picture = { getBoundingClientRect: () => ({ left: textEnd() + (Number.parseFloat(text.style.marginRight) || 0) }) }
  wholeAfter(text as unknown as HTMLElement, picture as unknown as HTMLElement)
  return { text, fire: () => callback?.() }
}

describe('the pencil after the card name', () => {
  test('starts on a whole device pixel at ratio 1 and 2, and keeps no margin when it already does', () => {
    for (const [ratio, end] of [[1, 120.44], [2, 120.44], [1.5, 87.1], [1, 120]] as const) {
      const { text, fire } = setup(ratio, () => end)
      fire()
      const left = end + (Number.parseFloat(text.style.marginRight) || 0)
      expect(Math.abs(left * ratio - Math.round(left * ratio))).toBeLessThan(1e-6)
      expect(Number.parseFloat(text.style.marginRight) || 0).toBeLessThan(1 / ratio)
      fire()
      expect(Math.abs((end + (Number.parseFloat(text.style.marginRight) || 0)) * ratio - Math.round(left * ratio))).toBeLessThan(1e-6)
    }
  })

  test('is redone when the name changes', () => {
    let end = 100.3
    const { text, fire } = setup(1, () => end)
    fire()
    expect(Number.parseFloat(text.style.marginRight)).toBeCloseTo(0.7, 6)
    end = 140.75
    fire()
    expect(Number.parseFloat(text.style.marginRight)).toBeCloseTo(0.25, 6)
  })
})
