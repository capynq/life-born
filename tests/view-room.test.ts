import { describe, expect, test } from 'bun:test'
import { CloseUp, type FlightLink } from '../src/app/closeUp'
import { CloseTargets } from '../src/app/closeTargets'
import { ViewFit, inFollowBox } from '../src/app/viewFit'
import { ViewRoom } from '../src/app/viewRoom'
import { VIEW_ROOM } from '../src/app/viewRoom.constants'
import { ART_SCALE, COSMIC } from '../src/config'
import { Camera, FRAME_FRACTION, FollowCentre } from '../src/render/camera'
import { Z0, closeFillPx, closeFrameFor, closeFrameZoom, deepEndPx, shiftFrame, type CloseBody } from '../src/render/closeup'
import { frameFor, TOWN_ROWS } from '../src/render/closer/frame'
import { VIEW_H, VIEW_W } from '../src/render/closer/types'
import { ViewFraming } from '../src/render/framing'
import { Selection } from '../src/ui/selection'
import { SelectionControl } from '../src/app/selectionControl'
import { systemOfStar } from '../src/systems/seed'
import { systemReachWorld } from '../src/systems/reach'
import type { SystemSpec } from '../src/systems/types'

const W = 480
const H = 300
const COVER_CSS = 180
const COVER = COVER_CSS / ART_SCALE

function camera(): Camera {
  const c = new Camera()
  c.setView(W, H)
  c.setPeriod(3600)
  c.maxZoom = 25000
  c.place(100, 50, 4)
  return c
}

function room(c: Camera, over: { whole?: () => boolean; still?: () => boolean; selected?: () => boolean } = {}): ViewRoom {
  return new ViewRoom({ camera: c, whole: over.whole ?? (() => false), still: over.still ?? (() => true), selected: over.selected ?? (() => true) })
}

function covered(css = COVER_CSS): Camera {
  const c = camera()
  const r = room(c)
  r.coverBottom(css)
  r.step(0)
  return c
}

describe('the view centre above a card (LB-135)', () => {
  test('with nothing covered every number is the middle of the whole view', () => {
    const c = camera()
    room(c).step(0)
    expect([c.lift, c.covered, c.centreY, c.freeH]).toEqual([0, 0, H / 2, H])
    expect(c.worldToScreenY(61.7)).toBe((61.7 - c.y) * c.zoom + H / 2)
    expect(c.screenToWorldY(33.1)).toBe((33.1 - H / 2) / c.zoom + c.y)
  })

  test('the pose is the world point at the free centre, and screen and world go round trip', () => {
    const c = covered()
    expect(c.freeH).toBe(H - COVER)
    expect(c.worldToScreenX(c.x)).toBe(W / 2)
    expect(c.worldToScreenY(c.y)).toBeCloseTo((H - COVER) / 2, 9)
    for (const [sx, sy] of [[0, 0], [123.5, 77.25], [W, H]]) {
      expect(c.worldToScreenX(c.screenToWorldX(sx))).toBeCloseTo(sx, 9)
      expect(c.worldToScreenY(c.screenToWorldY(sy))).toBeCloseTo(sy, 9)
    }
  })

  test('the wheel keeps the point under the pointer, anywhere in the view', () => {
    const c = covered()
    for (const [sx, sy, factor] of [[30, 200, 1.25], [400, 10, 0.8], [W / 2, c.centreY, 1.25]]) {
      const before = { x: c.screenToWorldX(sx), y: c.screenToWorldY(sy) }
      c.zoomAt(sx, sy, factor)
      expect(c.worldToScreenX(before.x)).toBeCloseTo(sx, 9)
      expect(c.worldToScreenY(before.y)).toBeCloseTo(sy, 9)
    }
  })

  test('a follow keeps the body at the free centre while the centre moves, and the zoom stands', () => {
    const c = camera()
    const r = room(c, { still: () => false })
    const follow = new FollowCentre()
    follow.adopt('s1')
    r.coverBottom(COVER_CSS)
    for (let at = 0; at <= 400; at += 16) {
      r.step(at)
      follow.follow('s1', 210, -30, c, at)
      expect(c.worldToScreenY(-30)).toBeCloseTo(c.centreY, 9)
      expect(c.zoom).toBe(4)
    }
    expect(c.centreY).toBe((H - COVER) / 2)
  })

  test('universe, galaxy and system fits are taken in the free height', () => {
    const c = covered()
    const fit = new ViewFit({ camera: c, client: { latest: null }, worldScale: 1 })
    fit.set(W, H)
    expect(fit.artH()).toBe(H - COVER)
    expect(fit.fitZoom() * COSMIC.radius * 2).toBeLessThanOrEqual(c.freeH)
    expect(fit.galaxyFitZoom(150) * 150 * 2).toBeLessThanOrEqual(c.freeH)
    expect(c.systemViewZoom()).toBeLessThan(camera().systemViewZoom())
    expect(fit.viewMinPx()).toBe(H)
  })

  test('a body framed close up fits the free part', () => {
    const target = { basePx: 8, ringOuter: 0 }
    const zoom = closeFrameZoom(target, W, H - COVER)
    expect((target.basePx * zoom) / Z0).toBeLessThanOrEqual((H - COVER) / 2)
    expect(closeFillPx(W, H - COVER, 0)).toBeLessThan(closeFillPx(W, H, 0))
  })

  test('the close frame stands on the pixel the camera puts the same point on', () => {
    const c = covered()
    const frame = shiftFrame(closeFrameFor(0, 0, { dx: 0, dy: 0 }, c.zoom, W, H), W, H, 0, (c.y + 3 - c.y) * c.zoom - c.lift)
    expect(frame.viewCy).toBe(Math.round(c.worldToScreenY(c.y + 3)))
  })

  test('the follow box is round the free centre', () => {
    const c = covered()
    expect(inFollowBox(c, W / 2, c.centreY)).toBe(true)
    expect(inFollowBox(c, W / 2, c.freeH + 10)).toBe(false)
    expect(inFollowBox(camera(), W / 2, c.freeH + 10)).toBe(true)
  })

  test('the default framing keeps its zoom when a card opens or closes', () => {
    const c = camera()
    const size = new ViewFit({ camera: c, client: { latest: null }, worldScale: 0.5 })
    size.set(W, H)
    const galaxies = [{ cx: 0, cy: -400, radius: 100, count: 50 }, { cx: 0, cy: 400, radius: 100, count: 50 }]
    const framing = new ViewFraming(c, () => galaxies, (rows) => size.fitZoom(rows), null)
    framing.home()
    const zoom = c.zoom
    expect(zoom).toBeCloseTo(size.fitZoom(0), 9)
    const r = room(c)
    for (const cover of [COVER_CSS, 0]) {
      r.coverBottom(cover)
      r.step(0)
      for (let at = 16; at < 3000; at += 16) {
        framing.step(at, 'cosmos', false)
      }
      expect(c.zoom).toBeCloseTo(zoom, 9)
    }
  })

  test('the city picture keeps the rows a town fills in the free part and still reaches the bottom', () => {
    const plain = frameFor({ w: 1440, h: 900, dpr: 1 }, VIEW_W / 2, VIEW_H / 2)
    expect(frameFor({ w: 1440, h: 900, dpr: 1, free: 900 }, VIEW_W / 2, VIEW_H / 2)).toEqual(plain)
    const p = frameFor({ w: 1440, h: 900, dpr: 1, free: 720 }, VIEW_W / 2, VIEW_H / 2)
    const middle = p.top + (p.frame.oy + VIEW_H / 2) * p.scale
    expect(Math.abs(middle - 360)).toBeLessThanOrEqual(p.scale)
    expect(TOWN_ROWS * p.scale).toBeLessThanOrEqual(720)
    expect(p.top + p.frame.h * p.scale).toBeGreaterThanOrEqual(900)
  })
})

describe('the room a card takes', () => {
  test('a cover under the floor counts as none', () => {
    const c = covered(VIEW_ROOM.minCssPx - 1)
    expect([c.lift, c.covered]).toEqual([0, 0])
    expect(covered(VIEW_ROOM.minCssPx).covered).toBeCloseTo(VIEW_ROOM.minCssPx / ART_SCALE, 9)
  })

  test('the centre eases while the sizes settle at once, open and close', () => {
    const c = camera()
    const r = room(c, { still: () => false })
    r.coverBottom(COVER_CSS)
    r.step(1000)
    expect([c.lift, c.covered]).toEqual([0, COVER])
    r.step(1000 + VIEW_ROOM.easeMs / 2)
    expect(c.lift).toBeCloseTo(COVER / 4, 9)
    r.step(1000 + VIEW_ROOM.easeMs)
    expect(c.lift).toBe(COVER / 2)
    r.coverBottom(0)
    r.step(2000)
    expect([c.lift, c.covered]).toEqual([COVER / 2, 0])
    r.step(2000 + VIEW_ROOM.easeMs)
    expect(c.lift).toBe(0)
  })

  test('reduced motion moves at once', () => {
    const c = covered()
    expect(c.lift).toBe(COVER / 2)
  })

  test('the opening, the finale and a hidden UI use the whole screen', () => {
    const c = camera()
    let whole = true
    const r = room(c, { whole: () => whole })
    r.coverBottom(COVER_CSS)
    r.step(0)
    expect([c.lift, c.covered]).toEqual([0, 0])
    whole = false
    r.step(16)
    expect(c.covered).toBe(COVER)
  })

  test('a cover never takes more than half of the view', () => {
    expect(covered(10000).covered).toBe(H * VIEW_ROOM.maxShare)
  })
})

describe('a cover never changes the zoom of a body held close', () => {
  const BODY: CloseBody = { starId: 7, planetIndex: null, moonIndex: null }
  const TARGET = { basePx: 8, ringOuter: 0 }

  function rig(c: Camera) {
    const selection = new Selection()
    selection.select(BODY.starId)
    selection.toggleFollow(true)
    const selector = { bodyOfSelection: () => BODY }
    const closeUp = new CloseUp({ seed: 1, client: { latest: null }, camera: c, intake: { drawn: null }, selection, selector: selector as never, lookup: {} as never, clouds: () => false, flight: { busy: () => false } as FlightLink, artW: () => W, artH: () => H - c.covered, viewMinPx: () => H, centres: () => [], blocked: () => {}, now: () => 0 })
    closeUp.targets.targetOf = () => TARGET
    return closeUp
  }

  test('a star at its closest stop stays there when the card opens, and cannot go further', () => {
    const c = camera()
    const closeUp = rig(c)
    closeUp.syncMaxZoom()
    const stop = c.maxZoom
    c.zoomTo(stop)
    const r = room(c)
    r.coverBottom(COVER_CSS * 1.5)
    r.step(0)
    expect(deepEndPx(TARGET, W, c.freeH)).toBeLessThan(deepEndPx(TARGET, W, H))
    closeUp.syncMaxZoom()
    expect(c.zoom).toBe(stop)
    expect(c.maxZoom).toBe(stop)
    c.zoomAt(W / 2, c.centreY, 2)
    expect(c.zoom).toBe(stop)
  })

  test('with the card up the wheel stops where the body fits the free part', () => {
    const c = covered()
    c.zoomTo(Z0 * 2)
    rig(c).syncMaxZoom()
    expect((TARGET.basePx * c.maxZoom) / Z0).toBeLessThanOrEqual(c.freeH)
  })

  test('the cap is the free one for CloseTargets itself', () => {
    const c = covered()
    const targets = new CloseTargets({ camera: c, artW: () => W, artH: () => H - c.covered } as never)
    targets.targetOf = () => TARGET
    expect((TARGET.basePx * targets.maxOf(BODY)) / Z0).toBe(deepEndPx(TARGET, W, H - COVER))
  })
})

describe('a flight from nothing is sized for the card it is about to open (LB-135)', () => {
  const H_800 = 800 / ART_SCALE
  const BAR = 58 / ART_SCALE

  /* The widest of the first 2000 systems whose frame is set by its reach, not held open by a tight inner gap. */
  const wideSystem = (): SystemSpec => systemOfStar(1, 1137)

  function rig(): { c: Camera; r: ViewRoom; selected: { on: boolean } } {
    const c = new Camera()
    c.setView(1280 / ART_SCALE, H_800)
    c.maxZoom = 25000
    const selected = { on: false }
    return { c, r: room(c, { still: () => false, selected: () => selected.on }), selected }
  }

  test('the first fit of a session leaves a wide system above the card', () => {
    const { c, r, selected } = rig()
    const spec = wideSystem()
    r.step(0)
    selected.on = true
    r.expect()
    const zoom = c.systemFrameZoom(spec)
    expect(c.freeH).toBeCloseTo(H_800 - VIEW_ROOM.firstCoverCss / ART_SCALE, 9)
    expect(systemReachWorld(spec) * zoom).toBeCloseTo(FRAME_FRACTION * c.freeH, 6)
    r.step(16)
    r.coverBottom(VIEW_ROOM.firstCoverCss)
    r.step(32)
    r.step(1000)
    const bottom = c.centreY + systemReachWorld(spec) * zoom
    const cardTop = H_800 - BAR - VIEW_ROOM.firstCoverCss / ART_SCALE
    expect(bottom).toBeLessThan(cardTop)
    const full = (FRAME_FRACTION * H_800) / systemReachWorld(spec)
    expect(c.centreY + systemReachWorld(spec) * full).toBeGreaterThan(cardTop)
  })

  test('the last real cover is the one planned with', () => {
    const { c, r, selected } = rig()
    selected.on = true
    r.coverBottom(210)
    r.coverBottom(0)
    r.step(0)
    r.expect()
    expect(c.covered).toBeCloseTo(210 / ART_SCALE, 9)
  })

  test('a card that is up is left as it is', () => {
    const { c, r, selected } = rig()
    selected.on = true
    r.coverBottom(150)
    r.step(0)
    r.expect()
    r.step(16)
    expect(c.covered).toBeCloseTo(150 / ART_SCALE, 9)
  })

  test('a real cover that differs is taken up in the same move', () => {
    const { c, r, selected } = rig()
    r.step(0)
    selected.on = true
    r.expect()
    r.step(10)
    r.step(26)
    const before = c.lift
    r.coverBottom(216)
    r.step(42)
    expect(c.lift).toBeCloseTo(before, 6)
    let last = c.lift
    for (let at = 58; at <= 400; at += 16) {
      r.step(at)
      expect(c.lift).toBeGreaterThanOrEqual(last)
      last = c.lift
    }
    expect(last).toBeCloseTo(216 / ART_SCALE / 2, 9)
    expect(c.zoom).toBe(1)
  })

  test('a selection dropped before its card opened leaves nothing covered', () => {
    const { c, r, selected } = rig()
    r.step(0)
    selected.on = true
    r.expect()
    selected.on = false
    r.step(16)
    r.step(1000)
    expect([c.covered, c.lift]).toEqual([0, 0])
  })

  test('a card that never comes leaves nothing covered', () => {
    const { c, r, selected } = rig()
    r.step(0)
    selected.on = true
    r.expect()
    for (let at = 16; at < 2000; at += 16) {
      r.step(at)
    }
    expect([c.covered, c.lift]).toEqual([0, 0])
  })

  test('a reset with a card open frames for the screen it leaves, and the zoom holds as the card closes', () => {
    const c = camera()
    const size = new ViewFit({ camera: c, client: { latest: null }, worldScale: 0.5 })
    size.set(W, H)
    const galaxies = [{ cx: 0, cy: -400, radius: 100, count: 50 }, { cx: 0, cy: 400, radius: 100, count: 50 }]
    const framing = new ViewFraming(c, () => galaxies, (rows) => size.fitZoom(rows), null)
    const r = room(c)
    r.coverBottom(COVER_CSS)
    r.step(0)
    framing.home(0)
    const zoom = c.zoom
    expect(zoom).toBeCloseTo(size.fitZoom(0), 9)
    r.coverBottom(0)
    r.step(16)
    for (let at = 32; at < 3000; at += 16) {
      framing.step(at, 'cosmos', false)
    }
    expect(c.zoom).toBeCloseTo(zoom, 9)
  })

  test('every way of selecting says that a card is about to open', () => {
    let opened = 0
    const planet = { index: 0, name: 'b' }
    const selector = new SelectionControl({
      model: new Selection(),
      galaxyWatch: { sel: null, drop: () => {}, select: () => {}, setFollowing: () => {} } as never,
      milestones: { markDone: () => {} },
      lookup: { systemAround: () => ({ planets: [planet] }) } as never,
      names: { endingOf: () => undefined },
      client: { latest: null },
      now: () => 0,
    })
    selector.onSelect = () => {
      opened++
    }
    selector.selectStar(7)
    selector.selectPlanet(7, 0, 'b')
    selector.selectMoon(7, 0, 0)
    selector.selectComet(7, 0, 3)
    selector.selectGalaxy(2)
    expect(opened).toBe(5)
    selector.clear('test')
    expect(opened).toBe(5)
  })
})
