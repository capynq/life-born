import { describe, expect, test } from 'bun:test'
import { shownHistory, shownMorph } from '../src/app/galaxyKind'
import type { HaloRow } from '../src/galaxies/haloRows'
import type { Galaxy } from '../src/galaxies/tracker'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { GalaxyBaker } from '../src/render/galaxyBake'
import { stillLight } from '../src/render/galaxyField'
import { SHAPE_HOLD_S } from '../src/render/galaxyForm.constants'
import { GalaxyForms } from '../src/render/galaxyFormDraw'
import { FormTrack, tideOn } from '../src/render/galaxyFormTrack'
import { GalaxyPainter } from '../src/render/galaxyPainter'
import type { GalaxyReading } from '../src/render/galaxyReading'
import { formSeedOf, galaxySpecOf, type GalaxyShape } from '../src/render/galaxyShape'
import { crowdOf, FormTracks } from '../src/render/galaxyTracks'
import type { GalaxyHistory } from '../src/ui/describeGalaxy'

const DISC: GalaxyShape = { hand: 1, life: 3, clump: 0, heavy: 1, old: 0 }
const BALL: GalaxyShape = { hand: 0, life: 0, clump: 0, heavy: 0, old: 1 }

function galaxyOf(over: Partial<Galaxy> = {}): Galaxy {
  return {
    uid: 1, name: 'G', tag: 'T', anchorId: 77, count: 60, members: new Set([1, 2, 3]), cx: 0, cy: 0, vx: 0, vy: 0, stellarMass: 1200, stars: 60, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0,
    radius: 90, morph: 'ELLIPTICAL', vOverSigma: 0, axisRatio: 0.8, size: 'STANDARD', established: true, ...over,
  }
}
const haloOf = (uid: number, x: number, over: Partial<HaloRow> = {}): HaloRow => ({ uid, anchorId: uid, x, y: 0, mass: 9000, rt: 200, stellarMass: 1200, centralHoleId: -1, ...over })
const reading = (over: Partial<GalaxyReading> = {}): GalaxyReading => ({ spin: 0, life: 0.5, clump: 0, age: 0.2, heavy: 0.2, omega: 0.02, xx: 1, yy: 1, xy: 0, feed: 0, jet: false, axis: 0, ...over })

/* A page that follows its galaxies, one step of 0.1 s a call. */
function page(period = 0): { forms: GalaxyForms; tick: (galaxies: Galaxy[], halos: HaloRow[], r?: GalaxyReading) => void } {
  const forms = new GalaxyForms()
  let t = 0
  return {
    forms,
    tick: (galaxies, halos, r = reading()) => {
      t += 0.1
      for (const body of forms.follow(galaxies, halos, period, 100 * t, 0, 5)) {
        forms.read(body, r)
      }
      forms.update(galaxies, t)
    },
  }
}

describe('one galaxy, one picture', () => {
  test('a galaxy that gets its record, or another one, keeps its track, its seed and its size on screen', () => {
    const { forms, tick } = page()
    for (let k = 0; k < 30; k++) {
      tick([galaxyOf()], [])
    }
    const was = forms.formOf(1) as FormTrack
    const { seed, spec } = was
    let last = was.radius
    for (const key of [2, 3, 2, undefined]) {
      for (let k = 0; k < 40; k++) {
        tick([galaxyOf({ key })], [haloOf(2, 0, { stellarMass: 140 }), haloOf(3, 60, { rt: 260, stellarMass: 140 })])
        expect(forms.count).toBe(1)
        expect(forms.formOf(1)).toBe(was)
        expect(Math.abs(Math.log(was.radius / last))).toBeLessThan(0.05)
        expect(was.crowd).toBe(0)
        expect(was.merge).toBe(0)
        last = was.radius
      }
    }
    expect(was.seed).toBe(seed)
    expect(was.spec).toBe(spec)
  })

  test('a later galaxy seeded from the same number is no twin of the first', () => {
    const { forms, tick } = page()
    const second = galaxyOf({ uid: 2, cx: 2000 })
    tick([galaxyOf()], [])
    tick([galaxyOf({ key: 4 })], [haloOf(4, 0)])
    tick([galaxyOf({ key: 4 }), second], [haloOf(4, 0)])
    const first = forms.formOf(1) as FormTrack
    const later = forms.formOf(2) as FormTrack
    expect(first.seed).toBe(formSeedOf(77, 5))
    expect(later.seed).not.toBe(first.seed)
  })

  test('two halos that are both painted keep their places when the galaxy turns to the other', () => {
    const { forms, tick } = page()
    const halos = [haloOf(2, 0), haloOf(3, 500)]
    tick([galaxyOf({ key: 2 })], halos)
    const [a, b] = [forms.formOf(1)?.id, 3 - (forms.formOf(1)?.id ?? 0)]
    tick([galaxyOf({ key: 3 })], halos)
    expect(forms.count).toBe(2)
    expect(forms.formOf(1)?.id).toBe(b)
    expect(a).not.toBe(b)
  })

  test('one that fades neither crowds nor pulls at the others', () => {
    const { forms, tick } = page()
    const halos = [haloOf(2, 0), haloOf(3, 300)]
    const both = [galaxyOf({ key: 2 }), galaxyOf({ uid: 2, key: 3, cx: 300 })]
    for (let k = 0; k < 30; k++) {
      tick(both, halos)
    }
    const t = forms.formOf(1) as FormTrack
    expect(t.crowd).toBeGreaterThan(0)
    expect(t.merge).toBeGreaterThan(0.5)
    let { crowd, merge } = t
    for (let k = 0; k < 15; k++) {
      tick([both[0]], [halos[0]])
      expect(forms.count).toBe(2)
      expect(t.crowd).toBeLessThan(crowd)
      expect(t.crowd).toBeGreaterThan(0.8 * crowd)
      expect(t.merge).toBeLessThan(merge)
      crowd = t.crowd
      merge = t.merge
    }
  })

  test('neighbours are found across the edge of the box', () => {
    const tracks = new FormTracks()
    const body = (key: number, x: number): Parameters<FormTracks['add']>[0] => ({ key, seedOf: key, uid: key, main: true, x, y: 0, r: 200, mass: 1200, hole: -1, galaxy: galaxyOf() })
    const a = tracks.add(body(1, 4900), reading(), 0, 0, 1)
    const b = tracks.add(body(2, -4900), reading(), 0, 0, 1)
    expect(crowdOf(a, [a, b], 10000)).toBeCloseTo(1 / 200)
    expect(tideOn(a, [a, b], 10000)).toMatchObject({ id: b.id, angle: 0 })
    expect(tideOn(a, [a, b])).toBeNull()
  })

  test('the same halo number looks different in another universe', () => {
    expect(formSeedOf(7, 1)).not.toBe(formSeedOf(7, 2))
    expect(formSeedOf(7, 1)).toBe(formSeedOf(7, 1))
  })
})

describe('sprites and points', () => {
  test('any number of tides leaves the galaxies their sprites', () => {
    const baker = new GalaxyBaker()
    const bake = (ask: () => void): void => {
      for (let k = 0; k < 400; k++) {
        ask()
        baker.pump(Number.POSITIVE_INFINITY)
        if (baker.waiting === 0) {
          return
        }
      }
    }
    for (let seed = 0; seed < 40; seed++) {
      bake(() => baker.tide(seed, 1, 60))
    }
    const specs = [1, 2, 3].map((seed) => galaxySpecOf(seed, DISC))
    for (const spec of specs) {
      bake(() => baker.galaxy(spec, 100))
    }
    expect(specs.every((spec) => baker.ready(spec, 100))).toBe(true)
    for (const spec of specs) {
      baker.galaxy(spec, 100)
    }
    expect(baker.waiting).toBe(0)
  })

  test('a galaxy that hands over to its stars never vanishes while its shape changes', () => {
    const { forms, tick } = page()
    const camera = new Camera()
    camera.setView(400, 400)
    camera.zoom = 150 / 190
    const drawn = (): number => {
      forms.draw(new Framebuffer(400, 400), camera, 1, 0, null)
      return forms.drawnPixels
    }
    const at = (spin: number): void => tick([galaxyOf({ key: 2 })], [haloOf(2, 0)], reading({ spin }))
    for (let k = 0; k < 200; k++) {
      at(1)
      drawn()
    }
    const whole = drawn()
    expect(whole).toBeGreaterThan(500)
    let changed = false
    let last = whole
    for (let k = 0; k < 10 * (SHAPE_HOLD_S + 20); k++) {
      at(0)
      const now = drawn()
      expect(now).toBeGreaterThan(0.4 * whole)
      expect(Math.abs(now - last)).toBeLessThan(0.05 * whole)
      last = now
      changed ||= forms.formOf(1)?.from !== null
    }
    expect(changed).toBe(true)
    expect(forms.formOf(1)?.spec.kind).toBe('elliptical')
  })

  test('a smooth ball is not painted again as time passes', () => {
    const body = { key: 2, seedOf: 2, uid: 1, main: true, x: 0, y: 0, r: 200, mass: 1200, hole: -1, galaxy: galaxyOf() }
    const t = new FormTrack(body, reading(), 0, 1)
    const baker = new GalaxyBaker()
    const painter = new GalaxyPainter()
    painter.paint(baker, t, 60, 1)
    baker.pump(Number.POSITIVE_INFINITY)
    painter.paint(baker, t, 60, 1)
    t.step(body, 0.1, 100, 0)
    expect(t.turn).toBe(0)
    expect(painter.paint(baker, t, 60, 1)).toBe(0)
  })

  test('a ball fades to nothing before its edge, ever more gently', () => {
    const spec = galaxySpecOf(3, BALL)
    let last = Number.POSITIVE_INFINITY
    for (let r = 0.02; r < 1.12; r += 0.02) {
      const light = stillLight(spec, r, 0)
      expect(light).toBeLessThanOrEqual(last)
      last = light
    }
    expect(stillLight(spec, 1, 0)).toBeLessThan(0.0002)
  })
})

describe('what the card may say', () => {
  const formsAs = (shape: GalaxyShape, seed = 1): Pick<GalaxyForms, 'formOf'> => ({ formOf: () => ({ spec: galaxySpecOf(seed, shape) }) as FormTrack })
  const history = { rows: [], since: 'since 4.0 Gyr', sinceAge: 4 } as unknown as GalaxyHistory

  test('since when is told only of the type that is painted', () => {
    const galaxy = galaxyOf({ morph: 'ELLIPTICAL' })
    expect(shownHistory(history, shownMorph(formsAs(BALL), galaxy), galaxy)).toBe(history)
    const other = shownHistory(history, shownMorph(formsAs(DISC), galaxy), galaxy)
    expect(other?.since).toBeUndefined()
    expect(other?.sinceAge).toBeUndefined()
    expect(other?.rows).toBe(history.rows)
  })

  test('a bar is a look, never a word', () => {
    const barred = Array.from({ length: 40 }, (_, k) => k).find((k) => galaxySpecOf(k, DISC).kind === 'barred') as number
    expect(shownMorph(formsAs(DISC, barred), galaxyOf())).toBe('SPIRAL')
  })
})
