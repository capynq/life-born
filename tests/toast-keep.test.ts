import { describe, expect, test } from 'bun:test'
import { keptToast } from '../src/ui/toastKeep'
import { say } from '../src/ui/messages'

describe('toast keep table', () => {
  test('universe firsts and saved-star stories are kept', () => {
    expect(keptToast(say('firstNova'))).toBe(true)
    expect(keptToast(say('supernova'))).toBe(true)
    expect(keptToast(say('temperateHabitable'))).toBe(true)
    expect(keptToast(say('overlayRings'))).toBe(true)
    expect(keptToast(say('starAdopted', 'Lighthouse'))).toBe(true)
    expect(keptToast(say('yourStarSupernova', 'Lighthouse'))).toBe(true)
    expect(keptToast(say('savedWorldLeft', 'Aurelia f', 'its star brightened'))).toBe(true)
    expect(keptToast(say('savedWorldBack', 'Aurelia f'))).toBe(true)
  })

  test('routine and fate messages are not toasts', () => {
    expect(keptToast(say('typeIa'))).toBe(false)
    expect(keptToast(say('remnantCollapsed'))).toBe(false)
    expect(keptToast(say('fateSlowing'))).toBe(false)
    expect(keptToast(say('calendarGone'))).toBe(false)
  })
})
