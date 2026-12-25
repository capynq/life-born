import { describe, expect, test } from 'bun:test'
import { OPEN_MODES } from '../src/app/menu/modes.constants'
import type { KeptState } from '../src/save/boot'
import type { GameMode, SaveIndexEntry, SaveRecord } from '../src/save/format'
import { MenuDesk } from '../src/ui/menu/menuDesk'

const KEEP = 3
const record = (key: string, mode: GameMode = 'explore'): SaveRecord => ({ key, mode }) as unknown as SaveRecord
const ready = (key: string, mode?: GameMode): KeptState => ({ kind: 'ready', record: record(key, mode) })

/* A desk over saves made at these times, all read unless `read` is false. */
function deskOf(savedAt: readonly number[], { read = true, modes = OPEN_MODES, mode = 'explore' as GameMode } = {}): MenuDesk {
  const desk = new MenuDesk(savedAt.map((at) => ({ entry: { key: `u${at}`, mode, savedAt: at } as SaveIndexEntry })), KEEP, modes)
  if (read) {
    savedAt.forEach((_, place) => desk.learn(place, 'ready'))
  }
  return desk
}

describe('where the menu begins', () => {
  test('without a save it stands on Explore, with one on the universe left last', () => {
    expect(deskOf([]).spot).toBe('explore')
    expect(deskOf([9]).spot).toBe(0)
  })

  test('a save that cannot be read leaves Explore as the way on, unless the player has moved', () => {
    const desk = deskOf([9], { read: false })
    desk.learn(0, 'otherVersion')
    expect(desk.spot).toBe('explore')
    const moved = deskOf([9, 8], { read: false })
    moved.point(1)
    moved.learn(1, 'unreadable')
    expect(moved.spot).toBe(1)
  })
})

describe('choosing', () => {
  test('Explore begins a new universe, a kept card goes on with its own', () => {
    const desk = deskOf([9])
    desk.press('explore')
    expect(desk.choice).toEqual({ kind: 'new', mode: 'explore' })
  })

  test('a pressed kept card opens with what is read of it then, in its own mode', () => {
    const kept = deskOf([9, 5])
    kept.press(1)
    expect([kept.choice, kept.wanted]).toEqual([null, 1])
    kept.opened(1, ready('later', 'story'))
    expect(kept.choice).toEqual({ kind: 'continue', mode: 'story', record: record('later', 'story') })
    expect(kept.chosenAt).toBe(1)
  })

  test('a kept card that turns out to be gone stays shut, and one no longer wanted does not open', () => {
    const desk = deskOf([9, 5])
    desk.press(1)
    desk.opened(1, { kind: 'gone' })
    expect([desk.choice, desk.states[1]]).toEqual([null, 'gone'])
    desk.press(0)
    desk.press('story')
    desk.opened(0, ready('u9'))
    expect(desk.choice).toEqual({ kind: 'new', mode: 'story' })
  })

  test('Story can be pointed at and does nothing until it is one of the open modes', () => {
    const desk = new MenuDesk([], KEEP, ['explore'])
    desk.point('story')
    desk.press('story')
    expect([desk.spot, desk.choice, desk.question]).toEqual(['story', null, null])
    const later = new MenuDesk([], KEEP, ['explore', 'story'])
    later.press('story')
    expect(later.choice).toEqual({ kind: 'new', mode: 'story' })
  })

  test('a kept card pressed before it is read opens as soon as it has been', () => {
    const desk = deskOf([9], { read: false })
    desk.press(0)
    expect(desk.choice).toBeNull()
    desk.learn(0, 'ready')
    desk.opened(0, ready('u9'))
    expect(desk.choice?.kind).toBe('continue')
  })

  test('a save of another version or an unreadable one never opens', () => {
    for (const kind of ['otherVersion', 'unreadable', 'gone'] as const) {
      const desk = deskOf([9], { read: false })
      desk.press(0)
      desk.opened(0, { kind })
      desk.press(0)
      expect([desk.choice, desk.wanted]).toEqual([null, null])
    }
  })

  test('the first choice stands', () => {
    const desk = deskOf([9])
    desk.press('explore')
    desk.press(0)
    desk.point(0)
    desk.step('ArrowLeft')
    expect([desk.choice?.kind, desk.spot]).toEqual(['new', 0])
  })
})

describe('no save is lost by one press', () => {
  test('with room for one more, Explore asks nothing', () => {
    expect(deskOf([9, 8]).oldest).toBe(-1)
  })

  test('with three kept, Explore asks first, and pressing on the same key twice goes back', () => {
    const desk = deskOf([9, 2, 7])
    desk.press('explore')
    expect([desk.choice, desk.question, desk.spot]).toEqual([null, { kind: 'room', mode: 'explore', place: 1 }, 'back'])
    desk.press(desk.spot)
    expect([desk.choice, desk.question, desk.spot]).toEqual([null, null, 'explore'])
  })

  test('only Begin goes on, and gives up the save it named, by its key; Esc takes the question back', () => {
    const desk = deskOf([9, 2, 7])
    desk.press('explore')
    desk.escape()
    expect([desk.choice, desk.question]).toEqual([null, null])
    desk.press('explore')
    desk.step('ArrowRight')
    expect(desk.spot).toBe('begin')
    desk.press('begin')
    expect(desk.choice).toEqual({ kind: 'new', mode: 'explore', replaces: 'u2' })
  })

  test('while it asks, nothing behind the question is heard', () => {
    const desk = deskOf([9, 2, 7])
    desk.press('explore')
    for (const spot of ['story', 'explore', 'file', 0, 'again:0', 'out:2'] as const) {
      desk.point(spot)
      desk.press(spot)
      expect([desk.spot, desk.question?.place, desk.wanted, desk.choice]).toEqual(['back', 1, null, null])
    }
  })

  test('Story asks for itself, and Begin begins a Story', () => {
    const desk = deskOf([9, 2, 7], { modes: ['story', 'explore'] })
    desk.press('story')
    expect(desk.question?.mode).toBe('story')
    desk.press('begin')
    expect([desk.choice, desk.chosenAt]).toEqual([{ kind: 'new', mode: 'story', replaces: 'u2' }, 'story'])
  })

  test('once more from its beginning asks too, takes only its own place and keeps its mode', () => {
    const desk = deskOf([9, 5], { modes: ['story', 'explore'], mode: 'story' })
    desk.press('again:1')
    expect([desk.question, desk.choice]).toEqual([{ kind: 'again', mode: 'story', place: 1 }, null])
    desk.escape()
    expect(desk.spot).toBe('again:1')
    desk.press('again:1')
    desk.press('begin')
    expect(desk.choice).toEqual({ kind: 'new', mode: 'story', replaces: 'u5', again: { key: 'u5', mode: 'story', savedAt: 5 } as SaveIndexEntry })
  })
})

describe('the arrow keys', () => {
  test('go between the two modes, down to the kept ones and up to the file key, and stop at the edges', () => {
    const desk = deskOf([9, 8, 7])
    const walk = (...keys: ('Left' | 'Right' | 'Up' | 'Down')[]): unknown => {
      keys.forEach((key) => desk.step(`Arrow${key}`))
      return desk.spot
    }
    expect(walk('Left')).toBe(0)
    expect(walk('Up')).toBe('story')
    expect(walk('Right', 'Right')).toBe('explore')
    expect(walk('Down')).toBe(2)
    expect(walk('Left')).toBe(1)
    expect(walk('Up', 'Up')).toBe('file')
    expect(walk('Down')).toBe('explore')
  })
  test('go down from a kept card to its small keys and back up, but not from one that cannot be read', () => {
    const desk = deskOf([9, 8])
    const spots = (['Down', 'Right', 'Right', 'Up'] as const).map((key) => {
      desk.step(`Arrow${key}`)
      return desk.spot
    })
    expect(spots).toEqual(['out:0', 'again:0', 'again:0', 0])
    desk.learn(0, 'unreadable')
    desk.step('ArrowDown')
    expect(desk.spot).toBe(0)
  })
})
