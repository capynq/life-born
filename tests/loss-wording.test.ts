import { describe, expect, test } from 'bun:test'
import { planetLossMessage, say } from '../src/ui/messages'
import { lostSlotStatus, slotStyleFor } from '../src/ui/planetStrip'
import { speedReadout } from '../src/ui/hud'

describe('planet loss wording by cause', () => {
  test('an engulfed planet is swallowed by its star', () => {
    expect(planetLossMessage('LB-1 b', 'engulfed')).toEqual(say('planetSwallowed', 'LB-1 b'))
    expect(planetLossMessage('LB-1 b', 'engulfed').text).toBe('LB-1 b is swallowed by its star')
  })

  test('a planet whose star went supernova is lost when the star explodes', () => {
    expect(planetLossMessage('LB-1 b', 'supernova').text).toBe('LB-1 b is lost when its star explodes')
  })

  test('a planet whose star fell into a black hole goes with it', () => {
    expect(planetLossMessage('LB-1 b', 'swallowed').text).toBe('LB-1 b falls into a black hole with its star')
  })

  test('any other cause, or none, reads as a plain loss', () => {
    expect(planetLossMessage('LB-1 b', 'pass').text).toBe('LB-1 b is lost')
    expect(planetLossMessage('LB-1 b', 'merger').text).toBe('LB-1 b is lost')
    expect(planetLossMessage('LB-1 b', undefined).text).toBe('LB-1 b is lost')
  })
})

describe('lost slot status by cause', () => {
  test('a planet inside a red giant cut is engulfed whatever the mask says', () => {
    expect(lostSlotStatus('engulfed', undefined, false)).toBe('engulfed')
  })

  test('a stripped planet that became a rogue reads as stripped', () => {
    expect(lostSlotStatus('stripped', 'pass', true)).toBe('stripped')
    expect(lostSlotStatus('stripped', 'supernova', true)).toBe('stripped')
  })

  test('a stripped planet with no rogue reads by the cause that took it', () => {
    expect(lostSlotStatus('stripped', 'supernova', false)).toBe('supernova')
    expect(lostSlotStatus('stripped', 'swallowed', false)).toBe('blackHole')
    expect(lostSlotStatus('stripped', 'pass', false)).toBe('lost')
    expect(lostSlotStatus('stripped', undefined, false)).toBe('lost')
  })

  test('a present planet stays present', () => {
    expect(lostSlotStatus(null, undefined, false)).toBe('present')
  })

  test('the slot notes use the same phrases as the messages', () => {
    expect(slotStyleFor('supernova').note).toBe('lost when its star explodes')
    expect(slotStyleFor('blackHole').note).toBe('falls into a black hole with its star')
    expect(slotStyleFor('lost').note).toBe('lost')
  })
})

describe('speed readout', () => {
  test('a paused sim reads PAUSED with no SPEED prefix', () => {
    expect(speedReadout(0, 0, false)).toBe('PAUSED')
  })

  test('a running sim keeps the speed line', () => {
    expect(speedReadout(1, 1, false)).toBe('1 SEC = 2.8 MYR')
  })
})
