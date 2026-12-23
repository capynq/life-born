import { starWorld } from './helpers/starWorld'
import { describe, expect, test } from 'bun:test'
import { CameraControl } from '../src/app/cameraControl'
import { CameraPhase } from '../src/app/phases/cameraPhase'
import { SelectionControl } from '../src/app/selectionControl'
import { TickContext } from '../src/app/tickContext'
import type { Focus } from '../src/app/focus'
import type { Fate } from '../src/features/fate'
import { Camera } from '../src/render/camera'
import type { CloseBody } from '../src/render/closeup'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { drawRide } from '../src/render/sceneOverlays'
import { Kind } from '../src/sim/bodies'
import { readSlot, systemOfStar } from '../src/systems'
import { Selection } from '../src/ui/selection'
import type { FrameData } from '../src/worker/protocol'

const SEED = 1
const STAR_ID = 7
const GALAXY_UID = 3
const VIEW_W = 427
const VIEW_H = 267
const DT = 16
const ARRIVAL_PX = 3
const ONE_SECOND = Math.round(1000 / DT)
const GALAXY_ZOOM = 0.5
const SYSTEM_ZOOM = 133
const DRIFT = { x: 0.9, y: -0.4 }
const PLANET_OFFSET = 6

interface Rig {
  camera: Camera
  cam: CameraControl
  selector: SelectionControl
  selection: Selection
  phase: CameraPhase
  ctx: TickContext
  frame: { latest: FrameData | null }
  target: { x: number; y: number }
  gone: { value: boolean }
  galaxyWatch: { sel: { uid: number; following: boolean } | null }
  star: { id: Uint32Array; x: Float64Array; y: Float64Array }
  clock: { ms: number }
}

function rig(): Rig {
  const spec = systemOfStar(SEED, STAR_ID)
  const camera = new Camera()
  camera.setView(VIEW_W, VIEW_H)
  camera.maxZoom = 25000
  camera.x = -600
  camera.y = 350
  camera.zoom = 0.2
  const clock = { ms: 0 }
  const target = { x: 400, y: -150 }
  const gone = { value: false }
  const model = new Selection()
  const galaxyWatch: { sel: { uid: number; following: boolean } | null; drop: () => void; selected: () => unknown; setFollowing: (on: boolean) => void } = {
    sel: null,
    drop: () => undefined,
    selected: () => (galaxyWatch.sel === null ? undefined : {}),
    setFollowing: (on) => {
      if (galaxyWatch.sel !== null) {
        galaxyWatch.sel.following = on
      }
    },
  }
  const lookup = {
    systemIdOfBody: (id: number) => id,
    systemAround: () => spec,
    hostAt: () => spec,
    starWorld,
    slotAt: (frame: FrameData, at: number, index: number) => readSlot(frame, at, spec, index),
    focusWorld: (body: CloseBody, _view: unknown, _time: number, out: { x: number; y: number }) => {
      if (gone.value) {
        return false
      }
      out.x = target.x + (body.planetIndex === null ? 0 : PLANET_OFFSET)
      out.y = target.y
      return true
    },
  }
  const selector = new SelectionControl({ model, galaxyWatch: galaxyWatch as never, milestones: { markDone: () => undefined }, lookup, names: { endingOf: () => undefined }, client: { latest: null }, now: () => clock.ms })
  const view = { count: 1, id: new Uint32Array([STAR_ID]), x: new Float64Array([0]), y: new Float64Array([0]), kind: new Uint8Array([0]) }
  const frame: { latest: FrameData | null } = { latest: null }
  const cam = new CameraControl({
    seed: SEED,
    fate: {} as Fate,
    worldScale: 1,
    resumeSelected: null,
    camera,
    client: frame,
    intake: { drawn: { pick: view, systemTime: 0 } as never },
    selection: model,
    selector,
    galaxyWatch: galaxyWatch as never,
    galaxies: { find: (uid: number) => (uid === GALAXY_UID && !gone.value ? ({ cx: target.x, cy: target.y, radius: 150 } as never) : undefined), list: [] },
    lookup: lookup as never,
    close: { glideActive: () => false, cancelGlide: () => undefined, cancelMotion: () => undefined, arrived: () => undefined },
    anchorOf: (uid: number) => (uid === GALAXY_UID && !gone.value ? { x: target.x, y: target.y } : undefined),
    familyArrived: () => undefined,
    now: () => clock.ms,
  })
  cam.size.set(VIEW_W, VIEW_H)
  const closeUp = { glide: { active: false }, goal: null, inLock: () => false, settle: () => undefined, syncMaxZoom: () => undefined, startClose: () => undefined }
  const phase = new CameraPhase({ camera, cam, selection: model, closeUp: closeUp as never })
  const ctx = new TickContext()
  ctx.view = view as never
  return { camera, cam, selector, selection: model, phase, ctx, frame, target, gone, galaxyWatch, star: view, clock }
}

/* One loop tick in the contract order: the target moves, the carry, the settle, the camera step, the mark. */
function tick(r: Rig): void {
  r.clock.ms += DT
  r.target.x += DRIFT.x
  r.target.y += DRIFT.y
  r.star.x[0] = r.target.x
  r.star.y[0] = r.target.y
  r.ctx.at = r.clock.ms
  r.ctx.index = 0
  r.cam.carry(r.ctx.view, 0, 0)
  r.cam.releaseFollow(r.selection.following, r.galaxyWatch.sel?.following === true, false)
  r.phase.step(r.ctx, { id: r.ctx.view.id, count: 1 } as unknown as FrameData)
  if (r.galaxyWatch.sel?.following === true) {
    r.cam.followGalaxy(r.clock.ms, r.galaxyWatch.sel.uid, r.target.x, r.target.y, 0)
  }
  r.cam.mark(r.ctx.view, 0, null)
}

function land(r: Rig): void {
  for (let i = 0; i < 1500 && (i < 2 || r.cam.glide.active); i++) {
    tick(r)
  }
}

function offCentre(r: Rig, dx = 0): number {
  return Math.hypot(r.camera.worldToScreenX(r.target.x + dx) - VIEW_W / 2, r.camera.worldToScreenY(r.target.y) - VIEW_H / 2)
}

function run(r: Rig, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    tick(r)
  }
}

const galaxy: Focus = { kind: 'galaxy', uid: GALAXY_UID }
const planet: Focus = { kind: 'body', body: { starId: STAR_ID, planetIndex: 0, moonIndex: null } }

describe('a flight to something alive ends riding it', () => {
  test('a galaxy that nothing selects stays centred at arrival, 1 s and 3 s later', () => {
    const r = rig()
    r.cam.rideTo(galaxy, GALAXY_ZOOM)
    land(r)
    expect(r.cam.job).toBeNull()
    expect(r.cam.riding).toBe(true)
    expect(r.selector.snapshot().galaxy).toBeNull()
    expect(offCentre(r)).toBeLessThan(ARRIVAL_PX)
    run(r, ONE_SECOND)
    expect(offCentre(r)).toBeLessThan(ARRIVAL_PX)
    run(r, 2 * ONE_SECOND)
    expect(offCentre(r)).toBeLessThan(ARRIVAL_PX)
    expect(r.camera.zoom).toBeCloseTo(GALAXY_ZOOM, 6)
  })

  test('a ride with a zoom cap lands at the cap, and a lower zoom is kept', () => {
    const capped = rig()
    capped.cam.rideTo(galaxy, GALAXY_ZOOM * 4, false, GALAXY_ZOOM)
    land(capped)
    expect(capped.camera.zoom).toBeCloseTo(GALAXY_ZOOM, 6)
    const below = rig()
    below.cam.rideTo(galaxy, GALAXY_ZOOM, false, GALAXY_ZOOM * 4)
    land(below)
    expect(below.camera.zoom).toBeCloseTo(GALAXY_ZOOM, 6)
  })

  test('a world at system zoom stays centred, where a parked camera loses it', () => {
    const r = rig()
    r.cam.rideTo(planet, SYSTEM_ZOOM, true)
    land(r)
    expect(offCentre(r, PLANET_OFFSET)).toBeLessThan(ARRIVAL_PX)
    run(r, ONE_SECOND)
    expect(offCentre(r, PLANET_OFFSET)).toBeLessThan(ARRIVAL_PX)
    run(r, 2 * ONE_SECOND)
    expect(offCentre(r, PLANET_OFFSET)).toBeLessThan(ARRIVAL_PX)
    const parked = rig()
    parked.cam.flyPlace(parked.target.x + PLANET_OFFSET, parked.target.y, 'test', undefined, SYSTEM_ZOOM)
    land(parked)
    run(parked, 3 * ONE_SECOND)
    expect(offCentre(parked, PLANET_OFFSET)).toBeGreaterThan(VIEW_W / 4)
  })

  test('a place is only for what is gone: a living star is ridden, a missing one is parked at', () => {
    const alive = rig()
    alive.cam.flyPlace(alive.target.x, alive.target.y, 'first-light', undefined, GALAXY_ZOOM, { kind: 'star', id: STAR_ID })
    expect(alive.cam.job?.arrive).toBe('ride')
    land(alive)
    run(alive, 3 * ONE_SECOND)
    expect(offCentre(alive)).toBeLessThan(ARRIVAL_PX)
    const missing = rig()
    missing.star.id[0] = STAR_ID + 1
    missing.cam.flyPlace(0, 0, 'first-light', undefined, GALAXY_ZOOM, { kind: 'star', id: STAR_ID })
    expect(missing.cam.job?.arrive).toBe('place')
    land(missing)
    expect(missing.cam.riding).toBe(false)
  })

  test('a ride that nothing marked draws no marker, a marked one sits on the target', () => {
    const plain = rig()
    plain.cam.rideTo(galaxy, GALAXY_ZOOM)
    land(plain)
    expect(plain.cam.rideMarker(plain.ctx.view, 0)).toBeNull()
    const marked = rig()
    marked.cam.rideTo(galaxy, GALAXY_ZOOM, true)
    expect(marked.cam.rideMarker(marked.ctx.view, 0)).toBeNull()
    land(marked)
    run(marked, ONE_SECOND)
    const box = marked.cam.rideMarker(marked.ctx.view, 0)
    expect(box).not.toBeNull()
    expect(Math.hypot(marked.camera.worldToScreenX(box!.x) - VIEW_W / 2, marked.camera.worldToScreenY(box!.y) - VIEW_H / 2)).toBeLessThan(ARRIVAL_PX)
    marked.cam.endRide()
    expect(marked.cam.rideMarker(marked.ctx.view, 0)).toBeNull()
  })
})

describe('a finder click on a selected galaxy', () => {
  test('arrives following and keeps the galaxy centred', () => {
    const r = rig()
    r.galaxyWatch.sel = { uid: GALAXY_UID, following: false }
    r.cam.flyToSelection()
    land(r)
    expect(r.galaxyWatch.sel.following).toBe(true)
    expect(offCentre(r)).toBeLessThan(ARRIVAL_PX)
    run(r, 3 * ONE_SECOND)
    expect(offCentre(r)).toBeLessThan(ARRIVAL_PX)
  })
})

describe('what lets go of a ride', () => {
  test('a pan, a new flight and the end of the hold', () => {
    const r = rig()
    r.cam.rideTo(galaxy, GALAXY_ZOOM)
    land(r)
    r.cam.cancelMotion()
    expect(r.cam.riding).toBe(false)
    r.cam.rideTo(galaxy, GALAXY_ZOOM)
    land(r)
    r.cam.rideTo(planet, SYSTEM_ZOOM)
    expect(r.cam.riding).toBe(false)
    land(r)
    expect(r.cam.riding).toBe(true)
    r.cam.endRide()
    run(r, 2)
    expect(r.cam.riding).toBe(false)
    expect(r.cam.attached).toBeNull()
  })

  test('selecting something else, a follow, or the loss of the target', () => {
    const picked = rig()
    picked.cam.rideTo(galaxy, GALAXY_ZOOM)
    land(picked)
    picked.selector.selectStar(STAR_ID)
    tick(picked)
    expect(picked.cam.riding).toBe(false)
    const followed = rig()
    followed.cam.rideTo(galaxy, GALAXY_ZOOM)
    land(followed)
    followed.selection.select(STAR_ID)
    followed.selection.toggleFollow()
    tick(followed)
    expect(followed.cam.riding).toBe(false)
    const lost = rig()
    lost.cam.rideTo(galaxy, GALAXY_ZOOM)
    land(lost)
    lost.gone.value = true
    tick(lost)
    expect(lost.cam.riding).toBe(false)
  })

  test('a planet that is lost on the way is ridden as its star', () => {
    const r = rig()
    r.cam.rideTo(planet, SYSTEM_ZOOM)
    land(r)
    expect(r.cam.attached).toEqual(planet)
    r.frame.latest = { id: new Uint32Array([STAR_ID]), count: 1, kind: new Uint8Array([Kind.Star]), sysMask: new Uint32Array([1]) } as unknown as FrameData
    run(r, 3 * ONE_SECOND)
    expect(r.cam.riding).toBe(true)
    expect(r.cam.attached).toEqual({ kind: 'star', id: STAR_ID })
    expect(offCentre(r)).toBeLessThan(ARRIVAL_PX)
    expect(offCentre(r, PLANET_OFFSET)).toBeGreaterThan(VIEW_W)
  })
})

describe('the return point of a wheel walk', () => {
  test('a wheel step out past the view that was remembered forgets it, so Back has no stale stop to fly to', () => {
    const r = rig()
    r.camera.zoom = 400
    r.cam.remember()
    expect(r.cam.back.pose?.zoom).toBe(400)
    r.camera.zoom = 500
    r.cam.keepZoomPoint()
    expect(r.cam.back.pose).not.toBeNull()
    r.camera.zoom = 320
    r.cam.keepZoomPoint()
    expect(r.cam.back.pose).toBeNull()
  })
})

describe('the ride marker', () => {
  test('is four dim corner brackets around the target and nothing on it', () => {
    const camera = new Camera()
    camera.setView(60, 60)
    camera.x = 0
    camera.y = 0
    camera.zoom = 1
    const fb = new Framebuffer(60, 60)
    fb.clear(0)
    drawRide(fb, { x: 0, y: 0, r: 0, px: 0 }, camera, 1)
    let steel = 0
    for (let y = 0; y < 60; y++) {
      for (let x = 0; x < 60; x++) {
        steel += fb.get(x, y) === C.steel ? 1 : 0
      }
    }
    expect(steel).toBeGreaterThan(16)
    expect(fb.get(30, 30)).toBe(0)
    expect(fb.get(30 - 6, 30 - 6)).toBe(C.steel)
    fb.clear(0)
    drawRide(fb, { x: 0, y: 0, r: 0, px: 0 }, camera, 0)
    expect(fb.pixels.every((p) => p === 0)).toBe(true)
  })
})
