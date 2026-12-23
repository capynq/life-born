import { describe, expect, test } from 'bun:test'
import { CardFrame } from '../src/ui/cardFrame'
import type { CivTabView } from '../src/ui/civTab'
import { HandBar, type HandBarView, type HandPreviewView } from '../src/ui/handBar'
import type { TipLayer } from '../src/ui/tooltip'
import { type StubElement, withStubDom } from './helpers/stubDom'

const tips = { owns: () => false, hide: () => {} } as unknown as TipLayer
const preview: HandPreviewView = { key: 'comet', pics: [], lines: ['It will rain'], civ: null, cost: 2, can: true, reason: '', state: '', busy: false, cancel: true } as HandPreviewView
const view: HandBarView = { budget: 9, buttons: [], chips: [], preview } as HandBarView

/* The card hides its own pictures while a preview is open, so a preview must not outlive its world. */
describe('the hand on the card', () => {
  test('a card without powers closes the open preview, and the next world starts without one', () => {
    withStubDom(() => {
      const bar = new HandBar(tips, () => {})
      const box = (bar.root as unknown as StubElement).find((node) => node.className === 'hand-preview')[0]
      bar.show(view)
      expect(box.hidden).toBe(false)
      bar.show(null)
      expect(box.hidden).toBe(true)
      bar.show({ ...view, preview: null })
      expect(box.hidden).toBe(true)
      bar.show(view)
      expect(box.hidden).toBe(false)
    })
  })

  test('turning to the people closes the preview, by their key and by a jump from the list', () => {
    withStubDom(() => {
      for (const way of ['key', 'jump'] as const) {
        const acts: unknown[] = []
        const frame = new CardFrame(tips, { pickCiv: () => {} }, () => {}, (action) => acts.push(action))
        frame.civ.show = () => {}
        const place = { key: '4:1', sys: 4, planet: 1 }
        const people = { civ: 2 } as CivTabView
        expect(frame.place(place, people)).toBe('main')
        frame.setHand(view, null)
        if (way === 'key') {
          frame.tabs.open('civ')
        } else {
          frame.tabs.requestCiv(4, 1)
        }
        expect(frame.place(place, people)).toBe('civ')
        expect(acts).toEqual(['cancel'])
        frame.setHand({ ...view, preview: null }, null)
        frame.tabs.open('main')
        frame.place(place, people)
        frame.tabs.open('civ')
        expect(acts).toEqual(['cancel'])
      }
    })
  })
})
