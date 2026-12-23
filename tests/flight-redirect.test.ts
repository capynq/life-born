import { starWorld } from './helpers/starWorld'
import { describe, expect, test } from 'bun:test'
import { CameraControl } from '../src/app/cameraControl'
import { CameraPhase } from '../src/app/phases/cameraPhase'
import { SelectionControl } from '../src/app/selectionControl'
import { TickContext } from '../src/app/tickContext'
import { focusKeyOf, type Focus } from '../src/app/focus'
import type { Fate } from '../src/features/fate'
import { Camera } from '../src/render/camera'
import { Selection } from '../src/ui/selection'
import type { FrameData } from '../src/worker/protocol'

const VIEW_W = 427
const VIEW_H = 267
const DT = 16
const ZOOM = 4

interface Body {
  id: number
  x: number
  y: number
  vx: number
  vy: number
}

function rig(bodies: Body[]) {
  const camera = new Camera()
  camera.setView(VIEW_W, VIEW_H)
  camera.maxZoom = 25000
  camera.x = bodies[0].x
  camera.y = bodies[0].y
  camera.zoom = ZOOM
  const clock = { ms: 0 }
  const model = new Selection()
  const galaxyWatch = { sel: null, drop: () => undefined, selected: () => undefined, setFollowing: () => undefined }
  const lookup = { systemIdOfBody: (id: number) => id, systemAround: () => ({ planets: [] }), focusWorld: () => false, starWorld }
  const selector = new SelectionControl({ model, galaxyWatch: galaxyWatch as never, milestones: { markDone: () => undefined }, lookup: lookup as never, names: { endingOf: () => undefined }, client: { latest: null }, now: () => clock.ms })
  const view = { count: bodies.length, id: new Uint32Array(bodies.map((b) => b.id)), x: new Float64Array(bodies.map((b) => b.x)), y: new Float64Array(bodies.map((b) => b.y)), kind: new Uint8Array(bodies.length) }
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
  const closeUp = { glide: { active: false }, goal: null, inLock: () => false, settle: () => undefined, syncMaxZoom: () => undefined, startClose: () => undefined }
  const phase = new CameraPhase({ camera, cam, selection: model, closeUp: closeUp as never })
  const ctx = new TickContext()
  ctx.view = view as never
  const tick = (): void => {
    clock.ms += DT
    bodies.forEach((b, i) => {
      b.x += (b.vx * DT) / 1000
      b.y += (b.vy * DT) / 1000
      view.x[i] = b.x
      view.y[i] = b.y
    })
    ctx.at = clock.ms
    ctx.index = -1
    cam.carry(ctx.view, 0, 0)
    cam.releaseFollow(false, false, false)
    phase.step(ctx, { id: view.id, count: view.count } as unknown as FrameData)
    cam.mark(ctx.view, 0, null)
  }
  return { camera, cam, tick, clock }
}

const star = (id: number): Focus => ({ kind: 'star', id })

function bodiesNow(): Body[] {
  return [
    { id: 1, x: 0, y: 0, vx: 30, vy: 0 },
    { id: 2, x: 300, y: 100, vx: 0, vy: 30 },
    { id: 3, x: -250, y: 200, vx: -40, vy: -25 },
  ]
}

interface Redirect {
  ridden: string[]
  from: string[]
  stepBefore: number
  stepChange: number
  arrivedOn: boolean
}

/* Rides star 1, flies toward star 2, and redirects to star 3 after `ticks` ticks, or once the flight is past its widest point. */
function redirect(ticks: number | 'widest'): Redirect {
  const bodies = bodiesNow()
  const r = rig(bodies)
  r.cam.rideTo(star(1), ZOOM)
  for (let i = 0; i < 400 && (i < 2 || r.cam.glide.active); i++) {
    r.tick()
  }
  r.cam.rideTo(star(2), ZOOM)
  let last = { x: r.camera.x, y: r.camera.y }
  let step = { x: 0, y: 0 }
  for (let i = 0; i < 400 && (ticks === 'widest' ? !r.cam.glide.pastWidest || i < 3 : i < ticks); i++) {
    r.tick()
    step = { x: r.camera.x - last.x, y: r.camera.y - last.y }
    last = { x: r.camera.x, y: r.camera.y }
  }
  r.cam.rideTo(star(3), ZOOM)
  const ridden: string[] = []
  const from: string[] = []
  let first: { x: number; y: number } | null = null
  for (let i = 0; i < 600 && r.cam.glide.active; i++) {
    r.tick()
    first ??= { x: r.camera.x - last.x, y: r.camera.y - last.y }
    const now = r.cam.attachedNow()
    ridden.push(now === null ? '-' : focusKeyOf(now))
    if (r.cam.job !== null) {
      from.push(r.cam.job.from === null ? '-' : focusKeyOf(r.cam.job.from))
    }
  }
  const s3 = bodies[2]
  return {
    ridden,
    from,
    stepBefore: Math.hypot(step.x, step.y) * ZOOM,
    stepChange: first === null ? NaN : Math.hypot(first.x - step.x, first.y - step.y) * ZOOM,
    arrivedOn: Math.hypot(r.camera.x - s3.x, r.camera.y - s3.y) * r.camera.zoom < 0.5,
  }
}

describe('a redirect in mid-flight (LB-18)', () => {
  for (const when of [6, 20, 'widest'] as const) {
    const label = when === 'widest' ? 'past the widest point' : `${when} ticks in, before the widest point`
    test(`${label}: the ridden body is the new target from the first tick, to the arrival`, () => {
      const run = redirect(when)
      expect(run.from.length).toBeGreaterThan(10)
      expect(run.ridden.every((key) => key === 's3')).toBe(true)
      expect(run.from.every((key) => key === 's3')).toBe(true)
      expect(run.arrivedOn).toBe(true)
    })

    test(`${label}: the camera keeps its speed and heading through the press`, () => {
      const run = redirect(when)
      expect(run.stepBefore).toBeGreaterThan(1)
      expect(run.stepChange).toBeLessThan(run.stepBefore * 0.1)
    })
  }
})
