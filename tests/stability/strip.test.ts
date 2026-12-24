import { describe, expect, test } from 'bun:test'
import { ClockStrip } from '../../src/ui/clockStrip'
import { withStubDom, type StubElement } from '../helpers/stubDom'

describe('the clock strip after its canvas was lost', () => {
  test('is painted again when the browser brings the canvas back, though nothing about it changed', () => {
    withStubDom((track) => {
      const strip = new ClockStrip(track as unknown as HTMLElement, () => {})
      const canvas = strip.canvas as unknown as StubElement
      const painted = canvas.toDataURL()
      canvas.getContext().putImageData({ data: new Uint8ClampedArray(4) })
      expect(canvas.toDataURL()).not.toBe(painted)
      canvas.fire('contextrestored')
      expect(canvas.toDataURL()).toBe(painted)
    })
  })
})
