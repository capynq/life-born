import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { AUTO_FRAME_EASE_MS, AutoFrame, ViewFraming, galaxiesOnScreen, galaxyFramePose, keepSavedView, framedGalaxies, type FrameGalaxy, type FrameView } from '../src/render/framing'
import { DEFAULT_SPEED, RESUME_SPEED_MAX, resumeSpeed } from '../src/ui/speed'
import { awayNote, emptyTally } from '../src/save/away'
import { nearImage } from '../src/render/period'

const PERIOD = 4000
const VIEW: FrameView = { viewW: 1280, viewH: 800, minZoom: 1280 / PERIOD, maxZoom: 300, period: PERIOD }

const GALAXIES: FrameGalaxy[] = [
  { cx: -900, cy: 300, radius: 60 },
  { cx: 700, cy: -450, radius: 90 },
  { cx: 150, cy: 820, radius: 40 },
  { cx: -300, cy: -700, radius: 70 },
]

describe('reset view frames the established galaxies', () => {
  test('every galaxy ends up on screen with a margin, inside the zoom range', () => {
    const pose = galaxyFramePose(GALAXIES, VIEW)
    expect(pose).not.toBeNull()
    expect(pose!.zoom).toBeGreaterThanOrEqual(VIEW.minZoom)
    expect(pose!.zoom).toBeLessThanOrEqual(VIEW.maxZoom)
    expect(galaxiesOnScreen(GALAXIES, pose!, VIEW)).toBe(GALAXIES.length)
    for (const g of GALAXIES) {
      const x = (nearImage(g.cx, pose!.x, PERIOD) - pose!.x) * pose!.zoom + VIEW.viewW / 2
      const y = (nearImage(g.cy, pose!.y, PERIOD) - pose!.y) * pose!.zoom + VIEW.viewH / 2
      expect(x - g.radius * pose!.zoom).toBeGreaterThan(0)
      expect(x + g.radius * pose!.zoom).toBeLessThan(VIEW.viewW)
      expect(y - g.radius * pose!.zoom).toBeGreaterThan(0)
      expect(y + g.radius * pose!.zoom).toBeLessThan(VIEW.viewH)
    }
  })

  test('a fixed framing loses the galaxies as the box grows, the fitted one does not', () => {
    const grown = GALAXIES.map((g) => ({ ...g, cx: g.cx * 2.8, cy: g.cy * 2.8, radius: g.radius * 2.8 }))
    const view = { ...VIEW, period: PERIOD * 2.8, minZoom: 1280 / (PERIOD * 2.8) }
    const fixed = { x: 0, y: 0, zoom: 0.5 }
    expect(galaxiesOnScreen(grown, fixed, view)).toBeLessThan(grown.length)
    expect(galaxiesOnScreen(grown, galaxyFramePose(grown, view)!, view)).toBe(grown.length)
  })

  test('a cluster across the box edge is framed whole, not split to the far sides', () => {
    const edge: FrameGalaxy[] = [
      { cx: PERIOD / 2 - 100, cy: 0, radius: 30 },
      { cx: -PERIOD / 2 + 120, cy: 40, radius: 30 },
    ]
    const pose = galaxyFramePose(edge, VIEW)!
    expect(pose.zoom).toBeGreaterThan(2)
    expect(galaxiesOnScreen(edge, pose, VIEW)).toBe(2)
  })

  test('a single galaxy is capped at the camera max zoom and an empty list gives no pose', () => {
    const tiny = galaxyFramePose([{ cx: 5, cy: 5, radius: 1e-6 }], VIEW)!
    expect(tiny.zoom).toBe(VIEW.maxZoom)
    expect(galaxyFramePose([], VIEW)).toBeNull()
  })

  test('the zoom never goes below the camera floor even when the galaxies spread over the whole box', () => {
    const spread: FrameGalaxy[] = [
      { cx: -PERIOD / 2 + 10, cy: 0, radius: PERIOD / 4 },
      { cx: 0, cy: PERIOD / 2 - 10, radius: PERIOD / 4 },
      { cx: PERIOD / 4, cy: -PERIOD / 4, radius: PERIOD / 4 },
    ]
    expect(galaxyFramePose(spread, VIEW)!.zoom).toBeGreaterThanOrEqual(VIEW.minZoom)
  })

  test('without a periodic box the plain mean and bounding box are used', () => {
    const flat = { ...VIEW, period: 0 }
    const pose = galaxyFramePose([{ cx: 0, cy: 0, radius: 10 }, { cx: 100, cy: 0, radius: 10 }], flat)!
    expect(pose.x).toBeCloseTo(50, 9)
    expect(pose.y).toBeCloseTo(0, 9)
  })

  test('only established galaxies with members count', () => {
    const list = [
      { cx: 0, cy: 0, radius: 5, count: 50, established: true },
      { cx: 1, cy: 1, radius: 5, count: 2, established: true },
      { cx: 2, cy: 2, radius: 5, count: 50, established: false },
      { cx: 3, cy: 3, radius: 0, count: 50 },
      { cx: 4, cy: 4, radius: 5, count: 50 },
    ]
    expect(framedGalaxies(list, 8).map((g) => g.cx)).toEqual([0, 4])
  })
})

describe('the default framing keeps up while the camera is untouched', () => {
  test('easing converges on the target in a few time constants and settles exactly', () => {
    const auto = new AutoFrame()
    const target = galaxyFramePose(GALAXIES, VIEW)!
    let pose = { x: 0, y: 0, zoom: 0.4 }
    for (let t = 0; t < AUTO_FRAME_EASE_MS * 12; t += 16) {
      pose = auto.ease(pose, target, 16, VIEW)
    }
    expect(pose.zoom).toBe(target.zoom)
    expect(nearImage(pose.x, target.x, PERIOD)).toBeCloseTo(target.x, 9)
  })

  test('each frame moves a fraction of the way, never overshooting', () => {
    const auto = new AutoFrame()
    const target = { x: 100, y: -50, zoom: 0.2 }
    let pose = { x: 0, y: 0, zoom: 0.4 }
    let last = Infinity
    for (let t = 0; t < 4000; t += 16) {
      pose = auto.ease(pose, target, 16, VIEW)
      const gap = Math.hypot(pose.x - target.x, pose.y - target.y)
      expect(gap).toBeLessThanOrEqual(last)
      expect(pose.zoom).toBeGreaterThanOrEqual(target.zoom)
      last = gap
    }
  })

  test('the player releases it and reset view engages it again', () => {
    const auto = new AutoFrame()
    expect(auto.active).toBe(true)
    auto.release()
    expect(auto.active).toBe(false)
    auto.engage()
    expect(auto.active).toBe(true)
  })
})

describe('resuming a saved view', () => {
  test('a saved pose that shows a galaxy is kept', () => {
    const pose = galaxyFramePose(GALAXIES, VIEW)!
    expect(keepSavedView(pose, false, GALAXIES, VIEW)).toBe(true)
  })

  test('an empty saved pose with no selection is re-framed', () => {
    const void_ = { x: 60000, y: 60000, zoom: 5 }
    expect(galaxiesOnScreen(GALAXIES, void_, { ...VIEW, period: 0 })).toBe(0)
    expect(keepSavedView(void_, false, GALAXIES, { ...VIEW, period: 0 })).toBe(false)
  })

  test('a saved selection keeps the pose even when no galaxy is in view', () => {
    expect(keepSavedView({ x: 60000, y: 60000, zoom: 5 }, true, GALAXIES, { ...VIEW, period: 0 })).toBe(true)
  })

  test('the box wraps a saved pose to the galaxies near it', () => {
    const wrapped = { x: GALAXIES[0].cx + PERIOD * 3, y: GALAXIES[0].cy, zoom: 1 }
    expect(galaxiesOnScreen(GALAXIES, wrapped, VIEW)).toBeGreaterThanOrEqual(1)
  })
})

describe('resuming the saved speed', () => {
  test('4x or slower comes back as saved', () => {
    for (const rate of [0.25, 0.5, 1, 2, RESUME_SPEED_MAX]) {
      expect(resumeSpeed(rate)).toBe(rate)
    }
  })

  test('a universe saved paused comes back paused, not at the slowest rung', () => {
    expect(resumeSpeed(0)).toBe(0)
  })

  test('anything faster comes back at 1x', () => {
    for (const rate of [8, 16, 32, 64]) {
      expect(resumeSpeed(rate)).toBe(DEFAULT_SPEED)
    }
  })

  test('the welcome-back note says so only when the speed was changed', () => {
    const base = { nowMs: 0, savedAt: 0, summary: { simTime: 100, epochTime: 100, stars: 1, galaxies: 1, habitable: 0, yourStars: 0, heading: 'h' }, tally: emptyTally(0), stories: [] }
    expect(awayNote({ ...base, savedSpeed: 64 }).lines).toContain('It resumes at 1 SEC = 2.8 MYR, not the 1 SEC = 180 MYR you left it at.')
    expect(awayNote({ ...base, savedSpeed: 64 }).lines.join(' ')).not.toContain('×')
    expect(awayNote({ ...base, savedSpeed: 4 }).lines.join(' ')).not.toContain('resumes at')
    expect(awayNote(base).lines.join(' ')).not.toContain('resumes at')
    expect(awayNote({ ...base, savedSpeed: 0 }).lines.join(' ')).toContain('resumes paused')
    expect(awayNote({ ...base, savedSpeed: 1 }).lines.join(' ')).not.toContain('resumes paused')
  })
})

describe('the framing controller on a camera', () => {
  const listed = GALAXIES.map((g) => ({ ...g, count: 100, established: true }))

  function rig(resumeSelected: boolean | null = null): { camera: Camera; framing: ViewFraming } {
    const camera = new Camera()
    camera.setView(1280, 800)
    camera.setPeriod(PERIOD)
    camera.maxZoom = 300
    const framing = new ViewFraming(camera, () => listed, () => 0.2, resumeSelected)
    return { camera, framing }
  }

  function seen(camera: Camera): number {
    return galaxiesOnScreen(GALAXIES, camera.pose(), { viewW: 1280, viewH: 800, minZoom: camera.minZoom, maxZoom: 300, period: PERIOD })
  }

  test('home frames every galaxy and an untouched camera keeps them in view as they move apart', () => {
    const { camera, framing } = rig()
    framing.home()
    expect(seen(camera)).toBe(GALAXIES.length)
    listed.forEach((g, i) => {
      g.cx = GALAXIES[i].cx * 1.9
      g.cy = GALAXIES[i].cy * 1.9
      g.radius = GALAXIES[i].radius * 1.9
    })
    camera.setPeriod(PERIOD * 1.9)
    for (let at = 16; at < 12000; at += 16) {
      framing.step(at, 'cosmos', false)
    }
    expect(galaxiesOnScreen(listed, camera.pose(), { viewW: 1280, viewH: 800, minZoom: camera.minZoom, maxZoom: 300, period: PERIOD * 1.9 })).toBe(GALAXIES.length)
    listed.forEach((g, i) => {
      g.cx = GALAXIES[i].cx
      g.cy = GALAXIES[i].cy
      g.radius = GALAXIES[i].radius
    })
  })

  test('a flight, a follow or any busy frame hands the camera to the player for good', () => {
    const { camera, framing } = rig()
    framing.home()
    framing.step(16, 'cosmos', true)
    const pose = camera.pose()
    camera.setPeriod(PERIOD)
    for (let at = 32; at < 6000; at += 16) {
      framing.step(at, 'cosmos', false)
    }
    expect(camera.pose()).toEqual(pose)
  })

  test('release stops the easing until home engages it again', () => {
    const { camera, framing } = rig()
    framing.home()
    framing.release()
    camera.zoom = 0.9
    framing.step(16, 'cosmos', false)
    expect(camera.zoom).toBe(0.9)
    framing.home()
    expect(camera.zoom).not.toBe(0.9)
  })

  test('a resumed view with no galaxy and no selection is framed like home, one with a selection is kept', () => {
    const lost = rig(false)
    lost.camera.setPose({ x: 90000, y: 90000, zoom: 5 })
    lost.camera.setPeriod(0)
    lost.framing.step(16, 'cosmos', false)
    expect(lost.camera.zoom).not.toBe(5)

    const kept = rig(true)
    kept.camera.setPose({ x: 90000, y: 90000, zoom: 5 })
    kept.camera.setPeriod(0)
    kept.framing.step(16, 'cosmos', false)
    expect(kept.camera.zoom).toBe(5)
  })

  test('a resumed view waits for the first frame before it is judged', () => {
    const waiting = rig(false)
    waiting.camera.setPose({ x: 90000, y: 90000, zoom: 5 })
    waiting.camera.setPeriod(0)
    waiting.framing.step(16, null, false)
    expect(waiting.camera.zoom).toBe(5)
  })
})
