import { describe, expect, test } from 'bun:test'
import { Camera, FOLLOW_BLEND_MS, FOLLOW_TRANSFER_MS, FollowCentre } from '../src/render/camera'
import { handoffMs, moonMove, selectionMove, stripMove } from '../src/render/selectionMove'
import { Selection, retarget } from '../src/ui/selection'
import { generateSystem, type SystemSpec } from '../src/systems'

function systemWithPlanets(minPlanets: number): SystemSpec {
  for (let seed = 1; seed < 400; seed++) {
    const spec = generateSystem(seed)
    if (spec.planets.length >= minPlanets) {
      return spec
    }
  }
  throw new Error('no system with enough planets')
}

describe('same-system selection moves', () => {
  const explicit = { sameSystem: true, following: true, followsBody: true }
  const systemFollow = { sameSystem: true, following: true, followsBody: false }
  const unfollowed = { sameSystem: true, following: false, followsBody: false }

  test('star to planet while following the system holds the camera', () => {
    expect(selectionMove(systemFollow)).toBe('hold')
  })

  test('planet to planet, planet to moon and moon to star transfer an explicit body follow', () => {
    expect(selectionMove(explicit)).toBe('transfer')
  })

  test('any same-system selection without a body follow holds the camera', () => {
    expect(selectionMove(unfollowed)).toBe('hold')
  })

  test('a different system keeps the legacy path', () => {
    expect(selectionMove({ sameSystem: false, following: true, followsBody: true })).toBe('legacy')
    expect(selectionMove({ sameSystem: false, following: false, followsBody: false })).toBe('legacy')
  })

  test('only a transfer uses the long handoff, everything else keeps the blend', () => {
    expect(handoffMs('transfer')).toBe(FOLLOW_TRANSFER_MS)
    expect(FOLLOW_TRANSFER_MS).toBeGreaterThanOrEqual(600)
    expect(handoffMs('hold')).toBe(FOLLOW_BLEND_MS)
    expect(handoffMs('legacy')).toBe(FOLLOW_BLEND_MS)
  })

  test('strip clicks hold when the view already frames the system and glide otherwise', () => {
    expect(stripMove('hold', true)).toBe('hold')
    expect(stripMove('hold', false)).toBe('glide')
    expect(stripMove('transfer', true)).toBe('transfer')
    expect(stripMove('transfer', false)).toBe('transfer')
    expect(stripMove('legacy', true)).toBe('glide')
  })
})

describe('moon selection', () => {
  test('a moon below the reveal zoom glides once, whatever the follow state', () => {
    expect(moonMove('hold', true, 10, 50)).toBe('glide')
    expect(moonMove('transfer', true, 10, 50)).toBe('glide')
  })

  test('a visible moon holds when the view frames the system and the follow is a system follow', () => {
    expect(moonMove('hold', true, 60, 50)).toBe('hold')
  })

  test('a visible moon transfers an explicit body follow without zooming', () => {
    expect(moonMove('transfer', true, 60, 50)).toBe('transfer')
  })

  test('a visible moon outside the framing view glides like a strip click', () => {
    expect(moonMove('hold', false, 60, 50)).toBe('glide')
  })
})

describe('explicit body follow transfer', () => {
  test('a transfer eases the centre to the new target over the long span without overshoot', () => {
    const camera = new Camera()
    camera.x = 100
    camera.y = -40
    const follow = new FollowCentre()
    follow.follow('p1:0', 0, 0, camera, 0)
    follow.follow('p1:1', 0, 0, camera, 1000, FOLLOW_TRANSFER_MS)
    let previous = Math.hypot(camera.x, camera.y)
    for (let t = 1016; t <= 1000 + FOLLOW_TRANSFER_MS; t += 16) {
      follow.follow('p1:1', 0, 0, camera, t, FOLLOW_TRANSFER_MS)
      const distance = Math.hypot(camera.x, camera.y)
      expect(distance).toBeLessThanOrEqual(previous + 1e-9)
      expect(camera.x).toBeGreaterThanOrEqual(-1e-9)
      expect(camera.y).toBeLessThanOrEqual(1e-9)
      previous = distance
    }
    follow.follow('p1:1', 0, 0, camera, 1000 + FOLLOW_TRANSFER_MS, FOLLOW_TRANSFER_MS)
    expect(camera.x).toBe(0)
    expect(camera.y).toBe(0)
  })

  test('the transfer is still in flight at the old blend length', () => {
    const camera = new Camera()
    camera.x = 100
    const follow = new FollowCentre()
    follow.follow('p1:0', 0, 0, camera, 0)
    follow.follow('p1:1', 0, 0, camera, 1000, FOLLOW_TRANSFER_MS)
    follow.follow('p1:1', 0, 0, camera, 1000 + FOLLOW_BLEND_MS, FOLLOW_TRANSFER_MS)
    expect(camera.x).toBeGreaterThan(0)
  })

  test('the first follow after a release blends over the span it is given, the short blend when none is given', () => {
    const camera = new Camera()
    camera.x = 100
    const follow = new FollowCentre()
    follow.follow('p1:0', 0, 0, camera, 0)
    follow.release()
    follow.follow('p1:1', 0, 0, camera, 1000, FOLLOW_TRANSFER_MS)
    follow.follow('p1:1', 0, 0, camera, 1000 + FOLLOW_BLEND_MS, FOLLOW_TRANSFER_MS)
    expect(camera.x).toBeGreaterThan(0)
    follow.follow('p1:1', 0, 0, camera, 1000 + FOLLOW_TRANSFER_MS, FOLLOW_TRANSFER_MS)
    expect(camera.x).toBe(0)

    const plain = new Camera()
    plain.x = 100
    const quick = new FollowCentre()
    quick.follow('p1:2', 0, 0, plain, 0)
    quick.follow('p1:2', 0, 0, plain, FOLLOW_BLEND_MS)
    expect(plain.x).toBe(0)
  })
})

describe('explicit body flag on the selection', () => {
  test('a body follow reports followsBody and a system follow does not', () => {
    const selection = new Selection()
    selection.select(10)
    selection.toggleFollow(true)
    expect(selection.following).toBe(true)
    expect(selection.followsBody).toBe(true)
    selection.setFollowBody(false)
    expect(selection.following).toBe(true)
    expect(selection.followsBody).toBe(false)
    expect(selection.toggleFollow()).toBe(false)
    expect(selection.toggleFollow()).toBe(true)
    expect(selection.followsBody).toBe(false)
  })

  test('retargeting within the system keeps the body follow', () => {
    const selection = new Selection()
    selection.select(10)
    selection.toggleFollow(true)
    retarget(selection, 10, true, true)
    expect(selection.followsBody).toBe(true)
  })

  test('a system follow stays on the star when a planet is selected in the system', () => {
    const selection = new Selection()
    selection.select(10)
    selection.toggleFollow()
    retarget(selection, 10, true, true)
    expect(selection.following).toBe(true)
    expect(selection.followsBody).toBe(false)
  })

  test('a body follow moves to the star when the star is selected', () => {
    const selection = new Selection()
    selection.select(10)
    selection.toggleFollow(true)
    retarget(selection, 10, true, false)
    expect(selection.followsBody).toBe(false)
    expect(selection.following).toBe(true)
  })

  test('selecting another body id, stopping or clearing drops the body flag', () => {
    const selection = new Selection()
    selection.select(10)
    selection.toggleFollow(true)
    selection.select(20)
    expect(selection.followsBody).toBe(false)
    selection.toggleFollow(true)
    selection.stopFollowing()
    expect(selection.followsBody).toBe(false)
    selection.toggleFollow(true)
    selection.clear()
    expect(selection.followsBody).toBe(false)
  })
})

describe('framing check', () => {
  test('a view at the system frame zoom counts as framing and a view well outside it does not', () => {
    const spec = systemWithPlanets(2)
    const camera = new Camera()
    camera.setView(1200, 800)
    camera.zoom = camera.systemFrameZoom(spec)
    expect(camera.framesSystem(spec)).toBe(true)
    camera.zoom = camera.systemFrameZoom(spec) * 0.5
    expect(camera.framesSystem(spec)).toBe(false)
  })
})
