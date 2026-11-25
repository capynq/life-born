import { describe, expect, test } from 'bun:test'
import { ACTION_LABELS, actionForKey } from '../src/ui/actions'
import { CONTROLS } from '../src/ui/help'
import { lagTip, rateAtIndex, rateFraction, rateLabel, rateShort, resetDisabled, rungIndex, sliderValueText, speedTip } from '../src/ui/controls'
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
    expect(rungIndex(0.3)).toBe(rungIndex(0.25))
    expect(rungIndex(0.01)).toBe(4)
  })

  test('aria-valuetext and the track tip say one second in words', () => {
    expect(sliderValueText(8)).toBe('1 SEC = 22 MILLION YEARS')
    expect(sliderValueText(SPEED_LADDER[0])).toBe('1 SEC = 1 YEAR')
    expect(speedTip(1)).toBe('1 SEC = 2.8 MILLION YEARS · drag, or [ and ] to step')
  })
})

describe('speed labels', () => {
  test('the dock says one second in short units, from the nominal years of each stop', () => {
    const nominal = ['1 YR', '10 YR', '100 YR', '1 KYR', '10 KYR', '100 KYR', '694 KYR', '1.4 MYR', '2.8 MYR', '5.6 MYR', '11 MYR', '22 MYR', '44 MYR', '89 MYR', '180 MYR']
    expect(SPEED_LADDER.map(rateShort)).toEqual(nominal)
    expect(SPEED_LADDER.map(rateLabel)).toEqual(nominal.map((years) => `1 SEC = ${years}`))
  })
})

describe('lag marker', () => {
  test('sits on the slider thumb travel: stops are evenly spaced and a rate between two is placed between them', () => {
    const last = SPEED_LADDER.length - 1
    expect(rateFraction(0)).toBe(0)
    expect(rateFraction(MIN_SPEED)).toBe(0)
    expect(rateFraction(MAX_SPEED)).toBe(1)
    SPEED_LADDER.forEach((rate, index) => {
      expect(rateFraction(rate)).toBeCloseTo(index / last, 10)
    })
    expect(rateFraction(Math.sqrt(16 * 32))).toBeCloseTo(12.5 / last, 10)
    expect(rateFraction(1e9)).toBe(1)
  })

  test('tooltip names the effective rate and the requested rate', () => {
    expect(lagTip(23.4, 64)).toBe("This device can't keep up with 180 MYR a second, so the universe runs at 65 MYR a second")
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
    expect(resetDisabled(SPEED_LADDER[0])).toBe(false)
  })

  test('backslash maps to resetSpeed and is listed in help', () => {
    expect(actionForKey('\\')).toBe('resetSpeed')
    expect(ACTION_LABELS.resetSpeed).toEqual({ label: 'Reset speed', hotkey: '\\' })
    expect(CONTROLS.some((entry) => entry.keys === '\\')).toBe(true)
  })
})
