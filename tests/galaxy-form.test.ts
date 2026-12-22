import { describe, expect, test } from 'bun:test'
import { GalaxyReader, readGalaxy } from '../src/app/galaxyReader'
import type { Galaxy } from '../src/galaxies/tracker'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { GalaxyBaker } from '../src/render/galaxyBake'
import { DISC_ENTER, DISC_LEAVE, PAINT_PX, POINTS_OUT_PX, SHAPE_FADE_S, SHAPE_HOLD_S, STARS_PX } from '../src/render/galaxyForm.constants'
import { GalaxyForms, paintShareAt, starsYieldAt } from '../src/render/galaxyFormDraw'
import { easeLog, firstShape, FormTrack, markRadius, nextShape, tideOn } from '../src/render/galaxyFormTrack'
import { GalaxyPicture } from '../src/render/galaxyPicture'
import { GalaxyPainter } from '../src/render/galaxyPainter'
import { pointsShareAt } from '../src/render/galaxyPoints'
import { galaxyBodies, type GalaxyBody, type GalaxyReading } from '../src/render/galaxyReading'
import { formSeedOf, galaxySpecOf, type GalaxyShape } from '../src/render/galaxyShape'
import { SpriteJob } from '../src/render/galaxySprite'
import { Kind } from '../src/sim/bodies'

const DISC: GalaxyShape = { hand: 1, life: 3, clump: 0, heavy: 1, old: 0 }
const BALL: GalaxyShape = { hand: 0, life: 0, clump: 0, heavy: 1, old: 1 }
const RAGGED: GalaxyShape = { hand: 0, life: 3, clump: 2, heavy: 0, old: 0 }

function galaxyOf(over: Partial<Galaxy> = {}): Galaxy {
  return {
    uid: 1, key: 7, name: 'G', tag: 'T', anchorId: 3, count: 60, members: new Set([1, 2, 3]), cx: 0, cy: 0, vx: 0, vy: 0, stellarMass: 1200, stars: 60, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0,
    radius: 90, morph: 'ELLIPTICAL', vOverSigma: 0, axisRatio: 0.8, size: 'STANDARD', established: true, ...over,
  }
}

const haloOf = (uid: number, x: number, over = {}): { uid: number; anchorId: number; x: number; y: number; mass: number; rt: number; stellarMass: number; centralHoleId: number } => ({ uid, anchorId: uid, x, y: 0, mass: 9000, rt: 200, stellarMass: 1200, centralHoleId: -1, ...over })

function reading(over: Partial<GalaxyReading> = {}): GalaxyReading {
  return { spin: 0, life: 0.5, clump: 0, age: 0.2, heavy: 0.2, omega: 0.02, xx: 1, yy: 1, xy: 0, feed: 0, jet: false, axis: 0, ...over }
}

function body(over: Partial<GalaxyBody> = {}): GalaxyBody {
  return { key: 7, seedOf: 7, uid: 1, main: true, x: 0, y: 0, r: 200, mass: 1200, hole: -1, galaxy: galaxyOf(), ...over }
}

function baked(shape: GalaxyShape, n = 48): SpriteJob {
  const job = new SpriteJob(galaxySpecOf(formSeedOf(42), shape), n, true)
  while (!job.done) {
    job.step(500)
  }
  return job
}

describe('galaxy shapes', () => {
  test('the same galaxy is always drawn the same, cell for cell and point for point', () => {
    const seed = formSeedOf(42)
    expect(galaxySpecOf(seed, DISC)).toEqual(galaxySpecOf(seed, DISC))
    expect(galaxySpecOf(formSeedOf(43), DISC)).not.toEqual(galaxySpecOf(seed, DISC))
    const a = baked(DISC).sprite
    const b = new SpriteJob(galaxySpecOf(seed, DISC), 48, true)
    b.step(Number.POSITIVE_INFINITY)
    expect(b.done).toBe(true)
    expect(b.sprite.cells).toEqual(a.cells)
    expect(b.sprite.points).toEqual(a.points)
    expect(a.points.count).toBeGreaterThan(1500)
  })

  test('each kind follows its shape, and more gas keeps the knots there were', () => {
    const seed = formSeedOf(7)
    expect(['spiral', 'barred']).toContain(galaxySpecOf(seed, DISC).kind)
    expect(galaxySpecOf(seed, BALL).kind).toBe('elliptical')
    expect(galaxySpecOf(seed, RAGGED).kind).toBe('irregular')
    const few = galaxySpecOf(seed, { ...DISC, life: 1 }).knots
    expect(galaxySpecOf(seed, { ...DISC, life: 4 }).knots.slice(0, few.length)).toEqual([...few])
  })

  test('a disc is entered and left at two different spins, so a noisy one does not flip it', () => {
    const held = firstShape(reading({ spin: 0.9 }))
    expect(held.hand).toBe(1)
    expect(nextShape(held, reading({ spin: DISC_LEAVE + 0.01 })).hand).toBe(1)
    const ball = nextShape(held, reading({ spin: DISC_LEAVE - 0.01 }))
    expect(ball.hand).toBe(0)
    expect(nextShape(ball, reading({ spin: DISC_ENTER - 0.01 })).hand).toBe(0)
    expect(nextShape(ball, reading({ spin: -DISC_ENTER })).hand).toBe(-1)
  })

  test('a level moves only once its value is well past the edge', () => {
    const held = firstShape(reading({ spin: 1, life: 0.5 }))
    expect(held.life).toBe(2)
    expect(nextShape(held, reading({ spin: 1, life: 0.65 })).life).toBe(2)
    expect(nextShape(held, reading({ spin: 1, life: 0.72 })).life).toBe(3)
  })
})

describe('galaxy tracks', () => {
  test('a new spin is eased over game time, waits its turn, and fades in', () => {
    const t = new FormTrack(body(), reading(), 0, 1)
    expect(t.spec.kind).toBe('elliptical')
    t.read(reading({ spin: 1 }), 2)
    t.step(body(), 0.1, 0, 0)
    expect(t.spec.kind).toBe('elliptical')
    t.read(reading({ spin: 1 }), 400)
    t.step(body(), 0.1, 0, 0)
    expect(t.spec.disc).toBeGreaterThan(0)
    expect(t.from?.kind).toBe('elliptical')
    for (let s = 0; s < SHAPE_FADE_S + 0.2; s += 0.1) {
      t.step(body(), 0.1, 0, 0)
    }
    expect(t.from).toBeNull()
    t.read(reading({ spin: -1 }), 4000)
    t.step(body(), 0.1, 0, 0)
    expect(t.spec.hand).toBe(1)
    for (let s = 0; s < SHAPE_HOLD_S; s += 0.1) {
      t.step(body(), 0.1, 0, 0)
    }
    expect(t.spec.hand).toBe(-1)
  })

  test('the disc turns with its hand, only by the time it is given, and never jumps when its rate changes', () => {
    const t = new FormTrack(body(), reading({ spin: -1, omega: 0.03 }), 0, 1)
    t.step(body(), 0.1, 0, 0)
    expect(t.turn).toBe(0)
    t.step(body(), 0.1, 0.1, 0)
    expect(t.turn).toBeCloseTo(-0.003)
    t.read(reading({ spin: -1, omega: 0.01 }), 1e6)
    t.step(body(), 0.1, 0.1, 0)
    expect(t.turn).toBeCloseTo(-0.004)
  })

  test('a middle that jumps is slid to, one that crosses the box edge is not', () => {
    const t = new FormTrack(body({ x: 0 }), reading(), 0, 1)
    t.step(body({ x: 150 }), 0.016, 0, 1000)
    expect(Math.abs(t.x)).toBeLessThan(10)
    const far = new FormTrack(body({ x: 499 }), reading(), 0, 1)
    far.step(body({ x: -500 }), 0.016, 0, 1000)
    expect(far.x).toBeCloseTo(-500)
  })

  test('the size eases monotonically toward a step and never overshoots', () => {
    let log = Math.log(100)
    for (let k = 0; k < 400; k++) {
      const next = easeLog(log, 200, 0.05, 8)
      expect(next).toBeGreaterThanOrEqual(log)
      log = next
    }
    expect(Math.exp(log)).toBeLessThanOrEqual(200)
    expect(Math.exp(log)).toBeGreaterThan(195)
  })

  test('tides pull between galaxies that are close, not from far away nor from a speck', () => {
    const at = (key: number, x: number, mass = 1200): FormTrack => new FormTrack(body({ key, x, mass }), reading(), 0, 1)
    const a = at(1, 0)
    expect(tideOn(a, [a, at(2, 500)])?.id).toBe(2)
    expect(tideOn(a, [a, at(2, 2000)])).toBeNull()
    expect(tideOn(a, [a, at(2, 500, 30)])).toBeNull()
  })

  test('a mark tells its mass while small and is the true size once large', () => {
    expect(markRadius(1, 5000, 1e9)).toBeGreaterThan(markRadius(1, 100, 1e9) + 4)
    expect(markRadius(80, 5000, 1e9)).toBeLessThan(81)
    expect(markRadius(1, 5000, 8)).toBeLessThan(4.5)
  })
})

describe('what is painted', () => {
  test('one picture a galaxy at its halo, and one more for a halo that meets it', () => {
    const far = haloOf(9, 5000)
    const bodies = galaxyBodies([galaxyOf()], [haloOf(7, 10), haloOf(8, 700), far, haloOf(10, 500, { stellarMass: 40 })], 0)
    expect(bodies.map((b) => [b.key, b.main])).toEqual([[7, true], [8, false]])
    expect(bodies[0]).toMatchObject({ x: 10, r: 190 })
    expect(galaxyBodies([galaxyOf(), galaxyOf({ uid: 2, key: 8, cx: 700 })], [haloOf(7, 10), haloOf(8, 700)], 0).every((b) => b.main)).toBe(true)
    expect(galaxyBodies([galaxyOf({ established: false })], [haloOf(7, 10)], 0)).toHaveLength(0)
  })

  test('paint gives way to points and points to stars, with no size at which nothing is there', () => {
    expect(paintShareAt(PAINT_PX[0])).toBe(1)
    expect(paintShareAt(PAINT_PX[1])).toBe(0)
    expect(starsYieldAt(STARS_PX[1])).toBe(0)
    expect(pointsShareAt(POINTS_OUT_PX[1])).toBe(0)
    let last = 3
    for (let d = 10; d < 500; d += 5) {
      expect(paintShareAt(d) + pointsShareAt(d) + (1 - starsYieldAt(d))).toBeGreaterThan(0.8)
      expect(starsYieldAt(d)).toBeLessThanOrEqual(last)
      last = starsYieldAt(d)
    }
  })

  test('sprites are made in slices, and a stand-in is there from the first frame', () => {
    const baker = new GalaxyBaker()
    const spec = galaxySpecOf(5, DISC)
    const first = baker.galaxy(spec, 40)
    expect(first.n).toBeLessThan(20)
    let frames = 0
    while (baker.waiting > 0 && frames < 500) {
      expect(baker.pump(1800)).toBeLessThan(3000)
      baker.galaxy(spec, 40)
      frames++
    }
    expect(frames).toBeGreaterThan(5)
    expect(baker.galaxy(spec, 40).n).toBeGreaterThan(80)
  })

  test('a galaxy that comes later fades in, and one that ends fades out', () => {
    const forms = new GalaxyForms()
    forms.update([], 0)
    forms.update([galaxyOf()], 0.1)
    const t = forms.formOf(1)
    expect(t?.presence).toBeLessThan(0.1)
    for (let k = 0; k < 30; k++) {
      forms.update([galaxyOf()], 0.1 * k + 0.2)
    }
    expect(t?.presence).toBe(1)
    forms.update([], 3.3)
    expect(forms.count).toBe(1)
    for (let k = 0; k < 30; k++) {
      forms.update([], 3.4 + 0.1 * k)
    }
    expect(forms.count).toBe(0)
  })

  test('the card and the map paint the same galaxy, and an unmoved one is not painted again', () => {
    const forms = new GalaxyForms()
    forms.update([galaxyOf({ vOverSigma: 2 })], 0)
    const model = forms.modelOf(1)
    if (model === null) {
      throw new Error('no galaxy')
    }
    const px = new Uint8ClampedArray(72 * 72 * 4)
    const picture = new GalaxyPicture(72)
    expect(picture.paint(model, px)).toBe(true)
    model.baker.pump(Number.POSITIVE_INFINITY)
    expect(picture.paint(model, px)).toBe(true)
    expect(picture.paint(model, px)).toBe(false)
    let lit = 0
    for (let o = 3; o < px.length; o += 4) {
      lit += px[o] > 0 ? 1 : 0
    }
    expect(lit).toBeGreaterThan(600)
    expect(model.form).toBe(forms.formOf(1) as FormTrack)
  })

  test('without room a stamp waits as it was, but never when its size is far off', () => {
    const t = new FormTrack(body(), reading({ spin: 1 }), 0, 1)
    const baker = new GalaxyBaker()
    const painter = new GalaxyPainter()
    expect(painter.paint(baker, t, 40, 1, 0)).toBeGreaterThan(0)
    baker.pump(Number.POSITIVE_INFINITY)
    expect(painter.paint(baker, t, 42, 1, 0)).toBe(0)
    expect(painter.waited).toBe(1)
    expect(painter.paint(baker, t, 60, 1, 0)).toBeGreaterThan(0)
    expect(painter.waited).toBe(0)
    baker.pump(Number.POSITIVE_INFINITY)
    expect(painter.paint(baker, t, 60, 1)).toBeGreaterThan(0)
    expect(painter.paint(baker, t, 60, 1)).toBe(0)
  })

  test('a still galaxy draws the same pixels each frame', () => {
    const forms = new GalaxyForms()
    const camera = new Camera()
    camera.setView(120, 120)
    camera.zoom = 0.2
    const draw = (at: number): Framebuffer => {
      const fb = new Framebuffer(120, 120)
      forms.update([galaxyOf({ vOverSigma: 2 })], at)
      forms.draw(fb, camera, 1, 1, null)
      return fb
    }
    draw(0)
    forms.baker.pump(Number.POSITIVE_INFINITY)
    expect(draw(1).pixels).toEqual(draw(2).pixels)
  })
})

describe('reading a galaxy', () => {
  const STARS = 80
  function frameOf(turning: number, time: number): Parameters<GalaxyReader['step']>[0] {
    const n = STARS + 20
    const f = {
      time, epochTime: time, count: n, period: 0, hubble: 0, id: new Uint32Array(n), kind: new Uint8Array(n), x: new Float64Array(n), y: new Float64Array(n), vx: new Float32Array(n), vy: new Float32Array(n),
      mass: new Float32Array(n).fill(10), age: new Float32Array(n).fill(100), feed: new Float32Array(n), holeJet: new Uint8Array(n),
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996
      const r = 120 * Math.sqrt((i + 0.5) / n)
      f.id[i] = i + 1
      f.kind[i] = i < STARS ? Kind.Star : Kind.Dust
      f.x[i] = r * Math.cos(a)
      f.y[i] = r * Math.sin(a)
      f.vx[i] = -turning * f.y[i] + Math.cos(i * 1.7) * 2
      f.vy[i] = turning * f.x[i] + Math.sin(i * 2.3) * 2
    }
    return f
  }

  test('stars that turn one way make a disc of that hand, stars that do not make a ball', () => {
    expect(readGalaxy(frameOf(0.2, 0), body(), 1).spin).toBeGreaterThan(0.9)
    expect(readGalaxy(frameOf(-0.2, 0), body(), 1).spin).toBeLessThan(-0.9)
    expect(Math.abs(readGalaxy(frameOf(0, 0), body(), 1).spin)).toBeLessThan(0.3)
    expect(readGalaxy(frameOf(0.2, 0), body(), 1).life).toBeGreaterThan(0.9)
  })

  test('discs turn by the wall while the world moves, and hold on a pause and under reduced motion', () => {
    const forms = new GalaxyForms()
    const reader = new GalaxyReader(forms, 1)
    const g = [galaxyOf()]
    let at = 0
    const run = (worldStep: number, still: boolean): number => {
      const before = forms.formOf(1)?.turn ?? 0
      for (let k = 0; k < 10; k++) {
        at += 0.1
        world += worldStep
        reader.step(frameOf(0.2, 0), g, [haloOf(7, 0)], world, at, still)
        forms.update(g, at)
      }
      return (forms.formOf(1)?.turn ?? 0) - before
    }
    let world = 0
    run(1, false)
    const slow = run(1, false)
    expect(slow).toBeGreaterThan(0)
    expect(run(1000, false)).toBeCloseTo(slow, 6)
    expect(run(0, false)).toBeCloseTo(0, 6)
    expect(run(1, true)).toBe(0)
  })
})
