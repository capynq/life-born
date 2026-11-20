import { describe, expect, test } from 'bun:test'
import { ACTION_LABELS, actionForKey } from '../src/ui/actions'
import { CONTROLS } from '../src/ui/help'
import { lagTip, rateAtIndex, rateFraction, rateLabel, resetDisabled, rungIndex, sliderValueText } from '../src/ui/controls'
import { DEFAULT_SPEED, MAX_SPEED, MIN_SPEED, SPEED_LADDER } from '../src/speedLadder'
import { SpeedControl } from '../src/ui/speed'

describe('speed slider mapping', () => {
  test('every ladder index maps to its rung and back', () => {
    SPEED_LADDER.forEach((rate, index) => {
      expect(rateAtIndex(index)).toBe(rate)
      expect(rungIndex(rate)).toBe(index)
    })
  })

  test('the slider range covers the whole ladder', () => {
    expect(rungIndex(MIN_SPEED)).toBe(0)
    expect(rungIndex(MAX_SPEED)).toBe(SPEED_LADDER.length - 1)
    expect(rateAtIndex(-3)).toBe(MIN_SPEED)
    expect(rateAtIndex(99)).toBe(MAX_SPEED)
  })

  test('off-rung rates snap to the nearest index', () => {
    expect(rungIndex(23)).toBe(rungIndex(16))
    expect(rungIndex(0.3)).toBe(0)
  })

  test('aria-valuetext reads times', () => {
    expect(sliderValueText(8)).toBe('8 times')
    expect(sliderValueText(0.25)).toBe('0.25 times')
  })
})

describe('speed labels', () => {
  test('fractions use glyphs and whole rates stay plain', () => {
    expect(rateLabel(0.25)).toBe('¼x')
    expect(rateLabel(0.5)).toBe('½x')
    expect(rateLabel(1)).toBe('1x')
    expect(rateLabel(8)).toBe('8x')
    expect(rateLabel(64)).toBe('64x')
    expect(rateLabel(23.4)).toBe('23x')
    expect(rateLabel(1.6)).toBe('1.6x')
  })
})

describe('lag marker', () => {
  test('sits on a log2 scale matching the slider thumb travel', () => {
    expect(rateFraction(0)).toBe(0)
    expect(rateFraction(MIN_SPEED)).toBe(0)
    expect(rateFraction(MAX_SPEED)).toBe(1)
    expect(rateFraction(1)).toBeCloseTo(0.25, 10)
    expect(rateFraction(16)).toBeCloseTo(6 / 8, 10)
    expect(rateFraction(23)).toBeCloseTo((Math.log2(23) + 2) / 8, 10)
  })

  test('tooltip names the effective rate and the requested rate', () => {
    expect(lagTip(23.4, 64)).toBe("This device can't keep up with 64x, so the universe runs at 23x")
  })
})

describe('setting a rate while paused', () => {
  test('keeps the sim paused and resumes at the chosen rate', () => {
    const speed = new SpeedControl(4)
    speed.togglePause()
    speed.setRate(16)
    expect(speed.paused).toBe(true)
    expect(speed.speed).toBe(0)
    expect(speed.effective).toBe(16)
    speed.togglePause()
    expect(speed.paused).toBe(false)
    expect(speed.speed).toBe(16)
  })

  test('while running, sets the rate directly', () => {
    const speed = new SpeedControl(4)
    speed.setRate(32)
    expect(speed.speed).toBe(32)
    expect(speed.paused).toBe(false)
  })
})

describe('reset speed', () => {
  test('is disabled at 1x only', () => {
    expect(DEFAULT_SPEED).toBe(1)
    expect(resetDisabled(1)).toBe(true)
    expect(resetDisabled(2)).toBe(false)
    expect(resetDisabled(0.25)).toBe(false)
  })

  test('backslash maps to resetSpeed and is listed in help', () => {
    expect(actionForKey('\\')).toBe('resetSpeed')
    expect(ACTION_LABELS.resetSpeed).toEqual({ label: 'Reset speed', hotkey: '\\' })
    expect(CONTROLS.some((entry) => entry.keys === '\\')).toBe(true)
  })
})
