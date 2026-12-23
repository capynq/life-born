import { describe, expect, test } from 'bun:test'
import { cosmicHubble, cosmicScale } from '../src/features/cosmos'
import { Camera } from '../src/render/camera'
import { COOL_S, DARK_AGES_TEXT, FIRST_LIGHT_PEAK, FIRST_LIGHT_S, REDSHIFT_CAP, darkAgesLine, firstLightAlpha, firstLightLines, firstLightPose, redshiftTint, type FirstLightPose } from '../src/render/opening'
import { CloudLayer } from '../src/render/cloudLayer'
import { SceneRenderer } from '../src/render/scene'
import { MESSAGE_TEXT } from '../src/ui/messages'
import { CONTROLS, LEGEND } from '../src/ui/help'
import { SCALE_TIP, scaleReadout } from '../src/ui/hud'
import { Milestones } from '../src/ui/milestones'
import { ToastPolicy } from '../src/ui/toastPolicy'
import { BIG_BANG } from '../src/ui/titleCard'
import type { BodyView } from '../src/render/view'
import type { Galaxy } from '../src/galaxies/tracker'
import { Kind } from '../src/sim/bodies'

function fnv(bytes: Uint8Array | Uint8ClampedArray | string): number {
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes
  let h = 0x811c9dc5
  for (let i = 0; i < data.length; i++) {
    h ^= data[i]
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

const xs = [-60, -20, 10, 40, 70, 25, -35, 5, 300, -210, 95, 120, 30, -15, 55, -80, 12, 44]
const ys = [-30, 20, -10, 35, 5, -45, 50, 60, -40, 80, -130, 150, 90, -70, -20, 10, 66, -55]
const n = xs.length
const view: BodyView = {
  count: n,
  kind: Array.from({ length: n }, (_, i) => (i % 4 === 3 ? Kind.Planet : i >= 12 ? Kind.Dust : Kind.Star)),
  x: Float64Array.from(xs),
  y: Float64Array.from(ys),
  radius: Float64Array.from(xs.map((_, i) => 1.2 + (i % 3) * 0.4)),
  mass: Float64Array.from(xs.map((_, i) => 6 + i * 2)),
  id: Float64Array.from(xs.map((_, i) => i + 1)),
  flags: Float64Array.from(xs.map(() => 0)),
}
const galaxy: Galaxy = {
  uid: 1, name: 'Testia', tag: 'T', anchorId: 1, count: 8, members: new Set<number>(), cx: 0, cy: 0, vx: 0, vy: 0,
  stellarMass: 3000, stars: 8, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, radius: 120, morph: 'DISC', vOverSigma: 1,
  axisRatio: 1, size: 'STANDARD', established: true,
}
const far: Galaxy = { ...galaxy, uid: 2, cx: 400, cy: -250, radius: 90, morph: 'ELLIPTICAL' }

function camera(zoom: number): Camera {
  const cam = new Camera()
  cam.setView(240, 160)
  cam.zoom = zoom
  cam.x = 12
  cam.y = -7
  return cam
}

describe('cosmos opening', () => {
  test('the dark-ages hint shows after the glow and before the first star', () => {
    expect(darkAgesLine(COOL_S - 1, false)).toBeNull()
    expect(darkAgesLine(COOL_S, false)).toEqual({ text: DARK_AGES_TEXT, prompt: false })
    expect(darkAgesLine(40, false)).not.toBeNull()
    expect(darkAgesLine(70, true)).toBeNull()
    expect(DARK_AGES_TEXT).toBe('The dark ages — gravity gathers gas into a cosmic web. The first stars are coming. Worlds and life come later.')
  })

  test('first light toasts once', () => {
    const lines: string[] = []
    const milestones = new Milestones((kind) => {
      lines.push(...firstLightLines(kind).map((m) => m.text))
    })
    expect(milestones.has('star')).toBe(false)
    milestones.notify('star', 1000)
    milestones.notify('star', 2000)
    milestones.notify('star', 3000)
    expect(lines).toEqual(['First light · the first star is born'])
    expect(milestones.has('star')).toBe(true)
    expect(firstLightLines('galaxy')).toEqual([])
  })

  test('first light glow rises over about 1 s, peaks, and eases out by 4.5 s, following the star', () => {
    const curve = [0, 0.3, 0.6, 1.2, 2.5, 4, 4.4, 4.5].map((t) => firstLightAlpha(t))
    expect(curve[0]).toBe(0)
    expect(curve[1]).toBeLessThan(curve[2])
    expect(curve[3]).toBeCloseTo(FIRST_LIGHT_PEAK, 6)
    expect(FIRST_LIGHT_S).toBe(4.5)
    for (let k = 4; k < curve.length; k++) {
      expect(curve[k]).toBeLessThanOrEqual(curve[k - 1] + 1e-9)
    }
    expect(firstLightAlpha(4.5)).toBe(0)
    expect(firstLightAlpha(5)).toBe(0)

    const frame = { count: 2, id: [7, 9], x: [40, 300], y: [-20, 80], period: 0 }
    const mark = { id: 7, born: 10, x: 0, y: 0 }
    const start = firstLightPose(mark, 10.3, frame, 12, -7)
    expect(start?.x).toBe(40)
    expect(start?.y).toBe(-20)
    expect(start?.age).toBeCloseTo(0.3, 9)
    frame.x[0] = 55
    expect(firstLightPose(mark, 10.5, frame, 12, -7)?.x).toBe(55)
    expect(firstLightPose(mark, 14.6, frame, 12, -7)).toBeNull()
    expect(firstLightPose(null, 10, frame, 0, 0)).toBeNull()
    const wrapped = firstLightPose({ id: 1, born: 0, x: 980, y: 0 }, 0.5, { count: 0, id: [], x: [], y: [], period: 1000 }, -10, 0)
    expect(wrapped?.x).toBe(-20)

    const spotAt = (cam: Camera, pose: FirstLightPose) => {
      const scene = new SceneRenderer(240, 160, 3)
      scene.draw(view, cam, { epoch: 'cosmos', time: 2, realTime: 1, showDarkMatter: false, firstLight: pose })
      const { spot, spotWidth, spotHeight } = scene.clouds
      let best = 0
      let at = 0
      for (let i = 0; i < spotWidth * spotHeight; i++) {
        if (spot[i * 4 + 3] > best) {
          best = spot[i * 4 + 3]
          at = i
        }
      }
      return { x: at % spotWidth, y: Math.floor(at / spotWidth), alpha: best / 255, has: scene.clouds.hasSpot }
    }
    const pose: FirstLightPose = { x: 40, y: -20, age: 1.2 }
    const left = camera(0.9)
    const right = camera(0.9)
    right.x = 60
    const a = spotAt(left, pose)
    const b = spotAt(right, pose)
    expect(a.has).toBe(true)
    expect(a.alpha).toBeGreaterThan(0.45)
    expect(Math.abs(a.x + 0.5 - left.worldToScreenX(40))).toBeLessThan(1)
    expect(Math.abs(a.y + 0.5 - left.worldToScreenY(-20))).toBeLessThan(1)
    expect(Math.abs(b.x + 0.5 - right.worldToScreenX(40))).toBeLessThan(1)
    expect(b.x).not.toBe(a.x)
  })

  test('the cosmic web threads join neighbouring knots only where the density bridges them', () => {
    const cloudsAt = (blobs: [number, number][]) => {
      const layer = new CloudLayer()
      layer.ensure(240, 160)
      layer.clear()
      layer.setLevel('normal')
      for (const [x, y] of blobs) {
        layer.depositBlob(x, y, 6, 0.62, 0.6, 0.98, 1)
      }
      layer.finish()
      return layer
    }
    const alphaAt = (layer: CloudLayer, x: number, y: number) => layer.rgba[(y * layer.width + x) * 4 + 3]
    const bridged = cloudsAt([[10, 10], [24, 10]])
    const apart = cloudsAt([[10, 10], [60, 30]])
    expect(alphaAt(bridged, 17, 10)).toBeGreaterThan(alphaAt(bridged, 17, 30))
    expect(alphaAt(bridged, 17, 10)).toBeGreaterThan(alphaAt(apart, 17, 10))
    expect(alphaAt(bridged, 17, 10)).toBeLessThan(90)
  })

  test('the scale readout matches a(t)', () => {
    for (const t of [0, 30, 55, 300, 2400]) {
      const a = cosmicScale(t)
      expect(scaleReadout(a)).toBe(`Space ×${a.toFixed(1)}`)
    }
    expect(scaleReadout(cosmicScale(55))).toBe('Space ×1.1')
    expect(scaleReadout(cosmicScale(0))).toBe('Space ×1.0')
    expect(SCALE_TIP).toBe('How much the universe has stretched since the Big Bang')
  })

  test('redshift tint grows with distance and is zero at the centre', () => {
    const speed = cosmicHubble(300) * cosmicScale(300)
    expect(redshiftTint(0, speed)).toBe(0)
    expect(redshiftTint(300, speed)).toBeLessThan(0.1)
    expect(redshiftTint(900, speed)).toBeLessThan(redshiftTint(1800, speed))
    expect(redshiftTint(1800, speed)).toBeGreaterThan(0.15)
    expect(redshiftTint(1e6, speed)).toBe(REDSHIFT_CAP)
  })

  test('cosmos off: the help rows and scene are unchanged', () => {
    expect(CONTROLS.some((entry) => ['Space ×1.3', 'Afterglow', 'Fate'].includes(entry.keys))).toBe(false)
    expect(fnv(JSON.stringify(CONTROLS))).toBe(3821827574)
    expect(fnv(JSON.stringify(LEGEND))).toBe(942944450)
    const expected: [string, string, number, number, number][] = [
      ['off', 'zoom 0.5', 2560418748, 2166136261, 2166136261],
      ['normal', 'zoom 0.5', 4283381967, 3543839899, 241023941],
      ['normal', 'zoom 0.9', 2781401083, 4165595850, 241023941],
      ['normal', 'zoom 1.6', 130714068, 3261012660, 241023941],
      ['vivid', 'zoom 1.6', 130714068, 1078933192, 241023941],
    ]
    const galaxies = [galaxy, far]
    const zooms: Record<string, number> = { 'zoom 0.5': 0.5, 'zoom 0.9': 0.9, 'zoom 1.6': 1.6 }
    for (const [level, zoomName, pixels, rgba, shade] of expected) {
      const scene = new SceneRenderer(240, 160, 3)
      scene.cloudLevel = level as 'off' | 'normal' | 'vivid'
      scene.draw(view, camera(zooms[zoomName]), { epoch: 'cosmos', time: 0, realTime: 0.7, showDarkMatter: false, galaxies, darkAges: true })
      expect(fnv(scene.fb.pixels)).toBe(pixels)
      expect(fnv(scene.clouds.rgba)).toBe(rgba)
      expect(fnv(scene.clouds.shade)).toBe(shade)
    }
  })

  test('the Big Bang texts say space stretches', () => {
    const bang = { type: 'bang', time: 0, count: 1 } as const
    const toast = new ToastPolicy().logOnly(bang, 0)[0].text
    for (const text of [BIG_BANG.sub, toast]) {
      expect(text).toContain('stretch')
      expect(text).not.toContain('outward')
    }
    expect(toast).toBe(MESSAGE_TEXT.bang())
  })
})
