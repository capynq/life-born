import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { STAR_PORTRAIT_ART, StarPortrait, blackbody, neutronLook, renderStar, starLook } from '../src/ui/starPortrait'
import { RemnantBook } from '../src/render/remnantBook'
import { holePictureKey } from '../src/render/holePortrait'
import { neutronPictureKey, type NeutronPicture } from '../src/render/neutronPortrait'
import { renderGalaxy } from '../src/ui/galaxyPortrait'
import { PORTRAIT_ART } from '../src/ui/artUnit'

function drawn(kind: number, flags: number, mass: number): { px: Uint8ClampedArray; count: number } {
  const px = new Uint8ClampedArray(STAR_PORTRAIT_ART * STAR_PORTRAIT_ART * 4)
  renderStar(starLook(kind, flags, mass), px)
  let count = 0
  for (let i = 3; i < px.length; i += 4) {
    if (px[i] > 200) {
      count++
    }
  }
  return { px, count }
}

describe('star portraits', () => {
  test('kinds map to their looks', () => {
    expect(starLook(Kind.WhiteDwarf, 0, 1).kind).toBe('white')
    expect(starLook(Kind.NeutronStar, 0, 1).kind).toBe('neutron')
    expect(starLook(Kind.BlackHole, 0, 1).kind).toBe('black')
    expect(starLook(Kind.Star, Flag.Giant, 1).kind).toBe('giant')
    expect(starLook(Kind.Star, 0, 1).kind).toBe('star')
  })

  test('giants are bigger and redder than main-sequence stars', () => {
    const sun = starLook(Kind.Star, 0, GAME_MASS_PER_SUN)
    const giant = starLook(Kind.Star, Flag.Giant, GAME_MASS_PER_SUN)
    expect(giant.radius).toBeGreaterThan(sun.radius)
    const [sr, , sb] = blackbody(sun.tempK)
    const [gr, , gb] = blackbody(giant.tempK)
    expect(gr - gb).toBeGreaterThan(sr - sb)
  })

  test('a white dwarf is a small disc, a giant fills more of the frame', () => {
    expect(drawn(Kind.WhiteDwarf, 0, 1).count).toBeLessThan(drawn(Kind.Star, 0, GAME_MASS_PER_SUN).count)
    expect(drawn(Kind.Star, Flag.Giant, GAME_MASS_PER_SUN).count).toBeGreaterThan(drawn(Kind.Star, 0, GAME_MASS_PER_SUN).count)
  })

  test('a black hole has a dark centre and a photon ring', () => {
    const { px } = drawn(Kind.BlackHole, 0, 1)
    const centre = (24 * STAR_PORTRAIT_ART + 24) * 4
    expect(px[centre + 3]).toBe(255)
    expect(px[centre]).toBeLessThan(20)
    let rim = 0
    for (let y = 0; y < STAR_PORTRAIT_ART; y++) {
      for (let x = 0; x < STAR_PORTRAIT_ART; x++) {
        const d = Math.hypot(x + 0.5 - 24, y + 0.5 - 24)
        if (d > 7 && d < 9 && px[(y * STAR_PORTRAIT_ART + x) * 4 + 3] > 0) {
          rim++
        }
      }
    }
    expect(rim).toBeGreaterThan(0)
  })

  test('a neutron star of no known past is a small bright ball with light round it that stays in the frame', () => {
    const { px, count } = drawn(Kind.NeutronStar, 0, 1)
    const centre = (24 * STAR_PORTRAIT_ART + 24) * 4
    expect(px[centre + 3]).toBe(255)
    expect(px[centre]).toBeGreaterThan(150)
    expect(count).toBeGreaterThan(100)
    expect(count).toBeLessThan(STAR_PORTRAIT_ART * STAR_PORTRAIT_ART * 0.4)
  })
})

describe('a binary in one frame (LB-127)', () => {
  const blobs = (px: Uint8ClampedArray, art: number): number => {
    const seen = new Uint8Array(art * art)
    let count = 0
    for (let start = 0; start < art * art; start++) {
      if (seen[start] === 1 || px[start * 4 + 3] < 200) {
        continue
      }
      count++
      const stack = [start]
      seen[start] = 1
      while (stack.length > 0) {
        const o = stack.pop() ?? 0
        const x = o % art
        const y = Math.floor(o / art)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx
          const ny = y + dy
          const n = ny * art + nx
          if (nx >= 0 && nx < art && ny >= 0 && ny < art && seen[n] === 0 && px[n * 4 + 3] >= 200) {
            seen[n] = 1
            stack.push(n)
          }
        }
      }
    }
    return count
  }
  const M = GAME_MASS_PER_SUN

  test('a wide pair draws two separate stars inside the frame, a close pair one touching shape', () => {
    for (const [close, want] of [[false, 2], [true, 1]] as const) {
      const look = { ...starLook(Kind.Star, 0, 1.2 * M), pair: { look: starLook(Kind.Star, 0, 0.7 * M), close } }
      const px = new Uint8ClampedArray(PORTRAIT_ART * PORTRAIT_ART * 4)
      renderStar(look, px, PORTRAIT_ART)
      expect(blobs(px, PORTRAIT_ART)).toBe(want)
      for (let k = 0; k < PORTRAIT_ART; k++) {
        expect(px[k * 4 + 3]).toBeLessThan(200)
        expect(px[((PORTRAIT_ART - 1) * PORTRAIT_ART + k) * 4 + 3]).toBeLessThan(200)
      }
    }
  })

  test('a giant and its companion still fit the frame', () => {
    const look = { ...starLook(Kind.Star, Flag.Giant, 1.5 * M), pair: { look: starLook(Kind.Star, 0, 1.4 * M), close: false } }
    const px = new Uint8ClampedArray(PORTRAIT_ART * PORTRAIT_ART * 4)
    renderStar(look, px, PORTRAIT_ART)
    expect(blobs(px, PORTRAIT_ART)).toBe(2)
  })
})

describe('the galaxy portrait (LB-127)', () => {
  const lit = (morph: 'ELLIPTICAL' | 'DISC' | 'SPIRAL' | 'BARRED SPIRAL' | 'IRREGULAR', q: number): { px: Uint8ClampedArray; n: number; warm: number } => {
    const pts: number[] = []
    for (let k = 0; k < 200; k++) {
      const t = k * 2.399
      const r = Math.sqrt(k / 200) * 10
      pts.push(r * Math.cos(t), r * Math.sin(t) * q)
    }
    const points = Float64Array.from(pts)
    const px = new Uint8ClampedArray(PORTRAIT_ART * PORTRAIT_ART * 4)
    renderGalaxy({ key: '', seed: 3, morph, axisRatio: q, points: () => points }, points, px, PORTRAIT_ART)
    let n = 0
    let warm = 0
    for (let i = 0; i < px.length; i += 4) {
      n += px[i + 3] > 0 ? 1 : 0
      warm += px[i + 3] > 0 && px[i] > px[i + 2] ? 1 : 0
    }
    return { px, n, warm }
  }

  test('each type draws a dim picture, an elliptical warm and a disc cool, lying along its stars', () => {
    for (const morph of ['ELLIPTICAL', 'DISC', 'SPIRAL', 'BARRED SPIRAL', 'IRREGULAR'] as const) {
      const g = lit(morph, 0.5)
      expect(g.n).toBeGreaterThan(200)
      expect(g.n).toBeLessThan(PORTRAIT_ART * PORTRAIT_ART * 0.8)
      let peak = 0
      for (let i = 0; i < g.px.length; i += 4) {
        peak = Math.max(peak, g.px[i] + g.px[i + 1] + g.px[i + 2])
      }
      expect(peak).toBeLessThan(3 * 250)
    }
    expect(lit('ELLIPTICAL', 0.8).warm).toBeGreaterThan(lit('ELLIPTICAL', 0.8).n / 2)
    expect(lit('DISC', 0.4).warm).toBeLessThan(lit('DISC', 0.4).n / 10)
    const flat = lit('DISC', 0.35).px
    let wide = 0
    let tall = 0
    for (let k = 0; k < PORTRAIT_ART; k++) {
      wide += flat[((PORTRAIT_ART / 2) * PORTRAIT_ART + k) * 4 + 3] > 0 ? 1 : 0
      tall += flat[(k * PORTRAIT_ART + PORTRAIT_ART / 2) * 4 + 3] > 0 ? 1 : 0
    }
    expect(wide).toBeGreaterThan(tall)
  })
})

describe('when a remnant picture is drawn again', () => {
  const shown = { hot: 1, nebula: 0, beam: 1, loops: 1, fan: 0, ring: 0, wings: 0, cool: 2, phase: 2.2 }
  const star: NeutronPicture = { axis: -1.9, shown }

  test('two neutron stars with the same parts differ by their axis, and by the phase they stand at when motion is off, so a still card redraws', () => {
    const turned = { axis: star.axis, shown: { ...shown, phase: 4 } }
    expect(neutronPictureKey({ axis: -1.2, shown })).not.toBe(neutronPictureKey(star))
    expect(neutronPictureKey(turned, true)).not.toBe(neutronPictureKey(star, true))
    expect(neutronPictureKey(turned, false)).toBe(neutronPictureKey(star, false))
    expect(neutronPictureKey({ axis: star.axis, shown: { ...shown } }, true)).toBe(neutronPictureKey(star, true))
  })

  test('a turning neutron star is drawn a dozen times a second on the card, however often it is shown', () => {
    let drawn = 0
    const card = Object.assign(Object.create(StarPortrait.prototype) as object, {
      key: '',
      art: STAR_PORTRAIT_ART,
      image: { data: new Uint8ClampedArray(STAR_PORTRAIT_ART * STAR_PORTRAIT_ART * 4) },
      ctx: { putImageData: () => drawn++ },
    }) as unknown as StarPortrait
    const book = new RemnantBook()
    const facts = { mass: 4.2, age: 30, progenitor: 30, pulsar: true, beam: 1, periodS: 0.2, sense: 1 }
    for (let k = 0; k < 60; k++) {
      const at = 10 + (k + 0.5) / 60
      card.show(neutronLook({ axis: star.axis, shown: book.neutron(1, facts, at, 0) }), at)
    }
    expect(drawn).toBe(12)
  })

  test('two holes that tear a star differ by the side it came from', () => {
    const torn = { lambda: 0.1, jet: 0, torn: 1, tornAngle: 0.5 }
    expect(holePictureKey({ ...torn, tornAngle: 2 })).not.toBe(holePictureKey(torn))
    expect(holePictureKey({ ...torn, torn: 0, tornAngle: 2 })).toBe(holePictureKey({ ...torn, torn: 0 }))
  })
})
