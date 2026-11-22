import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { actionForKey, ACTION_LABELS } from '../src/ui/actions'
import { CONTROLS, LEGEND } from '../src/ui/help'
import { hoverTextOf } from '../src/ui/tooltip'
import { DEFAULT_SETTINGS, parseSettings } from '../src/ui/settings'
import { observedToasts, type ToastDisplay } from '../src/ui/toastPolicy'
import { HabitableHold } from '../src/render/planetOverlay'
import type { Message } from '../src/ui/messages'
import { isCentralHoleState } from '../src/galaxies/haloRows'
import { HOLE_STATE } from '../src/features/smbh'

describe('N button hold', () => {
  test('a habitable count that flickers 21 to 0 to 21 inside 3 s keeps N enabled', () => {
    const hold = new HabitableHold(3000)
    expect(hold.update(21, 0)).toBe(true)
    expect(hold.update(0, 1000)).toBe(true)
    expect(hold.update(0, 2500)).toBe(true)
    expect(hold.update(21, 2600)).toBe(true)
    expect(hold.update(0, 4000)).toBe(true)
  })

  test('N disables once the count has stayed at zero for the whole hold', () => {
    const hold = new HabitableHold(3000)
    hold.update(3, 0)
    expect(hold.update(0, 2999)).toBe(true)
    expect(hold.update(0, 3000)).toBe(false)
  })

  test('N is off before any habitable world has been seen', () => {
    const hold = new HabitableHold(3000)
    expect(hold.update(0, 0)).toBe(false)
    expect(hold.update(0, 10_000)).toBe(false)
  })
})

describe('Quiet mode', () => {
  test('defaults to off and survives a save and load round trip', () => {
    expect(DEFAULT_SETTINGS.quiet).toBe(false)
    expect(parseSettings(null).quiet).toBe(false)
    expect(parseSettings(JSON.stringify({ quiet: true })).quiet).toBe(true)
    expect(parseSettings(JSON.stringify({ quiet: 'yes' })).quiet).toBe(false)
  })

  test('Q and q dispatch the quiet action, labelled with its hotkey', () => {
    expect(actionForKey('q')).toBe('quiet')
    expect(actionForKey('Q')).toBe('quiet')
    expect(ACTION_LABELS.quiet.hotkey).toBe('Q')
  })

  test('the help overlay lists Q and the settings switch', () => {
    const q = CONTROLS.find((entry) => entry.keys === 'Q')
    expect(q?.text).toContain('quiet')
    expect(q?.text).toContain('Story keeps recording')
    expect(CONTROLS.some((entry) => entry.keys === 'Settings' && entry.text.includes('Quiet'))).toBe(true)
  })

  test('messages are observed and logged, never pushed to the toast display, while quiet', () => {
    const shown: string[] = []
    const seen: string[] = []
    const display: ToastDisplay = {
      push(messages) {
        shown.push(...messages)
      },
    }
    let quiet = true
    const sink = observedToasts(
      display,
      (message) => {
        seen.push(message.key)
      },
      () => quiet,
      () => 1,
    )
    const message: Message = { key: 'starCollision', text: 'Two stars collide' }
    sink.push([message])
    expect(seen).toEqual(['starCollision'])
    expect(shown).toEqual([])
    quiet = false
    sink.push([message])
    expect(shown).toEqual(['Two stars collide'])
  })
})

describe('hover text', () => {
  test('a star shows its mass in suns, the same unit as its card', () => {
    const text = hoverTextOf(Kind.Star, GAME_MASS_PER_SUN / 2)
    expect(text).toBe('STAR · 0.50 SUN')
  })

  test('a gas cloud shows no number', () => {
    expect(hoverTextOf(Kind.Dust, 3.7)).toBe('GAS CLOUD')
    expect(/\d/.test(hoverTextOf(Kind.Dust, 3.7))).toBe(false)
  })

  test('dark matter and haloes show no raw game-mass number', () => {
    expect(/\d/.test(hoverTextOf(Kind.DarkMatter, 40))).toBe(false)
    expect(/\d/.test(hoverTextOf(Kind.Halo, 40))).toBe(false)
  })
})

describe('legend truth', () => {
  test('gas swatch is the real indigo-to-white ramp, dark matter is plum to orchid', () => {
    const gas = LEGEND.find((entry) => entry.name === 'Gas cloud')
    const dark = LEGEND.find((entry) => entry.name === 'Dark matter')
    expect(gas?.swatch.startsWith('linear-gradient')).toBe(true)
    expect(gas?.note).toContain('indigo to white')
    expect(dark?.swatch.startsWith('linear-gradient')).toBe(true)
    expect(dark?.note).toContain('plum to orchid')
  })
})

describe('central hole state', () => {
  test('belowTarget and atCap mark a galaxy heart, none and nonCentral do not', () => {
    expect(isCentralHoleState(HOLE_STATE.none)).toBe(false)
    expect(isCentralHoleState(HOLE_STATE.belowTarget)).toBe(true)
    expect(isCentralHoleState(HOLE_STATE.atCap)).toBe(true)
    expect(isCentralHoleState(HOLE_STATE.nonCentral)).toBe(false)
    expect(isCentralHoleState(undefined)).toBe(false)
  })
})
