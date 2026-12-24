import { describe, expect, test } from 'bun:test'
import { readCrowd } from '../src/app/galaxyReader'
import { ViewPhase, UNSEEN_GALAXY_MS, type ViewPhaseDeps } from '../src/app/phases/viewPhase'
import type { TickContext } from '../src/app/tickContext'
import type { Galaxy } from '../src/galaxies/tracker'
import { Camera } from '../src/render/camera'
import { CLOUD_FACTOR, CloudLayer, type CloudLevel } from '../src/render/cloudLayer'
import { Framebuffer } from '../src/render/framebuffer'
import { MOTE_MARGIN, MOTES_OLD, MOTES_YOUNG } from '../src/render/galaxyBody.constants'
import { YIELD_GREAT, YIELD_HOT } from '../src/render/galaxyForm.constants'
import { ROGUE_LOOKS } from '../src/render/star.constants'
import { GalaxyBorders } from '../src/render/galaxyBorders'
import { bodyShareAt, GalaxyForms, paintShareAt, type GalaxyEdge } from '../src/render/galaxyFormDraw'
import { bodyTableOf, tableMade } from '../src/render/galaxyBodyTable'
import { BODY_TABLE, TABLE_ROWS } from '../src/render/galaxyBody.constants'
import { agreementOf, crowdOf, type Crowd } from '../src/render/galaxyCrowd'
import type { GalaxyReading } from '../src/render/galaxyReading'
import { C, PALETTE_RGB } from '../src/render/palette'
import { SceneRenderer, type SceneState } from '../src/render/scene'
import type { BodyView } from '../src/render/view'
import { Kind } from '../src/sim/bodies'

const W = 480
const H = 300
const MOTES = new Set<number>([...MOTES_OLD, ...MOTES_YOUNG])

const galaxyOf = (uid: number, cx: number, members: ReadonlySet<number>): Galaxy => ({
  uid, key: uid, name: `G${uid}`, tag: 'T', anchorId: uid, count: members.size, members, cx, cy: 0, vx: 0, vy: 0, stellarMass: 1200, stars: members.size, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0,
  radius: 90, morph: 'SPIRAL', vOverSigma: 1, axisRatio: 0.9, size: 'STANDARD', established: true,
})
const DISC: GalaxyReading = { spin: 1, life: 0.9, clump: 0, age: 0.2, heavy: 0.6, omega: 0.02, xx: 1, yy: 1, xy: 0, feed: 0, jet: false, axis: 0 }
const BALL: GalaxyReading = { ...DISC, spin: 0, life: 0, age: 1 }

class Sky {
  readonly forms = new GalaxyForms()
  readonly fb = new Framebuffer(W, H)
  readonly clouds = new CloudLayer()
  readonly camera = new Camera()
  readonly galaxy = galaxyOf(1, 0, new Set(Array.from({ length: 60 }, (_, k) => k)))
  t = 0
  lit = 0
  away = 0
  crowd: Crowd | null = null
  real: (readonly [number, number])[] = []

  constructor(private readonly reading: GalaxyReading) {
    this.camera.setView(W, H)
    this.clouds.ensure(W, H)
  }

  /* The zoom at which the galaxy is `px` art pixels wide. */
  wide(px: number): this {
    this.camera.zoom = 1
    this.frame()
    this.camera.zoom = px / (2 * this.forms.formOf(1)!.radius)
    return this
  }

  frame(dt = 1 / 60): this {
    this.t += dt
    this.fb.clear(C.void)
    this.clouds.clear()
    const bodies = this.forms.follow([this.galaxy], [], 0, this.t, 0)
    for (const body of bodies) {
      this.forms.read(body, this.reading, this.crowd)
    }
    this.forms.update([this.galaxy], this.t)
    this.forms.draw(this.fb, this.camera, 1, 1, this.clouds, undefined, () => this.edge(this.forms.formOf(1)!.radius))
    for (const [x, y] of this.real) {
      this.fb.pixels[y * W + x] = C.steel
    }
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

  /* The reach of its stars: none known, or a ring round where they lie. */
  private edge(r: number): GalaxyEdge {
    return { focus: this.lit, cx: this.away * r, cy: 0, reach: this.away === 0 ? [] : new Array<number>(32).fill(1.3 * r) }
  }

  /* What a cloud cell adds to the picture. */
  soft(): number[] {
    const { rgba } = this.clouds
    return Array.from({ length: rgba.length / 4 }, (_, i) => ((rgba[4 * i] + rgba[4 * i + 1] + rgba[4 * i + 2]) * rgba[4 * i + 3]) / 65025)
  }

  motes(): Set<number> {
    const out = new Set<number>()
    this.fb.pixels.forEach((c, i) => MOTES.has(c) && out.add(i))
    return out
  }
}

const luminance = (c: number): number => 0.2126 * PALETTE_RGB[3 * c] + 0.7152 * PALETTE_RGB[3 * c + 1] + 0.0722 * PALETTE_RGB[3 * c + 2]
const sum = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0)

function spreadOf(soft: readonly number[]): number {
  const w = W / CLOUD_FACTOR
  let all = 0
  let square = 0
  soft.forEach((v, i) => {
    all += v
    square += v * (((i % w) + 0.5 - w / 2) ** 2 + (Math.floor(i / w) + 0.5 - H / CLOUD_FACTOR / 2) ** 2)
  })
  return Math.sqrt(square / all)
}

describe('the body behind the real stars', () => {
  test('it comes in as the paint goes, and grows with the zoom', () => {
    for (let px = 60; px < 4000; px *= 1.1) {
      expect(bodyShareAt(px * 1.1)).toBeGreaterThanOrEqual(bodyShareAt(px))
      expect(bodyShareAt(px) + paintShareAt(px)).toBeGreaterThan(0.45)
    }
    const small = new Sky(BALL).wide(130).run(120)
    const a = spreadOf(small.soft())
    small.camera.zoom *= 1.6
    const b = spreadOf(small.run(60).soft())
    expect(b / a).toBeGreaterThan(1.25)
    expect(b / a).toBeLessThan(1.9)
  })

  test('its arms lie where the painted ones did', () => {
    const sky = new Sky(DISC).wide(250).run(150)
    const soft = sky.soft()
    const paint = new Framebuffer(W, H)
    sky.camera.zoom *= 0.5
    sky.run(60)
    paint.pixels.set(sky.fb.pixels)
    const pairs: [number, number][] = []
    for (let y = 2; y < H / CLOUD_FACTOR - 2; y++) {
      for (let x = 2; x < W / CLOUD_FACTOR - 2; x++) {
        const px = W / 2 + ((x + 0.5) * CLOUD_FACTOR - W / 2) / 2
        const py = H / 2 + ((y + 0.5) * CLOUD_FACTOR - H / 2) / 2
        let light = 0
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            light += luminance(paint.pixels[Math.floor(py + j) * W + Math.floor(px + i)])
          }
        }
        pairs.push([soft[(y * W) / CLOUD_FACTOR + x], light])
      }
    }
    const mean = (k: 0 | 1): number => sum(pairs.map((p) => p[k])) / pairs.length
    const [ma, mb] = [mean(0), mean(1)]
    const cov = sum(pairs.map(([a, b]) => (a - ma) * (b - mb)))
    const r = cov / Math.sqrt(sum(pairs.map(([a]) => (a - ma) ** 2)) * sum(pairs.map(([, b]) => (b - mb) ** 2)))
    expect(r).toBeGreaterThan(0.6)
  })

  test('its points keep their places in the galaxy as the zoom goes in', () => {
    const sky = new Sky(DISC).wide(900).run(150)
    let before = sky.motes()
    expect(before.size).toBeGreaterThan(200)
    for (let step = 0; step < 6; step++) {
      sky.camera.zoom *= 1.08
      const after = sky.run(1).motes()
      let inside = 0
      let kept = 0
      for (const i of before) {
        const x = W / 2 + ((i % W) + 0.5 - W / 2) * 1.08
        const y = H / 2 + (Math.floor(i / W) + 0.5 - H / 2) * 1.08
        if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) {
          continue
        }
        inside++
        kept += [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => after.has(Math.floor(y + dy) * W + Math.floor(x + dx)))) ? 1 : 0
      }
      expect(kept / inside).toBeGreaterThan(0.93)
      before = after
    }
  })

  test('its points are single pixels no brighter than navy, below the pixel each real thing is known by', () => {
    const brightest = Math.max(...[...MOTES].map(luminance))
    expect(brightest).toBe(luminance(C.navy))
    const lostWorlds = Object.values(ROGUE_LOOKS).map(({ inks }) => inks[0])
    const known = { oldNeutronStar: C.steel, whiteDwarf: C.rust, planetMark: C.slate, yieldedStar: YIELD_HOT, greatStar: YIELD_GREAT, redDwarf: C.starDeepRed, dust: C.indigo }
    for (const ink of [...Object.values(known), ...lostWorlds]) {
      expect(luminance(ink)).toBeGreaterThan(brightest)
      expect(MOTES.has(ink)).toBe(false)
    }
  })

  test('its points keep clear of everything real', () => {
    const sky = new Sky(DISC).wide(900)
    sky.real = [[240, 150], [200, 120], [300, 170], [262, 141]]
    sky.run(150)
    expect(sky.motes().size).toBeGreaterThan(200)
    for (const i of sky.motes()) {
      for (const [x, y] of sky.real) {
        expect(Math.max(Math.abs((i % W) - x), Math.abs(Math.floor(i / W) - y))).toBeGreaterThan(MOTE_MARGIN)
      }
    }
  })

  test('its light thins out to nothing with no edge, pointed at or not', () => {
    for (const reading of [DISC, BALL]) {
      for (const lit of [0, 1]) {
        const sky = new Sky(reading).wide(200)
        sky.lit = lit
        const soft = sky.run(150).soft()
        const w = W / CLOUD_FACTOR
        const rings: number[][] = Array.from({ length: 37 }, () => [])
        soft.forEach((v, i) => {
          rings[Math.floor(Math.hypot((i % w) + 0.5 - w / 2, Math.floor(i / w) + 0.5 - H / CLOUD_FACTOR / 2))]?.push(v)
        })
        const mean = rings.map((ring) => sum(ring) / ring.length)
        const middle = Math.max(...mean)
        for (let r = 16; r < mean.length; r++) {
          expect(mean[r - 1] - mean[r]).toBeLessThan(0.09 * middle)
          expect(mean[r] - mean[r - 1]).toBeLessThan(0.02 * middle)
        }
        expect(mean.at(-1)!).toBeLessThan(0.02 * middle)
        expect(soft[0]).toBe(0)
      }
    }
  })
})

describe('where the form and the real stars do not agree', () => {
  const ball = (n: number, x: number, y: number, r: number): [number[], number[]] => {
    const at = Array.from({ length: n }, (_, k) => [x + r * Math.sqrt((k + 0.5) / n) * Math.cos(k * 2.4), y + r * Math.sqrt((k + 0.5) / n) * Math.sin(k * 2.4)])
    return [at.map((p) => p[0]), at.map((p) => p[1])]
  }
  /* The middle of the soft light, in radii of the form about its own. */
  const middleOf = (sky: Sky): [number, number] => {
    const soft = sky.soft()
    const w = W / CLOUD_FACTOR
    const R = sky.forms.formOf(1)!.radius * sky.camera.zoom
    const all = sum(soft)
    return [sum(soft.map((v, i) => v * (((i % w) + 0.5) * CLOUD_FACTOR - W / 2))) / all / R, sum(soft.map((v, i) => v * ((Math.floor(i / w) + 0.5) * CLOUD_FACTOR - H / 2))) / all / R]
  }

  test('a settled galaxy is trusted, one whose stars lie elsewhere is not, and it changes smoothly between them', () => {
    expect(agreementOf(...ball(80, 0.03, 0, 1.15))).toBeGreaterThan(0.95)
    expect(agreementOf(...ball(30, 0.65, 0, 1.6))).toBeLessThan(0.05)
    expect(agreementOf(...ball(30, 2, 0, 0.8))).toBe(0)
    expect(agreementOf([], [])).toBe(1)
    let last = 1
    for (let off = 0; off < 1; off += 0.02) {
      const now = agreementOf(...ball(200, off, 0, 0.9))
      expect(now).toBeLessThanOrEqual(last + 0.02)
      expect(last - now).toBeLessThan(0.15)
      last = now
    }
  })

  test('the light follows the stars, and moves over to the form in time with no jump once they agree', () => {
    const sky = new Sky(DISC).wide(180)
    sky.away = 1
    sky.crowd = crowdOf(...ball(40, 1, 0, 0.6))
    const [x, y] = middleOf(sky.run(400))
    expect(x).toBeGreaterThan(0.5)
    expect(Math.abs(y)).toBeLessThan(0.25)
    sky.away = 0
    sky.crowd = crowdOf(...ball(40, 0, 0, 0.9))
    let was = sky.soft()
    for (let f = 0; f < 500; f++) {
      const now = sky.frame().soft()
      now.forEach((v, i) => expect(Math.abs(v - was[i])).toBeLessThan(0.015))
      was = now
    }
    expect(Math.abs(middleOf(sky)[0])).toBeLessThan(0.15)
  })

  test('two forms of one record that meet each take the stars nearer to them, across the edge of the box too', () => {
    const [ax, ay] = ball(50, 0, 0, 80)
    const [bx, by] = ball(30, 300, 0, 60)
    const xs = [...ax, ...bx].map((v) => (v + 1000) % 1000)
    const ys = [...ay, ...by]
    const n = xs.length
    const zero = new Float32Array(n + 1)
    const frame = { count: n + 1, kind: new Uint8Array(n + 1).fill(Kind.Star), id: Int32Array.from({ length: n + 1 }, (_, k) => k), x: Float64Array.from([...xs, 20]), y: Float64Array.from([...ys, 20]), vx: zero, vy: zero, mass: zero, age: zero, feed: zero, holeJet: new Uint8Array(n + 1), period: 1000, hubble: 0, epochTime: 0 } as unknown as Parameters<typeof readCrowd>[0]
    const members = new Set(Array.from({ length: n }, (_, k) => k))
    const [a, b] = [{ x: 0, y: 0, radius: 90 }, { x: 300, y: 0, radius: 70 }]
    expect(readCrowd(frame, a, [b], members).agree).toBeGreaterThan(0.95)
    expect(readCrowd(frame, b, [a], members).agree).toBeGreaterThan(0.95)
    expect(readCrowd(frame, b, [], members).agree).toBeLessThan(0.6)
  })
})

describe('a galaxy first seen from close by', () => {
  for (const [name, px] of [['a save resumed while zoomed in', 700], ['a flight into one never seen from afar', 0]] as const) {
    test(`${name}: the body comes in gently and never from a coarse sprite`, () => {
      const sky = new Sky(DISC)
      sky.wide(px === 0 ? 20 : px)
      if (px === 0) {
        sky.camera.zoom *= 35
      }
      let last = sum(sky.frame().soft())
      let biggest = 0
      let seen = last
      for (let f = 0; f < 240; f++) {
        const now = sum(sky.frame().soft())
        biggest = Math.max(biggest, Math.abs(now - last))
        last = now
        seen = Math.max(seen, now)
      }
      expect(last).toBeGreaterThan(20)
      expect(last).toBeGreaterThan(seen * 0.98)
      expect(biggest).toBeLessThan(seen * 0.05)
    })
  }
})

describe('beside real gas', () => {
  const layerOf = (level: CloudLevel, body: boolean): CloudLayer => {
    const clouds = new CloudLayer()
    clouds.ensure(W, H)
    clouds.setLevel(level)
    clouds.setThreads(true, 0)
    clouds.setThreads(true, 10)
    for (const [x, y] of [[20, 20], [34, 26], [50, 22], [62, 34], [74, 28], [96, 60]]) {
      clouds.depositBlob(x, y, 5, 0.9, 0.2, 0.5, 0.7)
    }
    if (body) {
      for (let y = 10; y < 45; y++) {
        clouds.layBodyRow(y, 10 + (y & 1), 30, Float32Array.from({ length: 90 }, (_, i) => [0.3, 0.45, 0.9][i % 3]), [1, 1, 1])
      }
    }
    clouds.finish()
    return clouds
  }
  for (const level of ['low', 'normal', 'vivid'] as const) {
    test(`at ${level} it moves no thread, and the gas keeps its light and most of its colour`, () => {
      const bare = layerOf(level, false)
      const both = layerOf(level, true)
      const w = W / CLOUD_FACTOR
      const most = { low: 0.12, normal: 0.21, vivid: 0.26 }[level]
      for (let i = 0; i < bare.rgba.length / 4; i++) {
        /* The block laid is 10..69 by 10..44, and the layer fills one cell past its rim. */
        const inside = i % w >= 9 && i % w < 71 && i >= 9 * w && i < 46 * w
        const cell = [0, 1, 2].map((k) => [(bare.rgba[4 * i + k] * bare.rgba[4 * i + 3]) / 65025, (both.rgba[4 * i + k] * both.rgba[4 * i + 3]) / 65025])
        for (const [was, is] of cell) {
          expect(is).toBeGreaterThan(was - 0.006)
          expect(is).toBeLessThan(inside ? was + most + 0.006 : was + 1e-9)
        }
      }
    })
  }
})

describe('a pointed or chosen galaxy', () => {
  const members = Array.from({ length: 60 }, (_, k) => ({ id: k + 1, x: Math.sqrt(k + 1) * 11 * Math.cos(k * 2.4), y: Math.sqrt(k + 1) * 11 * Math.sin(k * 2.4) }))
  const others = [{ id: 900, x: -124, y: 0 }, { id: 901, x: 124, y: 30 }]
  const all = [...members, ...others]
  const view: BodyView = {
    count: all.length, kind: Uint8Array.from(all, () => Kind.Star), id: Int32Array.from(all, (s) => s.id), x: Float64Array.from(all, (s) => s.x), y: Float64Array.from(all, (s) => s.y),
    mass: Float32Array.from(all, () => 12), radius: Float32Array.from(all, () => 1),
  }
  const shot = (picked: boolean): { pixels: Uint8Array; emit: Float32Array; soft: number; borders: GalaxyBorders; camera: Camera } => {
    const camera = new Camera()
    camera.setView(W, H)
    camera.zoom = 1.8
    const scene = new SceneRenderer(W, H, 5)
    const galaxies = [galaxyOf(1, 0, new Set(members.map((m) => m.id)))]
    for (let f = 0; f < 200; f++) {
      scene.borders.clockMs = () => f * 20
      scene.borders.update(view, galaxies, 60, f * 20, picked ? 1 : null)
      scene.draw(view, camera, { epoch: 'cosmos', time: 0, realTime: f / 50, showDarkMatter: false, galaxies } as SceneState)
    }
    const { rgba } = scene.activeClouds()!
    let soft = 0
    for (let i = 0; i < rgba.length; i += 4) {
      soft += rgba[i + 3]
    }
    return { pixels: scene.fb.pixels.slice(), emit: scene.fb.emissive.slice(), soft, borders: scene.borders, camera }
  }
  const idle = shot(false)
  const lit = shot(true)

  test('no line is drawn and no star turns blue: all that changes is faint points and the stars that stand back', () => {
    let drawn = 0
    idle.pixels.forEach((was, i) => {
      const is = lit.pixels[i]
      const near = others.some((o) => Math.hypot(lit.camera.worldToScreenX(o.x) - (i % W), lit.camera.worldToScreenY(o.y) - Math.floor(i / W)) < 14)
      if (is !== was && !near) {
        drawn++
        expect(MOTES.has(is) || MOTES.has(was)).toBe(true)
      }
      expect([C.cyan, C.teal]).not.toContain(is)
    })
    expect(drawn).toBeGreaterThan(0)
  })

  test('its light grows, and the light of the stars that are not its own falls', () => {
    expect(lit.soft).toBeGreaterThan(idle.soft * 1.15)
    const glow = (emit: Float32Array, s: { x: number; y: number }): number => {
      const [cx, cy] = [Math.round(lit.camera.worldToScreenX(s.x)), Math.round(lit.camera.worldToScreenY(s.y))]
      const per = emit.length / (W * H)
      let total = 0
      for (let y = cy - 6; y <= cy + 6; y++) {
        for (let x = cx - 6; x <= cx + 6; x++) {
          for (let k = 0; k < per; k++) {
            total += emit[(y * W + x) * per + k] ?? 0
          }
        }
      }
      return total
    }
    for (const o of others) {
      expect(glow(lit.emit, o)).toBeLessThan(glow(idle.emit, o))
    }
    for (const m of members.slice(0, 20)) {
      expect(glow(lit.emit, m)).toBeCloseTo(glow(idle.emit, m), 3)
    }
  })

  test('a click still finds it', () => {
    for (const s of [idle, lit]) {
      expect(s.borders.galaxyAt(s.camera, W / 2, H / 2)).toBe(1)
      expect(s.borders.galaxyAt(s.camera, 3, 3)).toBeNull()
    }
  })
})

describe('inside a system, where no galaxy is seen', () => {
  test('the outline and the reader rest, and both run on every frame before anything of a galaxy is seen', () => {
    const calls = { update: 0, hold: 0, follow: 0, holdForms: 0 }
    const camera = new Camera()
    const scene = {
      forms: { follow: () => (calls.follow++, []), hold: () => calls.holdForms++ },
      borders: { update: () => calls.update++, hold: () => calls.hold++ },
    }
    const phase = new ViewPhase({
      camera, scene, cam: { releaseFollow: () => undefined }, closeUp: { glide: { active: false } }, selection: { following: false }, galaxies: { list: [], linkWorld: 60 }, galaxyWatch: { sel: null }, galaxyLabels: { hovered: null }, params: { seed: 1 },
    } as unknown as ViewPhaseDeps)
    const run = (zoom: number, frames: number, from: number): void => {
      Object.assign(calls, { update: 0, hold: 0, follow: 0, holdForms: 0 })
      camera.zoom = zoom
      for (let f = 0; f < frames; f++) {
        const at = from + f * (1000 / 60)
        phase.settle({ at, realTime: at / 1000, frame: { period: 0, time: 0, count: 0 }, view: { count: 0 }, haloRows: [], systemTime: 0 } as unknown as TickContext)
      }
    }
    run(60, 120, 0)
    expect(calls.update).toBeLessThanOrEqual(Math.ceil(2000 / UNSEEN_GALAXY_MS) + 1)
    expect(calls.update).toBeGreaterThanOrEqual(6)
    expect(calls.follow).toBe(calls.update)
    expect(calls.hold).toBe(120 - calls.update)
    expect(calls.holdForms).toBe(calls.hold)
    for (const zoom of [12, 6, 2]) {
      run(zoom, 30, 5000 + zoom * 1000)
      expect(calls).toEqual({ update: 30, hold: 0, follow: 30, holdForms: 0 })
    }
  })

  test('the middle of a galaxy is as true while its outline rests, so what drifts with it does not judder or snap', () => {
    const members = Array.from({ length: 40 }, (_, k) => k + 1)
    const galaxies = [galaxyOf(1, 0, new Set(members))]
    const at = (ms: number) => ({ count: 40, kind: members.map(() => Kind.Star), id: members, x: members.map((k) => 10 * Math.sin(k) + ms * 0.03), y: members.map((k) => 10 * Math.cos(k)), mass: members.map((k) => 1 + (k % 5)) })
    const rested = new GalaxyBorders()
    const full = new GalaxyBorders()
    for (let f = 0; f < 60; f++) {
      const ms = f * 16
      full.clockMs = rested.clockMs = () => ms
      full.update(at(ms), galaxies, 60, ms, null)
      if (f % 15 === 0) {
        rested.update(at(ms), galaxies, 60, ms, null)
      } else {
        rested.hold(at(ms), 0)
      }
      expect(rested.anchorOf(1)!.x).toBeCloseTo(full.anchorOf(1)!.x, 9)
      expect(rested.anchorOf(1)!.y).toBeCloseTo(full.anchorOf(1)!.y, 9)
    }
  })
})

describe('the table a body is read from', () => {
  test('is made a few rows a call, and is not handed out half made', () => {
    const sky = new Sky(DISC).wide(80).run(60)
    const { spec } = sky.forms.formOf(1)!
    const sprite = { ...sky.forms.baker.galaxy(spec, 60) }
    const calls = Math.ceil(BODY_TABLE / TABLE_ROWS)
    for (let k = 1; k < calls; k++) {
      expect(bodyTableOf(sprite, spec)).toBeNull()
      expect(tableMade(sprite)).toBe(false)
    }
    const table = bodyTableOf(sprite, spec)
    expect(table).not.toBeNull()
    expect(bodyTableOf(sprite, spec)).toBe(table)
    expect(Math.max(...table!.peaks)).toBeGreaterThan(0)
  })
})
