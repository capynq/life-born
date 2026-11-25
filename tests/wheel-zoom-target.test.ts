import { describe, expect, test } from 'bun:test'
import { CloseUp, type FlightLink } from '../src/app/closeUp'
import { Camera, FOLLOW_TRANSFER_MS, FollowCentre } from '../src/render/camera'
import { Z0, type CloseBody } from '../src/render/closeup'
import { Selection } from '../src/ui/selection'

const STAR = { x: 100, y: 50 }
const PLANET = { x: 100.4, y: 50.1 }
const STAR_ID = 7
const PLANET_BODY: CloseBody = { starId: STAR_ID, planetIndex: 2, moonIndex: null }
const STAR_BODY: CloseBody = { starId: STAR_ID, planetIndex: null, moonIndex: null }

interface Rig {
  closeUp: CloseUp
  camera: Camera
  selection: Selection
  calls: string[]
  planet: { x: number; y: number }
  screenOfPlanet(): { x: number; y: number }
}

function rig(zoom: number, opts: { follow: boolean; followBody?: boolean; chosen?: CloseBody | null } = { follow: true }): Rig {
  const camera = new Camera()
  camera.setView(426, 266)
  camera.zoom = zoom
  camera.x = STAR.x
  camera.y = STAR.y
  const selection = new Selection()
  selection.select(STAR_ID)
  if (opts.follow) {
    selection.toggleFollow(opts.followBody === true)
  }
  let chosen: CloseBody | null = opts.chosen === undefined ? PLANET_BODY : opts.chosen
  const calls: string[] = []
  const planet = { ...PLANET }
  const selector = {
    bodyOfSelection: () => chosen,
    stopFollowing: () => {
      selection.stopFollowing()
      calls.push('stopFollowing')
    },
    chooseSelf: () => {
      chosen = STAR_BODY
    },
    dropSelf: () => {},
    planet: null,
    self: false,
    applyBody: () => {},
    selectPlanet: () => {},
  }
  const lookup = {
    focusWorld: (b: CloseBody, _view: unknown, _t: number, out: { x: number; y: number }) => {
      const at = b.planetIndex === null ? STAR : planet
      out.x = at.x
      out.y = at.y
      return true
    },
    systemAround: () => ({ planets: [] }),
    systemIdOfBody: () => STAR_ID,
  }
  const flight: FlightLink = {
    startFlight: () => calls.push('startFlight'),
    cancelFlight: () => {},
    hold: (b) => calls.push(`hold:${b.planetIndex ?? 'star'}`),
    dive: () => {},
    backOut: () => {},
    remember: () => {},
    busy: () => false,
    keepZoomPoint: () => calls.push('keepZoomPoint'),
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
    blocked: () => calls.push('blocked'),
    now: () => 0,
  })
  closeUp.targets.maxOf = () => 9000
  return { closeUp, camera, selection, calls, planet, screenOfPlanet: () => ({ x: camera.worldToScreenX(planet.x), y: camera.worldToScreenY(planet.y) }) }
}

describe('the wheel zooms on the selected body', () => {
  test('a followed star with a planet selected: the wheel-in hands the follow to the planet and zooms on it, not on the pointer or the star', () => {
    const r = rig(200, { follow: true })
    const before = r.screenOfPlanet()
    r.closeUp.zoomBy(10, 10, 1.25, null)
    expect(r.selection.following).toBe(true)
    expect(r.selection.followsBody).toBe(true)
    expect(r.camera.zoom).toBeCloseTo(250, 6)
    const after = r.screenOfPlanet()
    expect(Math.abs(after.x - before.x)).toBeLessThan(1e-6)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1e-6)
    expect(r.calls).toContain('keepZoomPoint')
    expect(r.calls).not.toContain('startFlight')
  })

  test('crossing Z0 in one wheel step keeps the planet where it was and holds nothing', () => {
    const r = rig(Z0 * 0.9, { follow: true })
    const before = r.screenOfPlanet()
    r.closeUp.zoomBy(300, 200, 1.25, null)
    expect(r.camera.zoom).toBeGreaterThan(Z0)
    expect(r.closeUp.inLock()).toBe(true)
    expect(r.closeUp.held).toBeNull()
    const after = r.screenOfPlanet()
    expect(Math.abs(after.x - before.x)).toBeLessThan(1e-6)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1e-6)
  })

  test('a followed planet that is not at the centre yet (mid-blend) is the anchor, never the viewport centre', () => {
    const r = rig(Z0 * 3, { follow: true, followBody: true })
    r.camera.x = STAR.x
    r.camera.y = STAR.y
    const before = r.screenOfPlanet()
    expect(Math.hypot(before.x - r.camera.viewW / 2, before.y - r.camera.viewH / 2)).toBeGreaterThan(50)
    r.closeUp.zoomBy(0, 0, 1.25, null)
    const after = r.screenOfPlanet()
    expect(Math.abs(after.x - before.x)).toBeLessThan(1e-6)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1e-6)
  })

  test('wheel-out from a close-up keeps the planet fixed on screen and keeps the follow on it below Z0', () => {
    const r = rig(Z0 * 1.1, { follow: true, followBody: true })
    r.camera.maxZoom = 9000
    const before = r.screenOfPlanet()
    r.closeUp.zoomBy(10, 10, 0.8, null)
    expect(r.camera.zoom).toBeLessThan(Z0)
    const after = r.screenOfPlanet()
    expect(Math.abs(after.x - before.x)).toBeLessThan(1e-6)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1e-6)
    expect(r.selection.followsBody).toBe(true)
    expect(r.selection.following).toBe(true)
    expect(r.closeUp.inLock()).toBe(false)
    r.closeUp.zoomBy(10, 10, 0.8, null)
    expect(r.selection.followsBody).toBe(true)
  })

  test('wheel-out from a followed star lock drops the lock below Z0 as before', () => {
    const r = rig(Z0 * 1.1, { follow: true, followBody: true, chosen: STAR_BODY })
    r.camera.maxZoom = 9000
    r.closeUp.zoomBy(10, 10, 0.8, null)
    expect(r.selection.followsBody).toBe(false)
    expect(r.selection.following).toBe(true)
  })

  test('a pointed star keeps the zoom on the star: no hand-over below Z0, and past Z0 the star is held', () => {
    const below = rig(200, { follow: true })
    below.closeUp.zoomBy(213, 133, 1.25, STAR_BODY)
    expect(below.selection.followsBody).toBe(false)
    expect(below.calls).not.toContain('hold:star')
    const past = rig(Z0, { follow: true })
    past.closeUp.zoomBy(213, 133, 1.25, STAR_BODY)
    expect(past.calls).toContain('hold:star')
    expect(past.selection.followsBody).toBe(false)
  })

  test('wheel-out with the star followed does not hand the follow to the planet', () => {
    const r = rig(200, { follow: true })
    r.closeUp.zoomBy(10, 10, 0.8, null)
    expect(r.selection.followsBody).toBe(false)
  })

  test('with no follow, the wheel on the selected planet itself hands it the follow too, and the planet stays put', () => {
    const r = rig(200, { follow: false })
    r.camera.x = STAR.x + 0.2
    const before = r.screenOfPlanet()
    r.closeUp.zoomBy(before.x, before.y, 1.25, PLANET_BODY)
    expect(r.selection.followsBody).toBe(true)
    const after = r.screenOfPlanet()
    expect(Math.abs(after.x - before.x)).toBeLessThan(1e-6)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1e-6)
  })

  test('without a follow the wheel below Z0 keeps zooming on the pointer', () => {
    const r = rig(200, { follow: false })
    const px = 40
    const py = 30
    const world = { x: r.camera.screenToWorldX(px), y: r.camera.screenToWorldY(py) }
    r.closeUp.zoomBy(px, py, 1.25, null)
    expect(r.selection.following).toBe(false)
    expect(Math.abs(r.camera.worldToScreenX(world.x) - px)).toBeLessThan(1e-6)
    expect(Math.abs(r.camera.worldToScreenY(world.y) - py)).toBeLessThan(1e-6)
  })
})

describe('a follow blend that a zoom moved', () => {
  test('keepOffset takes the offset from the camera as it is, so the next frame goes on from there', () => {
    const camera = new Camera()
    camera.x = 10
    camera.y = 0
    const follow = new FollowCentre()
    const at = FOLLOW_TRANSFER_MS / 3
    follow.follow('p1', 0, 0, camera, 0, FOLLOW_TRANSFER_MS)
    follow.follow('p1', 0, 0, camera, at, FOLLOW_TRANSFER_MS)
    const mid = camera.x
    expect(mid).toBeGreaterThan(0)
    camera.x = mid + 2
    follow.keepOffset(camera, at)
    follow.follow('p1', 0, 0, camera, at, FOLLOW_TRANSFER_MS)
    expect(camera.x).toBeCloseTo(mid + 2, 9)
    follow.follow('p1', 0, 0, camera, at + 5000, FOLLOW_TRANSFER_MS)
    expect(camera.x).toBe(0)
  })

  test('while wheel steps keep arriving the blend does not advance, then it goes on', () => {
    const camera = new Camera()
    camera.x = 10
    const follow = new FollowCentre()
    follow.follow('p1', 0, 0, camera, 0, FOLLOW_TRANSFER_MS)
    let t = 0
    for (let step = 0; step < 6; step++) {
      t += 100
      follow.keepOffset(camera, t)
      follow.follow('p1', 0, 0, camera, t, FOLLOW_TRANSFER_MS)
      expect(camera.x).toBeCloseTo(10, 9)
    }
    for (let k = 0; k < 40; k++) {
      t += 50
      follow.follow('p1', 0, 0, camera, t, FOLLOW_TRANSFER_MS)
    }
    expect(camera.x).toBe(0)
  })

  test('a finished blend has no offset to keep', () => {
    const camera = new Camera()
    camera.x = 10
    const follow = new FollowCentre()
    follow.follow('p1', 0, 0, camera, 0, FOLLOW_TRANSFER_MS)
    follow.follow('p1', 0, 0, camera, FOLLOW_TRANSFER_MS * 2, FOLLOW_TRANSFER_MS)
    camera.x = 3
    follow.keepOffset(camera, FOLLOW_TRANSFER_MS * 2)
    follow.follow('p1', 0, 0, camera, FOLLOW_TRANSFER_MS * 2 + 16, FOLLOW_TRANSFER_MS)
    expect(camera.x).toBe(0)
  })
})
