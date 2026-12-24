import { describe, expect, test } from 'bun:test'
import { readCrowd } from '../src/app/galaxyReader'
import { ViewPhase, type ViewPhaseDeps } from '../src/app/phases/viewPhase'
import type { TickContext } from '../src/app/tickContext'
import type { HaloRow } from '../src/galaxies/haloRows'
import type { Galaxy } from '../src/galaxies/tracker'
import { Camera } from '../src/render/camera'
import { CloudLayer } from '../src/render/cloudLayer'
import { Framebuffer } from '../src/render/framebuffer'
import { MARK_OLD, MARK_YOUNG, MOTES_OLD, MOTES_YOUNG } from '../src/render/galaxyBody.constants'
import { HALO_REACH } from '../src/render/galaxyForm.constants'
import { GalaxyForms, type GalaxyEdge } from '../src/render/galaxyFormDraw'
import { crowdOf } from '../src/render/galaxyCrowd'
import { LitMark } from '../src/render/galaxyMark'
import type { GalaxyReading } from '../src/render/galaxyReading'
import { C } from '../src/render/palette'
import { SceneRenderer, type SceneState } from '../src/render/scene'
import { Kind } from '../src/sim/bodies'

const W = 480
const H = 300
const DIM = new Set<number>([MARK_OLD, MARK_YOUNG, ...MOTES_OLD, ...MOTES_YOUNG])

const galaxyOf = (uid: number, cx: number, stars = 60): Galaxy => ({
  uid, key: uid, name: `G${uid}`, tag: 'T', anchorId: uid, count: stars, members: new Set(Array.from({ length: stars }, (_, k) => uid * 1000 + k)), cx, cy: 0, vx: 0, vy: 0, stellarMass: 1200, stars, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0,
  radius: 90, morph: 'SPIRAL', vOverSigma: 1, axisRatio: 0.9, size: 'STANDARD', established: true,
})
const haloOf = (uid: number, x: number, r: number): HaloRow => ({ uid, anchorId: uid, x, y: 0, mass: 5000, rt: r / HALO_REACH, stellarMass: 1200, centralHoleId: -1 })
const DISC: GalaxyReading = { spin: 1, life: 0.9, clump: 0, age: 0.2, heavy: 0.6, omega: 0.02, xx: 1, yy: 1, xy: 0, feed: 0, jet: false, axis: 0 }
const BALL: GalaxyReading = { ...DISC, spin: 0, life: 0, age: 1 }
const LUMPS: GalaxyReading = { ...DISC, spin: 0, life: 1, clump: 1, age: 0 }

/* A stretch of sky with some galaxies, their soft layer on or off. */
class Sky {
  readonly forms = new GalaxyForms()
  readonly fb = new Framebuffer(W, H)
  readonly clouds = new CloudLayer()
  readonly camera = new Camera()
  halos: HaloRow[] = []
  lit = 0
  soft = true
  reach: number[] = []
  /* How far its stars lie to the right of its form. */
  aside = 0
  t = 0
  asked = 0

  constructor(private readonly reading: GalaxyReading, public galaxies: Galaxy[]) {
    this.camera.setView(W, H)
    this.clouds.ensure(W, H)
  }

  wide(px: number): this {
    this.camera.zoom = 1
    this.frame()
    this.camera.zoom = px / (2 * this.forms.formOf(this.galaxies[0].uid)!.radius)
    return this
  }

  frame(dt = 1 / 60): this {
    this.t += dt
    this.fb.clear(C.void)
    this.clouds.clear()
    for (const body of this.forms.follow(this.galaxies, this.halos, 0, this.t, 0)) {
      this.forms.read(body, this.reading)
    }
    this.forms.update(this.galaxies, this.t)
    const edgeOf = (uid: number): GalaxyEdge | undefined => {
      const g = this.galaxies.find((q) => q.uid === uid)
      return g && { focus: uid === this.galaxies[0].uid ? this.lit : 0, cx: g.cx + this.aside, cy: g.cy, reach: this.reach }
    }
    this.forms.draw(this.fb, this.camera, 1, 1, this.soft ? this.clouds : null, undefined, edgeOf)
    this.forms.drawMotes(this.fb)
    this.clouds.finish()
    return this
  }

  run(frames: number): this {
    for (let f = 0; f < frames; f++) {
      this.frame()
    }
    return this
  }

  cells(): number[] {
    return lightOf(this.clouds)
  }
}

const lightOf = ({ rgba }: CloudLayer): number[] => Array.from({ length: rgba.length / 4 }, (_, i) => ((rgba[4 * i] + rgba[4 * i + 1] + rgba[4 * i + 2]) * rgba[4 * i + 3]) / 65025)
const sum = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0)
const apart = (a: readonly number[], b: readonly number[]): number => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0)

describe('a pointed or chosen galaxy with Nebulae off', () => {
  for (const [name, reading] of [['a disc', DISC], ['a ball', BALL], ['a young one', LUMPS]] as const) {
    test(`${name} is marked at every size, in dim single pixels and raised paint, and is as it was once let go`, () => {
      for (const px of [9, 40, 120, 240, 900]) {
        const sky = new Sky(reading, [galaxyOf(1, 0)])
        sky.soft = false
        const idle = sky.wide(px).run(120).fb.pixels.slice()
        sky.lit = 1
        const lit = sky.frame(0).fb.pixels.slice()
        let laid = 0
        let changed = 0
        idle.forEach((was, i) => {
          const is = lit[i]
          changed += is !== was ? 1 : 0
          if (was === C.void && is !== C.void) {
            laid++
            expect(DIM.has(is)).toBe(true)
          }
          if (!DIM.has(was) && was !== C.void) {
            expect(is).not.toBe(C.void)
          }
        })
        expect(laid).toBeGreaterThan(px < 20 ? 40 : px * 3)
        expect(changed).toBeGreaterThan(laid)
        sky.lit = 0
        expect(apart([...sky.frame(0).fb.pixels], [...idle])).toBe(0)
      }
    })
  }

  test('its light thins out to nothing, with no line and no edge', () => {
    for (const reading of [DISC, BALL, LUMPS]) {
      const sky = new Sky(reading, [galaxyOf(1, 0)])
      sky.soft = false
      sky.lit = 1
      const { pixels } = sky.wide(170).run(120).fb
      const rings = Array.from({ length: 15 }, () => [0, 0])
      pixels.forEach((c, i) => {
        const ring = rings[Math.floor(Math.hypot((i % W) + 0.5 - W / 2, Math.floor(i / W) + 0.5 - H / 2) / 10)]
        if (ring !== undefined) {
          ring[0] += c === C.void ? 0 : 1
          ring[1]++
        }
      })
      const share = rings.map(([on, all]) => on / all)
      for (let r = 9; r < share.length; r++) {
        expect(share[r]).toBeLessThan(share[r - 1] + 0.02)
        expect(share[r - 1] - share[r]).toBeLessThan(0.2)
      }
      expect(share.at(-1)!).toBeLessThan(0.02)
    }
  })

  test('nothing of it is left when Nebulae are switched on', () => {
    const sky = new Sky(BALL, [galaxyOf(1, 0)])
    sky.soft = false
    sky.lit = 1
    sky.wide(170).run(120)
    sky.soft = true
    const on = sky.frame(0).fb.pixels.slice()
    const never = new Sky(BALL, [galaxyOf(1, 0)])
    never.lit = 1
    never.wide(170).run(120)
    expect(apart([...on], [...never.frame(0).fb.pixels])).toBe(0)
  })
})

describe('two forms of one record', () => {
  test('both are lit while it is pointed at', () => {
    for (const soft of [true, false]) {
      const sky = new Sky(BALL, [galaxyOf(1, 0)])
      sky.halos = [haloOf(1, 0, 90), haloOf(2, 260, 80)]
      sky.soft = soft
      sky.wide(80).run(120)
      expect(sky.forms.count).toBe(2)
      const x = Math.round(sky.camera.worldToScreenX(260))
      const near = (): number => {
        let on = 0
        for (let dy = -45; dy <= 45; dy++) {
          for (let dx = -20; dx <= 45; dx++) {
            const i = (H / 2 + dy) * W + x + dx
            on += soft ? sky.clouds.rgba[4 * ((Math.floor((H / 2 + dy) / 4)) * sky.clouds.width + Math.floor((x + dx) / 4)) + 3] : Number(sky.fb.pixels[i] !== C.void)
          }
        }
        return on
      }
      const idle = near()
      sky.lit = 1
      sky.frame(0)
      expect(near()).toBeGreaterThan(idle * 1.1)
    }
  })
})

describe('the dither of the mark', () => {
  const row = new Float32Array(300).fill(0.4)
  const marked = (mark: LitMark, forms: readonly (readonly [number, number])[], y0 = 5, y1 = 60): Uint8Array => {
    const fb = new Framebuffer(W, H)
    fb.clear(C.void)
    mark.begin(W, H)
    for (const [id, cx] of forms) {
      mark.holdTo(id, cx, 150)
    }
    if (forms.length > 0) {
      for (let y = y0; y <= y1; y++) {
        mark.layBodyRow(y, 20 + (y & 1), 30, row, [1, 1, 1])
      }
    }
    mark.draw(fb)
    return fb.pixels.slice()
  }

  test('does not shift when either of two lit forms goes out, nor when another is lit', () => {
    for (const left of [[7, 203], [9, 288]] as const) {
      const mark = new LitMark()
      const both = marked(mark, [[7, 203], [9, 288]])
      expect(both.some((c) => c !== C.void)).toBe(true)
      expect(marked(mark, [left])).toEqual(both)
      expect(marked(mark, [[4, 90], left])).toEqual(both)
      expect(marked(mark, [[4, 90]])).toEqual(both)
    }
  })

  test('starts anew once nothing is lit, and leaves nothing of a larger light', () => {
    const mark = new LitMark()
    marked(mark, [[7, 203], [9, 288]])
    marked(mark, [[9, 288]])
    marked(mark, [])
    expect(marked(mark, [[9, 288]], 30, 34)).toEqual(marked(new LitMark(), [[9, 288]], 30, 34))
  })
})

describe('a galaxy out of sight', () => {
  test('is still lit as far as its light goes when its stars lie to one side', () => {
    for (const soft of [true, false]) {
      const sky = new Sky(DISC, [galaxyOf(1, 0)])
      sky.soft = soft
      sky.lit = 1
      sky.wide(400).run(120)
      const form = sky.forms.formOf(1)!
      sky.aside = 1.6 * form.radius
      sky.reach = new Array<number>(32).fill(3.2 * form.radius)
      sky.run(300)
      const R = form.radius * sky.camera.zoom
      const seen = (radii: number): number => {
        sky.camera.x = form.x + (W / 2 + radii * R) / sky.camera.zoom
        sky.run(2)
        return soft ? (sky.clouds.active ? sum(sky.cells()) : 0) : sky.fb.pixels.reduce((n, c) => n + (c === C.void ? 0 : 1), 0)
      }
      expect(seen(4.1)).toBeGreaterThan(soft ? 1 : 50)
      expect(seen(5)).toBe(0)
    }
  })

  test('comes back as it now is, with no slide', () => {
    const sky = new Sky(DISC, [galaxyOf(1, 0)])
    sky.lit = 1
    sky.reach = new Array<number>(32).fill(120)
    sky.wide(220).run(150)
    const { x } = sky.camera
    sky.camera.x = x + 1e5
    sky.run(10)
    sky.reach = new Array<number>(32).fill(170)
    sky.run(10)
    sky.camera.x = x
    const back = sky.frame().cells()
    const later = sky.run(120).cells()
    expect(apart(back, later)).toBeLessThan(0.02)
  })

  test('gets no stamp and no points, though its light may still reach the screen', () => {
    const sky = new Sky(DISC, [galaxyOf(1, 0)])
    sky.wide(170).run(120)
    expect(sky.forms.drawnPixels).toBeGreaterThan(500)
    const { radius } = sky.forms.formOf(1)!
    sky.camera.x += W / 2 / sky.camera.zoom + 2.5 * radius
    sky.run(2)
    expect(sky.forms.drawnPixels).toBe(0)
  })
})

describe('a galaxy that goes while it is seen from close by', () => {
  for (const [name, after] of [['merges into another', 1], ['dies', 0]] as const) {
    test(`${name}: its body fades and nothing jumps`, () => {
      const sky = new Sky(DISC, [galaxyOf(1, 0), galaxyOf(2, 260)])
      sky.lit = 1
      sky.wide(500).run(150)
      let was = sky.cells()
      const begin = sum(was)
      sky.galaxies = after === 1 ? [galaxyOf(2, 200, 120)] : []
      if (after === 0) {
        sky.lit = 0
      }
      let gone = 0
      for (let f = 0; f < 600; f++) {
        const now = sky.frame().cells()
        gone = Math.max(gone, apart(now, was))
        was = now
      }
      expect(begin).toBeGreaterThan(20)
      expect(gone).toBeLessThan(0.12)
      expect(sky.forms.count).toBe(after)
      if (after === 0) {
        expect(sum(was)).toBe(0)
      }
    })
  }
})

describe('leaving a system', () => {
  test('the galaxy is there as if it had been followed all along, with its real form and outline', () => {
    const n = 80
    const ids = Array.from({ length: n }, (_, k) => 1000 + k)
    const run = (rests: boolean): { soft: number[][]; paint: Uint8Array[] } => {
      const scene = new SceneRenderer(W, H, 5)
      const camera = new Camera()
      camera.setView(W, H)
      const galaxies = { list: [galaxyOf(1, 0, n)], linkWorld: 60 }
      const phase = new ViewPhase({
        camera, scene, cam: { releaseFollow: () => undefined }, closeUp: { glide: { active: false } }, selection: { following: false }, galaxies, galaxyWatch: { sel: { uid: 1, following: false } }, galaxyLabels: { hovered: null }, params: { seed: 1 }, naming: { flung: () => false },
      } as unknown as ViewPhaseDeps)
      const out = { soft: [] as number[][], paint: [] as Uint8Array[] }
      for (let f = 0; f < 420; f++) {
        const at = f * (1000 / 60)
        const shift = f * 0.05
        const angle = (k: number): number => k * 2.4 + f * 0.0004
        const far = (k: number): number => 10 * Math.sqrt(k + 1)
        const zero = new Float32Array(n)
        const frame = {
          count: n, kind: new Uint8Array(n).fill(Kind.Star), id: Int32Array.from(ids), x: Float64Array.from(ids, (_, k) => shift + far(k) * Math.cos(angle(k))), y: Float64Array.from(ids, (_, k) => far(k) * Math.sin(angle(k))),
          vx: Float32Array.from(ids, (_, k) => -Math.sin(angle(k))), vy: Float32Array.from(ids, (_, k) => Math.cos(angle(k))), mass: new Float32Array(n).fill(12), radius: new Float32Array(n).fill(1), age: new Float32Array(n).fill(300), feed: zero, holeJet: new Uint8Array(n), flags: new Uint8Array(n), pairStage: new Uint8Array(n), sysHit: zero, life: zero, rot: zero, rotAge: zero, z: zero, period: 0, hubble: 0, epochTime: at / 1000, time: at / 1000,
        }
        galaxies.list[0].cx = shift
        camera.x = shift
        camera.zoom = f < 200 ? 1.5 : f < 300 ? 60 : Math.max(1.5, 60 * Math.pow(0.95, f - 300))
        if (!rests) {
          Object.assign(phase, { galaxiesAt: Number.NEGATIVE_INFINITY })
        }
        scene.borders.clockMs = () => at
        const c = { at, realTime: at / 1000, frame, view: frame, haloRows: [], systemTime: at / 1000 } as unknown as TickContext
        phase.settle(c)
        scene.draw(frame as never, camera, { epoch: 'cosmos', time: 0, realTime: at / 1000, showDarkMatter: false, galaxies: c.galaxiesImaged } as SceneState)
        if (f >= 300) {
          out.soft.push(lightOf(scene.activeClouds()!))
          out.paint.push(scene.fb.pixels.slice())
        }
      }
      return out
    }
    const rested = run(true)
    const full = run(false)
    expect(Math.max(...rested.soft.map(sum))).toBeGreaterThan(20)
    rested.soft.forEach((soft, f) => expect(apart(soft, full.soft[f])).toBeLessThan(0.02))
    const off = rested.paint.map((p, f) => p.reduce((m, c, i) => m + (c !== full.paint[f][i] ? 1 : 0), 0))
    expect(Math.max(...off)).toBeLessThan(0.01 * W * H)
  })
})

describe('reading how the stars of a galaxy lie', () => {
  const n = 3000
  const frame = {
    count: n, kind: new Uint8Array(n).fill(Kind.Star), id: Int32Array.from({ length: n }, (_, k) => k), period: 0,
    x: Float64Array.from({ length: n }, (_, k) => 2 * Math.sqrt(k) * Math.cos(k * 2.4)), y: Float64Array.from({ length: n }, (_, k) => 2 * Math.sqrt(k) * Math.sin(k * 2.4)),
  } as unknown as Parameters<typeof readCrowd>[0]
  const members = new Set(Array.from({ length: 1000 }, (_, k) => k))

  test('budget: a galaxy of a thousand stars is read in well under half a millisecond', () => {
    const times: number[] = []
    for (let k = 0; k < 80; k++) {
      const start = performance.now()
      const crowd = readCrowd(frame, { x: 0, y: 0, radius: 90 }, [], members)
      times.push(performance.now() - start)
      expect(crowd.agree).toBeGreaterThan(0)
    }
    expect(times.sort((a, b) => a - b)[40]).toBeLessThan(0.5)
  })

  test('a star lights the ground it stands on, evenly however it falls between the cells', () => {
    const peak = (x: number): number => Math.max(...crowdOf(new Array<number>(8).fill(x), new Array<number>(8).fill(0)).cells)
    for (let x = 0; x < 0.4; x += 0.03) {
      expect(peak(x) / peak(0)).toBeGreaterThan(0.93)
      expect(peak(x) / peak(0)).toBeLessThan(1.08)
    }
  })
})
