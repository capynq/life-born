import { describe, expect, test } from 'bun:test'
import { finaleEnd } from '../src/app/finaleTiming'
import { FIRST_LIGHT_SIM_S, FirstLightSkip, SKIP_RATE, firstLightEta } from '../src/app/firstLightSkip'
import { GLOW_FLOOR, GLOW_GRAIN, glowFalloff, glowGrain } from '../src/render/bangGlow'
import { COOL_S } from '../src/render/opening'
import { FATE_CHOICES } from '../src/ui/fate'
import { FATE_HEADING, FATE_NOTE, fatePromise } from '../src/ui/fatePromise'
import { SpeedControl } from '../src/ui/speed'
import { BIG_BANG, FIRST_STAR } from '../src/ui/titleCard'

function skipWith(rate: number) {
  const sc = new SpeedControl(rate)
  const ctl = new FirstLightSkip({ speed: () => sc.speed, rate: () => sc.effective, setRate: (value) => sc.setRate(value) })
  return { sc, ctl }
}

describe('fate picker copy', () => {
  test('the heading and the irreversibility line are the brief wording', () => {
    expect(FATE_HEADING).toBe('How should it end? (optional)')
    expect(FATE_NOTE).toBe("You can't change this later.")
  })

  test('the promise is derived from the real end times, in minutes at the default clock', () => {
    expect(fatePromise('lambda')).toBe('This one never ends.')
    expect(fatePromise('crunch')).toBe(`At the default 1 sec = 2.8 Myr, this one ends in about ${Math.round((finaleEnd('crunch') ?? 0) / 60)} minutes.`)
    expect(fatePromise('freeze')).toBe(`At the default 1 sec = 2.8 Myr, this one ends in about ${Math.round((finaleEnd('freeze') ?? 0) / 60)} minutes.`)
    expect(fatePromise('rip')).toBe(`At the default 1 sec = 2.8 Myr, this one ends in about ${Math.round((finaleEnd('rip') ?? 0) / 60)} minutes.`)
    expect(fatePromise('crunch')).toBe('At the default 1 sec = 2.8 Myr, this one ends in about 60 minutes.')
    expect(fatePromise('freeze')).toBe('At the default 1 sec = 2.8 Myr, this one ends in about 65 minutes.')
    expect(fatePromise('rip')).toBe('At the default 1 sec = 2.8 Myr, this one ends in about 65 minutes.')
  })

  test('the glosses carry no hard-coded numbers, so the promise is the only place a time appears', () => {
    for (const choice of FATE_CHOICES) {
      expect(/\d/.test(choice.tip)).toBe(false)
    }
  })
})

describe('dark-ages skip', () => {
  test('is offered in the dark ages at 1x, with an estimate of the time to first light', () => {
    const { ctl } = skipWith(1)
    const view = ctl.step(true, 20)
    expect(view.visible).toBe(true)
    expect(view.skipping).toBe(false)
    expect(view.eta).toBe('First light in about a minute')
  })

  test('is hidden outside the dark ages, before the first frame, and while paused', () => {
    const { sc, ctl } = skipWith(1)
    expect(ctl.step(false, 20).visible).toBe(false)
    expect(ctl.step(true, null).visible).toBe(false)
    sc.togglePause()
    expect(ctl.step(true, 20).visible).toBe(false)
  })

  test('is hidden when the player already runs at the target rate or faster', () => {
    const { sc, ctl } = skipWith(1)
    sc.setRate(SKIP_RATE)
    expect(ctl.step(true, 20).visible).toBe(false)
    sc.setRate(32)
    expect(ctl.step(true, 20).visible).toBe(false)
  })

  test('starts at 16x, and restores the previous rung at first light', () => {
    const { sc, ctl } = skipWith(1)
    expect(ctl.begin()).toBe(true)
    expect(sc.speed).toBe(16)
    expect(ctl.step(true, 25)).toMatchObject({ visible: true, skipping: true })
    expect(ctl.step(false, 70)).toMatchObject({ visible: false, skipping: false })
    expect(sc.speed).toBe(1)
    expect(ctl.skipping).toBe(false)
  })

  test('restores the rung the player had, not the default', () => {
    const { sc, ctl } = skipWith(2)
    ctl.begin()
    ctl.step(false, 70)
    expect(sc.speed).toBe(2)
  })

  test('a second begin while skipping does nothing', () => {
    const { ctl } = skipWith(1)
    expect(ctl.begin()).toBe(true)
    expect(ctl.begin()).toBe(false)
  })

  test('a manual speed change ends the skip at once, and the choice stands', () => {
    const { sc, ctl } = skipWith(1)
    ctl.begin()
    sc.setRate(4)
    expect(ctl.step(true, 30)).toMatchObject({ skipping: false })
    expect(sc.speed).toBe(4)
    ctl.step(false, 70)
    expect(sc.speed).toBe(4)
  })

  test('pausing during the skip counts as a speed change: it ends without restoring', () => {
    const { sc, ctl } = skipWith(1)
    ctl.begin()
    sc.togglePause()
    expect(ctl.step(true, 30)).toMatchObject({ skipping: false, visible: false })
    expect(sc.speed).toBe(0)
  })

  test('does not start when paused, locked, or already at the target rate', () => {
    const paused = skipWith(1)
    paused.sc.togglePause()
    expect(paused.ctl.begin()).toBe(false)
    expect(paused.sc.speed).toBe(0)

    const locked = skipWith(1)
    locked.sc.halt()
    expect(locked.ctl.begin()).toBe(false)
    expect(locked.sc.speed).toBe(0)

    const fast = skipWith(SKIP_RATE)
    expect(fast.ctl.begin()).toBe(false)
    expect(fast.sc.speed).toBe(SKIP_RATE)
  })

  test('the estimate is coarse wording from the remaining time at the current speed', () => {
    expect(FIRST_LIGHT_SIM_S).toBe(67)
    expect(firstLightEta(0, 1)).toBe('First light in about a minute')
    expect(firstLightEta(FIRST_LIGHT_SIM_S - 46, 1)).toBe('First light in about a minute')
    expect(firstLightEta(FIRST_LIGHT_SIM_S - 45, 1)).toBe('First light in under a minute')
    expect(firstLightEta(FIRST_LIGHT_SIM_S - 15, 1)).toBe('First light in under a minute')
    expect(firstLightEta(FIRST_LIGHT_SIM_S - 14, 1)).toBe('First light any moment now')
    expect(firstLightEta(FIRST_LIGHT_SIM_S - 60, 4)).toBe('First light in under a minute')
    expect(firstLightEta(0, 16)).toBe('First light any moment now')
  })

  test('the estimate never shows zero, a negative time, or a bare number of seconds', () => {
    for (const t of [0, 30, FIRST_LIGHT_SIM_S - 1, FIRST_LIGHT_SIM_S, FIRST_LIGHT_SIM_S + 10, 500]) {
      for (const rate of [0, 0.25, 1, 16]) {
        const text = firstLightEta(t, rate)
        expect(text).not.toMatch(/\b0 s\b|-\d/)
        expect(text).not.toMatch(/\d/)
      }
    }
    expect(firstLightEta(FIRST_LIGHT_SIM_S + 10, 1)).toBe('First light any moment now')
    expect(firstLightEta(0, 0)).toBe('First light any moment now')
  })
})

describe('bang look', () => {
  test('the glow is brightest at the Singularity and floors at the far corners', () => {
    const origin = { x: 30, y: 20 }
    const centre = glowFalloff(29, 19, 60, 40, origin)
    const corner = glowFalloff(0, 0, 60, 40, origin)
    expect(centre).toBeGreaterThan(corner)
    expect(corner).toBeGreaterThanOrEqual(GLOW_FLOOR)
    expect(corner).toBeLessThan(0.7)
  })

  test('an off-screen Singularity still leaves the view lit at the floor, never black', () => {
    expect(glowFalloff(0, 0, 60, 40, { x: -900, y: -900 })).toBe(GLOW_FLOOR)
    expect(glowFalloff(59, 39, 60, 40, { x: 4000, y: 40 })).toBe(GLOW_FLOOR)
  })

  test('the grain is static per cell and stays within its band', () => {
    for (let x = 0; x < 20; x++) {
      for (let y = 0; y < 20; y++) {
        expect(glowGrain(x, y)).toBe(glowGrain(x, y))
        expect(Math.abs(glowGrain(x, y) - 1)).toBeLessThanOrEqual(GLOW_GRAIN + 1e-9)
      }
    }
  })

  test('the Big Bang beats carry the contrast flag, and no other beat does', () => {
    expect(BIG_BANG.bang).toBe(true)
    expect(FIRST_STAR.bang).toBeUndefined()
  })

  test('the glow cools faster than before (cool_s 12 to 9)', () => {
    expect(COOL_S).toBe(9)
  })
})
