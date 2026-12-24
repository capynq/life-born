import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { breadcrumbParts, UNIVERSE_LABEL } from '../src/ui/breadcrumb'
import { ArrowPan, attachInput, isArrowKey, PAN_EASE_MS, PAN_VIEW_PER_SEC, startsUniverse, type InputHandlers } from '../src/ui/input'
import { Milestones, type PromptId } from '../src/ui/milestones'
import { Onboarding, ONBOARDING_KEY, type KeyValueStorage } from '../src/ui/onboarding'
import { parseParams, parseWorldParams, withSeed } from '../src/ui/params'

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>()
  return {
    get: (key) => data.get(key) ?? null,
    set: (key, value) => {
      data.set(key, value)
    },
  }
}

describe('breadcrumb parts', () => {
  test('hidden when nothing is selected', () => {
    expect(breadcrumbParts({ galaxy: null, star: null, planet: null, moon: null })).toEqual([])
  })

  test('galaxy selection shows the universe and the galaxy only', () => {
    expect(breadcrumbParts({ galaxy: 'NGC-1', star: null, planet: null, moon: null }).map((p) => p.label)).toEqual([UNIVERSE_LABEL, 'NGC-1'])
  })

  test('star inside a galaxy', () => {
    const parts = breadcrumbParts({ galaxy: 'NGC-1', star: 'Ka 12', planet: null, moon: null })
    expect(parts.map((p) => p.level)).toEqual(['universe', 'galaxy', 'star'])
    expect(parts.map((p) => p.label)).toEqual([UNIVERSE_LABEL, 'NGC-1', 'Ka 12'])
  })

  test('star outside any galaxy skips the galaxy part', () => {
    expect(breadcrumbParts({ galaxy: null, star: 'Ka 12', planet: null, moon: null }).map((p) => p.level)).toEqual(['universe', 'star'])
  })

  test('planet and moon add one level each', () => {
    const planet = breadcrumbParts({ galaxy: 'NGC-1', star: 'Ka 12', planet: 'Ka 12 b', moon: null })
    expect(planet.map((p) => p.level)).toEqual(['universe', 'galaxy', 'star', 'planet'])
    const moon = breadcrumbParts({ galaxy: 'NGC-1', star: 'Ka 12', planet: 'Ka 12 b', moon: 'Ka 12 b I' })
    expect(moon.map((p) => p.level)).toEqual(['universe', 'galaxy', 'star', 'planet', 'moon'])
    expect(moon[moon.length - 1].label).toBe('Ka 12 b I')
  })
})

describe('seed in the url', () => {
  test('withSeed writes the seed and keeps other params', () => {
    const search = withSeed('?world=1.5&voids=0.1&seed=7', 42)
    expect(search.startsWith('?')).toBe(true)
    expect(parseParams(search, () => 0).seed).toBe(42)
    expect(parseWorldParams(search)).toEqual({ scale: 1.5, voidContrast: 0.1 })
    expect(new URLSearchParams(search).getAll('seed')).toEqual(['42'])
  })

  test('a written seed round-trips through parseParams', () => {
    const search = withSeed('', 4294967295)
    expect(parseParams(search, () => 0).seed).toBe(4294967295)
  })
})

describe('Enter or Space starts the universe before the bang only', () => {
  test('before the bang, with no help open', () => {
    expect(startsUniverse(' ', true, false)).toBe(true)
    expect(startsUniverse('Enter', true, false)).toBe(true)
  })

  test('after the bang Space keeps pausing', () => {
    expect(startsUniverse(' ', false, false)).toBe(false)
    expect(startsUniverse('Enter', false, false)).toBe(false)
  })

  test('other keys and an open help dialog do not start it', () => {
    expect(startsUniverse('p', true, false)).toBe(false)
    expect(startsUniverse(' ', true, true)).toBe(false)
  })
})

describe('arrow pan', () => {
  const VIEW_W = 400
  const VIEW_H = 300
  const FRAME_MS = 16

  function run(pan: ArrowPan, ms: number): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = []
    for (let t = 0; t < ms; t += FRAME_MS) {
      out.push(pan.step(FRAME_MS, VIEW_W, VIEW_H))
    }
    return out
  }

  test('recognises the four arrow keys only', () => {
    expect(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].every(isArrowKey)).toBe(true)
    expect(isArrowKey('a')).toBe(false)
  })

  test('holding right settles at 40% of the view per second, against the drag sign', () => {
    const pan = new ArrowPan()
    pan.press('ArrowRight')
    run(pan, 1500)
    const steps = run(pan, 2000)
    const total = steps.reduce((sum, s) => sum + s.x, 0)
    const fractionPerSecond = -total / (2000 / 1000) / VIEW_W
    expect(fractionPerSecond).toBeGreaterThan(PAN_VIEW_PER_SEC * 0.97)
    expect(fractionPerSecond).toBeLessThan(PAN_VIEW_PER_SEC * 1.01)
    expect(steps.every((s) => s.y === 0)).toBe(true)
  })

  test('starts eased: the first frame moves less than a later one', () => {
    const pan = new ArrowPan()
    pan.press('ArrowLeft')
    const steps = run(pan, 600)
    expect(Math.abs(steps[0].x)).toBeLessThan(Math.abs(steps[steps.length - 1].x))
    expect(steps[steps.length - 1].x).toBeGreaterThan(0)
  })

  test('releasing eases to a stop', () => {
    const pan = new ArrowPan()
    pan.press('ArrowUp')
    run(pan, 800)
    pan.release('ArrowUp')
    expect(pan.active).toBe(true)
    run(pan, 2000)
    expect(pan.active).toBe(false)
    expect(pan.step(FRAME_MS, VIEW_W, VIEW_H)).toEqual({ x: 0, y: 0 })
  })

  test('diagonal keeps the same speed, measured in view fractions', () => {
    const fraction = (s: { x: number; y: number }): number => Math.hypot(s.x / VIEW_W, s.y / VIEW_H)
    const straight = new ArrowPan()
    straight.press('ArrowRight')
    const diagonal = new ArrowPan()
    diagonal.press('ArrowRight')
    diagonal.press('ArrowDown')
    run(straight, 1500)
    run(diagonal, 1500)
    const a = run(straight, 2000).reduce((sum, s) => sum + fraction(s), 0)
    const b = run(diagonal, 2000).reduce((sum, s) => sum + fraction(s), 0)
    expect(b / a).toBeGreaterThan(0.98)
    expect(b / a).toBeLessThan(1.02)
  })

  test('left and right together cancel out', () => {
    const pan = new ArrowPan()
    pan.press('ArrowLeft')
    pan.press('ArrowRight')
    expect(run(pan, 1000).every((s) => Math.abs(s.x) < 1e-9)).toBe(true)
  })

  test('ease constant is short enough to feel responsive', () => {
    expect(PAN_EASE_MS).toBeLessThanOrEqual(200)
  })
})

describe('attachInput arrow keys', () => {
  type Listener = (event: unknown) => void
  const windowListeners = new Map<string, Listener[]>()
  let frames: ((at: number) => void)[] = []
  const savedWindow = (globalThis as { window?: unknown }).window
  const savedRaf = (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame
  const domNames = ['HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'HTMLButtonElement'] as const
  const savedDom = domNames.map((name) => (globalThis as Record<string, unknown>)[name])

  beforeEach(() => {
    windowListeners.clear()
    frames = []
    for (const name of domNames) {
      ;(globalThis as Record<string, unknown>)[name] = class {}
    }
    ;(globalThis as { window?: unknown }).window = {
      addEventListener: (type: string, fn: Listener) => {
        windowListeners.set(type, [...(windowListeners.get(type) ?? []), fn])
      },
      removeEventListener: () => undefined,
    }
    ;(globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (cb: (at: number) => void) => {
      frames.push(cb)
      return frames.length
    }
  })

  afterEach(() => {
    ;(globalThis as { window?: unknown }).window = savedWindow
    ;(globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = savedRaf
    domNames.forEach((name, index) => {
      ;(globalThis as Record<string, unknown>)[name] = savedDom[index]
    })
  })

  function fakeCanvas(): HTMLCanvasElement {
    return {
      width: 400,
      height: 300,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      setPointerCapture: () => undefined,
      hasPointerCapture: () => false,
      releasePointerCapture: () => undefined,
    } as unknown as HTMLCanvasElement
  }

  function emit(type: string, key: string): { prevented: boolean } {
    const state = { prevented: false }
    const event = {
      key,
      target: null,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: () => {
        state.prevented = true
      },
    }
    for (const fn of windowListeners.get(type) ?? []) {
      fn(event)
    }
    return state
  }

  function pump(ms: number): void {
    let at = 0
    for (let t = 0; t < ms; t += 16) {
      at += 16
      const batch = frames
      frames = []
      for (const cb of batch) {
        cb(at)
      }
    }
  }

  function handlers(over: Partial<InputHandlers> = {}): { panned: [number, number][]; keys: string[]; handlers: InputHandlers } {
    const panned: [number, number][] = []
    const keys: string[] = []
    const base: InputHandlers = {
      onPan: (dx, dy) => {
        panned.push([dx, dy])
      },
      onZoom: () => undefined,
      onClick: () => undefined,
      onDoubleClick: () => undefined,
      onHover: () => undefined,
      onHoverEnd: () => undefined,
      onKey: (key) => {
        keys.push(key)
      },
      ...over,
    }
    return { panned, keys, handlers: base }
  }

  test('holding an arrow calls onPan, which is how a drag also cancels follow', () => {
    const h = handlers()
    attachInput(fakeCanvas(), h.handlers)
    const state = emit('keydown', 'ArrowRight')
    expect(state.prevented).toBe(true)
    pump(300)
    expect(h.panned.length).toBeGreaterThan(0)
    expect(h.panned.every(([dx]) => dx <= 0)).toBe(true)
    expect(h.keys).toEqual([])
  })

  test('arrow keys do not reach the action map', () => {
    const h = handlers()
    attachInput(fakeCanvas(), h.handlers)
    emit('keydown', 'ArrowDown')
    pump(50)
    expect(h.keys).toEqual([])
    expect(h.panned.some(([, dy]) => dy < 0)).toBe(true)
  })

  test('no pan and no preventDefault while panBlocked (help open)', () => {
    const h = handlers({ panBlocked: () => true })
    attachInput(fakeCanvas(), h.handlers)
    const state = emit('keydown', 'ArrowLeft')
    pump(300)
    expect(h.panned).toEqual([])
    expect(state.prevented).toBe(false)
  })

  test('releasing stops the pan loop', () => {
    const h = handlers()
    attachInput(fakeCanvas(), h.handlers)
    emit('keydown', 'ArrowLeft')
    pump(100)
    emit('keyup', 'ArrowLeft')
    pump(3000)
    expect(frames.length).toBe(0)
  })
})

describe('onboarding tips complete when their action already happened', () => {
  test('an action taken before the tip appears completes it', () => {
    const onboarding = new Onboarding(memoryStorage())
    onboarding.notify('firstStar', 0)
    onboarding.notify('selected', 0)
    onboarding.notify('bang', 0)
    onboarding.notify('zoomed', 1)
    expect(onboarding.hint).toBe('Space pauses · [ ] set speed')
  })

  test('a completed step is persisted past it', () => {
    const storage = memoryStorage()
    const onboarding = new Onboarding(storage)
    onboarding.notify('bang', 0)
    onboarding.notify('zoomed', 1)
    onboarding.notify('firstStar', 2)
    onboarding.notify('selected', 3)
    expect(storage.get(ONBOARDING_KEY)).toBe('2')
    expect(onboarding.hint).toBe('Space pauses · [ ] set speed')
  })

  test('show tips again starts from the first tip, also past what was already done', () => {
    const onboarding = new Onboarding(memoryStorage())
    onboarding.notify('bang', 0)
    onboarding.notify('zoomed', 1)
    onboarding.notify('speedChanged', 2)
    onboarding.notify('firstStar', 3)
    onboarding.reset()
    expect(onboarding.hint).toBe('Drag to pan · scroll to zoom')
  })

  test('show tips again after everything is done brings them all back, and each can be completed once more', () => {
    const onboarding = new Onboarding(memoryStorage())
    onboarding.notify('bang', 0)
    onboarding.notify('zoomed', 1)
    onboarding.notify('firstStar', 2)
    onboarding.notify('selected', 3)
    onboarding.notify('speedChanged', 4)
    onboarding.notify('darkMatterToggled', 5)
    onboarding.reset()
    expect(onboarding.hint).toBe('Drag to pan · scroll to zoom')
    onboarding.notify('zoomed', 6)
    expect(onboarding.hint).toBe('Click a star · ? shows all keys')
  })
})

describe('milestone prompts complete when their action already happened', () => {
  test('the log prompt does not show while the log is open', () => {
    const milestones = new Milestones(() => undefined)
    milestones.markDone('log' satisfies PromptId)
    milestones.notify('logBadge', 1)
    expect(milestones.line).toBeNull()
  })

  test('an open prompt clears when its action happens', () => {
    const milestones = new Milestones(() => undefined)
    milestones.notify('logBadge', 0)
    expect(milestones.line?.text).toBe('L opens Story')
    milestones.markDone('log')
    expect(milestones.line).toBeNull()
  })

  test('a queued prompt is skipped once satisfied', () => {
    const milestones = new Milestones(() => undefined)
    milestones.notify('galaxy', 0)
    milestones.notify('logBadge', 1)
    expect(milestones.line?.text).toBe('A galaxy formed · G finds it')
    milestones.markDone('galaxy')
    milestones.markDone('log')
    expect(milestones.line).toBeNull()
  })
})
