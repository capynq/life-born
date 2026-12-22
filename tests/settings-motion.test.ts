import { describe, expect, test } from 'bun:test'
import { escapeStep, type EscapeState } from '../src/ui/actions'
import { reducedMotion, resolveReducedMotion, setMotionSetting, motionSetting } from '../src/ui/motion'
import { DEFAULT_SETTINGS, SETTINGS_KEY, UI_SCALES, anchorGapPx, loadSettings, parseSettings, saveSettings, selectGasOf, uiScaleLabel, uiScaleOf, updateSettings, type Settings } from '../src/ui/settings'
import type { KeyValueStorage } from '../src/ui/onboarding'
import { ViewGlide } from '../src/render/camera'
import { setTwinkleStill, twinkleAngle } from '../src/render/stars'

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

describe('select gas clouds setting', () => {
  test('is off by default and stored only when turned on', () => {
    const store = memoryStorage()
    expect(selectGasOf(loadSettings(store))).toBe(false)
    updateSettings(store, { selectGas: false })
    expect(JSON.parse(store.data.get(SETTINGS_KEY) ?? '{}')).not.toHaveProperty('selectGas')
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS)
    updateSettings(store, { selectGas: true })
    expect(selectGasOf(loadSettings(store))).toBe(true)
    updateSettings(store, { selectGas: false })
    expect(JSON.parse(store.data.get(SETTINGS_KEY) ?? '{}')).not.toHaveProperty('selectGas')
  })

  test('a stored on value is read back and a default value is dropped', () => {
    expect(selectGasOf(parseSettings(JSON.stringify({ selectGas: true })))).toBe(true)
    expect(parseSettings(JSON.stringify({ selectGas: false }))).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(JSON.stringify({ selectGas: 'yes' }))).toEqual(DEFAULT_SETTINGS)
  })
})

describe('settings persistence', () => {
  test('a saved settings object loads back unchanged', () => {
    const store = memoryStorage()
    const saved: Settings = { uiScale: 1.25, motion: 'off', clouds: false, quiet: false }
    saveSettings(store, saved)
    expect(loadSettings(store)).toEqual(saved)
    expect(store.data.has(SETTINGS_KEY)).toBe(true)
  })

  test('a missing or corrupt record falls back to the defaults', () => {
    expect(loadSettings(memoryStorage())).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('{not json')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS)
  })

  test('unknown scale or motion values are replaced by defaults', () => {
    expect(parseSettings(JSON.stringify({ uiScale: 2, motion: 'loud' }))).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(JSON.stringify({ uiScale: 1.5, motion: 'on' }))).toEqual({ uiScale: 1.5, motion: 'on', clouds: true, quiet: false })
  })
})

describe('UI scale', () => {
  test('offers 1, 1.25 and 1.5 with matching labels, defaulting to 1', () => {
    expect([...UI_SCALES]).toEqual([1, 1.25, 1.5])
    expect(uiScaleLabel(1)).toBe('1×')
    expect(uiScaleLabel(1.25)).toBe('1.25×')
    expect(uiScaleLabel(1.5)).toBe('1.5×')
    expect(DEFAULT_SETTINGS.uiScale).toBe(1)
    expect(DEFAULT_SETTINGS.motion).toBe('auto')
  })

  test('popover gap scales with the computed --ui-scale, falling back to 1', () => {
    expect(uiScaleOf(' 1.25 ')).toBe(1.25)
    expect(uiScaleOf('')).toBe(1)
    expect(uiScaleOf('abc')).toBe(1)
    expect(uiScaleOf('0')).toBe(1)
    expect(anchorGapPx(1)).toBe(8)
    expect(anchorGapPx(1.5)).toBe(12)
  })
})

describe('escapeStep layering', () => {
  const base: EscapeState = { helpOpen: false, logOpen: false, following: false }

  test('settings and hidden UI sit above help, log, follow and deselect', () => {
    const all: EscapeState = { helpOpen: true, logOpen: true, following: true, settingsOpen: true, uiHidden: true }
    expect(escapeStep(all)).toBe('closeSettings')
    expect(escapeStep({ ...all, settingsOpen: false })).toBe('showUi')
    expect(escapeStep({ ...all, settingsOpen: false, uiHidden: false })).toBe('closeHelp')
    expect(escapeStep({ ...base, logOpen: true, uiHidden: false })).toBe('closeLog')
    expect(escapeStep({ ...base, following: true })).toBe('stopFollowing')
    expect(escapeStep(base)).toBe('deselect')
  })

  test('hidden UI wins over an open help overlay', () => {
    expect(escapeStep({ ...base, helpOpen: true, uiHidden: true })).toBe('showUi')
  })
})

describe('reduced motion precedence', () => {
  test('an explicit override beats the os preference', () => {
    expect(resolveReducedMotion('on', false)).toBe(true)
    expect(resolveReducedMotion('off', true)).toBe(false)
  })

  test('auto follows the os preference', () => {
    expect(resolveReducedMotion('auto', true)).toBe(true)
    expect(resolveReducedMotion('auto', false)).toBe(false)
  })

  test('the module source applies the stored setting without a window', () => {
    setMotionSetting('off')
    expect(motionSetting()).toBe('off')
    expect(reducedMotion()).toBe(false)
    setMotionSetting('on')
    expect(reducedMotion()).toBe(true)
    setMotionSetting('auto')
    expect(reducedMotion()).toBe(false)
  })
})

describe('a change of the system reduced motion setting', () => {
  test('is heard although reducedMotion() reads the setting before the change event arrives', async () => {
    const path = '../src/ui/motion?change'
    const motion = (await import(path)) as typeof import('../src/ui/motion')
    let system = false
    const lists: { seen: boolean; hear: (() => void)[] }[] = []
    const matchMedia = (): unknown => {
      const list = {
        seen: system,
        hear: [] as (() => void)[],
        get matches(): boolean {
          this.seen = system
          return system
        },
        addEventListener(_: string, listener: () => void): void {
          this.hear.push(listener)
        },
      }
      lists.push(list)
      return list
    }
    const dispatch = (): void => {
      for (const list of lists.filter((l) => l.seen !== system)) {
        list.seen = system
        list.hear.forEach((listener) => listener())
      }
    }
    const g = globalThis as { window?: unknown }
    const held = g.window
    try {
      motion.onMotionChange(() => {})()
      g.window = { matchMedia }
      const heard: boolean[] = []
      motion.onMotionChange((reduced) => heard.push(reduced))
      system = true
      expect(motion.reducedMotion()).toBe(true)
      dispatch()
      system = false
      expect(motion.reducedMotion()).toBe(false)
      dispatch()
      expect(heard).toEqual([false, true, false])
    } finally {
      g.window = held
    }
  })
})

describe('reduced motion effects', () => {
  test('a still twinkle does not change with time', () => {
    setTwinkleStill(true)
    expect(twinkleAngle(7, 1.3)).toBe(twinkleAngle(7, 9.1))
    setTwinkleStill(false)
    expect(twinkleAngle(7, 1.3)).not.toBe(twinkleAngle(7, 9.1))
  })

  test('an instant glide jumps straight to the goal', () => {
    const glide = new ViewGlide()
    glide.setInstant(true)
    const goal = { x: 5, y: -3, zoom: 2 }
    glide.start({ x: 0, y: 0, zoom: 1 }, 0)
    expect(glide.step(10, goal)).toEqual(goal)
    expect(glide.active).toBe(false)
  })
})
