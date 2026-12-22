import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import {
  ACTION_LABELS,
  actionForKey,
  allowedWhileHelp,
  escapeStep,
  type Action,
  type EscapeState,
  type EscapeStep,
} from '../src/ui/actions'
import { attachInput, type InputHandlers } from '../src/ui/input'
import { CONTROLS, LEGEND } from '../src/ui/help'

type Listener = (event: unknown) => void

function fakeTarget(): { listeners: Map<string, Listener[]>; add(type: string, fn: Listener): void; remove(type: string, fn: Listener): void } {
  const listeners = new Map<string, Listener[]>()
  return {
    listeners,
    add(type, fn) {
      listeners.set(type, [...(listeners.get(type) ?? []), fn])
    },
    remove(type, fn) {
      listeners.set(type, (listeners.get(type) ?? []).filter((item) => item !== fn))
    },
  }
}

class FakeButton {}

describe('escapeStep', () => {
  test('layers help, log, follow, then deselect', () => {
    const cases: [EscapeState, EscapeStep][] = [
      [{ helpOpen: true, logOpen: true, following: true }, 'closeHelp'],
      [{ helpOpen: false, logOpen: true, following: true }, 'closeLog'],
      [{ helpOpen: false, logOpen: false, following: true }, 'stopFollowing'],
      [{ helpOpen: false, logOpen: false, following: false }, 'deselect'],
    ]
    for (const [state, step] of cases) {
      expect(escapeStep(state)).toBe(step)
    }
  })

  test('one Esc press closes only the top layer', () => {
    expect(escapeStep({ helpOpen: false, logOpen: true, following: true })).toBe('closeLog')
    expect(escapeStep({ helpOpen: false, logOpen: false, following: true })).toBe('stopFollowing')
  })
})

describe('keys while help is open', () => {
  test('only help and deselect pass', () => {
    const actions = Object.keys(ACTION_LABELS) as Action[]
    const allowed = actions.filter((action) => allowedWhileHelp(action))
    expect(allowed.sort()).toEqual(['deselect', 'help'])
  })
})

describe('stats action', () => {
  test('I and i dispatch stats with a label and hotkey', () => {
    expect(actionForKey('I')).toBe('stats')
    expect(actionForKey('i')).toBe('stats')
    expect(ACTION_LABELS.stats).toEqual({ label: 'Stats', hotkey: 'I' })
  })
})

describe('controls rows', () => {
  test('list stats, follow-stop and the Esc layers', () => {
    const keys = CONTROLS.map((entry) => entry.keys)
    expect(keys).toContain('I')
    expect(keys).toContain('Esc')
    const esc = CONTROLS.find((entry) => entry.keys === 'Esc')
    expect(esc?.text).toContain('stops following')
    expect(esc?.text).toContain('codex')
  })
})

describe('legend entries', () => {
  const names = LEGEND.map((entry) => entry.name)

  test('covers every drawn visual', () => {
    for (const name of [
      'Black hole',
      'Galaxy border',
      'Galaxy names',
      'Forming group',
      'Habitable world',
      'Rogue planet',
      'Moon',
      'Lost world',
      'Planetary nebula',
      'Dark matter',
      'Orbit',
      'Habitable zone',
      'Distant sky',
    ]) {
      expect(names).toContain(name)
    }
  })

  test('no entry still mentions a dotted border', () => {
    for (const entry of LEGEND) {
      expect(`${entry.note}`.includes('dotted border')).toBe(false)
    }
  })

  test('distant sky is dimmer than the rogue planet swatch', () => {
    const sky = LEGEND.find((entry) => entry.name === 'Distant sky')
    const rogue = LEGEND.find((entry) => entry.name === 'Rogue planet')
    expect(sky?.dim).toBe(true)
    expect(rogue?.dim).toBeUndefined()
    expect(rogue?.round).toBe(true)
    expect(sky?.round).toBeUndefined()
  })
})

describe('Space on a focused button', () => {
  const saved = { window: globalThis.window, HTMLButtonElement: globalThis.HTMLButtonElement }
  const windowTarget = fakeTarget()

  beforeAll(() => {
    Object.assign(globalThis, {
      window: {
        addEventListener: (type: string, fn: Listener) => {
          windowTarget.add(type, fn)
        },
        removeEventListener: (type: string, fn: Listener) => {
          windowTarget.remove(type, fn)
        },
      },
      HTMLButtonElement: FakeButton,
      HTMLInputElement: class {},
      HTMLTextAreaElement: class {},
      HTMLSelectElement: class {},
    })
  })

  afterAll(() => {
    Object.assign(globalThis, { window: saved.window, HTMLButtonElement: saved.HTMLButtonElement })
  })

  const canvas = {
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    hasPointerCapture: () => false,
    releasePointerCapture: () => undefined,
    setPointerCapture: () => undefined,
  } as unknown as HTMLCanvasElement

  const handlers = (keys: string[]): InputHandlers => ({
    onPan: () => undefined,
    onZoom: () => undefined,
    onClick: () => undefined,
    onDoubleClick: () => undefined,
    onHover: () => undefined,
    onHoverEnd: () => undefined,
    onKey: (key) => {
      keys.push(key)
    },
  })

  const fire = (type: string, event: unknown): void => {
    for (const fn of windowTarget.listeners.get(type) ?? []) {
      fn(event)
    }
  }

  test('pauses and swallows the native click', () => {
    const keys: string[] = []
    const detach = attachInput(canvas, handlers(keys))
    const button = Object.create(FakeButton.prototype) as object
    let downPrevented = false
    let upPrevented = false
    fire('keydown', {
      key: ' ',
      target: button,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: () => {
        downPrevented = true
      },
    })
    fire('keyup', {
      key: ' ',
      target: button,
      preventDefault: () => {
        upPrevented = true
      },
    })
    detach()
    expect(keys).toEqual([' '])
    expect(downPrevented).toBe(true)
    expect(upPrevented).toBe(true)
  })

  test('Enter on a focused button stays native', () => {
    const keys: string[] = []
    const detach = attachInput(canvas, handlers(keys))
    const button = Object.create(FakeButton.prototype) as object
    fire('keydown', { key: 'Enter', target: button, ctrlKey: false, metaKey: false, altKey: false, preventDefault: () => undefined })
    detach()
    expect(keys).toEqual([])
  })
})
