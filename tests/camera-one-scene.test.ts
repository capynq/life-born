import { describe, expect, test } from 'bun:test'
import { CloseUp, type FlightLink } from '../src/app/closeUp'
import type { FlightJob } from '../src/app/focus'
import { Camera } from '../src/render/camera'
import { Z0, type CloseBody } from '../src/render/closeup'
import { ViewGlide, pivotOffset, pivotPoseAt } from '../src/render/flight'
import { Selection, lockFollowBody } from '../src/ui/selection'

const STAR = { x: 100, y: 50 }
const STAR_ID = 7
const PLANET: CloseBody = { starId: STAR_ID, planetIndex: 2, moonIndex: null }
const MOON: CloseBody = { starId: STAR_ID, planetIndex: 2, moonIndex: 0 }
const OTHER: CloseBody = { starId: 9, planetIndex: 0, moonIndex: null }

describe('a lowered zoom cap never snaps the view (LB-122)', () => {
  test('deep in with the cap dropped to Z0, a wheel-out goes on from the camera zoom and a wheel-in holds', () => {
    const camera = new Camera()
    camera.setView(426, 266)
    camera.maxZoom = 20000
    camera.zoom = 9000
    camera.maxZoom = Z0
    camera.zoomAt(213, 133, 0.8)
    expect(camera.zoom).toBeCloseTo(7200, 6)
    camera.zoomAt(213, 133, 1.25)
    expect(camera.zoom).toBeCloseTo(7200, 6)
    for (let i = 0; i < 40; i++) {
      camera.zoomAt(213, 133, 0.8)
    }
    expect(camera.zoom).toBeLessThan(Z0)
  })
})

describe('a flight within one system turns about one screen point (LB-122)', () => {
  const c0 = { x: 0, y: 0 }
  const c1 = { x: -0.5, y: 0.2 }
  const z0 = 9000
  const z1 = 170

  test('the pivot keeps its screen place at every point of the zoom', () => {
    const q = pivotOffset(c0, c1, z0, z1, { x: 0, y: 0 })
    if (q === null) {
      throw new Error('no pivot for a 50x zoom')
    }
    const world = { x: c0.x + q.x / z0, y: c0.y + q.y / z0 }
    const pose = { x: 0, y: 0, zoom: 1 }
    for (const e of [0, 0.1, 0.37, 0.5, 0.81, 1]) {
      pivotPoseAt(c0, c1, z0, z1, e, pose)
      expect((world.x - pose.x) * pose.zoom).toBeCloseTo(q.x, 6)
      expect((world.y - pose.y) * pose.zoom).toBeCloseTo(q.y, 6)
    }
    expect(pivotPoseAt(c0, c1, z0, z1, 1, pose).x).toBeCloseTo(c1.x, 9)
    expect(pivotOffset(c0, c1, z0, z0 * 1.5, { x: 0, y: 0 })).toBeNull()
  })

  test('a pivot glide changes the zoom one way with no step past its own peak rate, and lands on the goal', () => {
    const glide = new ViewGlide()
    const env = { period: 1e6, viewMin: 266, minZoom: 0.01 }
    glide.start({ x: c0.x, y: c0.y, zoom: z0 }, 0, null, true)
    const goal = { x: c1.x, y: c1.y, zoom: z1 }
    const steps: number[] = []
    let last = Math.log(z0)
    let t = 0
    for (;;) {
      t += 1000 / 60
      const pose = glide.step(t, goal, env)
      if (pose === null) {
        break
      }
      steps.push(Math.log(pose.zoom) - last)
      last = Math.log(pose.zoom)
      if (!glide.active) {
        expect(pose.x).toBeCloseTo(c1.x, 9)
        expect(pose.zoom).toBeCloseTo(z1, 6)
        break
      }
    }
    expect(steps.length).toBeGreaterThan(30)
    expect(steps.every((s) => s <= 1e-12)).toBe(true)
    const peak = Math.min(...steps)
    expect(Math.abs(peak)).toBeLessThan(Math.log(z0 / z1) / 20)
  })
})

interface Rig {
  closeUp: CloseUp
  selection: Selection
  jobs: FlightJob[]
  applied: CloseBody[]
  setChosen(b: CloseBody | null): void
  setBusy(b: boolean): void
}

function rig(zoom: number): Rig {
  const camera = new Camera()
  camera.setView(426, 266)
  camera.maxZoom = 20000
  camera.zoom = zoom
  camera.x = STAR.x
  camera.y = STAR.y
  const selection = new Selection()
  selection.select(STAR_ID)
  selection.toggleFollow(true)
  let chosen: CloseBody | null = PLANET
  let busy = false
  const jobs: FlightJob[] = []
  const applied: CloseBody[] = []
  const selector = {
    bodyOfSelection: () => chosen,
    stopFollowing: () => selection.stopFollowing(),
    chooseSelf: () => {},
    dropSelf: () => {},
    lockBody: () => lockFollowBody(selection),
    unlockBody: () => selection.setFollowBody(false),
    planet: null,
    self: false,
    applyBody: (b: CloseBody) => {
      applied.push(b)
      chosen = b
    },
    selectPlanet: () => {},
  }
  const lookup = {
    focusWorld: (_b: CloseBody, _view: unknown, _t: number, out: { x: number; y: number }) => {
      out.x = STAR.x
      out.y = STAR.y
      return true
    },
    systemAround: () => ({ planets: [] }),
    systemIdOfBody: () => STAR_ID,
  }
  const flight: FlightLink = {
    startFlight: (job: FlightJob) => jobs.push(job),
    cancelFlight: () => {},
    flyToSelection: () => {},
    dive: () => {},
    backOut: () => {},
    remember: () => {},
    busy: () => busy,
    keepZoomPoint: () => {},
  }
  const closeUp = new CloseUp({
    seed: 1,
    client: { latest: null },
    camera,
    intake: { drawn: { pick: { id: [STAR_ID], x: [STAR.x], y: [STAR.y], count: 1 }, systemTime: 0 } } as never,
    selection,
    selector: selector as never,
    lookup: lookup as never,
    clouds: () => false,
    flight,
    artW: () => 426,
    artH: () => 266,
    viewMinPx: () => 266,
    centres: () => [],
    blocked: () => {},
    now: () => 0,
  })
  closeUp.targets.maxOf = () => 20000
  closeUp.enterLock()
  return {
    closeUp,
    selection,
    jobs,
    applied,
    setChosen: (b) => {
      chosen = b
    },
    setBusy: (b) => {
      busy = b
    },
  }
}

describe('a pick in the same system moves only the camera (LB-122)', () => {
  test('a moon picked with its planet in view is selected at the click, with no swap mid-flight, on a pivot flight', () => {
    const r = rig(9000)
    expect(r.closeUp.travelTo(MOON)).toBe(true)
    expect(r.applied).toEqual([MOON])
    expect(r.jobs.length).toBe(1)
    expect(r.jobs[0].swap).toBeNull()
    expect(r.jobs[0].pivot).toBe(true)
  })

  test('a body of another system still swaps at the widest point, on the ordinary path', () => {
    const r = rig(9000)
    expect(r.closeUp.travelTo(OTHER)).toBe(true)
    expect(r.applied).toEqual([])
    expect(r.jobs[0].swap).toEqual(OTHER)
    expect(r.jobs[0].pivot).toBe(false)
  })
})

describe('the close scene stays through a flight to the own star (LB-122)', () => {
  test('after the sun is picked the scene keeps the planet family while the flight runs past Z0, then lets go', () => {
    const r = rig(9000)
    r.closeUp.beginFrame()
    expect(r.closeUp.sceneSubject()).toEqual(PLANET)
    r.setChosen(null)
    expect(r.closeUp.sceneSubject()).toBeNull()
    r.setBusy(true)
    expect(r.closeUp.sceneSubject()).toEqual(PLANET)
    r.setBusy(false)
    expect(r.closeUp.sceneSubject()).toBeNull()
  })

  test('once let go, the family is not kept by a later flight on the same star', () => {
    const r = rig(9000)
    r.closeUp.beginFrame()
    r.setChosen(null)
    r.setBusy(true)
    r.closeUp.beginFrame()
    expect(r.closeUp.sceneSubject()).toEqual(PLANET)
    r.setBusy(false)
    r.closeUp.beginFrame()
    expect(r.closeUp.sceneSubject()).toBeNull()
    r.setBusy(true)
    r.closeUp.beginFrame()
    expect(r.closeUp.sceneSubject()).toBeNull()
  })

  test('a star selected from the system view and dived on never builds a planet scene', () => {
    const r = rig(200)
    r.setChosen(null)
    r.closeUp.beginFrame()
    r.setBusy(true)
    r.closeUp.beginFrame()
    expect(r.closeUp.sceneSubject()).toBeNull()
  })

  test('a star of another system does not keep the family', () => {
    const r = rig(9000)
    r.closeUp.beginFrame()
    r.setChosen(null)
    r.setBusy(true)
    r.selection.select(STAR_ID + 1)
    expect(r.closeUp.sceneSubject()).toBeNull()
  })
})
