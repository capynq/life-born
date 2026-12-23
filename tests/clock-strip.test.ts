import { describe, expect, test } from 'bun:test'
import { PALETTE_RGB } from '../src/render/palette'
import { BANDS, SPEED_LADDER } from '../src/speedLadder'
import { bandSpans, columnOf, paintStrip, stripPictures, type StripLook } from '../src/ui/clockStrip'
import { PICTURE_BOTTOM, PICTURE_TOP, STOP_ROW, STRIP_H, STRIP_INK, STRIP_MIN_W, STRIP_W } from '../src/ui/clockStrip.constants'

const LAST = SPEED_LADDER.length - 1
const USUAL = SPEED_LADDER.indexOf(1)
const BASE: StripLook = { pick: USUAL, band: 3, over: -1, held: null, lag: null }

function painted(w: number, look: Partial<StripLook> = {}): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * STRIP_H * 4)
  paintStrip(w, { ...BASE, ...look }, out)
  return out
}

const rgb = (ink: number): number[] => [...PALETTE_RGB.subarray(ink * 3, ink * 3 + 3)]
const at = (art: Uint8ClampedArray, w: number, x: number, y: number): number[] => [...art.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)]

describe('the clock strip (LB-134)', () => {
  test('at full width every stop sits four art pixels from the next and in its own band', () => {
    const spans = bandSpans(STRIP_W)
    for (let stop = 0; stop <= LAST; stop++) {
      const x = columnOf(stop / LAST, STRIP_W)
      expect(x).toBe(2 + stop * 4)
      const band = BANDS.findIndex((b) => stop >= b.first && stop <= b.last)
      expect(x).toBeGreaterThanOrEqual(spans[band].from)
      expect(x).toBeLessThanOrEqual(spans[band].to)
    }
  })

  test('at every width it can have, the bands follow each other with one column of frame and each keeps a picture', () => {
    for (let w = STRIP_MIN_W; w <= STRIP_W; w++) {
      const spans = bandSpans(w)
      expect(spans[0].from).toBe(1)
      expect(spans[spans.length - 1].to).toBe(w - 2)
      spans.forEach((span, i) => {
        expect(span.to - span.from).toBeGreaterThanOrEqual(6)
        if (i > 0) {
          expect(span.from).toBe(spans[i - 1].to + 1)
        }
        const inks = new Set<number>()
        for (let y = PICTURE_TOP; y <= PICTURE_BOTTOM; y++) {
          for (let x = span.from; x < span.to; x++) {
            inks.add(stripPictures(w)[y * w + x])
          }
        }
        expect(inks.size).toBeGreaterThanOrEqual(3)
      })
    }
  })

  test('a narrower strip crops its pictures and never squeezes them', () => {
    const wide = stripPictures(STRIP_W)
    const slim = stripPictures(STRIP_MIN_W)
    const [a, b] = [bandSpans(STRIP_W), bandSpans(STRIP_MIN_W)]
    b.forEach((span, i) => {
      for (let y = PICTURE_TOP; y <= PICTURE_BOTTOM; y++) {
        for (let x = 0; x < span.to - span.from; x++) {
          expect(slim[y * STRIP_MIN_W + span.from + x]).toBe(wide[y * STRIP_W + a[i].from + x])
        }
      }
    })
  })

  test('the band the clock is in is framed and lit, the others are dimmed', () => {
    const lit = painted(STRIP_W, { band: 1 })
    const other = painted(STRIP_W, { band: 3 })
    const { from, to } = bandSpans(STRIP_W)[1]
    expect(at(lit, STRIP_W, from - 1, 5)).toEqual(rgb(STRIP_INK.current))
    expect(at(other, STRIP_W, from - 1, 5)).toEqual(rgb(STRIP_INK.frame))
    const sum = (art: Uint8ClampedArray): number => {
      let total = 0
      for (let y = PICTURE_TOP; y <= PICTURE_BOTTOM; y++) {
        for (let x = from; x < to; x++) {
          total += art[(y * STRIP_W + x) * 4]
        }
      }
      return total
    }
    expect(sum(lit)).toBeGreaterThan(sum(other) * 1.5)
    expect(sum(painted(STRIP_W, { over: 1 }))).toBeGreaterThan(sum(other))
  })

  test('the knob stands on the pick; a hold greys it and shows the held rate in gold, lag a hollow square', () => {
    const x = columnOf(USUAL / LAST, STRIP_W)
    expect(at(painted(STRIP_W), STRIP_W, x, 6)).toEqual(rgb(STRIP_INK.knob))
    expect(at(painted(STRIP_W), STRIP_W, x, STOP_ROW)).toEqual(rgb(STRIP_INK.picked))
    const held = painted(STRIP_W, { held: 8 / LAST })
    expect(at(held, STRIP_W, x, 6)).toEqual(rgb(STRIP_INK.knobHeld))
    expect(at(held, STRIP_W, 34, 6)).toEqual(rgb(STRIP_INK.held))
    const lag = painted(STRIP_W, { lag: 21 / LAST })
    expect(at(lag, STRIP_W, 84, 6)).toEqual(rgb(STRIP_INK.lag))
    expect(at(lag, STRIP_W, 86, 6)).not.toEqual(rgb(STRIP_INK.lag))
  })
})
