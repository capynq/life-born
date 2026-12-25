import { describe, expect, test } from 'bun:test'
import { causeOf, chase, isSettled, MORPH_SECONDS, MORPH_SETTLE_MS, MORPH_STEPS, settledLatch, shownLookOf, stepOf, type WorldLook } from '../src/surface/morph'
import { dotMorph, MorphBook } from '../src/render/morphBook'
import { samplePlanet } from '../src/surface'

const TEMPERATE: WorldLook = { cls: 'temperate', wet: true, bare: false }
const DESERT: WorldLook = { cls: 'desert', wet: false, bare: false }
const BARREN: WorldLook = { cls: 'barren', wet: false, bare: true }
const FRAME = 1000 / 60

function aged(look: WorldLook): ReturnType<typeof settledLatch> {
  const latch = settledLatch(look, 0)
  chase(latch, look, MORPH_SETTLE_MS + 1)
  return latch
}

describe('look latch', () => {
  test('starts settled on first sight and stays settled on the same look', () => {
    const latch = settledLatch(TEMPERATE, 0)
    expect(isSettled(latch)).toBe(true)
    chase(latch, TEMPERATE, 5000)
    expect(isSettled(latch)).toBe(true)
    expect(stepOf(latch)).toBe(MORPH_STEPS)
  })

  test('a young latch takes a new look at once', () => {
    const latch = settledLatch(TEMPERATE, 0)
    chase(latch, DESERT, MORPH_SETTLE_MS / 2)
    expect(isSettled(latch)).toBe(true)
    expect(latch.to).toEqual(DESERT)
  })

  test('an impact runs for its time, step by step, and settles on the new look', () => {
    const latch = aged(TEMPERATE)
    let now = latch.seen
    chase(latch, DESERT, now)
    expect(latch.cause).toBe('impact')
    expect(isSettled(latch)).toBe(false)
    let last = 0
    const ms = MORPH_SECONDS.impact * 1000
    for (let t = FRAME; t < ms - FRAME; t += FRAME) {
      chase(latch, DESERT, now + t)
      expect(stepOf(latch) - last).toBeLessThanOrEqual(1)
      last = stepOf(latch)
    }
    expect(isSettled(latch)).toBe(false)
    now += ms + FRAME
    chase(latch, DESERT, now)
    expect(isSettled(latch)).toBe(true)
    expect(latch.from).toEqual(DESERT)
  })

  test('the look it came from turns it round without a jump, and it settles back', () => {
    const latch = aged(TEMPERATE)
    const t0 = latch.seen
    chase(latch, DESERT, t0)
    chase(latch, DESERT, t0 + 3000)
    const mid = stepOf(latch)
    expect(mid).toBe(MORPH_STEPS / 2)
    chase(latch, TEMPERATE, t0 + 3000 + FRAME)
    expect(latch.aim).toBe(0)
    expect(Math.abs(stepOf(latch) - mid)).toBeLessThanOrEqual(1)
    chase(latch, TEMPERATE, t0 + 6100)
    expect(isSettled(latch)).toBe(true)
    expect(latch.to.cls).toBe('temperate')
  })

  test('a bit that flips every frame never flickers: the desert share moves at most one step per frame', () => {
    const latch = aged(TEMPERATE)
    const desertSteps = (): number => (isSettled(latch) ? (latch.to.cls === 'desert' ? MORPH_STEPS : 0) : latch.to.cls === 'desert' ? stepOf(latch) : MORPH_STEPS - stepOf(latch))
    let now = latch.seen
    chase(latch, DESERT, now)
    let last = desertSteps()
    for (let k = 0; k < 600; k++) {
      now += FRAME
      chase(latch, k % 3 === 0 ? TEMPERATE : DESERT, now)
      expect(Math.abs(desertSteps() - last)).toBeLessThanOrEqual(1)
      last = desertSteps()
    }
  })

  test('a third look mid-way starts from the frozen mix', () => {
    const latch = aged(TEMPERATE)
    const t0 = latch.seen
    chase(latch, DESERT, t0)
    chase(latch, DESERT, t0 + 3000)
    chase(latch, BARREN, t0 + 3000 + FRAME)
    expect(latch.base).toEqual({ from: TEMPERATE, to: DESERT, step: MORPH_STEPS / 2 })
    expect(latch.to).toEqual(BARREN)
    expect(stepOf(latch)).toBe(0)
    expect(shownLookOf(latch).cls).toBe('desert')
    chase(latch, BARREN, t0 + 3000 + FRAME + MORPH_SECONDS.impact * 1000 + FRAME)
    expect(isSettled(latch)).toBe(true)
    expect(latch.base).toBeNull()
  })

  test('the class line turns at half way', () => {
    const latch = aged(TEMPERATE)
    const t0 = latch.seen
    chase(latch, DESERT, t0)
    chase(latch, DESERT, t0 + 2500)
    expect(shownLookOf(latch).cls).toBe('temperate')
    chase(latch, DESERT, t0 + 3100)
    expect(shownLookOf(latch).cls).toBe('desert')
  })

  test('causes: impact bits, life rung, and the star by how fast its light moved', () => {
    expect(causeOf(TEMPERATE, DESERT, 1)).toBe('impact')
    expect(causeOf({ ...TEMPERATE, life: 6 }, { ...TEMPERATE, life: 0 }, 1)).toBe('life')
    expect(causeOf(TEMPERATE, { ...TEMPERATE, cls: 'greenhouse' }, 1.01)).toBe('star')
    expect(causeOf(TEMPERATE, { ...TEMPERATE, cls: 'frozen' }, 0.01)).toBe('death')
    expect(causeOf({ cls: 'desert', wet: false, bare: false }, { cls: 'lava', wet: false, bare: false }, 3)).toBe('giant')
  })
})

describe('the cause is the light that holds now', () => {
  const GREENHOUSE: WorldLook = { ...TEMPERATE, cls: 'greenhouse' }
  const LAVA: WorldLook = { ...TEMPERATE, cls: 'lava' }
  const FROZEN: WorldLook = { ...TEMPERATE, cls: 'frozen' }
  const lit = (look: WorldLook, lum: number, ms = 5000): ReturnType<typeof settledLatch> => {
    const latch = settledLatch(look, 0, lum)
    for (let t = FRAME; t <= ms; t += FRAME) {
      chase(latch, look, t, lum)
    }
    return latch
  }

  test('a star that dies in one tick names its death, whenever in the sampled second it falls', () => {
    for (let k = 0; k < 70; k++) {
      const latch = lit(TEMPERATE, 1, 4000 + k * FRAME)
      chase(latch, FROZEN, latch.seen + FRAME, 0.01)
      expect(latch.cause).toBe('death')
      chase(latch, FROZEN, latch.seen + 2000, 0.01)
      expect(latch.cause).toBe('death')
      expect(isSettled(latch)).toBe(false)
    }
  })

  test('a giant that lights up in one tick is a giant, and a creep is the star', () => {
    const giant = lit(TEMPERATE, 1)
    chase(giant, GREENHOUSE, giant.seen + FRAME, 5)
    expect(giant.cause).toBe('giant')
    const creep = lit(TEMPERATE, 1)
    chase(creep, GREENHOUSE, creep.seen + FRAME, 1.001)
    expect(creep.cause).toBe('star')
  })

  test('a death that cuts into a running change takes it over, on to the same look or back to the old one', () => {
    const on = lit(TEMPERATE, 1)
    chase(on, FROZEN, on.seen + FRAME, 0.99)
    expect(on.cause).toBe('star')
    chase(on, FROZEN, on.seen + 2000, 0.01)
    expect(on.cause).toBe('death')
    const back = lit(FROZEN, 1)
    chase(back, TEMPERATE, back.seen + FRAME, 5)
    expect(back.cause).toBe('giant')
    chase(back, TEMPERATE, back.seen + 1000, 6)
    const was = stepOf(back)
    chase(back, FROZEN, back.seen + FRAME, 0.01)
    expect([back.cause, back.aim]).toEqual(['death', 0])
    expect(Math.abs(stepOf(back) - was)).toBeLessThanOrEqual(1)
  })

  test('an impact and a life change keep their own cause when the star dies', () => {
    const hit = lit(TEMPERATE, 1)
    chase(hit, DESERT, hit.seen + FRAME, 1)
    chase(hit, DESERT, hit.seen + FRAME, 0.01)
    expect(hit.cause).toBe('impact')
    const grown: WorldLook = { ...TEMPERATE, life: 2 }
    const living = lit(grown, 1)
    chase(living, { ...grown, life: 3 }, living.seen + FRAME, 0.01)
    expect(living.cause).toBe('life')
  })

  test('no line calls a cooling world a brightening star', async () => {
    const { morphLine } = await import('../src/ui/morphNote')
    const BARE_ROCK: WorldLook = { ...TEMPERATE, cls: 'barren' }
    expect(morphLine('death', LAVA, FROZEN)).toBe('The star has died: the world is freezing')
    expect(morphLine('death', LAVA, BARE_ROCK)).toBe('The star has died: the rock is cooling')
    expect(morphLine('death', TEMPERATE, { ...TEMPERATE, cls: 'desert' })).toBe('The star has died: the world is changing')
    expect(morphLine('star', LAVA, BARE_ROCK)).toBe('The star is dimming: the rock is cooling')
    expect(morphLine('star', BARE_ROCK, LAVA)).toBe('The star is brightening: the rock is melting')
  })
})

describe('morph book', () => {
  test('without a clock every look is settled at once', () => {
    const book = new MorphBook()
    book.track('g:1', TEMPERATE)
    const view = book.track('g:1', DESERT)
    expect(view.running).toBe(false)
    expect(view.latch.to).toEqual(DESERT)
  })

  test('runs on wall time, freezes while paused, and forgets a world left unseen', () => {
    const book = new MorphBook()
    book.tick(0, false)
    book.track('g:1', TEMPERATE)
    for (let t = FRAME; t <= 1200; t += FRAME) {
      book.tick(t, false)
      book.track('g:1', TEMPERATE)
    }
    book.track('g:1', DESERT)
    book.tick(1200 + 1500, false)
    const moving = book.track('g:1', DESERT).latch.p
    book.tick(1200 + 1500 + 200, true)
    book.tick(1200 + 1500 + 400, true)
    expect(book.track('g:1', DESERT).latch.p).toBe(moving)
    for (let t = 3000; t < 6000; t += 200) {
      book.tick(t, false)
    }
    expect(book.peek('g:1')).toBeUndefined()
  })

  test('a map dot dithers from the old class to the new by the step', () => {
    const book = new MorphBook()
    const p = samplePlanet('temperate', 7)
    book.tick(0, false)
    for (let t = 0; t <= 1200; t += FRAME) {
      book.tick(t, false)
      expect(dotMorph(p, 'temperate', 1, book)).toBeNull()
    }
    book.tick(1300, false)
    dotMorph(p, 'greenhouse', 1, book)
    let mid = dotMorph(p, 'greenhouse', 1, book)
    for (let t = 1400; t <= 1300 + 3000; t += 100) {
      book.tick(t, false)
      mid = dotMorph(p, 'greenhouse', 1, book)
    }
    expect(mid?.from).toBe('temperate')
    expect(mid?.to).toBe('greenhouse')
    expect(mid?.share).toBeGreaterThan(0.2)
    expect(mid?.share).toBeLessThan(0.3)
  })
})

describe('the change line', () => {
  test('names the cause in a short mixed-case line', async () => {
    const { morphLine } = await import('../src/ui/morphNote')
    expect(morphLine('impact', TEMPERATE, DESERT)).toBe('Oceans boiling away after an impact')
    expect(morphLine('impact', TEMPERATE, { ...TEMPERATE, cls: 'barren', bare: true })).toBe('Air torn away by an impact')
    expect(morphLine('star', TEMPERATE, { ...TEMPERATE, cls: 'desert' })).toBe('The star is brightening: seas are drying')
    expect(morphLine('star', TEMPERATE, { ...TEMPERATE, cls: 'greenhouse' })).toBe('The star is brightening: clouds are closing in')
    expect(morphLine('death', TEMPERATE, { ...TEMPERATE, cls: 'frozen' })).toBe('The star has died: the world is freezing')
    expect(morphLine('life', { ...TEMPERATE, life: 6 }, { ...TEMPERATE, life: 0 })).toBe('Life is dying back')
  })
})
