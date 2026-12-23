import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { ACTION_LABELS, actionForKey } from '../src/ui/actions'
import { attachInput, type InputHandlers } from '../src/ui/input'
import {
  Camera,
  GLIDE_MS,
  MAX_PX_PER_WORLD_CSS,
  SYSTEM_WORLD_SPAN,
  ViewGlide,
  ZOOM_STEP,
  easeInOut,
  systemViewAlpha,
  worldFitZoom,
} from '../src/render/camera'
import { giantSizeAt, starSizeAt } from '../src/render/starSize'
import { GIANT_CORE_CAP_PX, STAR_CORE_CAP_PX, starCorePx } from '../src/render/stars'
import { BLACK_HOLE_CAP_PX, blackHoleRadiusPx } from '../src/render/scene'
import { DISC_SPAN, holeRimCapPx } from '../src/render/holeSize'

describe('zoom range', () => {
  test('max zoom is 1200 css px per world unit at the 3x art scale (300 before the 0.25 draw scale), min fits the whole world', () => {
    const cam = new Camera()
    expect(MAX_PX_PER_WORLD_CSS).toBe(1200)
    expect(cam.maxZoom * ART_SCALE).toBe(MAX_PX_PER_WORLD_CSS)
    expect(cam.minZoom).toBe(worldFitZoom(Math.ceil(800 / ART_SCALE)))
  })

  test('zoomAt clamps at the max and min', () => {
    const cam = new Camera()
    cam.setView(427, 240)
    for (let i = 0; i < 200; i++) {
      cam.zoomAt(213, 120, ZOOM_STEP)
    }
    expect(cam.zoom).toBe(cam.maxZoom)
    for (let i = 0; i < 200; i++) {
      cam.zoomAt(213, 120, 1 / ZOOM_STEP)
    }
    expect(cam.zoom).toBe(cam.minZoom)
  })

  test('a 2-unit radius fills about half the screen height at max zoom on a 1280x720 css screen', () => {
    const cam = new Camera()
    const artH = 720 / ART_SCALE
    expect(2 * cam.maxZoom).toBeGreaterThanOrEqual(artH / 2)
  })

  test('zoomAt keeps the pointer anchor at max zoom', () => {
    const cam = new Camera()
    cam.setView(427, 240)
    cam.x = 1500.25
    cam.y = -3.5
    cam.zoom = 20
    const wx = cam.screenToWorldX(100)
    const wy = cam.screenToWorldY(60)
    cam.zoomAt(100, 60, 100)
    expect(cam.zoom).toBe(cam.maxZoom)
    expect(Math.abs(cam.screenToWorldX(100) - wx)).toBeLessThan(1e-9)
    expect(Math.abs(cam.screenToWorldY(60) - wy)).toBeLessThan(1e-9)
  })

  test('one wheel notch equals one +/- key step', () => {
    const cam = new Camera()
    cam.setView(427, 240)
    const handlers = recordingHandlers()
    const canvas = fakeCanvas()
    attachWindowStub(() => {
      attachInput(canvas as unknown as HTMLCanvasElement, handlers.handlers)
      canvas.fire('wheel', { clientX: 0, clientY: 0, deltaY: -100, preventDefault: () => {} })
    })
    expect(handlers.zooms).toHaveLength(1)
    expect(handlers.zooms[0].factor).toBeCloseTo(ZOOM_STEP, 12)
  })
})

describe('star size clamp', () => {
  test('drawn star core never exceeds the cap at extreme zoom', () => {
    for (let zoom = 1e-3; zoom <= 1e6; zoom *= 1.7) {
      for (const radius of [0.01, 1, 5, 40]) {
        const core = starCorePx(radius * zoom)
        expect(core).toBeLessThanOrEqual(STAR_CORE_CAP_PX)
        expect(core).toBeGreaterThanOrEqual(1)
      }
    }
    expect(starCorePx(1e6)).toBe(STAR_CORE_CAP_PX)
  })

  test('star core is unchanged below the cap', () => {
    expect(starCorePx(3)).toBe(3)
    expect(starCorePx(STAR_CORE_CAP_PX)).toBe(STAR_CORE_CAP_PX)
    expect(starCorePx(0.2)).toBe(1)
  })

  test('a giant swells to its end, and a supergiant is larger still', () => {
    const at = [0.9, 0.93, 0.96, 1].map((life) => giantSizeAt(life, 12, 2))
    expect(at).toEqual([...at].sort((p, q) => p - q))
    expect(at[0]).toBe(starSizeAt(12, 2))
    expect(at[1]).toBeGreaterThan(6.5)
    expect(giantSizeAt(1, 25, 2)).toBeGreaterThan(at[3])
  })

  test('a black hole is sized by its disc: a stellar hole from a star to a giant, a central one up to twice a giant', () => {
    expect(blackHoleRadiusPx(1e4)).toBe(BLACK_HOLE_CAP_PX)
    expect(BLACK_HOLE_CAP_PX * DISC_SPAN).toBeCloseTo(2 * GIANT_CORE_CAP_PX, 9)
    expect(holeRimCapPx(7)).toBe(STAR_CORE_CAP_PX)
    expect(holeRimCapPx(60)).toBeCloseTo(GIANT_CORE_CAP_PX, 9)
    expect(holeRimCapPx(150)).toBeGreaterThan(GIANT_CORE_CAP_PX)
    expect(blackHoleRadiusPx(0.1)).toBe(1)
  })
})

describe('system view', () => {
  test('systemViewAlpha is 0 at and below 48 px per unit, 1 at and above 160 (12 and 40 before the draw scale)', () => {
    expect(systemViewAlpha(0)).toBe(0)
    expect(systemViewAlpha(48)).toBe(0)
    expect(systemViewAlpha(160)).toBe(1)
    expect(systemViewAlpha(500)).toBe(1)
  })

  test('systemViewAlpha is monotonic and bounded', () => {
    let previous = -1
    for (let p = 0; p <= 320; p += 0.25) {
      const a = systemViewAlpha(p)
      expect(a).toBeGreaterThanOrEqual(previous)
      expect(a).toBeGreaterThanOrEqual(0)
      expect(a).toBeLessThanOrEqual(1)
      previous = a
    }
    expect(systemViewAlpha(104)).toBeCloseTo(0.5, 12)
  })

  test('easeInOut runs 0 to 1 and is monotonic', () => {
    expect(easeInOut(0)).toBe(0)
    expect(easeInOut(1)).toBe(1)
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 12)
    let previous = -1
    for (let t = 0; t <= 1; t += 0.01) {
      expect(easeInOut(t)).toBeGreaterThanOrEqual(previous)
      previous = easeInOut(t)
    }
  })

  test('dive zoom makes 4 world units span half the smaller screen half-extent', () => {
    const cam = new Camera()
    cam.setView(427, 240)
    const zoom = cam.systemViewZoom()
    expect(zoom).toBe(240 / 2 / SYSTEM_WORLD_SPAN)
    expect(SYSTEM_WORLD_SPAN * zoom).toBe(120)
    expect(systemViewAlpha(zoom * ART_SCALE)).toBe(1)
  })

  test('dive zoom is clamped to the zoom range', () => {
    const cam = new Camera()
    cam.setView(0, 0)
    expect(cam.systemViewZoom()).toBe(cam.minZoom)
    cam.setView(1e6, 1e6)
    expect(cam.systemViewZoom()).toBe(cam.maxZoom)
  })
})

describe('view glide', () => {
  test('eases from the start pose to the goal in glide_ms and then goes idle', () => {
    const glide = new ViewGlide()
    glide.start({ x: 0, y: 0, zoom: 1 }, 1000)
    const goal = { x: 10, y: -4, zoom: 100 }
    const first = glide.step(1000, goal)
    expect(first).toEqual({ x: 0, y: 0, zoom: 1 })
    const mid = glide.step(1000 + GLIDE_MS / 2, goal)
    expect(mid?.x).toBeCloseTo(5, 9)
    expect(mid?.y).toBeCloseTo(-2, 9)
    expect(mid?.zoom).toBeCloseTo(10, 9)
    expect(glide.active).toBe(true)
    const last = glide.step(1000 + GLIDE_MS + 50, goal)
    expect(last).toEqual(goal)
    expect(glide.active).toBe(false)
    expect(glide.step(2000, goal)).toBeNull()
  })

  test('cancel stops the glide', () => {
    const glide = new ViewGlide()
    glide.start({ x: 0, y: 0, zoom: 1 }, 0)
    glide.cancel()
    expect(glide.step(10, { x: 1, y: 1, zoom: 2 })).toBeNull()
  })
})

describe('precision at large coordinates', () => {
  test('screen offsets between nearby world points keep their size at |x| ~ 1500 and max zoom', () => {
    const cam = new Camera()
    cam.setView(427, 240)
    cam.x = 1500.3
    cam.y = -1499.7
    cam.zoom = cam.maxZoom
    const dx = cam.worldToScreenX(1500.301) - cam.worldToScreenX(1500.3)
    const dy = cam.worldToScreenY(-1499.7) - cam.worldToScreenY(-1499.702)
    expect(Math.abs(dx - 0.001 * cam.maxZoom)).toBeLessThan(1e-9)
    expect(Math.abs(dy - 0.002 * cam.maxZoom)).toBeLessThan(1e-9)
  })
})

describe('dive actions', () => {
  test('Enter dives in and Backspace zooms back out', () => {
    expect(actionForKey('Enter')).toBe('diveIn')
    expect(actionForKey('Backspace')).toBe('diveOut')
    expect(ACTION_LABELS.diveIn.hotkey).toBe('Enter')
    expect(ACTION_LABELS.diveOut.hotkey).toBe('Backspace')
  })

  test('a double-tap within the window and radius fires one double-click', () => {
    const handlers = recordingHandlers()
    const canvas = fakeCanvas()
    attachWindowStub(() => {
      attachInput(canvas as unknown as HTMLCanvasElement, handlers.handlers)
      tap(canvas, 1, 100, 100, 1000)
      tap(canvas, 2, 103, 102, 1200)
    })
    expect(handlers.clicks).toHaveLength(2)
    expect(handlers.doubles).toEqual([{ ax: 103 / ART_SCALE, ay: 102 / ART_SCALE }])
  })

  test('taps too far apart or too slow are two single clicks', () => {
    const handlers = recordingHandlers()
    const canvas = fakeCanvas()
    attachWindowStub(() => {
      attachInput(canvas as unknown as HTMLCanvasElement, handlers.handlers)
      tap(canvas, 1, 100, 100, 1000)
      tap(canvas, 2, 160, 100, 1100)
      tap(canvas, 3, 160, 100, 2000)
    })
    expect(handlers.clicks).toHaveLength(3)
    expect(handlers.doubles).toHaveLength(0)
  })
})

interface Recorded {
  handlers: InputHandlers
  zooms: { factor: number }[]
  clicks: { ax: number; ay: number }[]
  doubles: { ax: number; ay: number }[]
}

function recordingHandlers(): Recorded {
  const zooms: { factor: number }[] = []
  const clicks: { ax: number; ay: number }[] = []
  const doubles: { ax: number; ay: number }[] = []
  const handlers: InputHandlers = {
    onPan: () => {},
    onZoom: (_ax, _ay, factor) => {
      zooms.push({ factor })
    },
    onClick: (ax, ay) => {
      clicks.push({ ax, ay })
    },
    onDoubleClick: (ax, ay) => {
      doubles.push({ ax, ay })
    },
    onHover: () => {},
    onHoverEnd: () => {},
    onKey: () => {},
  }
  return { handlers, zooms, clicks, doubles }
}

interface FakeCanvas {
  listeners: Map<string, (event: unknown) => void>
  addEventListener(type: string, listener: (event: unknown) => void): void
  removeEventListener(type: string): void
  setPointerCapture(): void
  hasPointerCapture(): boolean
  releasePointerCapture(): void
  fire(type: string, event: Record<string, unknown>): void
}

function fakeCanvas(): FakeCanvas {
  const listeners = new Map<string, (event: unknown) => void>()
  return {
    listeners,
    addEventListener(type, listener) {
      listeners.set(type, listener)
    },
    removeEventListener(type) {
      listeners.delete(type)
    },
    setPointerCapture() {},
    hasPointerCapture: () => false,
    releasePointerCapture() {},
    fire(type, event) {
      listeners.get(type)?.({ type, pointerId: 1, pointerType: 'mouse', buttons: 0, ...event })
    },
  }
}

function tap(canvas: FakeCanvas, _id: number, x: number, y: number, time: number): void {
  const at = { clientX: x, clientY: y, pointerId: 1, timeStamp: time, buttons: 1 }
  canvas.fire('pointerdown', at)
  canvas.fire('pointerup', at)
}

function attachWindowStub(run: () => void): void {
  const globalRecord = globalThis as unknown as { window?: unknown }
  const previous = globalRecord.window
  globalRecord.window = { addEventListener: () => {}, removeEventListener: () => {} }
  try {
    run()
  } finally {
    globalRecord.window = previous
  }
}
