import { describe, expect, test } from 'bun:test'
import { CameraControl } from '../src/app/cameraControl'
import { CloseWheel, type WheelPort } from '../src/app/closeWheel'
import { SelectionControl } from '../src/app/selectionControl'
import type { Fate } from '../src/features/fate'
import { Camera } from '../src/render/camera'
import { Z0, type CloseBody } from '../src/render/closeup'
import { Selection } from '../src/ui/selection'

/* LB-130: a selected star that is not followed drifted off the pointer under the wheel while time ran. The wheel anchored on the pointer, nothing carried the camera, and each tick grew the star's own motion since the last one. The wheel now hands the follow to the selected star (as a planet takes it) and anchors on the star's live place on screen. */

const VIEW_W = 427
const VIEW_H = 267
const DT = 16
const NOTCH = 1.71
const GAP_TICKS = 22

interface Mover {
  id: number
  x: number
  y: number
  vx: number
  vy: number
}

const self = (id: number): CloseBody => ({ starId: id, planetIndex: null, moonIndex: null })

function rig(bodies: Mover[], cameraAt: { x: number; y: number; zoom: number }, deepSelf = false) {
  const camera = new Camera()
  camera.setView(VIEW_W, VIEW_H)
  camera.maxZoom = Z0
  camera.place(cameraAt.x, cameraAt.y, cameraAt.zoom)
  const clock = { ms: 0 }
  const model = new Selection()
  const galaxyWatch = { sel: null as { uid: number; following: boolean } | null, drop: () => undefined, selected: () => undefined, setFollowing: () => undefined }
  const view = { count: bodies.length, id: new Uint32Array(bodies.map((b) => b.id)), x: new Float64Array(bodies.map((b) => b.x)), y: new Float64Array(bodies.map((b) => b.y)), kind: new Uint8Array(bodies.length) }
  const focusWorld = (b: CloseBody, v: typeof view, _t: number, out: { x: number; y: number }): boolean => {
    const i = Array.from(v.id).indexOf(b.starId)
    if (i < 0 || b.planetIndex !== null) {
      return false
    }
    out.x = v.x[i]
    out.y = v.y[i]
    return true
  }
  const lookup = { systemIdOfBody: (id: number) => id, systemAround: () => ({ planets: [] }), focusWorld }
  const selector = new SelectionControl({ model, galaxyWatch: galaxyWatch as never, milestones: { markDone: () => undefined }, lookup: lookup as never, names: { endingOf: () => undefined }, client: { latest: null }, now: () => clock.ms })
  const drawn = { pick: view, systemTime: 0 }
  const cam = new CameraControl({
    seed: 1,
    fate: {} as Fate,
    worldScale: 1,
    resumeSelected: null,
    camera,
    client: { latest: null },
    intake: { drawn: drawn as never },
    selection: model,
    selector,
    galaxyWatch: galaxyWatch as never,
    galaxies: { find: () => undefined, list: [] },
    lookup: lookup as never,
    close: { body: () => null, glideActive: () => false, cancelGlide: () => undefined, cancelMotion: () => undefined, arrived: () => undefined },
    anchorOf: () => undefined,
    familyArrived: () => undefined,
    now: () => clock.ms,
  })
  cam.size.set(VIEW_W, VIEW_H)
  const close: WheelPort = {
    held: null,
    subject: () => selector.bodyOfSelection(),
    hold: () => undefined,
    warm: () => undefined,
    enterLock: () => {
      if (selector.bodyOfSelection() !== null) {
        selector.lockBody()
        camera.maxZoom = Z0 * 8
      }
    },
    dropLock: () => {
      selector.unlockBody()
      selector.dropSelf()
      camera.maxZoom = Z0
    },
  }
  const wheel = new CloseWheel({
    camera,
    intake: { drawn: drawn as never },
    lookup: lookup as never,
    selection: model,
    selector,
    targets: { maxOf: () => Z0 * 8, targetOf: () => ({ basePx: 2, ringOuter: 0 }) as never, drawnPx: () => 2 },
    self: { subject: () => (deepSelf && model.id !== null ? { body: self(model.id), hosts: false } : null) as never },
    flight: cam,
    blocked: () => undefined,
    close,
  })
  const screenOf = (id: number): { x: number; y: number } => {
    const i = Array.from(view.id).indexOf(id)
    return { x: camera.worldToScreenX(view.x[i]), y: camera.worldToScreenY(view.y[i]) }
  }
  /* One drawn frame: the bodies move, the camera rides what it is attached to, the follow places it. */
  const tick = (): void => {
    clock.ms += DT
    bodies.forEach((b, i) => {
      b.x += (b.vx * DT) / 1000
      b.y += (b.vy * DT) / 1000
      view.x[i] = b.x
      view.y[i] = b.y
    })
    cam.carry(view as never, 0, 0)
    cam.releaseFollow(model.following, false, false)
    const i = model.id === null ? -1 : Array.from(view.id).indexOf(model.id)
    if (i >= 0) {
      cam.followStar(clock.ms, view as never, i, model.id as number, 0)
    }
    cam.mark(view as never, 0, null)
  }
  return { camera, cam, model, selector, wheel, galaxyWatch, view, bodies, screenOf, tick }
}

/* Twelve notches with the pointer left where it was put: the largest move of the star across one notch, and whether it ever left the screen. */
function run(r: ReturnType<typeof rig>, id: number, at: { x: number; y: number }, factor: number, pointedId: number | null): { jump: number; left: boolean } {
  let jump = 0
  let left = false
  for (let k = 0; k < 12; k++) {
    const before = r.screenOf(id)
    r.wheel.zoomBy(at.x, at.y, factor, pointedId === null ? null : self(pointedId))
    r.tick()
    const after = r.screenOf(id)
    jump = Math.max(jump, Math.hypot(after.x - before.x, after.y - before.y))
    for (let g = 0; g < GAP_TICKS; g++) {
      r.tick()
      const s = r.screenOf(id)
      left ||= s.x < 0 || s.y < 0 || s.x > VIEW_W || s.y > VIEW_H
    }
  }
  return { jump, left }
}

describe('the wheel on a selected star that is not followed (LB-130)', () => {
  test('wheel in with the pointer on it: it takes the follow and stays put on every notch as it moves', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 4, vy: 1.5 }], { x: -40, y: -25, zoom: 1 })
    r.selector.selectStar(1)
    r.tick()
    expect(r.model.following).toBe(false)
    const at = r.screenOf(1)
    const out = run(r, 1, at, NOTCH, 1)
    expect(r.model.following).toBe(true)
    expect(r.model.followsBody).toBe(false)
    expect(r.camera.zoom).toBeGreaterThan(300)
    expect(out.left).toBe(false)
    expect(out.jump).toBeLessThan(2 / 3)
  })

  test('wheel out keeps it as well', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 4, vy: 1.5 }], { x: -0.2, y: -0.1, zoom: 200 })
    r.selector.selectStar(1)
    r.tick()
    const out = run(r, 1, r.screenOf(1), 1 / NOTCH, 1)
    expect(r.model.following).toBe(true)
    expect(out.left).toBe(false)
    expect(out.jump).toBeLessThan(2 / 3)
  })

  test('the zoom anchors on its live place, not on the pointer it has left', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 0, vy: 0 }], { x: -40, y: -25, zoom: 2 })
    r.selector.selectStar(1)
    const pointer = r.screenOf(1)
    r.wheel.zoomBy(pointer.x, pointer.y, NOTCH, self(1))
    expect(r.model.following).toBe(true)
    r.view.x[0] += 3
    r.view.y[0] -= 2
    const moved = r.screenOf(1)
    r.wheel.zoomBy(pointer.x, pointer.y, NOTCH, null)
    const after = r.screenOf(1)
    expect(Math.hypot(after.x - moved.x, after.y - moved.y)).toBeLessThan(1e-6)
  })

  test('on screen with the pointer elsewhere, it still takes the follow and keeps its place', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 4, vy: 1.5 }], { x: -40, y: -25, zoom: 1 })
    r.selector.selectStar(1)
    r.tick()
    const out = run(r, 1, { x: 60, y: 200 }, NOTCH, null)
    expect(r.model.following).toBe(true)
    expect(out.left).toBe(false)
    expect(out.jump).toBeLessThan(2 / 3)
  })

  test('below the system zoom a neighbour under the pointer does not keep the wheel: the selected star takes the follow on the first notch and stays put', () => {
    const r = rig(
      [
        { id: 1, x: 0, y: 0, vx: 4, vy: 1.5 },
        { id: 2, x: 30, y: 10, vx: -3, vy: 2 },
      ],
      { x: 0, y: 0, zoom: 1 },
      true,
    )
    r.selector.selectStar(1)
    r.tick()
    const pointer = r.screenOf(2)
    const before = r.screenOf(1)
    r.wheel.zoomBy(pointer.x, pointer.y, NOTCH, self(2))
    expect(r.model.following).toBe(true)
    expect(r.model.id).toBe(1)
    const after = r.screenOf(1)
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1e-6)
    const out = run(r, 1, pointer, NOTCH, 2)
    expect(out.left).toBe(false)
    expect(out.jump).toBeLessThan(2 / 3)
  })

  test('at the system zoom a different body under the pointer keeps a wheel-in: no follow, the pointer is the anchor', () => {
    const r = rig(
      [
        { id: 1, x: 0, y: 0, vx: 0, vy: 0 },
        { id: 2, x: 0.05, y: 0.02, vx: 0, vy: 0 },
      ],
      { x: 0, y: 0, zoom: Z0 },
      true,
    )
    r.selector.selectStar(1)
    const pointer = r.screenOf(2)
    r.wheel.zoomBy(pointer.x, pointer.y, NOTCH, self(2))
    expect(r.model.following).toBe(false)
    const after = r.screenOf(2)
    expect(Math.hypot(after.x - pointer.x, after.y - pointer.y)).toBeLessThan(1e-6)
  })

  test('off screen with the pointer elsewhere: no follow, the pointer is the anchor', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 0, vy: 0 }], { x: 400, y: 0, zoom: 1 })
    r.selector.selectStar(1)
    const wx = r.camera.screenToWorldX(100)
    const wy = r.camera.screenToWorldY(100)
    r.wheel.zoomBy(100, 100, NOTCH, null)
    expect(r.model.following).toBe(false)
    expect(r.camera.worldToScreenX(wx)).toBeCloseTo(100, 6)
    expect(r.camera.worldToScreenY(wy)).toBeCloseTo(100, 6)
  })

  test('nothing selected: the pointer is the anchor and nothing is followed', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 0, vy: 0 }], { x: 0, y: 0, zoom: 1 })
    const wx = r.camera.screenToWorldX(150)
    const wy = r.camera.screenToWorldY(90)
    r.wheel.zoomBy(150, 90, NOTCH, self(1))
    expect(r.model.following).toBe(false)
    expect(r.camera.worldToScreenX(wx)).toBeCloseTo(150, 6)
    expect(r.camera.worldToScreenY(wy)).toBeCloseTo(90, 6)
  })

  test('a followed star stays centred under the wheel as it moves', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 4, vy: 1.5 }], { x: 0, y: 0, zoom: 1 })
    r.selector.selectStar(1)
    r.selector.followStar()
    for (let k = 0; k < 40; k++) {
      r.tick()
    }
    const out = run(r, 1, { x: 300, y: 60 }, NOTCH, null)
    const s = r.screenOf(1)
    expect(out.jump).toBeLessThan(2 / 3)
    expect(Math.hypot(s.x - VIEW_W / 2, s.y - VIEW_H / 2)).toBeLessThan(0.5)
  })

  test('near the edge, past the box a fresh follow blends to: no follow, so no flight on a wheel tick', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 0, vy: 0 }], { x: -(VIEW_W / 2 - 2), y: 0, zoom: 1 })
    r.selector.selectStar(1)
    const s = r.screenOf(1)
    expect(s.x).toBeGreaterThan(VIEW_W - 3)
    r.wheel.zoomBy(s.x, s.y, NOTCH, self(1))
    r.tick()
    expect(r.model.following).toBe(false)
    expect(r.cam.job).toBeNull()
  })

  test('on into its close-up past Z0 and back out: the follow rides it as a body, then as a star, and it never jumps', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 4, vy: 1.5 }], { x: -1, y: -0.6, zoom: 30 }, true)
    r.selector.selectStar(1)
    r.tick()
    const at = r.screenOf(1)
    const into = run(r, 1, at, NOTCH, 1)
    expect(r.camera.zoom).toBeGreaterThan(Z0)
    expect(r.model.followsBody).toBe(true)
    expect(into.left).toBe(false)
    expect(into.jump).toBeLessThan(2 / 3)
    const out = run(r, 1, at, 1 / NOTCH, 1)
    expect(r.camera.zoom).toBeLessThan(Z0)
    expect(r.model.following).toBe(true)
    expect(r.model.followsBody).toBe(false)
    expect(out.left).toBe(false)
    expect(out.jump).toBeLessThan(2 / 3)
  })
})
