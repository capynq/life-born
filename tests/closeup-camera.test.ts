import { describe, expect, test } from 'bun:test'
import { Camera, GLIDE_MS } from '../src/render/camera'
import {
  CloseGlide,
  Z0,
  bodyRadiusPx,
  closeFillPx,
  deepEndPx,
  doubleClickStep,
  dropsLock,
  endShare,
  fadeIn,
  familyZoom,
  lockedMaxZoom,
  lostBodyExit,
  glideDurationMs,
  wheelSubject,
} from '../src/render/closeup'
import { handoffMs, selectionMove, stripMove } from '../src/render/selectionMove'
import { FLIGHT_MAX_MS, FLIGHT_MIN_MS, flightMs, zoomPathLength } from '../src/render/camera'
import { escapeStep } from '../src/ui/actions'
import { Selection, lockFollowBody, retarget } from '../src/ui/selection'

const ART_W = 427
const ART_H = 240
const TARGET = { basePx: 2.5, ringOuter: 0 }

describe('close lock zoom gate', () => {
  test('no body target keeps the free max at Z0', () => {
    expect(Z0).toBe(new Camera().maxZoom)
    expect(lockedMaxZoom(null, ART_W, ART_H)).toBe(Z0)
    const cam = new Camera()
    cam.maxZoom = lockedMaxZoom(null, ART_W, ART_H)
    cam.zoomAt(cam.viewW / 2, cam.viewH / 2, 1e6)
    expect(cam.zoom).toBe(Z0)
  })

  test('a planet target lifts the max to where the globe is its share of the deep end size', () => {
    const max = lockedMaxZoom(TARGET, ART_W, ART_H)
    expect(max).toBeGreaterThan(Z0)
    expect(Math.abs(bodyRadiusPx(TARGET.basePx, max) - deepEndPx(TARGET, ART_W, ART_H))).toBeLessThan(0.5)
    expect(deepEndPx(TARGET, ART_W, ART_H)).toBeGreaterThan(closeFillPx(ART_W, ART_H, 0) * endShare(TARGET.basePx))
    const cam = new Camera()
    cam.maxZoom = max
    cam.zoomAt(cam.viewW / 2, cam.viewH / 2, 1e9)
    expect(cam.zoom).toBe(max)
  })

  test('bodies end at sizes in the order of their true sizes, not one shared disc', () => {
    const ends = [0.5, 1.75, 3.7, 5, 10].map((basePx) => bodyRadiusPx(basePx, lockedMaxZoom({ basePx, ringOuter: 0 }, ART_W, ART_H)))
    for (let k = 1; k < ends.length; k++) {
      expect(ends[k]).toBeGreaterThan(ends[k - 1] + 5)
    }
    expect(ends[ends.length - 1] / ends[0]).toBeGreaterThan(3)
  })

  test('moons and rings fade in past Z0 on one ramp instead of dropping in', () => {
    expect(fadeIn(Z0)).toBe(0)
    expect(fadeIn(Z0 * 0.5)).toBe(0)
    expect(fadeIn(Z0 * 2)).toBe(1)
    let last = 0
    for (let z = Z0; z <= Z0 * 2; z += 10) {
      expect(fadeIn(z)).toBeGreaterThanOrEqual(last)
      last = fadeIn(z)
    }
  })

  test('the lock sets an explicit body follow on the selected body', () => {
    const selection = new Selection()
    selection.select(7)
    lockFollowBody(selection)
    expect(selection.following).toBe(true)
    expect(selection.followsBody).toBe(true)
  })

  test('wheel-in at the cap grows the pointed body, else the selected one, and nothing without either', () => {
    expect(wheelSubject({ factor: 1.25, zoom: Z0, deep: false, selected: 'sel', pointed: 'ptr' })).toBe('ptr')
    expect(wheelSubject({ factor: 1.25, zoom: Z0, deep: false, selected: 'sel', pointed: null })).toBe('sel')
    expect(wheelSubject({ factor: 1.25, zoom: Z0, deep: false, selected: null, pointed: 'ptr' })).toBe('ptr')
    expect(wheelSubject({ factor: 1.25, zoom: Z0, deep: false, selected: null, pointed: null })).toBeNull()
    expect(wheelSubject({ factor: 1.25, zoom: Z0, deep: true, selected: 'sel', pointed: 'ptr' })).toBeNull()
    expect(wheelSubject({ factor: 1.25, zoom: Z0 * 0.5, deep: false, selected: 'sel', pointed: 'ptr' })).toBeNull()
    expect(wheelSubject({ factor: 0.8, zoom: Z0, deep: false, selected: 'sel', pointed: 'ptr' })).toBeNull()
  })

  test('wheel-out below Z0 drops the lock and keeps the follow', () => {
    const selection = new Selection()
    selection.select(7)
    lockFollowBody(selection)
    expect(dropsLock(Z0 * 3, Z0 * 0.9, selection.followsBody)).toBe(true)
    selection.setFollowBody(false)
    expect(selection.following).toBe(true)
    expect(selection.followsBody).toBe(false)
  })

  test('a system-stop wheel-out below Z0 with a body follow is not a lock drop', () => {
    expect(dropsLock(Z0 * 0.5, Z0 * 0.4, true)).toBe(false)
    expect(dropsLock(Z0 * 3, Z0 * 3.1, true)).toBe(false)
  })
})

describe('close-up glide', () => {
  test('duration follows glide_ms times the clamped log ratio', () => {
    expect(glideDurationMs(1, 4, GLIDE_MS)).toBe(GLIDE_MS)
    expect(glideDurationMs(1, 64, GLIDE_MS)).toBeCloseTo(GLIDE_MS * 2, 6)
    expect(glideDurationMs(1, 1e9, GLIDE_MS)).toBeCloseTo(GLIDE_MS * 2.5, 6)
    expect(glideDurationMs(1e9, 1, GLIDE_MS)).toBeCloseTo(GLIDE_MS * 2.5, 6)
  })

  test('the on-screen offset of a moving target never grows during the glide', () => {
    const glide = new CloseGlide()
    const from = { x: 0, y: 0, zoom: 1 }
    glide.start(from, 40, -25, 8e4, 1000, GLIDE_MS)
    const span = glideDurationMs(1, 8e4, GLIDE_MS)
    let previous = Infinity
    for (let t = 0; t <= span + 200; t += 16) {
      const tx = 40 + 3 * Math.sin(t / 90)
      const ty = -25 + 2 * Math.cos(t / 70)
      const pose = glide.step(1000 + t, tx, ty)
      if (pose === null) {
        break
      }
      const offset = Math.hypot((tx - pose.x) * pose.zoom, (ty - pose.y) * pose.zoom)
      expect(offset).toBeLessThanOrEqual(previous + 1e-9)
      previous = offset
    }
    expect(glide.active).toBe(false)
  })

  test('the glide ends exactly on the target at the goal zoom', () => {
    const glide = new CloseGlide()
    glide.start({ x: 0, y: 0, zoom: 1 }, 5, 6, 3000, 0, GLIDE_MS)
    const last = glide.step(1e9, 5, 6)
    expect(last).toEqual({ x: 5, y: 6, zoom: 3000 })
    expect(glide.active).toBe(false)
  })

  test('reduced motion makes the close glide instant', () => {
    const glide = new CloseGlide()
    glide.setInstant(true)
    glide.start({ x: 0, y: 0, zoom: 1 }, 5, 6, 3000, 0, GLIDE_MS)
    expect(glide.step(1, 5, 6)).toEqual({ x: 5, y: 6, zoom: 3000 })
    expect(glide.active).toBe(false)
  })

  test('a lost body exits the lock only when the zoom is above Z0', () => {
    expect(lostBodyExit(true, false, Z0 * 10)).toBe(true)
    expect(lostBodyExit(true, false, Z0 * 0.5)).toBe(false)
    expect(lostBodyExit(true, true, Z0 * 10)).toBe(false)
    expect(lostBodyExit(false, false, Z0 * 10)).toBe(false)
  })
})

describe('family stop', () => {
  test('family zoom stays above Z0 for every planet size', () => {
    for (const base of [0.5, 1.5, 3, 6]) {
      expect(familyZoom(base, 0, ART_W, ART_H)).toBeGreaterThan(Z0)
      expect(familyZoom(base, 0.3, ART_W, ART_H)).toBeGreaterThan(Z0)
    }
  })
})

describe('Esc', () => {
  test('Esc order: settings, UI, help, log, close-up, follow, then deselect', () => {
    const steps: string[] = []
    let state = { helpOpen: true, logOpen: true, following: true, settingsOpen: true, uiHidden: true, closeUp: true }
    for (let k = 0; k < 7; k++) {
      const step = escapeStep(state)
      steps.push(step)
      if (step === 'closeSettings') state = { ...state, settingsOpen: false }
      else if (step === 'showUi') state = { ...state, uiHidden: false }
      else if (step === 'closeHelp') state = { ...state, helpOpen: false }
      else if (step === 'closeLog') state = { ...state, logOpen: false }
      else if (step === 'leaveCloseUp') state = { ...state, closeUp: false }
      else if (step === 'stopFollowing') state = { ...state, following: false }
    }
    expect(steps).toEqual(['closeSettings', 'showUi', 'closeHelp', 'closeLog', 'leaveCloseUp', 'stopFollowing', 'deselect'])
  })

  test('Esc from close-up returns to the system stop before dropping the follow', () => {
    expect(escapeStep({ helpOpen: false, logOpen: false, following: true, closeUp: true })).toBe('leaveCloseUp')
    expect(escapeStep({ helpOpen: false, logOpen: false, following: true, closeUp: false })).toBe('stopFollowing')
  })
})

describe('Esc at the system stop', () => {
  test('steps out before it stops following or deselects, and only once nothing above it is open', () => {
    const view = { helpOpen: false, logOpen: false, following: true, systemStop: true }
    expect(escapeStep(view)).toBe('stepOut')
    expect(escapeStep({ ...view, following: false })).toBe('stepOut')
    expect(escapeStep({ ...view, logOpen: true })).toBe('closeLog')
    expect(escapeStep({ ...view, closeUp: true })).toBe('leaveCloseUp')
    expect(escapeStep({ ...view, systemStop: false })).toBe('stopFollowing')
    expect(escapeStep({ ...view, systemStop: false, following: false })).toBe('deselect')
  })

  test('the system range is where systems are drawn, and Esc has a way out of it', () => {
    const camera = new Camera()
    camera.setView(427, 267)
    camera.maxZoom = 400
    camera.zoom = 5
    expect(camera.inSystemRange()).toBe(false)
    camera.zoom = 26
    expect(camera.inSystemRange()).toBe(true)
    camera.zoom = 130
    expect(camera.inSystemRange()).toBe(true)
  })
})

describe('picks in close-up travel to the new body', () => {
  test('a sibling pick in close-up is a travel, and glides whatever the framing', () => {
    const move = selectionMove({ sameSystem: true, following: true, followsBody: true, closeUp: true })
    expect(move).toBe('travel')
    expect(stripMove(move, false)).toBe('glide')
    expect(stripMove(move, true)).toBe('glide')
    expect(handoffMs(move)).toBeGreaterThan(0)
  })

  test('a pick in close-up travels across systems too', () => {
    expect(selectionMove({ sameSystem: false, following: true, followsBody: true, closeUp: true })).toBe('travel')
  })

  test('outside close-up the same-system rule is unchanged', () => {
    expect(selectionMove({ sameSystem: true, following: true, followsBody: true, closeUp: false })).toBe('transfer')
    expect(selectionMove({ sameSystem: true, following: true, followsBody: false, closeUp: false })).toBe('hold')
    expect(selectionMove({ sameSystem: false, following: true, followsBody: true })).toBe('legacy')
  })

  test('retargeting during a travel keeps the followed body until the new globe is reached', () => {
    const selection = new Selection()
    selection.select(7)
    lockFollowBody(selection)
    retarget(selection, 7, true, true)
    expect(selection.followsBody).toBe(true)
    expect(selection.id).toBe(7)
  })
})

describe('double-click frames', () => {
  test('a planet, moon or star is framed as Enter frames it, empty space backs out', () => {
    expect(doubleClickStep('planet')).toBe('frame')
    expect(doubleClickStep('moon')).toBe('frame')
    expect(doubleClickStep('star')).toBe('frame')
    expect(doubleClickStep('none')).toBe('back')
    expect(doubleClickStep('body')).toBe('ignore')
  })
})

describe('size law unchanged at and below Z0', () => {
  test('bodies keep their base radius up to Z0 and grow above it', () => {
    expect(bodyRadiusPx(3, Z0)).toBe(3)
    expect(bodyRadiusPx(3, 0.5 * Z0)).toBe(3)
    expect(bodyRadiusPx(3, 2 * Z0)).toBeCloseTo(6, 9)
  })
})

describe('focus switches start where the camera is', () => {
  test('the first step lands on the camera pose even when the goal moved since start', () => {
    const glide = new CloseGlide()
    const from = { x: 3, y: -2, zoom: 40 }
    glide.start(from, 10, 5, 4000, 500, GLIDE_MS)
    const first = glide.step(500, 13.5, 4.25)
    expect(first).not.toBeNull()
    expect(first!.x).toBeCloseTo(from.x, 9)
    expect(first!.y).toBeCloseTo(from.y, 9)
    expect(first!.zoom).toBeCloseTo(from.zoom, 9)
  })

  test('the eased glide advances monotonically toward the goal', () => {
    const glide = new CloseGlide()
    glide.start({ x: 0, y: 0, zoom: 10 }, 50, 0, 1000, 0, GLIDE_MS)
    const span = glideDurationMs(10, 1000, GLIDE_MS)
    let last = -Infinity
    for (let t = 0; t <= span; t += 16) {
      const pose = glide.step(t, 50, 0)
      expect(pose).not.toBeNull()
      expect(pose!.x).toBeGreaterThanOrEqual(last - 1e-9)
      last = pose!.x
    }
    last = glide.step(span, 50, 0)?.x ?? last
    expect(last).toBeCloseTo(50, 9)
  })

  test('stop changes take the shared flight pacing: calm, bounded, and longer for bigger zoom changes', () => {
    const familyToClose = flightMs(zoomPathLength(625, 25000))
    const systemToFamily = flightMs(zoomPathLength(40, 625))
    const systemToClose = flightMs(zoomPathLength(40, 25000))
    for (const ms of [familyToClose, systemToFamily, systemToClose]) {
      expect(ms).toBeGreaterThanOrEqual(FLIGHT_MIN_MS)
      expect(ms).toBeLessThanOrEqual(FLIGHT_MAX_MS)
    }
    expect(systemToClose).toBeGreaterThan(familyToClose)
    expect(flightMs(zoomPathLength(25000, 625))).toBeCloseTo(familyToClose, 9)
  })
})
