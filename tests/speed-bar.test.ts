import { describe, expect, test } from 'bun:test'
import { ACTION_LABELS, actionForKey } from '../src/ui/actions'
import { CONTROLS } from '../src/ui/help'
import { lagTip, rateAtIndex, rateFraction, rateLabel, rateShort, resetDisabled, rungIndex, sliderValueText, speedTip } from '../src/ui/controls'
import { DEFAULT_SPEED, MAX_SPEED, MIN_SPEED, SPEED_LADDER } from '../src/speedLadder'
import { SpeedControl } from '../src/ui/speed'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'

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
    expect(rungIndex(0.01)).toBe(SPEED_LADDER.indexOf(25_000 / YEARS_PER_GAME_SECOND))
  })

  test('aria-valuetext and the track tip say one second in words', () => {
    expect(sliderValueText(8)).toBe('1 sec = 22 million years, Galaxies')
    expect(sliderValueText(SPEED_LADDER[0])).toBe('1 sec = 3 months, Orbits')
    expect(speedTip(1)).toBe('1 sec = 2.8 million years · Galaxies · drag, or [ and ] to step, { and } to jump a band')
  })
})

describe('speed labels', () => {
  test('the dock says one second in short units, from the nominal years of each stop', () => {
    const nominal = ['3 mo', '6 mo', '1 yr', '2 yr', '5 yr', '10 yr', '25 yr', '50 yr', '100 yr', '250 yr', '500 yr', '1 kyr', '2.5 kyr', '5 kyr', '10 kyr', '25 kyr', '50 kyr', '100 kyr', '250 kyr', '694 kyr', '1.4 Myr', '2.8 Myr', '5.6 Myr', '11 Myr', '22 Myr', '44 Myr', '89 Myr', '180 Myr']
    expect(SPEED_LADDER.map(rateShort)).toEqual(nominal)
    expect(SPEED_LADDER.map(rateLabel)).toEqual(nominal.map((years) => `1 sec = ${years}`))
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
    expect(rateFraction(Math.sqrt(16 * 32))).toBeCloseTo((SPEED_LADDER.indexOf(16) + 0.5) / last, 10)
    expect(rateFraction(1e9)).toBe(1)
  })

  test('tooltip names what the machine holds and the rate asked for', () => {
    expect(lagTip(23.4, 64)).toBe('Your machine holds about 65 Myr a second, slower than 180 Myr')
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
