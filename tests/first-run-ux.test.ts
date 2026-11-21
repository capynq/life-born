import { describe, expect, test } from 'bun:test'
import { BangFx, DOLLY_MS, DOLLY_ZOOM, GATHER_MS, GLOW_FRACTION, RING_STAGGER_MS, TOOLTIP_QUIET_MS, SINGULARITY_REACH_ART } from '../src/render/bangFx'
import { parseWorldParams } from '../src/ui/params'
import { Milestones, PROMPT_HOLD_MS, STAR_PROMPT_AFTER_MS, type FirstKind } from '../src/ui/milestones'
import { Onboarding, ONBOARDING_KEY, type KeyValueStorage } from '../src/ui/onboarding'
import { BIG_BANG, FIRST_CLOSEUP, FIRST_GALAXY, FIRST_STAR, FIRST_WORLD, TITLE_GAP_MS, TITLE_TOTAL_MS, TitleScheduler, titleOpacity } from '../src/ui/titleCard'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    get: (key) => data.get(key) ?? null,
    set: (key, value) => {
      data.set(key, value)
    },
  }
}

describe('bang gather and send', () => {
  test('a press sends the bang once, after 350 ms', () => {
    const fx = new BangFx(false)
    expect(fx.press(1000)).toBe(true)
    expect(fx.poll(1000 + GATHER_MS - 1)).toBe(false)
    expect(fx.poll(1000 + GATHER_MS)).toBe(true)
    expect(fx.poll(1000 + GATHER_MS + 1)).toBe(false)
  })

  test('presses while gathering or after the bang are ignored', () => {
    const fx = new BangFx(false)
    fx.press(0)
    expect(fx.press(100)).toBe(false)
    fx.poll(GATHER_MS)
    fx.bang(400)
    expect(fx.press(500)).toBe(false)
  })

  test('gather progress runs 0 to 1 over the gather window', () => {
    const fx = new BangFx(false)
    fx.press(0)
    expect(fx.gatherProgress(0)).toBe(0)
    expect(fx.gatherProgress(GATHER_MS / 2)).toBeCloseTo(0.5, 9)
    expect(fx.gatherProgress(10 * GATHER_MS)).toBe(1)
  })

  test('the singularity hover reach is set and the ring period eases between idle and hover', () => {
    expect(SINGULARITY_REACH_ART).toBe(20)
    const fx = new BangFx(false)
    for (let t = 0; t <= 5000; t += 16) {
      fx.singularity(t, true)
    }
    expect(fx.singularity(5016, true).ringPeriod).toBeCloseTo(1.5, 3)
    for (let t = 5032; t <= 10000; t += 16) {
      fx.singularity(t, false)
    }
    expect(fx.singularity(10016, false).ringPeriod).toBeCloseTo(3, 3)
  })

  test('body tooltips are quiet for 3 s after the bang', () => {
    const fx = new BangFx(false)
    expect(fx.tooltipQuiet(0)).toBe(false)
    fx.bang(1000)
    expect(fx.tooltipQuiet(1000 + TOOLTIP_QUIET_MS - 1)).toBe(true)
    expect(fx.tooltipQuiet(1000 + TOOLTIP_QUIET_MS)).toBe(false)
  })
})

describe('bang camera and glow', () => {
  test('the camera dollies from 1.6 fit to fit over 4 s, and any input cancels it', () => {
    const fx = new BangFx(false)
    fx.bang(0)
    expect(fx.zoomFor(0, 2)).toBeCloseTo(2 * DOLLY_ZOOM, 9)
    const mid = fx.zoomFor(DOLLY_MS / 2, 2) ?? Number.NaN
    expect(mid).toBeGreaterThan(2)
    expect(mid).toBeLessThan(2 * DOLLY_ZOOM)
    expect(fx.zoomFor(DOLLY_MS, 2)).toBeNull()

    fx.bang(10000)
    fx.cancelDolly()
    expect(fx.zoomFor(10100, 2)).toBeNull()
  })

  test('reduced motion has no dolly', () => {
    const fx = new BangFx(true)
    fx.bang(0)
    expect(fx.zoomFor(0, 2)).toBeNull()
  })

  test('the glow is 0.35 of the short axis and the rings stagger', () => {
    const fx = new BangFx(false)
    expect(fx.look(0, 300)).toBeNull()
    fx.bang(0)
    const first = fx.look(0, 300)
    expect(first?.glow?.radius).toBeCloseTo(0, 9)
    expect(first?.rings.length).toBe(1)
    const later = fx.look(RING_STAGGER_MS * 2 + 1, 300)
    expect(later?.rings.length).toBe(3)
    expect(fx.look(1800, 300)?.glow).toBeNull()
    expect(fx.look(1, 300)?.glow?.radius).toBeLessThanOrEqual(GLOW_FRACTION * 300)
  })

  test('reduced motion shows one ring and half-strength glow', () => {
    const fx = new BangFx(true)
    fx.bang(0)
    const look = fx.look(100, 300)
    expect(look?.rings.length).toBe(1)
    expect(look?.glow?.strength).toBeCloseTo(0.5 * (1 - 100 / 1800), 9)
  })
})

describe('title card', () => {
  test('fades in 0.4 s, holds 2.2 s, fades out 1 s', () => {
    expect(titleOpacity(200)).toBeCloseTo(0.5, 9)
    expect(titleOpacity(1000)).toBe(1)
    expect(titleOpacity(2600 + 500)).toBeCloseTo(0.5, 9)
    expect(titleOpacity(TITLE_TOTAL_MS)).toBe(0)
  })

  test('an urgent beat starts at once and a queued first starts as soon as it ends', () => {
    const scheduler = new TitleScheduler()
    scheduler.request(BIG_BANG, 0, true)
    expect(scheduler.update(0)?.beat.title).toBe('THE BIG BANG')
    scheduler.request(FIRST_STAR, 1000)
    expect(scheduler.update(TITLE_TOTAL_MS - 1)?.beat.title).toBe('THE BIG BANG')
    expect(scheduler.update(TITLE_TOTAL_MS)?.beat.title).toBe('FIRST STAR')
  })

  test('a burst of the four firsts shows all four, in order, 8 s apart', () => {
    const scheduler = new TitleScheduler()
    const firsts = [FIRST_STAR, FIRST_GALAXY, FIRST_WORLD, FIRST_CLOSEUP]
    for (const beat of firsts) {
      scheduler.request(beat, 0)
    }
    const shown: string[] = []
    for (let at = 0; at <= firsts.length * TITLE_GAP_MS; at += 100) {
      const title = scheduler.update(at)?.beat.title
      if (title !== undefined && title !== shown[shown.length - 1]) {
        shown.push(title)
      }
    }
    expect(shown).toEqual(firsts.map((beat) => beat.title))
  })

  test('the first cards queue one behind another, each starting as the last one ends', () => {
    const scheduler = new TitleScheduler()
    scheduler.request(FIRST_STAR, 0)
    expect(scheduler.update(0)?.beat.title).toBe('FIRST STAR')
    scheduler.request(FIRST_STAR, 1000)
    expect(scheduler.update(TITLE_TOTAL_MS - 1)?.beat.title).toBe('FIRST STAR')
    expect(scheduler.update(TITLE_TOTAL_MS)?.beat.title).toBe('FIRST STAR')
  })
})

describe('milestone prompts', () => {
  test('the star prompt fires once after 40 s without a star', () => {
    const milestones = new Milestones(() => {})
    milestones.notify('bang', 0)
    milestones.notify('tick', STAR_PROMPT_AFTER_MS - 1)
    expect(milestones.line).toBeNull()
    milestones.notify('tick', STAR_PROMPT_AFTER_MS)
    expect(milestones.line?.text).toBe('Stars take a while · ] speeds time up')
    expect(milestones.line?.prompt).toBe(true)
    milestones.notify('tick', STAR_PROMPT_AFTER_MS + PROMPT_HOLD_MS + 1)
    milestones.notify('tick', STAR_PROMPT_AFTER_MS + 2 * PROMPT_HOLD_MS + 2)
    expect(milestones.line).toBeNull()
  })

  test('a star stops the star prompt', () => {
    const milestones = new Milestones(() => {})
    milestones.notify('bang', 0)
    milestones.notify('star', 1000)
    milestones.notify('tick', STAR_PROMPT_AFTER_MS + 1)
    expect(milestones.line).toBeNull()
  })

  test('each first fires its title once and its prompt once', () => {
    const firsts: FirstKind[] = []
    const milestones = new Milestones((kind) => {
      firsts.push(kind)
    })
    milestones.notify('star', 0)
    milestones.notify('star', 1)
    milestones.notify('galaxy', 2)
    milestones.notify('galaxy', 3)
    milestones.notify('habitable', 4)
    milestones.notify('habitable', 5)
    expect(firsts).toEqual(['star', 'galaxy', 'habitable'])
    expect(milestones.takePulse()).toBe('nextWorld')
    expect(milestones.takePulse()).toBeNull()
  })

  test('prompts queue one at a time and the log badge prompt shows once', () => {
    const milestones = new Milestones(() => {})
    milestones.notify('galaxy', 0)
    milestones.notify('logBadge', 0)
    expect(milestones.line?.text).toBe('A galaxy has formed · press G to find it')
    milestones.notify('tick', PROMPT_HOLD_MS)
    expect(milestones.line?.text).toBe('L opens the event log')
    milestones.notify('logBadge', PROMPT_HOLD_MS + 1)
    milestones.notify('tick', 3 * PROMPT_HOLD_MS)
    expect(milestones.line).toBeNull()
  })
})

describe('onboarding hold and fallback', () => {
  test('the pan hint is held for 4 s after the bang', () => {
    const onboarding = new Onboarding(memoryStorage())
    onboarding.notify('bang', 1000)
    expect(onboarding.lineAt(2000)).toBeNull()
    expect(onboarding.lineAt(4999)).toBeNull()
    expect(onboarding.lineAt(5000)).toEqual({ text: 'Drag to pan · scroll or pinch to zoom', prompt: false })
  })

  test('the saved step key still resumes the tips', () => {
    expect(new Onboarding(memoryStorage({ [ONBOARDING_KEY]: '1' })).lineAt(0)?.text).toBe('Drag to pan · scroll or pinch to zoom')
  })
})

describe('world and void URL params', () => {
  test('defaults are the bigger void world', () => {
    expect(parseWorldParams('?seed=1')).toEqual({ scale: 1.5, voidContrast: 0.08 })
  })

  test('world=1 voids=0 is the old universe', () => {
    expect(parseWorldParams('?world=1&voids=0')).toEqual({ scale: 1, voidContrast: 0 })
  })

  test('valid values pass through', () => {
    expect(parseWorldParams('?world=1.5&voids=0.08')).toEqual({ scale: 1.5, voidContrast: 0.08 })
  })

  test('values are clamped to 1 to 2 and 0 to 0.2', () => {
    expect(parseWorldParams('?world=9&voids=1')).toEqual({ scale: 2, voidContrast: 0.2 })
    expect(parseWorldParams('?world=0.2&voids=-3')).toEqual({ scale: 1, voidContrast: 0 })
  })

  test('non-numeric values fall back to the defaults', () => {
    expect(parseWorldParams('?world=big&voids=')).toEqual({ scale: 1.5, voidContrast: 0.08 })
  })
})
