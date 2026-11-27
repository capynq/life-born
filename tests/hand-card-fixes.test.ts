import { describe, expect, test } from 'bun:test'
import type { HandKey } from '../src/app/handControl'
import { barViewOf, chipsOf, previewOf, type HandStateView, type HandWorldFacts } from '../src/app/handView'
import type { HandPreview } from '../src/features/hand/preview'
import { TRAIT_SLOTS } from '../src/systems/bombardment'
import { MORPH_STEPS, settledLatch, shownTempOf, type LookLatch } from '../src/surface/morph'

/* The hand's card defects (LB-127, LB-8): while a power is on its way every button waits and says why, Cancel is offered only while nothing has left the page, the temperature moves with the picture's steps, and a comet's water or air is told once while the change note tells of the impact. */

function verdict(refusal: number, cost = 2): HandPreview {
  return { seq: 1, power: 'comet', refusal, key: [], cost, before: { cls: 'desert', mode: 0 }, after: { cls: 'ocean', mode: 1 }, comet: { kind: 'water', fallFrom: 0, fallTo: 0 }, shield: null, forecast: [0, 0], civ: null, waits: -1 }
}

const facts: HandWorldFacts = {
  planet: { index: 1, composition: 'rocky' } as HandWorldFacts['planet'],
  traits: 0,
  climate: 0,
  light: { luminosity: 1, massSolar: 1 } as unknown as HandWorldFacts['light'],
  life: undefined,
  hand: undefined,
  time: 100,
}
const names = { civTitle: (): string => 'The Kelani', civEmblem: (): string => '', seatName: (): string => 'Kel b' }
const all = { comet: verdict(0), shield: verdict(0, 1), warmer: verdict(0, 1), cooler: verdict(0, 1) } satisfies Record<HandKey, HandPreview>

function state(stage: HandStateView['stage'], paused = false): HandStateView {
  return { budget: 9, stage, open: stage === 'closed' ? null : { key: 'comet', preview: verdict(0), missed: 0 }, paused, verdictOf: (key) => all[key] } as HandStateView
}

describe('a power on its way', () => {
  test('every button waits and says why, paused or not', () => {
    for (const paused of [true, false]) {
      const view = barViewOf(state('sending', paused), facts, names)
      expect(view?.buttons.every((b) => b.waiting)).toBe(true)
      expect(view?.buttons[0].tip).toContain(paused ? 'when time runs' : 'waits for the last power')
    }
    expect(barViewOf(state('open'), facts, names)?.buttons.some((b) => b.waiting)).toBe(false)
  })

  test('Cancel is offered before the command leaves the page, never after', () => {
    expect(previewOf(state('open'), facts, names)?.cancel).toBe(true)
    expect(previewOf(state('confirming'), facts, names)?.cancel).toBe(true)
    expect(previewOf(state('sending', true), facts, names)?.cancel).toBe(false)
    expect(previewOf(state('landed'), facts, names)?.cancel).toBe(false)
  })

  test('the landed box keeps what it showed, so the card does not shrink as the power lands', () => {
    expect(previewOf(state('landed'), facts, names)?.keep).toBe(true)
    expect(previewOf(state('open'), facts, names)?.keep).toBeUndefined()
  })
})

describe('the change on the card', () => {
  test('the temperature moves with the picture from the old look to now', () => {
    const latch: LookLatch = { ...settledLatch({ cls: 'temperate', wet: true, bare: false, tempK: 280 }, 0), aim: 1 }
    latch.p = 0
    expect(shownTempOf(latch, true, 320)).toBe(280)
    latch.p = 0.5
    expect(shownTempOf(latch, true, 320)).toBe(280 + (40 * Math.round(0.5 * MORPH_STEPS)) / MORPH_STEPS)
    latch.p = 1
    expect(shownTempOf(latch, true, 320)).toBe(320)
    expect(shownTempOf(latch, false, 320)).toBe(320)
  })

  test("a comet's air is told once: the chip waits while the change note tells of the impact", () => {
    const w = { ...facts, hand: { comet: 1 << (2 * TRAIT_SLOTS + 1), shields: [], struck: -1 } as unknown as HandWorldFacts['hand'] }
    expect(chipsOf(w).map((c) => c.icon)).toEqual(['air'])
    expect(chipsOf(w, true)).toEqual([])
  })
})
