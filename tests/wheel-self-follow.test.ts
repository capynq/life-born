import { starWorld } from './helpers/starWorld'
import { describe, expect, test } from 'bun:test'
import { CameraControl } from '../src/app/cameraControl'
import { CloseWheel, type WheelPort } from '../src/app/closeWheel'
import { SelectionControl } from '../src/app/selectionControl'
import type { Fate } from '../src/features/fate'
import { Camera } from '../src/render/camera'
import { Z0, type CloseBody } from '../src/render/closeup'
import { Selection } from '../src/ui/selection'

/* LB-130 and LB-136: the wheel zooms the selection, wherever the pointer is. It takes the follow, which brings the star to the centre and keeps it there as it moves; with nothing selected the pointer is the anchor. */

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
  const lookup = { systemIdOfBody: (id: number) => id, systemAround: () => ({ planets: [] }), focusWorld, starWorld }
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
    close: { glideActive: () => false, cancelGlide: () => undefined, cancelMotion: () => undefined, arrived: () => undefined },
    anchorOf: () => undefined,
    familyArrived: () => undefined,
    now: () => clock.ms,
  })
  cam.size.set(VIEW_W, VIEW_H)
  const close: WheelPort = {
    warm: () => undefined,
    enterLock: () => {
      if (selector.bodyOfSelection() !== null) {
        selector.lockBody()
      }
    },
    syncMaxZoom: () => {
      camera.maxZoom = selection().followsBody ? Z0 * 8 : Z0
    },
  }
  const selection = (): Selection => model
  const wheel = new CloseWheel({
    camera,
    intake: { drawn: drawn as never },
    lookup: lookup as never,
    selection: model,
    selector,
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

/* Twelve notches with the pointer left where it was put: how far the star ends from the centre, and whether it ever left the screen. */
function run(r: ReturnType<typeof rig>, id: number, at: { x: number; y: number }, factor: number, pointedId: number | null): { off: number; left: boolean } {
  let left = false
  for (let k = 0; k < 12; k++) {
    r.wheel.zoomBy(at.x, at.y, factor, pointedId === null ? null : self(pointedId))
    for (let g = 0; g < GAP_TICKS; g++) {
      r.tick()
      const s = r.screenOf(id)
      left ||= s.x < 0 || s.y < 0 || s.x > VIEW_W || s.y > VIEW_H
    }
  }
  for (let g = 0; g < 200; g++) {
    r.tick()
  }
  const s = r.screenOf(id)
  return { off: Math.hypot(s.x - VIEW_W / 2, s.y - VIEW_H / 2), left }
}

const MOVING = [
  { id: 1, x: 0, y: 0, vx: 4, vy: 1.5 },
  { id: 2, x: 30, y: 10, vx: -3, vy: 2 },
]

describe('the wheel on the selected star (LB-130, LB-136)', () => {
  test('in or out, pointer on it, off it or on another body: the selection stands, is followed and comes to the centre', () => {
    for (const factor of [NOTCH, 1 / NOTCH]) {
      for (const pointedId of [1, 2, null]) {
        const r = rig(MOVING.map((b) => ({ ...b })), { x: -40, y: -25, zoom: 1 })
        r.selector.selectStar(1)
        r.tick()
        const out = run(r, 1, pointedId === null ? { x: 60, y: 200 } : r.screenOf(pointedId), factor, pointedId)
        expect(r.model.id).toBe(1)
        expect(r.model.following).toBe(true)
        expect(out.off).toBeLessThan(0.5)
        expect(out.left).toBe(false)
      }
    }
  })

  test('the first notch anchors on its live place, so nothing jumps while it eases in', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 0, vy: 0 }], { x: -40, y: -25, zoom: 2 })
    r.selector.selectStar(1)
    const before = r.screenOf(1)
    r.wheel.zoomBy(10, 10, NOTCH, null)
    const after = r.screenOf(1)
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1e-6)
  })

  test('off screen: the wheel flies back to it, and no body under the pointer takes its place', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 0, vy: 0 }], { x: 400, y: 0, zoom: 1 })
    r.selector.selectStar(1)
    r.wheel.zoomBy(100, 100, NOTCH, null)
    expect(r.model.id).toBe(1)
    expect(r.cam.job?.zoom).toBeCloseTo(NOTCH, 9)
  })

  test('on into its close-up past Z0: the follow rides it as a body and it stays at the centre', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 4, vy: 1.5 }], { x: -1, y: -0.6, zoom: 30 }, true)
    r.selector.selectStar(1)
    r.tick()
    const into = run(r, 1, r.screenOf(1), NOTCH, 1)
    expect(r.camera.zoom).toBeGreaterThan(Z0)
    expect(r.model.followsBody).toBe(true)
    expect(into.off).toBeLessThan(0.5)
  })

  test('nothing selected: the pointer is the anchor and nothing is followed', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 0, vy: 0 }], { x: 0, y: 0, zoom: 1 })
    const wx = r.camera.screenToWorldX(150)
    const wy = r.camera.screenToWorldY(90)
    r.wheel.zoomBy(150, 90, NOTCH, self(1))
    expect(r.model.id).toBeNull()
    expect(r.model.following).toBe(false)
    expect(r.camera.worldToScreenX(wx)).toBeCloseTo(150, 6)
    expect(r.camera.worldToScreenY(wy)).toBeCloseTo(90, 6)
  })

  test('nothing selected at Z0: going on in selects the body under the pointer, and it alone', () => {
    const r = rig([{ id: 1, x: 0, y: 0, vx: 0, vy: 0 }], { x: 0.05, y: 0, zoom: Z0 }, true)
    r.wheel.zoomBy(r.screenOf(1).x, r.screenOf(1).y, NOTCH, self(1))
    expect(r.model.id).toBe(1)
    expect(r.model.following).toBe(true)
    expect(r.camera.zoom).toBeGreaterThan(Z0)
  })
})
