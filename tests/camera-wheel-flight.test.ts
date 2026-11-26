import { describe, expect, test } from 'bun:test'
import { wheelIntoFlight, type FlightWheelPorts } from '../src/app/flightWheel'
import type { FlightJob } from '../src/app/focus'
import { CloseGlide, Z0, type CloseBody } from '../src/render/closeup'
import { ViewGlide } from '../src/render/flight'

const ENV = { period: 1e6, viewMin: 266, minZoom: 0.01 }
const GOAL = { x: 3, y: -2, zoom: 400 }

/* The target's place on screen, in px from the view centre. */
const screenOf = (pose: { x: number; y: number; zoom: number }, t: { x: number; y: number }): { x: number; y: number } => ({ x: (t.x - pose.x) * pose.zoom, y: (t.y - pose.y) * pose.zoom })

describe('a wheel during a flight scales it about the target (LB-126)', () => {
  test('the target keeps the screen path of the flight, the zoom around it grows at once, and the arrival is the goal at the scaled zoom', () => {
    const plain = new ViewGlide()
    const wheeled = new ViewGlide()
    for (const g of [plain, wheeled]) {
      g.start({ x: 0, y: 0, zoom: 5 }, 0, null)
    }
    let t = 0
    let ticked = false
    for (;;) {
      t += 1000 / 60
      const a = plain.step(t, GOAL, ENV)
      if (!ticked && t > 600) {
        wheeled.scaleBy(1.25, 0.001, 1000)
        wheeled.scaleBy(1.25, 0.001, 1000)
        ticked = true
      }
      const b = wheeled.step(t, GOAL, ENV)
      if (a === null || b === null) {
        break
      }
      const sa = screenOf(a, GOAL)
      const sb = screenOf(b, GOAL)
      expect(Math.abs(sb.x - sa.x)).toBeLessThan(1e-6)
      expect(Math.abs(sb.y - sa.y)).toBeLessThan(1e-6)
      expect(b.zoom / a.zoom).toBeCloseTo(ticked ? 1.5625 : 1, 9)
      if (!wheeled.active) {
        expect(b.x).toBeCloseTo(GOAL.x, 9)
        expect(b.zoom).toBeCloseTo(GOAL.zoom * 1.5625, 6)
        break
      }
    }
    expect(ticked).toBe(true)
  })

  test('a new flight starts unscaled, and the scale is held inside its bounds', () => {
    const g = new ViewGlide()
    g.start({ x: 0, y: 0, zoom: 5 }, 0, null)
    g.scaleBy(10, 0.5, 2)
    expect(g.wheelScale).toBe(2)
    g.scaleBy(0.01, 0.5, 2)
    expect(g.wheelScale).toBe(0.5)
    g.start({ x: 0, y: 0, zoom: 5 }, 0, null)
    expect(g.wheelScale).toBe(1)
  })

  test('the close glide keeps its target on its path the same way', () => {
    const plain = new CloseGlide()
    const wheeled = new CloseGlide()
    for (const g of [plain, wheeled]) {
      g.start({ x: 0, y: 0, zoom: 300 }, 0.2, 0.1, 9000, 0, 1200, true)
    }
    const target = { x: 0.2, y: 0.1 }
    for (let t = 0; t <= 1300; t += 1000 / 60) {
      if (Math.abs(t - 400) < 9) {
        wheeled.scaleBy(0.8, 0.01, 100)
      }
      const a = plain.step(t, target.x, target.y)
      const b = wheeled.step(t, target.x, target.y)
      if (a === null || b === null) {
        break
      }
      const sa = screenOf(a, target)
      const sb = screenOf(b, target)
      expect(Math.abs(sb.x - sa.x)).toBeLessThan(1e-6)
      expect(Math.abs(sb.y - sa.y)).toBeLessThan(1e-6)
    }
    expect(wheeled.baseZoom).toBe(9000)
  })
})

function ports(job: FlightJob | null, flying: boolean, closeGliding: boolean): { p: FlightWheelPorts; calls: string[] } {
  const calls: string[] = []
  const p: FlightWheelPorts = {
    camera: { minZoom: 0.5 },
    cam: { job, glide: { active: flying, scaleBy: (f, lo, hi) => calls.push(`view ${f} ${lo} ${hi}`) } },
    closeUp: {
      glide: { active: closeGliding, baseZoom: 9000, scaleBy: (f, lo, hi) => calls.push(`close ${f} ${lo} ${hi}`) },
      subject: () => ({ starId: 1, planetIndex: 0, moonIndex: null }),
      targets: { maxOf: (b: CloseBody) => (b.planetIndex === null ? 18000 : 27000) },
    },
  }
  return { p, calls }
}

describe('which wheel goes into a motion (LB-126)', () => {
  const toStar: FlightJob = { from: null, to: { kind: 'star', id: 1 }, zoom: 200, arrive: 'follow', swap: null }
  const toGalaxy: FlightJob = { from: null, to: { kind: 'galaxy', uid: 3 }, zoom: 2, arrive: 'follow', swap: null }

  test('a running flight takes the wheel, bounded by the target close-up cap; a galaxy flight by Z0', () => {
    const star = ports(toStar, true, false)
    expect(wheelIntoFlight(star.p, 1.25)).toBe(true)
    expect(star.calls).toEqual([`view 1.25 ${0.5 / 200} ${18000 / 200}`])
    const galaxy = ports(toGalaxy, true, false)
    expect(wheelIntoFlight(galaxy.p, 0.8)).toBe(true)
    expect(galaxy.calls).toEqual([`view 0.8 ${0.5 / 2} ${Z0 / 2}`])
  })

  test('a close glide takes it when no flight runs, bounded by the subject cap', () => {
    const close = ports(null, false, true)
    expect(wheelIntoFlight(close.p, 1.25)).toBe(true)
    expect(close.calls).toEqual([`close 1.25 ${0.5 / 9000} ${27000 / 9000}`])
  })

  test('with no motion, or a job whose glide is done, the wheel is left to the close-up wheel', () => {
    expect(wheelIntoFlight(ports(null, false, false).p, 1.25)).toBe(false)
    expect(wheelIntoFlight(ports(toStar, false, false).p, 1.25)).toBe(false)
  })
})

describe('a toast does not take the wheel from the view (LB-126)', () => {
  test('the wheel is passed to what lies under the toast, and the toast keeps its own pointer style', async () => {
    const { passWheel } = await import('../src/ui/toasts')
    const g = globalThis as unknown as Record<string, unknown>
    const saved = { document: g.document, WheelEvent: g.WheelEvent, HTMLElement: g.HTMLElement }
    class FakeElement {
      readonly style = { pointerEvents: '' }
      readonly got: unknown[] = []
      dispatchEvent(e: unknown): boolean {
        this.got.push(e)
        return true
      }
    }
    const toast = new FakeElement()
    toast.style.pointerEvents = 'auto'
    const canvas = new FakeElement()
    const root = Object.assign(new FakeElement(), { contains: (n: unknown) => n === toast || n === root })
    g.HTMLElement = FakeElement
    g.WheelEvent = class {
      constructor(
        readonly type: string,
        readonly init: { deltaY: number },
      ) {}
    }
    g.document = { elementFromPoint: () => (toast.style.pointerEvents === 'none' ? canvas : toast) }
    let prevented = false
    try {
      passWheel(root as unknown as HTMLElement, { clientX: 10, clientY: 10, deltaY: -100, preventDefault: () => (prevented = true) } as unknown as WheelEvent)
    } finally {
      Object.assign(g, saved)
    }
    expect(canvas.got.length).toBe(1)
    expect((canvas.got[0] as { init: { deltaY: number } }).init.deltaY).toBe(-100)
    expect(prevented).toBe(true)
    expect(toast.style.pointerEvents).toBe('auto')
  })
})
