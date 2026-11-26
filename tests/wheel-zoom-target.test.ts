import { describe, expect, test } from 'bun:test'
import { CloseUp, type FlightLink } from '../src/app/closeUp'
import { Camera, FOLLOW_TRANSFER_MS, FollowCentre } from '../src/render/camera'
import { Z0, type CloseBody } from '../src/render/closeup'
import { Selection, lockFollowBody } from '../src/ui/selection'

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

function rig(zoom: number, opts: { follow: boolean; followBody?: boolean; chosen?: CloseBody | null; keep?: () => void } = { follow: true }): Rig {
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
    lockBody: () => lockFollowBody(selection),
    unlockBody: () => selection.setFollowBody(false),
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
    keepZoomPoint: () => {
      calls.push('keepZoomPoint')
      opts.keep?.()
    },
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

  test('wheel-out with the star followed hands the follow to the selected planet, and the planet stays put (LB-122)', () => {
    const r = rig(200, { follow: true })
    const before = r.screenOfPlanet()
    r.closeUp.zoomBy(10, 10, 0.8, null)
    expect(r.selection.followsBody).toBe(true)
    const after = r.screenOfPlanet()
    expect(Math.abs(after.x - before.x)).toBeLessThan(1e-6)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1e-6)
  })

  test('wheel-out with no follow and the selected planet on screen hands it the follow, wherever the pointer is', () => {
    const r = rig(200, { follow: false })
    const before = r.screenOfPlanet()
    r.closeUp.zoomBy(5, 5, 0.8, null)
    expect(r.selection.followsBody).toBe(true)
    const after = r.screenOfPlanet()
    expect(Math.abs(after.x - before.x)).toBeLessThan(1e-6)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1e-6)
  })

  test('a pointed star still keeps a wheel-in on the star, but not a wheel-out', () => {
    const into = rig(200, { follow: true })
    into.closeUp.zoomBy(213, 133, 1.25, STAR_BODY)
    expect(into.selection.followsBody).toBe(false)
    const out = rig(200, { follow: true })
    out.closeUp.zoomBy(213, 133, 0.8, STAR_BODY)
    expect(out.selection.followsBody).toBe(true)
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

  test('without a follow the wheel below Z0 keeps zooming on the pointer while the selected planet is off screen', () => {
    const r = rig(200, { follow: false })
    r.camera.x = STAR.x + 5
    const px = 40
    const py = 30
    const world = { x: r.camera.screenToWorldX(px), y: r.camera.screenToWorldY(py) }
    r.closeUp.zoomBy(px, py, 1.25, null)
    expect(r.selection.following).toBe(false)
    expect(Math.abs(r.camera.worldToScreenX(world.x) - px)).toBeLessThan(1e-6)
    expect(Math.abs(r.camera.worldToScreenY(world.y) - py)).toBeLessThan(1e-6)
  })
})

describe('deep in, a moon under the pointer takes the wheel only off the subject (LB-122)', () => {
  const MOON_BODY: CloseBody = { starId: STAR_ID, planetIndex: 2, moonIndex: 0 }
  const deep = (): Rig => {
    const r = rig(5000, { follow: true, followBody: true })
    r.camera.maxZoom = 9000
    r.camera.x = PLANET.x
    r.camera.y = PLANET.y
    r.closeUp.targets.targetOf = () => ({ basePx: 2, ringOuter: 0 })
    return r
  }

  test('with the pointer on the planet disc a pointed moon does not take the subject', () => {
    const r = deep()
    const at = r.screenOfPlanet()
    r.closeUp.zoomBy(at.x + 3, at.y, 1.25, MOON_BODY)
    expect(r.calls).not.toContain('hold:2')
    expect(r.selection.followsBody).toBe(true)
  })

  test('with the pointer off the planet disc the pointed moon takes it', () => {
    const r = deep()
    const at = r.screenOfPlanet()
    r.closeUp.zoomBy(at.x + 40, at.y, 1.25, MOON_BODY)
    expect(r.calls).toContain('hold:2')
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

describe('the zoomed point stays where the wheel put it while the wheel turns', () => {
  const FRAME_MS = 16
  const LIMIT_PX = 2

  function liveRig(zoom: number, opts: { starFirst?: boolean } = {}): { r: Rig; frame: (ms?: number) => { x: number; y: number }; tick: (factor: number) => void } {
    const follow = new FollowCentre()
    let t = 0
    const r = rig(zoom, { follow: true, followBody: opts.starFirst !== true, keep: () => follow.keepOffset(r.camera, t) })
    r.camera.maxZoom = 9000
    const frame = (ms = FRAME_MS): { x: number; y: number } => {
      t += ms
      if (r.selection.followsBody) {
        follow.follow('p2', r.planet.x, r.planet.y, r.camera, t, FOLLOW_TRANSFER_MS)
      } else {
        follow.follow('s7', STAR.x, STAR.y, r.camera, t, FOLLOW_TRANSFER_MS)
      }
      return r.screenOfPlanet()
    }
    frame(0)
    frame(opts.starFirst === true ? 5000 : 120)
    return { r, frame, tick: (factor) => r.closeUp.zoomBy(0, 0, factor, null) }
  }

  function walk(zoom: number, ins: number, outs: number, idleFrames: number): number {
    const { r, frame, tick } = liveRig(zoom)
    const home = r.screenOfPlanet()
    let worst = 0
    const note = (p: { x: number; y: number }): void => {
      worst = Math.max(worst, Math.hypot(p.x - home.x, p.y - home.y))
    }
    for (let i = 0; i < ins; i++) {
      tick(1.25)
      note(r.screenOfPlanet())
      for (let k = 0; k < 4; k++) {
        note(frame())
      }
    }
    for (let k = 0; k < idleFrames; k++) {
      note(frame())
    }
    for (let i = 0; i < outs; i++) {
      tick(0.8)
      note(r.screenOfPlanet())
      for (let k = 0; k < 4; k++) {
        note(frame())
      }
    }
    return worst
  }

  test('wheel in below Z0 and straight back out: the planet never leaves its screen point', () => {
    expect(walk(Z0 * 0.4, 5, 5, 0)).toBeLessThan(LIMIT_PX)
  })

  test('wheel in across Z0 and straight back out across it', () => {
    expect(walk(Z0 * 0.8, 6, 6, 0)).toBeLessThan(LIMIT_PX)
  })

  test('a followed star with the pointer far from it: every wheel step of the lock keeps the star where it was, the crossing back below Z0 included', () => {
    const follow = new FollowCentre()
    let t = 0
    const r = rig(Z0 * 1.5, { follow: true, followBody: true, chosen: STAR_BODY, keep: () => follow.keepOffset(r.camera, t) })
    r.camera.maxZoom = 9000
    r.camera.x = STAR.x + 0.3
    const starAt = (): { x: number; y: number } => ({ x: r.camera.worldToScreenX(STAR.x), y: r.camera.worldToScreenY(STAR.y) })
    const frame = (): void => {
      t += FRAME_MS
      follow.follow('s7', STAR.x, STAR.y, r.camera, t, FOLLOW_TRANSFER_MS)
    }
    frame()
    frame()
    const home = starAt()
    const worstAfter = (factor: number, ticks: number): number => {
      let worst = 0
      for (let i = 0; i < ticks; i++) {
        r.closeUp.zoomBy(0, 0, factor, null)
        for (let k = 0; k < 4; k++) {
          const p = starAt()
          worst = Math.max(worst, Math.hypot(p.x - home.x, p.y - home.y))
          frame()
        }
      }
      return worst
    }
    expect(worstAfter(1.25, 4)).toBeLessThan(LIMIT_PX)
    let worstLocked = 0
    for (let i = 0; i < 12 && r.selection.followsBody; i++) {
      r.closeUp.zoomBy(0, 0, 0.8, null)
      const p = starAt()
      worstLocked = Math.max(worstLocked, Math.hypot(p.x - home.x, p.y - home.y))
      frame()
    }
    expect(worstLocked).toBeLessThan(LIMIT_PX)
    expect(r.selection.followsBody).toBe(false)
  })
})
