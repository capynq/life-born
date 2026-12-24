import { beforeAll, describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB } from '../src/render/palette'
import { BOW_BRUSH } from '../src/render/rare/bowShock'
import { openAt } from '../src/render/rare/markPlace'
import { NO_MARKS, type StarMarks } from '../src/render/rare/markBook'
import { drawMark } from '../src/render/rare/markLayer'
import { stepNoiseSheet } from '../src/render/rare/noiseSheet'
import { SOOT_BRUSH } from '../src/render/rare/sootShells'
import { drawMarksOver, drawMarksUnder, drawSoot, marksReach, placeAt } from '../src/render/rare/starMarks'
import { DUST_BRUSH, dustDim } from '../src/render/rare/worldDust'
import { setTwinkleStill, stepStarTime } from '../src/render/starTime'

const [W, H] = [320, 220]
const [X, Y] = [160, 110]

beforeAll(() => {
  stepNoiseSheet(Infinity)
})

const wear = (marks: Partial<StarMarks>): StarMarks => ({ ...NO_MARKS, ...marks })
const ALL = { disc: 1, soot: 1, bow: 1, dust: 1, bowX: 0, bowY: -1 }

function drawn(marks: Partial<StarMarks>, r: number, id: number, realTime = 5): Framebuffer {
  const fb = new Framebuffer(W, H)
  drawSoot(fb, placeAt(X, Y, r, id), wear(marks), realTime)
  drawMarksUnder(fb, placeAt(X, Y, r, id), wear(marks), 48, false, realTime)
  drawMarksOver(fb, placeAt(X, Y, r, id), wear(marks), realTime)
  return fb
}

function painted(fb: Framebuffer): { x: number; y: number }[] {
  const empty = new Framebuffer(W, H).pixels[0]
  return [...fb.pixels].flatMap((p, i) => (p === empty ? [] : [{ x: (i % W) + 0.5 - X, y: Math.floor(i / W) + 0.5 - Y }]))
}

const mean = (at: { x: number; y: number }[], of: 'x' | 'y'): number => at.reduce((s, p) => s + p[of], 0) / at.length

describe('each mark lies where its cause puts it', () => {
  test('the bow stands ahead of the star on the way it goes', () => {
    for (const [bowX, bowY] of [[0, -1], [1, 0], [-0.6, 0.8]]) {
      const at = painted(drawn({ bow: 1, bowX, bowY }, 12, 40 + bowX))
      expect(at.length).toBeGreaterThan(100)
      expect(Math.max(...at.filter((p) => Math.abs(p.x * bowY - p.y * bowX) < 4).map((p) => p.x * bowX + p.y * bowY))).toBeGreaterThan(24)
      expect(Math.max(...at.filter((p) => Math.abs(p.x * bowY - p.y * bowX) < 4).map((p) => -p.x * bowX - p.y * bowY))).toBeLessThan(0)
    }
  })

  test('the disc is wide and flat, the soot round, and nothing reaches past what is told', () => {
    const spread = (marks: Partial<StarMarks>, id: number): number => {
      const at = painted(drawn(marks, 12, id))
      for (const p of at) {
        expect(Math.hypot(p.x, p.y)).toBeLessThan(marksReach(wear(marks)) * 12 + 2)
      }
      return Math.max(...at.map((p) => Math.abs(p.x))) / Math.max(...at.map((p) => Math.abs(p.y)))
    }
    expect(spread({ disc: 1 }, 51)).toBeGreaterThan(2)
    expect(spread({ soot: 1 }, 52)).toBeLessThan(1.4)
    expect(Math.abs(mean(painted(drawn({ soot: 1 }, 12, 52)), 'x'))).toBeLessThan(6)
  })

  test('a star too small to show one, and one with none, stay plain', () => {
    expect(painted(drawn(ALL, 1, 53))).toHaveLength(0)
    expect(painted(drawn({}, 12, 54))).toHaveLength(0)
  })
})

describe('what a star wears opens out with the zoom', () => {
  const reachAt = (marks: Partial<StarMarks>, zoom: number, id: number): number => {
    const fb = new Framebuffer(W, H)
    const at = placeAt(X, Y, 10, id, 1, openAt(zoom))
    drawSoot(fb, at, wear(marks), 5)
    drawMarksUnder(fb, placeAt(X, Y, 10, id, 1, openAt(zoom)), wear(marks), 48, false, 5)
    drawMarksOver(fb, placeAt(X, Y, 10, id, 1, openAt(zoom)), wear(marks), 5)
    return Math.max(0, ...painted(fb).map((p) => Math.hypot(p.x, p.y))) / 10
  }

  test('soot from afar lies within about twice its star, and nothing draws in on the way nearer', () => {
    let id = 700
    for (const marks of [{ soot: 1 }, { disc: 1 }, { bow: 1 }, { dust: 1 }]) {
      const reaches = [0.5, 1.5, 10, 100, 150, 200, 300, 400, 900].map((zoom) => reachAt(marks, zoom, id))
      id++
      reaches.slice(1).forEach((r, k) => expect(r).toBeGreaterThan(reaches[k] - 0.25))
      expect(reaches[7]).toBeGreaterThan(reaches[0] * 1.3)
      if ('soot' in marks) {
        expect(reaches[0]).toBeLessThan(2.5)
        expect(reaches[7]).toBeGreaterThan(5)
      }
    }
  })
})

describe('the dust of a dead world', () => {
  const lum = (p: number): number => 0.2126 * PALETTE_RGB[p * 3] + 0.7152 * PALETTE_RGB[p * 3 + 1] + 0.0722 * PALETTE_RGB[p * 3 + 2]

  test('hides a fifth of its star at the most, and never blinks', () => {
    for (const r of [6, 40]) {
      const fb = new Framebuffer(W, H)
      const disc = [...fb.pixels.keys()].filter((i) => Math.hypot((i % W) + 0.5 - X, Math.floor(i / W) + 0.5 - Y) < r)
      let was = Number.NaN
      for (let time = 0; time < 95; time += 0.05) {
        disc.forEach((i) => (fb.pixels[i] = C.starYellow))
        drawMark(fb, DUST_BRUSH, { x: X, y: Y, r, id: 6037 + r, dim: 1, open: 1 }, null, time)
        const lit = disc.reduce((s, i) => s + lum(fb.pixels[i]), 0) / disc.length / lum(C.starYellow)
        expect(lit).toBeGreaterThan(0.795)
        expect(dustDim(6037, 1, time)).toBeLessThanOrEqual(0.2)
        if (!Number.isNaN(was)) {
          expect(Math.abs(lit - was)).toBeLessThan(0.03)
        }
        was = lit
      }
    }
  })
})

describe('a wide mark is kept and painted a few rows a frame', () => {
  const whole = (time: number, id: number): Uint8Array => {
    const fb = new Framebuffer(W, H)
    drawMark(fb, SOOT_BRUSH, { x: X, y: Y, r: 12, id, dim: 1, open: 1 }, null, time)
    return fb.pixels.slice()
  }

  test('so it changes now and then, and not each frame', () => {
    let was = whole(10, 60)
    let changes = 0
    for (let k = 1; k <= 240; k++) {
      const now = whole(10 + k / 60, 60)
      changes += now.some((p, i) => p !== was[i]) ? 1 : 0
      was = now
    }
    expect(changes).toBeGreaterThan(0)
    expect(changes).toBeLessThan(40)
  })

  test('it stands still with its star and its clock, and goes along with its star', () => {
    const first = whole(20, 61)
    for (let k = 0; k < 30; k++) {
      expect(whole(20, 61)).toEqual(first)
    }
    const fb = new Framebuffer(W, H)
    drawMark(fb, SOOT_BRUSH, { x: X + 3, y: Y, r: 12, id: 61, dim: 1, open: 1 }, null, 20)
    const moved = fb.pixels
    let same = 0
    let inked = 0
    for (let y = 60; y < 160; y++) {
      for (let x = 80; x < 240; x++) {
        inked += first[y * W + x] === 0 ? 0 : 1
        same += moved[y * W + x + 3] === first[y * W + x] ? 1 : 0
      }
    }
    expect(inked).toBeGreaterThan(0)
    expect(same).toBe(100 * 160)
  })

  test('time that goes back, as after a reload, shows the older moment at once', () => {
    const old = whole(3, 62)
    for (let k = 0; k < 30; k++) {
      whole(40, 62)
    }
    expect(whole(40, 62)).not.toEqual(old)
    expect(whole(3, 62)).toEqual(old)
  })

  test('the bow is painted of the way the star goes', () => {
    const fb = new Framebuffer(W, H)
    drawMark(fb, BOW_BRUSH, { x: X, y: Y, r: 12, id: 63, dim: 1, open: 1 }, { x: 1, y: 0, hot: false }, 1)
    expect(mean(painted(fb), 'x')).toBeGreaterThan(-20)
    expect(Math.abs(mean(painted(fb), 'y'))).toBeLessThan(6)
  })
})

describe('pause and reduced motion', () => {
  test('stand every mark still', () => {
    setTwinkleStill(true)
    stepStarTime(1, 0)
    const first = drawn(ALL, 12, 70, 1)
    for (let k = 1; k < 30; k++) {
      stepStarTime(1 + k, k)
      const now = drawn(ALL, 12, 70, 1 + k)
      expect(now.pixels).toEqual(first.pixels)
      expect(now.emissive).toEqual(first.emissive)
    }
    setTwinkleStill(false)
  })
})
