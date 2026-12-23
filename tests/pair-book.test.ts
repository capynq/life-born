import { describe, expect, test } from 'bun:test'
import { PAIR_REACH_MOST } from '../src/app/pairBook.constants'
import { PairBook, type OwnView } from '../src/app/pairBook'
import type { SimEvent } from '../src/engine/events'
import { Camera } from '../src/render/camera'
import { placePair } from '../src/render/pairNow'
import { pickBody, type PickView } from '../src/render/pick'
import { Kind } from '../src/sim/bodies'
import { pairOf, regimeOf, type Regime } from '../src/systems/binary'
import { drawnOrbitRadius } from '../src/systems/drawn'
import { pairDisplayOf } from '../src/systems/pairDisplay'
import { drawnShapeOf, farthestOf } from '../src/systems/pairOrbit'

const SEED = 3
const [W, H] = [400, 260]
const WALL = 1 / 60
const SEPS: Record<Regime, number> = { close: 0.08, mid: 6, wide: 120 }

function idOf(regime: Regime): number {
  for (let id = 10; ; id++) {
    if (regimeOf(SEED, id) === regime) {
      return id
    }
  }
}

interface Host {
  id: number
  sep: number
  x?: number
  stage?: number
}

function viewOf(hosts: readonly Host[]): OwnView {
  return {
    count: hosts.length,
    kind: Uint8Array.from(hosts, () => Kind.Star),
    x: Float64Array.from(hosts, (h) => h.x ?? 0),
    y: Float64Array.from(hosts, () => 0),
    radius: Float64Array.from(hosts, () => 0.5),
    mass: Float64Array.from(hosts, () => 20),
    id: Int32Array.from(hosts, (h) => h.id),
    flags: new Uint8Array(hosts.length),
    age: Float64Array.from(hosts, () => 100),
    life: Float64Array.from(hosts, () => 0.3),
    pairStage: Uint8Array.from(hosts, (h) => h.stage ?? 1),
    pairMassA: Float64Array.from(hosts, () => 14),
    pairMassB: Float64Array.from(hosts, () => 6),
    pairSep: Float64Array.from(hosts, (h) => h.sep),
  }
}

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(W, H)
  camera.place(0, 0, zoom)
  return camera
}

const tickAt = (t: number, chosen = -1) => ({ seed: SEED, t, wall: WALL, still: false, chosen })

describe('the book of pairs', () => {
  test('a view holds a mid or wide pair at A and a close one at its common centre', () => {
    for (const regime of ['close', 'mid', 'wide'] as const) {
      const id = idOf(regime)
      const book = new PairBook()
      const view = viewOf([{ id, sep: SEPS[regime] }])
      book.step(view, cameraAt(60), tickAt(5))
      const now = book.of(id)
      expect(view.pairs?.of(id)).toBe(now)
      const at = now?.places
      expect([view.x[0], view.y[0]]).toEqual(regime === 'close' ? [0, 0] : [at?.ax ?? NaN, at?.ay ?? NaN])
      /* The common centre stays the sim's body: mA a + mB b = 0. */
      expect(14 * (at?.ax ?? 1) + 6 * (at?.bx ?? 1)).toBeCloseTo(0, 9)
      expect(14 * (at?.ay ?? 1) + 6 * (at?.by ?? 1)).toBeCloseTo(0, 9)
    }
  })

  test('from afar a pair is on its body, and it does not step on the way in, but for a pixel as B parts from A', () => {
    const id = idOf('mid')
    let last = 0
    for (let zoom = 1; zoom < 40; zoom *= 1.002) {
      const view = viewOf([{ id, sep: SEPS.mid }])
      new PairBook().step(view, cameraAt(zoom), tickAt(5))
      const off = Math.hypot(view.x[0], view.y[0]) * zoom
      if (zoom < 2) {
        expect(off).toBe(0)
      }
      expect(Math.abs(off - last)).toBeLessThan(1.5)
      last = off
    }
    expect(last).toBeGreaterThan(5)
  })

  test('a pair out of view is left out, the chosen one is not', () => {
    const [near, far] = [idOf('mid'), idOf('wide')]
    const book = new PairBook()
    const hosts = [{ id: near, sep: SEPS.mid }, { id: far, sep: SEPS.wide, x: 500 }]
    book.step(viewOf(hosts), cameraAt(60), tickAt(1))
    expect(book.of(far)).toBeUndefined()
    book.step(viewOf(hosts), cameraAt(60), tickAt(2, far))
    expect(book.of(far)).toBeDefined()
    book.step(viewOf([]), cameraAt(60), tickAt(3))
    expect(book.of(near)).toBeUndefined()
  })

  test('no pair is drawn out of the reach it is looked for in', () => {
    for (let id = 1; id < 6000; id++) {
      const born = pairOf(SEED, id, 500)
      if (!born.binary) {
        continue
      }
      for (const wider of [0.2, 1, 3]) {
        const pair = pairDisplayOf(SEED, id, 1, 14, 6, born.a0 * wider)
        expect(pair).not.toBeNull()
        if (pair !== null) {
          expect(farthestOf(drawnShapeOf(pair))).toBeLessThan(PAIR_REACH_MOST * drawnOrbitRadius(pair.sep))
        }
      }
    }
  })

  test('the pointer finds either star where it is drawn, also at a zoom that has changed since', () => {
    for (const regime of ['mid', 'wide'] as const) {
      const id = idOf(regime)
      const book = new PairBook()
      const view = viewOf([{ id, sep: SEPS[regime] }])
      const camera = cameraAt(60)
      book.step(view, camera, tickAt(5))
      for (const zoom of [60, 75]) {
        camera.place(0, 0, zoom)
        const now = book.of(id)
        if (now === undefined) {
          throw new Error('expected the pair')
        }
        placePair(now, view, 0, zoom, SEED)
        const { ax, ay, bx, by } = now.places
        const pick = view as unknown as PickView
        const at = (x: number, y: number): number => pickBody(pick, camera, camera.worldToScreenX(x), camera.worldToScreenY(y), SEED)
        expect(at(view.x[0], view.y[0])).toBe(0)
        expect(at(view.x[0] + bx - ax, view.y[0] + by - ay)).toBe(0)
        expect(at(view.x[0] + (bx - ax) / 2, view.y[0] + (by - ay) / 2)).toBe(-1)
      }
    }
  })

  test('when a pair breaks, both go on from where they stood', () => {
    const id = idOf('wide')
    const book = new PairBook()
    const camera = cameraAt(60)
    book.step(viewOf([{ id, sep: SEPS.wide }]), camera, tickAt(1))
    const { ax, ay, bx, by } = { ...(book.of(id)?.places ?? { ax: 0, ay: 0, bx: 0, by: 0 }) }
    const died = book.note({ type: 'starDied', time: 1, id, x: 10, y: 20, remnantId: 900, pair: true, which: 0 } as unknown as SimEvent)
    expect(died).toMatchObject({ x: ax, y: ay })
    book.note({ type: 'pairBroken', time: 1, id, x: 10, y: 20, cause: 'supernova', regime: 'wide', lost: 0 } as unknown as SimEvent)
    const left = [{ id, sep: 0, stage: 0 }, { id: 900, sep: 0, stage: 0, x: 14 }]
    const paused = viewOf(left)
    book.step(paused, camera, tickAt(1))
    /* Wherever the sim set the two down. */
    ;[paused.x[0] - bx, paused.y[0] - by, paused.x[1] - ax, paused.y[1] - ay].forEach((d) => expect(d).toBeCloseTo(0, 9))
    let off = Math.hypot(bx, by)
    let steps = 0
    for (let t = 2; off > 0 && steps < 720; t++, steps++) {
      const view = viewOf(left)
      book.step(view, camera, tickAt(t))
      expect(Math.hypot(view.x[0], view.y[0])).toBeLessThan(off)
      off = Math.hypot(view.x[0], view.y[0])
    }
    expect(steps * WALL).toBeLessThan(12)
    expect(off).toBe(0)
  })
})
