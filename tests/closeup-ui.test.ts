import { describe, expect, test } from 'bun:test'
import { actionForKey, ACTION_LABELS, closeButtonFor } from '../src/ui/actions'
import { breadcrumbParts, crumbAction } from '../src/ui/breadcrumb'
import { CLOSE_HINT_PREFIX, CloseHints } from '../src/ui/closeHints'
import { CONTROLS } from '../src/ui/help'
import { Milestones } from '../src/ui/milestones'
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, parseSettings, saveSettings, updateSettings } from '../src/ui/settings'
import type { KeyValueStorage } from '../src/ui/onboarding'
import { CLOSE_TURN_STEP_RAD, CloseGlide, cardCloseStep, hidesFocusTip, keyTurn, settledTurn, turnedViewLon, type CloseBody, type TipBody } from '../src/render/closeup'
import { CloseRigs, buildCloseScene } from '../src/render/closeScene'
import { generateSystem, starSystemSeed } from '../src/systems'

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    get: (key) => data.get(key) ?? null,
    set: (key, value) => {
      data.set(key, value)
    },
  }
}

describe('close-up card button', () => {
  test('reads Close-up with an Enter chip before the close-up and Back to system with Esc inside it', () => {
    expect(closeButtonFor('system')).toEqual({ label: 'Close-up', chip: 'Enter' })
    expect(closeButtonFor('family')).toEqual({ label: 'Close-up', chip: 'Enter' })
    expect(closeButtonFor('close')).toEqual({ label: 'Back to system', chip: 'Esc' })
  })
})

describe('card close-up button glides all the way', () => {
  test('from the system or the family stop it glides straight to the close-up when a body is picked', () => {
    expect(cardCloseStep('system', true)).toBe('glide')
    expect(cardCloseStep('family', true)).toBe('glide')
  })

  test('inside the close-up it leaves to the system', () => {
    expect(cardCloseStep('close', true)).toBe('leave')
    expect(cardCloseStep('close', false)).toBe('leave')
  })

  test('with no body picked it keeps the step-by-step dive', () => {
    expect(cardCloseStep('system', false)).toBe('step')
    expect(cardCloseStep('family', false)).toBe('step')
  })
})

describe('close-up hints', () => {
  test('each hint fires once and only when its trigger calls it', () => {
    const shown: string[] = []
    const store = memoryStorage()
    const hints = new CloseHints(store, (text) => {
      shown.push(text)
    })
    expect(shown).toEqual([])
    expect(hints.fire('wheelBlocked')).toBe(true)
    expect(hints.fire('wheelBlocked')).toBe(false)
    expect(shown).toEqual(['Select a planet, then keep zooming to see its surface'])
    expect(hints.fire('firstClose')).toBe(true)
    expect(hints.fire('firstClose')).toBe(false)
    expect(shown[1]).toBe('Drag to turn · Backspace steps out · Esc back to the system')
  })

  test('a hint seen in an earlier session stays quiet, and the seen flag is stored', () => {
    const store = memoryStorage()
    const first = new CloseHints(store, () => {})
    first.fire('firstClose')
    expect(store.data.get(`${CLOSE_HINT_PREFIX}firstClose`)).toBe('shown')
    const shown: string[] = []
    const later = new CloseHints(store, (text) => {
      shown.push(text)
    })
    expect(later.fire('firstClose')).toBe(false)
    expect(shown).toEqual([])
  })
})

describe('drag and key turn', () => {
  test('dragging right adds the arc in radians over the focus radius', () => {
    expect(turnedViewLon(0, 150, 200)).toBeCloseTo(0.75, 12)
    expect(turnedViewLon(0.3, -50, 100)).toBeCloseTo(0.3 - 0.5, 12)
  })

  test('a zero radius leaves the turn alone', () => {
    expect(turnedViewLon(0.4, 80, 0)).toBe(0.4)
  })

  test('arrow keys step by one small turn in either direction', () => {
    expect(keyTurn(0, 1)).toBeCloseTo(CLOSE_TURN_STEP_RAD, 12)
    expect(keyTurn(0, -1)).toBeCloseTo(-CLOSE_TURN_STEP_RAD, 12)
  })

  test('the turn resets to zero once the close-up is left, and holds while locked or gliding', () => {
    expect(settledTurn(1.2, true, false)).toBe(1.2)
    expect(settledTurn(1.2, false, true)).toBe(1.2)
    expect(settledTurn(1.2, false, false)).toBe(0)
  })
})

describe('focus tooltip', () => {
  const focus: CloseBody = { starId: 7, planetIndex: 2, moonIndex: null }

  test('hides the focus body tip while closing or in close-up', () => {
    expect(hidesFocusTip(focus, { starId: 7, planetIndex: 2, moonIndex: null }, true)).toBe(true)
  })

  test('keeps the tip for the focus body outside the close-up and for other bodies', () => {
    expect(hidesFocusTip(focus, { starId: 7, planetIndex: 2, moonIndex: null }, false)).toBe(false)
    expect(hidesFocusTip(focus, { starId: 7, planetIndex: 3, moonIndex: null }, true)).toBe(false)
    expect(hidesFocusTip(focus, { starId: 7, planetIndex: 2, moonIndex: 0 }, true)).toBe(false)
    expect(hidesFocusTip(null, { starId: 7, planetIndex: 2, moonIndex: null }, true)).toBe(false)
  })

  test('hides a focused star tip during a star glide and keeps other star and planet tips', () => {
    const star: TipBody = { starId: 7, planetIndex: null, moonIndex: null }
    expect(hidesFocusTip(star, { starId: 7, planetIndex: null, moonIndex: null }, true)).toBe(true)
    expect(hidesFocusTip(star, { starId: 7, planetIndex: null, moonIndex: null }, false)).toBe(false)
    expect(hidesFocusTip(star, { starId: 8, planetIndex: null, moonIndex: null }, true)).toBe(false)
    expect(hidesFocusTip(star, { starId: 7, planetIndex: 2, moonIndex: null }, true)).toBe(false)
    expect(hidesFocusTip(focus, { starId: 7, planetIndex: null, moonIndex: null }, true)).toBe(false)
  })
})

describe('breadcrumb from a close-up', () => {
  test('the star crumb returns to the system stop only inside a close-up', () => {
    expect(crumbAction('star', { inClose: true, fromMoon: false })).toBe('toSystem')
    expect(crumbAction('star', { inClose: false, fromMoon: false })).toBe('star')
  })

  test('the planet crumb from a moon close-up glides to the planet close-up', () => {
    expect(crumbAction('planet', { inClose: true, fromMoon: true })).toBe('toPlanetClose')
    expect(crumbAction('planet', { inClose: true, fromMoon: false })).toBe('planet')
  })

  test('the crumb trail itself is unchanged', () => {
    expect(breadcrumbParts({ galaxy: 'G', star: 'S', planet: 'P', moon: 'M' }).map((part) => part.level)).toEqual(['universe', 'galaxy', 'star', 'planet', 'moon'])
  })
})

describe('clouds setting', () => {
  test('clouds default to on and survive a save and load', () => {
    const store = memoryStorage()
    expect(loadSettings(store).clouds).toBe(true)
    updateSettings(store, { clouds: false })
    expect(loadSettings(store).clouds).toBe(false)
    expect(store.data.has(SETTINGS_KEY)).toBe(true)
  })

  test('a partial update keeps the other settings', () => {
    const store = memoryStorage()
    saveSettings(store, { uiScale: 1.25, motion: 'off', clouds: true })
    updateSettings(store, { clouds: false })
    expect(loadSettings(store)).toEqual({ uiScale: 1.25, motion: 'off', clouds: false, quiet: false })
  })

  test('a non-boolean clouds value falls back to on', () => {
    expect(parseSettings(JSON.stringify({ clouds: 'no' })).clouds).toBe(true)
    expect(DEFAULT_SETTINGS.clouds).toBe(true)
  })

  test('the c key toggles clouds and the label shows it', () => {
    expect(actionForKey('c')).toBe('clouds')
    expect(actionForKey('C')).toBe('clouds')
    expect(ACTION_LABELS.clouds).toEqual({ label: 'Clouds', hotkey: 'C' })
  })
})

describe('close-up scene passes the focus draw options', () => {
  const SYS = 21
  const build = (viewLon: number, clouds: boolean | undefined) =>
    buildCloseScene(new CloseRigs(), {
      starId: 1,
      spec: generateSystem(SYS),
      starSeed: starSystemSeed(SYS, 1),
      planetIndex: 4,
      moonIndex: -1,
      mass: 12,
      zoom: 1600,
      time: 0,
      viewW: 427,
      viewH: 240,
      viewLon,
      clouds,
    })

  test('the focus actor carries the turn and clouds flag, and no other actor does', () => {
    const scene = build(0.4, false)
    expect(scene).not.toBeNull()
    const focus = scene!.actors.filter((a) => a.draw !== undefined)
    expect(focus.length).toBe(1)
    expect(focus[0].draw).toEqual({ viewLon: 0.4, clouds: false })
  })

  test('clouds default to on for the focus actor', () => {
    const scene = build(0, undefined)
    expect(scene!.actors.find((a) => a.draw !== undefined)!.draw).toEqual({ viewLon: 0, clouds: true })
  })
})

describe('close glide under reduced motion', () => {
  test('an instant glide lands on the target on the first step', () => {
    const glide = new CloseGlide()
    glide.setInstant(true)
    glide.start({ x: 0, y: 0, zoom: 1 }, 10, 20, 500, 0, 1000)
    const pose = glide.step(1, 10, 20)
    expect(pose).toEqual({ x: 10, y: 20, zoom: 500 })
    expect(glide.active).toBe(false)
  })
})

describe('first close-up milestone', () => {
  test('the closeup first fires its title once', () => {
    const kinds: string[] = []
    const milestones = new Milestones((kind) => {
      kinds.push(kind)
    })
    milestones.notify('closeup', 1)
    milestones.notify('closeup', 2)
    expect(kinds).toEqual(['closeup'])
  })
})

describe('help and keys legend', () => {
  test('the Enter row reads Dive in and a close-up row lists the close-up keys', () => {
    const enter = CONTROLS.find((entry) => entry.keys === 'Enter')
    expect(enter?.text.startsWith('Dive in')).toBe(true)
    const closeRow = CONTROLS.find((entry) => entry.keys === 'In a close-up')
    expect(closeRow).toBeDefined()
    for (const part of ['Enter dives in', 'Backspace steps out', 'drag or ← → turns the planet or star', 'C toggles the clouds']) {
      expect(closeRow!.text).toContain(part)
    }
  })
})
