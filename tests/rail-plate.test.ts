import { describe, expect, test } from 'bun:test'
import { aimsAtPlate, placePlate } from '../src/ui/railPlace'
import { rowsThatFit } from '../src/ui/railRoom'
import { savedNote, savedShort } from '../src/ui/settingsText'

/* LB-135: the plate beside a row of the rail, and the short words of the autosave's state. */

const VIEW = { width: 1440, height: 900 }
const row = (top: number) => ({ left: 18, top, right: 130, bottom: top + 40 })
const ask = (top: number, blocks: { left: number; top: number; right: number; bottom: number }[] = []) => ({ row: row(top), left: 138, width: 320, height: 44, view: VIEW, floor: 60, gap: 6, blocks })

describe('where the plate stands', () => {
  test('beside its row, centred on it', () => {
    expect(placePlate(ask(200))).toEqual({ left: 138, top: 198 })
  })

  test('above the low card, not over it, and above two windows in a stack', () => {
    const card = { left: 302, top: 664, right: 1138, bottom: 828 }
    expect(placePlate(ask(700, [card])).top).toBe(664 - 6 - 44)
    const ask2 = { left: 400, top: 580, right: 1000, bottom: 650 }
    expect(placePlate(ask(700, [card, ask2])).top).toBe(580 - 6 - 44)
  })

  test('on the screen whole, and never above the floor', () => {
    expect(placePlate(ask(880)).top).toBe(900 - 44 - 6)
    expect(placePlate(ask(10)).top).toBe(60)
    expect(placePlate({ ...ask(200), width: 1400 }).left).toBe(1440 - 1400 - 6)
  })

  test('a pointer on its way to the plate keeps it; one that moves down the list does not', () => {
    const plate = { left: 138, top: 198, right: 458, bottom: 242 }
    expect(aimsAtPlate({ x: 60, y: 260 }, { x: 80, y: 252 }, plate)).toBe(true)
    expect(aimsAtPlate({ x: 60, y: 250 }, { x: 62, y: 290 }, plate)).toBe(false)
    expect(aimsAtPlate({ x: 70, y: 380 }, { x: 90, y: 370 }, plate)).toBe(true)
    expect(aimsAtPlate({ x: 80, y: 220 }, { x: 60, y: 220 }, plate)).toBe(false)
  })
})

describe('the autosave beside its switch', () => {
  test('says how long ago, and leaves on and off to the switch', () => {
    expect(savedShort('on · saved 6 s ago')).toBe('6 s ago')
    expect(savedShort('on · saved 240 s ago')).toBe('4 min ago')
    expect(savedShort('on · not saved yet')).toBe('not yet')
    expect(savedShort('off')).toBe('')
  })

  test('a browser that cannot save says so in the line below', () => {
    expect(savedNote('unavailable in this browser')).toBe('Saving is unavailable in this browser')
    expect(savedNote('off')).toBe('')
  })
})

describe('the room for the list', () => {
  test('counts whole rows and forgives half a pixel of rounding', () => {
    expect(rowsThatFit(62, 62)).toBe(1)
    expect(rowsThatFit(123, 62)).toBe(1)
    expect(rowsThatFit(123.6, 62)).toBe(2)
    expect(rowsThatFit(-10, 62)).toBeLessThan(1)
  })
})
