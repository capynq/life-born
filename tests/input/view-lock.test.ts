import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { BangStage } from '../../src/app/bangStage'
import { Input, type InputDeps } from '../../src/app/input'
import { DirectorPhase, type DirectorPhaseDeps } from '../../src/app/phases/directorPhase'
import { HudPhase, type HudPhaseDeps } from '../../src/app/phases/hudPhase'
import { TickContext } from '../../src/app/tickContext'
import { ART_SCALE } from '../../src/config'
import { Camera } from '../../src/render/camera'
import type { Action } from '../../src/ui/actions'
import { ControlBar, type ControlState } from '../../src/ui/controls'
import type { TipLayer } from '../../src/ui/tooltip'
import type { FrameData } from '../../src/worker/protocol'
import { type StubElement, withStubDom } from '../helpers/stubDom'

type Listener = (event: unknown) => void

const DOM_NAMES = ['HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'HTMLButtonElement']
const PAGE_NAMES = ['window', 'requestAnimationFrame', ...DOM_NAMES]
const globals = globalThis as unknown as Record<string, unknown>
let held: unknown[] = []
let windowListeners: Map<string, Listener>
let frames: ((at: number) => void)[] = []

beforeEach(() => {
  held = PAGE_NAMES.map((name) => globals[name])
  windowListeners = new Map()
  frames = []
  for (const name of DOM_NAMES) {
    globals[name] = class {}
  }
  globals.window = { addEventListener: (type: string, act: Listener) => windowListeners.set(type, act), removeEventListener: () => {} }
  globals.requestAnimationFrame = (act: (at: number) => void) => frames.push(act)
})

afterEach(() => {
  PAGE_NAMES.forEach((name, i) => {
    globals[name] = held[i]
  })
})

const SINGULARITY = { x: 600, y: 450 }

function page(epoch: FrameData['epoch'] | null = 'singularity') {
  const camera = new Camera()
  camera.setView(426, 266)
  const calls: string[] = []
  const canvasListeners = new Map<string, Listener>()
  const canvas = {
    width: 426,
    height: 266,
    addEventListener: (type: string, act: Listener) => canvasListeners.set(type, act),
    removeEventListener: () => {},
    setPointerCapture: () => {},
    hasPointerCapture: () => false,
    releasePointerCapture: () => {},
  }
  const stage = new BangStage(1, { effective: 1, pickCount: 0 })
  const bangFx = stage.fx
  const client = { latest: epoch === null ? null : ({ epoch } as FrameData) }
  const note = (name: string) => () => void calls.push(name)
  const actions = new Proxy({} as Record<Action, () => void>, { get: (_, name) => note(String(name)) })
  const input = new Input({
    canvas,
    camera,
    client,
    intake: { drawn: null },
    cam: { job: null, glide: { active: false }, userCancel: () => {}, cancelMotion: () => {} },
    closeUp: {
      turns: false,
      traveling: false,
      city: null,
      glide: { active: false },
      closeShown: () => false,
      zoomBy: (_x: number, _y: number, factor: number) => void calls.push(`zoom ${factor.toFixed(2)}`),
      diveIn: note('diveIn'),
      backOutStep: note('backOut'),
    },
    selector: { stopFollowing: () => {}, clear: () => {} },
    markers: { pickDrawn: () => null },
    borders: { galaxyAt: () => null },
    opening: { singularityDistance: (x: number, y: number) => Math.hypot(x - SINGULARITY.x / ART_SCALE, y - SINGULARITY.y / ART_SCALE), stage },
    bangFx,
    onboarding: { notify: (what: string) => void calls.push(what) },
    help: { isOpen: false },
    actions,
    now: () => 0,
  } as unknown as InputDeps)

  let time = 0
  const pointer = (type: string, at: { x: number; y: number }, id = 1): void => {
    canvasListeners.get(type)?.({ type, clientX: at.x, clientY: at.y, pointerId: id, pointerType: 'mouse', buttons: 1, timeStamp: time })
  }
  const tap = (at: { x: number; y: number }): void => {
    time += 100
    pointer('pointerdown', at)
    pointer('pointerup', at)
  }
  const key = (name: string, type = 'keydown'): void => {
    windowListeners.get(type)?.({ key: name, target: null, preventDefault: () => {} })
  }
  return {
    input,
    camera,
    calls,
    client,
    bangFx,
    stage,
    tap,
    key,
    wheel: (deltaY: number) => canvasListeners.get('wheel')?.({ deltaY, clientX: 30, clientY: 30, preventDefault: () => {} }),
    drag: () => {
      pointer('pointerdown', { x: 30, y: 30 })
      pointer('pointermove', { x: 90, y: 70 })
      pointer('pointerup', { x: 90, y: 70 })
    },
    pinch: () => {
      pointer('pointerdown', { x: 100, y: 100 }, 1)
      pointer('pointerdown', { x: 140, y: 100 }, 2)
      pointer('pointermove', { x: 200, y: 100 }, 2)
      pointer('pointerup', { x: 100, y: 100 }, 1)
      pointer('pointerup', { x: 200, y: 100 }, 2)
    },
    /* Runs the arrow pan's animation frames for that long. */
    run: (ms: number) => {
      const from = performance.now()
      for (let t = 16; t <= ms; t += 16) {
        const batch = frames
        frames = []
        batch.forEach((act) => act(from + t))
      }
    },
    click: () => tap(SINGULARITY),
  }
}

describe('before the click on the Singularity the view takes nothing', () => {
  test('the wheel: nothing moves, nothing is stored, and the first notch after the click is taken', () => {
    const p = page()
    p.wheel(-100)
    p.wheel(-100)
    p.wheel(100)
    expect(p.calls).toEqual([])
    p.click()
    p.run(500)
    expect(p.calls).toEqual([])
    p.wheel(-100)
    expect(p.calls).toEqual(['zoom 1.25', 'zoomed'])
  })

  test('a pinch', () => {
    const p = page()
    p.pinch()
    expect(p.calls).toEqual([])
    p.click()
    p.pinch()
    expect(p.calls.filter((c) => c.startsWith('zoom '))).toHaveLength(1)
  })

  test('a drag', () => {
    const p = page()
    const pose = p.camera.pose()
    p.drag()
    expect(p.camera.pose()).toEqual(pose)
    expect(p.calls).toEqual([])
    p.click()
    p.drag()
    expect(p.camera.pose()).not.toEqual(pose)
  })

  test('the arrow keys: a press before the click leaves no glide behind', () => {
    const p = page()
    const pose = p.camera.pose()
    p.key('ArrowRight')
    p.run(300)
    p.key('ArrowRight', 'keyup')
    p.click()
    p.run(2000)
    expect(p.camera.pose()).toEqual(pose)
    p.key('ArrowRight')
    p.run(300)
    expect(p.camera.pose()).not.toEqual(pose)
  })

  test.each([
    ['+', 'zoomIn'],
    ['=', 'zoomIn'],
    ['-', 'zoomOut'],
    ['_', 'zoomOut'],
    ['0', 'resetView'],
    ['Backspace', 'diveOut'],
    ['n', 'nextWorld'],
    ['g', 'galaxies'],
  ])('the %s key', (name, action) => {
    const p = page()
    p.key(name)
    expect(p.calls).toEqual([])
    p.click()
    p.key(name)
    expect(p.calls).toEqual([action])
  })

  test.each<Action>(['zoomIn', 'zoomOut', 'resetView', 'diveIn', 'diveOut', 'nextWorld', 'galaxies'])('%s from a button, a list or the galaxy tour', (action) => {
    const p = page()
    p.input.dispatch(action)
    expect(p.calls).toEqual([])
    p.click()
    p.input.dispatch(action)
    expect(p.calls).toEqual([action])
  })

  test('a double click on empty sky does not step out', () => {
    const p = page()
    p.tap({ x: 30, y: 30 })
    p.tap({ x: 30, y: 30 })
    expect(p.calls).toEqual([])
  })

  test('a double click on the Singularity is one click and no step out', () => {
    const p = page()
    p.click()
    p.click()
    expect(p.bangFx.pressed).toBe(true)
    expect(p.calls).toEqual([])
  })

  test('a click on a paused world opens nothing until the clock runs', () => {
    const p = page()
    const pose = p.camera.pose()
    p.stage.step(null, 0, 0)
    p.click()
    expect(p.bangFx.pressed).toBe(true)
    p.wheel(-100)
    p.drag()
    p.key('ArrowRight')
    p.run(300)
    p.key('ArrowRight', 'keyup')
    p.input.dispatch('zoomIn')
    expect(p.calls).toEqual([])
    p.stage.step(null, 1, 1)
    p.run(2000)
    expect(p.camera.pose()).toEqual(pose)
    p.wheel(-100)
    expect(p.calls).toEqual(['zoom 1.25', 'zoomed'])
  })

  test('before the first frame the view is locked too', () => {
    const p = page(null)
    p.wheel(-100)
    p.drag()
    expect(p.calls).toEqual([])
  })

  test('a universe past its bang is free from its first frame', () => {
    const p = page('cosmos')
    p.wheel(-100)
    expect(p.calls).toEqual(['zoom 1.25', 'zoomed'])
  })

  test('the click, the pause, the settings, the help and Esc work as before', () => {
    const p = page()
    p.key('?')
    p.input.dispatch('pause')
    p.input.dispatch('settings')
    p.key('Escape')
    expect(p.calls).toHaveLength(4)
    expect(p.calls.slice(1)).toEqual(['pause', 'settings', 'deselect'])
    p.click()
    expect(p.bangFx.pressed).toBe(true)
  })

  test('a guard on the gate in directorPhase, older than this lock: the idle tour stays off', () => {
    const gates: boolean[] = []
    const director = new DirectorPhase({
      tour: { tick: (t: { gate: boolean }) => void gates.push(t.gate) },
      pace: { step: () => {} },
      closeUp: { stop: () => 'system', traveling: false },
      opening: { busy: false },
      floating: { anyOpen: false },
      help: { isOpen: false },
      speed: { paused: false },
      selector: { snapshot: () => ({ following: false }) },
      civPage: { asking: false, watchActive: false },
    } as unknown as DirectorPhaseDeps)
    const c = new TickContext()
    c.frame = { epoch: 'singularity', time: 0 } as FrameData
    director.step(c)
    c.frame = { epoch: 'cosmos', time: 0 } as FrameData
    director.step(c)
    expect(gates).toEqual([true, false])
  })
})

describe('the bar shows the view buttons off until the click', () => {
  const tips = { owns: () => false, hide: () => {} } as unknown as TipLayer
  const state: ControlState = { speed: 1, effective: 1, lagging: false, paused: false, darkMatter: false, planetOverlay: false, canSlower: true, canFaster: true, canDive: false, canNext: false }

  test('zoom out, zoom in and reset view are off, and come back', () => {
    withStubDom((root) => {
      const bar = new ControlBar(root as unknown as HTMLElement, () => {}, () => {}, tips)
      const button = (action: Action): StubElement => root.find((node) => node.dataset.action === action)[0]
      const views: Action[] = ['zoomOut', 'zoomIn', 'resetView']
      bar.update({ ...state, viewLocked: true })
      for (const action of views) {
        expect(button(action).disabled).toBe(true)
      }
      bar.update({ ...state, viewLocked: false })
      for (const action of views) {
        expect(button(action).disabled).toBe(false)
      }
    })
  })

  test('the HUD tells the bar what the input says', () => {
    const told: (boolean | undefined)[] = []
    const stub = (over: object): unknown => {
      const target = (() => undefined) as unknown as Record<string | symbol, unknown>
      Object.assign(target, over)
      const any: unknown = new Proxy(target, {
        get: (t, k) => (k in over ? t[k] : k === Symbol.toPrimitive ? () => 0 : any),
        apply: () => any,
      })
      return any
    }
    const input = { viewLocked: true }
    const hud = new HudPhase(stub({
      input,
      controls: { update: (s: ControlState) => void told.push(s.viewLocked), pulseNextWorld: () => {}, setFeedBadge: () => {} },
      galaxies: { list: [] },
      feed: { unread: 0, log: { entries: [] } },
      milestones: { takePulse: () => null, notify() {} },
      lag: { update: () => ({ lagging: false }) },
      lifeWatch: { book: { tally: () => ({ worlds: 0, ice: 0, minds: 0 }) } },
    }) as HudPhaseDeps)
    const c = new TickContext()
    hud.update(c)
    input.viewLocked = false
    hud.update(c)
    expect(told).toEqual([true, false])
  })
})
