import { starWorld } from './helpers/starWorld'
import { describe, expect, test } from 'bun:test'
import { CameraControl } from '../src/app/cameraControl'
import { CameraPhase } from '../src/app/phases/cameraPhase'
import { SelectionControl } from '../src/app/selectionControl'
import { TickContext } from '../src/app/tickContext'
import type { Fate } from '../src/features/fate'
import { Camera, ViewGlide } from '../src/render/camera'
import { Z0, type CloseBody } from '../src/render/closeup'
import { LONG_FRAME_MS } from '../src/render/longFrame.constants'
import { Selection } from '../src/ui/selection'
import { systemOfStar, systemReachWorld } from '../src/systems'
import type { FrameData } from '../src/worker/protocol'

/* Owner report: focused on a planet, a click on the star of its system sent the camera out to the map zoom and back before it
   settled on the star. The click drops the planet lock above Z0 while the star is still on screen, and that used to start a
   close-up glide to the map view instead of one flight to the star. */
const SEED = 1
const STAR_ID = 7
const VIEW_W = 427
const VIEW_H = 267
const STAR = { x: 1200, y: -800 }
const DT = 16

interface Rig {
  camera: Camera
  cam: CameraControl
  selector: SelectionControl
  phase: CameraPhase
  ctx: TickContext
  frame: FrameData
  closeGlides: string[]
  closeDelays: number[]
  planetAt: { x: number; y: number }
  startZoom: number
  frameZoom: number
  clock: { ms: number }
}

function rig(): Rig {
  const spec = systemOfStar(SEED, STAR_ID)
  const camera = new Camera()
  camera.setView(VIEW_W, VIEW_H)
  camera.maxZoom = 25000
  const frameZoom = camera.systemFrameZoom(spec)
  const orbit = 0.3 * systemReachWorld(spec)
  const planetAt = { x: STAR.x + orbit, y: STAR.y - orbit * 0.4 }
  const startZoom = Math.min(camera.maxZoom, (0.3 * VIEW_W) / Math.hypot(orbit, orbit * 0.4))
  camera.x = planetAt.x
  camera.y = planetAt.y
  camera.zoom = startZoom
  const clock = { ms: 0 }
  const model = new Selection()
  const galaxyWatch = { sel: null, drop: () => undefined }
  const lookup = {
    systemIdOfBody: (id: number) => id,
    systemAround: () => spec,
    starWorld,
    pairOf: () => null,
    focusWorld: (body: CloseBody, _view: unknown, _time: number, out: { x: number; y: number }) => {
      const at = body.planetIndex === null ? STAR : planetAt
      out.x = at.x
      out.y = at.y
      return true
    },
  }
  const selector = new SelectionControl({
    model,
    galaxyWatch: galaxyWatch as never,
    milestones: { markDone: () => undefined },
    lookup,
    names: { endingOf: () => undefined },
    client: { latest: null },
    now: () => clock.ms,
  })
  const view = { count: 1, id: new Uint32Array([STAR_ID]), x: new Float64Array([STAR.x]), y: new Float64Array([STAR.y]), kind: new Uint8Array([0]) }
  const cam = new CameraControl({
    seed: SEED,
    fate: {} as Fate,
    worldScale: 1,
    resumeSelected: null,
    camera,
    client: { latest: null },
    intake: { drawn: { pick: view, systemTime: 0 } as never },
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
  const closeGlides: string[] = []
  const closeDelays: number[] = []
  const closeUp = {
    glide: { active: false, delay: (ms: number) => closeDelays.push(ms) },
    goal: null,
    held: null,
    inLock: () => selector.bodyOfSelection() !== null && model.followsBody && camera.zoom > Z0,
    settle: () => undefined,
    syncMaxZoom: () => undefined,
    startClose: (_goal: unknown, zoom: number, stop: string) => {
      closeGlides.push(`${stop}:${zoom.toFixed(1)}`)
    },
  }
  const phase = new CameraPhase({ camera, cam, selection: model, closeUp: closeUp as never })
  const ctx = new TickContext()
  ctx.view = view as never
  const frame = { id: view.id, count: 1 } as unknown as FrameData
  model.select(STAR_ID)
  model.toggleFollow()
  selector.selectPlanet(STAR_ID, 0, 'b')
  model.setFollowBody(true)
  return { camera, cam, selector, phase, ctx, frame, closeGlides, closeDelays, planetAt, startZoom, frameZoom, clock }
}

function tick(r: Rig): void {
  r.clock.ms += DT
  r.ctx.at = r.clock.ms
  r.ctx.index = 0
  r.phase.step(r.ctx, r.frame)
}

describe('a click on the host star while focused on one of its planets', () => {
  test('flies once to the star and never leaves for the map view', () => {
    const r = rig()
    expect(r.startZoom).toBeGreaterThan(Z0)
    expect(r.startZoom).toBeGreaterThan(r.frameZoom)
    tick(r)
    r.selector.selectStar(STAR_ID)
    let lowest = r.camera.zoom
    for (let i = 0; i < 600 && (i < 2 || r.cam.glide.active); i++) {
      tick(r)
      lowest = Math.min(lowest, r.camera.zoom)
    }
    expect(r.closeGlides).toEqual([])
    expect(r.cam.glide.active).toBe(false)
    expect(lowest).toBeGreaterThanOrEqual(r.frameZoom * 0.99)
    expect(r.camera.zoom).toBeCloseTo(r.frameZoom, 6)
    expect(r.camera.x).toBeCloseTo(STAR.x, 6)
    expect(r.camera.y).toBeCloseTo(STAR.y, 6)
    expect(r.cam.attached).toEqual({ kind: 'star', id: STAR_ID })
  })
})

describe('flights inside one system', () => {
  test('never zoom out past the framing of the system', () => {
    const spec = systemOfStar(SEED, STAR_ID)
    const camera = new Camera()
    camera.setView(VIEW_W, VIEW_H)
    camera.maxZoom = 25000
    const frameZoom = camera.systemFrameZoom(spec)
    const reach = systemReachWorld(spec)
    const env = { period: 0, viewMin: VIEW_H, minZoom: camera.minZoom }
    for (const startZoom of [frameZoom * 2, frameZoom * 8, frameZoom * 100, 20000]) {
      for (const share of [0.1, 0.5, 1]) {
        const glide = new ViewGlide()
        glide.start({ x: share * reach, y: 0, zoom: startZoom }, 0)
        let lowest = startZoom
        for (let t = DT; glide.active && t < 10000; t += DT) {
          const pose = glide.step(t, { x: 0, y: 0, zoom: frameZoom }, env)
          lowest = pose === null ? lowest : Math.min(lowest, pose.zoom)
        }
        expect(lowest).toBeGreaterThanOrEqual(frameZoom * 0.99)
      }
    }
  })
})

describe('one long frame during a flight', () => {
  /* The ticks a flight from the planet to the star takes, with one frame of `long` ms in its middle. */
  function ticksToLand(long: number): number {
    const r = rig()
    tick(r)
    r.selector.selectStar(STAR_ID)
    let ticks = 0
    for (; ticks < 2 || (r.cam.glide.active && ticks < 600); ticks++) {
      const dt = ticks === 10 ? long : DT
      r.ctx.elapsedMs = dt
      r.clock.ms += dt - DT
      tick(r)
    }
    return ticks
  }

  test('the camera phase gives the excess back to the flight, so it does not leap ahead', () => {
    const smooth = ticksToLand(DT)
    expect(smooth).toBeGreaterThan(20)
    expect(ticksToLand(900)).toBeGreaterThanOrEqual(smooth - 3)
  })

  test("and to the close-up's glide", () => {
    const r = rig()
    for (const elapsed of [DT, DT, 900]) {
      r.ctx.elapsedMs = elapsed
      tick(r)
    }
    expect(r.closeDelays).toEqual([900 - LONG_FRAME_MS])
  })
})

describe('the followed star becomes another body', () => {
  const HEIR = 90

  test('the camera holds the heir as it held the star: no new flight, no blend, no step left behind', () => {
    const r = rig()
    r.selector.selectStar(STAR_ID)
    const view = (id: number, dx: number) => ({ count: 1, id: new Uint32Array([id]), x: new Float64Array([STAR.x + dx]), y: new Float64Array([STAR.y]), kind: new Uint8Array([0]) }) as never
    r.camera.place(STAR.x, STAR.y)
    r.cam.followStar(5000, view(STAR_ID, 0), 0, STAR_ID, 0)
    r.cam.followStar(9000, view(STAR_ID, 0), 0, STAR_ID, 0)
    r.cam.mark(view(STAR_ID, 0), 0, null)
    expect(r.cam.attachedKey()).toBe(`s${STAR_ID}`)

    r.cam.passFocus(STAR_ID, 0, HEIR)
    expect(r.cam.attachedKey()).toBe(`s${HEIR}`)
    expect(r.cam.followingKey).toBe(`s${HEIR}`)
    r.cam.carry(view(HEIR, 5), 0, 0)
    expect(r.camera.x).toBeCloseTo(STAR.x + 5, 9)
    r.selector.passTo(HEIR)
    r.cam.followStar(9016, view(HEIR, 8), 0, HEIR, 0)
    expect(r.camera.x).toBeCloseTo(STAR.x + 8, 9)
    expect(r.cam.job).toBeNull()
  })
})
