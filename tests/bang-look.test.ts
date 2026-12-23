import { describe, expect, test } from 'bun:test'
import { COSMOS } from '../src/config'
import { cosmicScale } from '../src/features/fate'
import { BANG_RATE } from '../src/render/bang/bang.constants'
import { BangClock, momentAt } from '../src/render/bang/bangTime'
import { matterMap, type MatterFrame } from '../src/render/bang/bangMatter'
import { rollOf } from '../src/render/bang/bangRoll'
import { FIXED_ROLL, RARE_NAMES, ROLL_RANGE } from '../src/render/bang/bangRoll.constants'
import { BangShow } from '../src/render/bang/bangShow'
import { bangTiles } from '../src/render/bang/bangTiles'
import type { BangView } from '../src/render/bang/bangView'
import { drawSingularityPoint, pullSky } from '../src/render/bang/singularity'
import { CALM_RATE } from '../src/render/bang/singularity.constants'
import { CloudLayer } from '../src/render/cloudLayer'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB } from '../src/render/palette'
import { Kind } from '../src/sim/bodies'
import { createGameRegion } from '../src/worker/gameRegion'

const W = 160
const H = 100
const DT = 1 / 30
const VIEW: BangView = { w: W, h: H, ox: W / 2, oy: H / 2, box: W }

/* The game's own art size at 1440 x 900, for what depends on how many cells a screen holds. */
const WIDE: BangView = { w: 480, h: 300, ox: 240, oy: 150, box: 480 }

const frames = new Map<number, MatterFrame & { kind: Uint8Array }>()

function frameOf(seed: number) {
  const had = frames.get(seed)
  if (had !== undefined) {
    return had
  }
  const region = createGameRegion(seed)
  region.enqueue({ type: 'bang' })
  region.step()
  const { bodies: b } = region
  const made = { count: b.count, x: b.x.slice(0, b.count), y: b.y.slice(0, b.count), vx: b.vx.slice(0, b.count), vy: b.vy.slice(0, b.count), mass: b.mass.slice(0, b.count), kind: Uint8Array.from(b.kind.slice(0, b.count)), period: COSMOS.size * cosmicScale(DT) }
  frames.set(seed, made)
  return made
}

function showOf(key: number, seed = 7): BangShow {
  const show = new BangShow(key)
  show.meet(frameOf(seed))
  return show
}

const linear = Array.from({ length: PALETTE_RGB.length / 3 }, (_, i) => {
  const f = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(PALETTE_RGB[i * 3] / 255) + 0.7152 * f(PALETTE_RGB[i * 3 + 1] / 255) + 0.0722 * f(PALETTE_RGB[i * 3 + 2] / 255)
})

const lightOf = (fb: Framebuffer): number => fb.pixels.reduce((sum, p) => sum + linear[p], 0) / fb.pixels.length

function correlation(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length
  let ma = 0
  let mb = 0
  for (let i = 0; i < n; i++) {
    ma += a[i] / n
    mb += b[i] / n
  }
  let ab = 0
  let aa = 0
  let bb = 0
  for (let i = 0; i < n; i++) {
    ab += (a[i] - ma) * (b[i] - mb)
    aa += (a[i] - ma) ** 2
    bb += (b[i] - mb) ** 2
  }
  return ab / Math.sqrt(aa * bb)
}

/* The gas alone, where it is now, counted straight on the screen's soft cells and blurred there: nothing shared with the show's own map. */
function gasOnScreen(seed: number, w: number, h: number): Float64Array {
  const f = frameOf(seed)
  const out = new Float64Array(w * h)
  const cell = f.period / w
  for (let i = 0; i < f.count; i++) {
    if (f.kind[i] !== Kind.Dust) {
      continue
    }
    const x = (((f.x[i] + f.period / 2) % f.period) + f.period) % f.period
    const sx = x / cell - 0.5
    const sy = (f.y[i] + (h * cell) / 2) / cell - 0.5
    for (let y = 0; y < h; y++) {
      for (let dx = -5; dx <= 5; dx++) {
        const gx = Math.round(sx) + dx
        const d = (gx - sx) ** 2 + (y - sy) ** 2
        if (d < 20) {
          out[y * w + (((gx % w) + w) % w)] += Math.exp(-d / 2.4)
        }
      }
    }
  }
  return out
}

describe('a start draws its own character', () => {
  test('one number gives the whole draw, inside its ranges, and two numbers differ', () => {
    expect(rollOf(FIXED_ROLL)).toEqual(rollOf(FIXED_ROLL))
    const seen = new Set<string>()
    for (let key = 0; key < 400; key++) {
      const roll = rollOf(key)
      for (const [name, [lo, hi]] of Object.entries(ROLL_RANGE)) {
        const v = roll[name as keyof typeof ROLL_RANGE]
        expect(v).toBeGreaterThanOrEqual(lo)
        expect(v).toBeLessThanOrEqual(hi)
      }
      for (const name of roll.rare) {
        seen.add(name)
      }
      expect(roll.rare.size).toBeLessThanOrEqual(2)
    }
    expect([...seen].sort()).toEqual([...RARE_NAMES].sort())
  })

  test('the same universe started twice looks different, and the same draw the same', () => {
    const paint = (key: number): Uint8Array => {
      const fb = new Framebuffer(W, H)
      showOf(key).under(fb, VIEW, 1, false)
      return fb.pixels
    }
    const first = paint(1)
    expect(paint(1)).toEqual(first)
    const other = paint(2)
    let same = 0
    for (let i = 0; i < first.length; i++) {
      same += first[i] === other[i] ? 1 : 0
    }
    expect(same / first.length).toBeLessThan(0.5)
  })
})

describe('the light', () => {
  const run = (key: number, calm: boolean): number[] => {
    const show = showOf(key)
    const fb = new Framebuffer(WIDE.w, WIDE.h)
    const out: number[] = []
    for (let t = 0; t < 15; t += 1 / 12) {
      fb.clear(C.void)
      show.under(fb, WIDE, t, calm)
      out.push(lightOf(fb))
    }
    return out
  }
  const worstBack = (light: readonly number[]): number => {
    const peak = light.indexOf(Math.max(...light))
    let worst = 0
    let top = 0
    for (let i = 0; i <= peak; i++) {
      top = Math.max(top, light[i])
      worst = Math.max(worst, top - light[i])
    }
    let low = light[peak]
    for (let i = peak; i < light.length; i++) {
      low = Math.min(low, light[i])
      worst = Math.max(worst, light[i] - low)
    }
    return worst
  }

  test('rises once and falls once in every draw, with no flash back of a twentieth of full light', () => {
    for (let key = 1; key <= 14; key++) {
      const light = run(key, false)
      expect(Math.max(...light)).toBeGreaterThan(0.5)
      expect(worstBack(light)).toBeLessThan(0.05)
      expect(light[light.length - 1]).toBeLessThan(0.01)
    }
  }, 60_000)

  test('no single frame stands out of the ones round it', () => {
    for (const key of [34, FIXED_ROLL]) {
      const show = showOf(key)
      const fb = new Framebuffer(WIDE.w, WIDE.h)
      const light: number[] = []
      for (let t = 2.2; t < 7; t += 1 / 60) {
        show.under(fb, WIDE, t, false)
        light.push(lightOf(fb))
      }
      const out = light.slice(2, -2).map((v, k) => Math.abs(v - (light[k + 1] + light[k + 3]) / 2))
      expect(Math.max(...out)).toBeLessThan(0.005)
    }
  }, 60_000)

  test('no part of the screen a tenth its size flashes more than three times in a second, at the fastest pace of the event', () => {
    const [nx, ny, side] = [10, 6, 48]
    const fps = 30
    for (const key of [28, 30, 9, FIXED_ROLL]) {
      const show = showOf(key)
      const fb = new Framebuffer(WIDE.w, WIDE.h)
      const low = new Float64Array(nx * ny)
      const high = new Float64Array(nx * ny)
      const turned = new Int8Array(nx * ny)
      const turns: number[][] = Array.from({ length: nx * ny }, () => [])
      for (let f = 0; f * BANG_RATE.most < 8 * fps; f++) {
        fb.clear(C.void)
        show.under(fb, WIDE, (f * BANG_RATE.most) / fps, false)
        for (let b = 0; b < nx * ny; b++) {
          let sum = 0
          for (let k = 0; k < side * side; k += 3) {
            sum += linear[fb.pixels[((((b / nx) | 0) * side + ((k / side) | 0)) * WIDE.w) + (b % nx) * side + (k % side)]]
          }
          const light = (sum * 3) / (side * side)
          low[b] = Math.min(low[b], light)
          high[b] = Math.max(high[b], light)
          if (turned[b] <= 0 && light - low[b] >= 0.1 && low[b] < 0.8) {
            turned[b] = 1
            high[b] = light
            turns[b].push(f)
          } else if (turned[b] > 0 && high[b] - light >= 0.1 && light < 0.8) {
            turned[b] = -1
            low[b] = light
            turns[b].push(f)
          }
        }
      }
      const most = Math.max(...turns.map((at) => Math.max(0, ...at.map((from) => at.filter((f) => f >= from && f < from + fps).length))))
      expect(most).toBeGreaterThan(0)
      expect(most).toBeLessThanOrEqual(6)
    }
  }, 60_000)

  test('the calm version comes up slower, less bright and evenly', () => {
    for (const key of [FIXED_ROLL, 3, 9]) {
      const light = run(key, true)
      const steps = light.slice(1).map((v, i) => Math.abs(v - light[i]))
      expect(worstBack(light)).toBeLessThan(0.02)
      expect(Math.max(...steps)).toBeLessThan(0.09)
      expect(Math.max(...light)).toBeLessThan(Math.max(...run(key, false)))
    }
  }, 60_000)

  test('the press draws the sky in and ends dark', () => {
    const fb = new Framebuffer(W, H)
    const at = (gather: number): number => {
      fb.clear(C.void)
      for (let k = 0; k < 60; k++) {
        fb.set((k * 37) % W, (k * 61) % H, C.slate)
      }
      pullSky(fb, W / 2, H / 2, gather)
      drawSingularityPoint(fb, { x: W / 2, y: H / 2, t: 8 + gather, hover: 0, toX: 0, toY: 0, gather, calm: false }, bangTiles.get().smooth)
      return lightOf(fb)
    }
    expect(at(0)).toBeGreaterThan(0)
    at(1)
    expect(fb.pixels.every((p) => p === C.void)).toBe(true)
  })
})

describe('the waiting point under reduced motion', () => {
  test('motes, breath and tongues all run at the same slower pace', () => {
    const shot = (t: number, calm: boolean): Uint8Array => {
      const fb = new Framebuffer(W, H)
      drawSingularityPoint(fb, { x: W / 2, y: H / 2, t, hover: 0, toX: 0, toY: 0, gather: 0, calm }, bangTiles.get().smooth)
      return Uint8Array.from(fb.pixels)
    }
    const apart = (a: Uint8Array, b: Uint8Array): number => a.reduce((n, v, k) => n + (v === b[k] ? 0 : 1), 0)
    for (const t of [10, 31.5, 77]) {
      expect(apart(shot(t, true), shot(t * CALM_RATE, false))).toBe(0)
      expect(apart(shot(t, true), shot(t, false))).toBeGreaterThan(0)
    }
  })
})

describe('the baked patterns', () => {
  test('repeat without a seam and show no straight line of their lattice', () => {
    const tiles = bangTiles.get()
    for (const tile of [tiles.smooth, tiles.boil, tiles.fine]) {
      const n = Math.sqrt(tile.length)
      for (const at of [(line: number, k: number) => tile[k * n + line], (line: number, k: number) => tile[line * n + k]]) {
        const steps = new Float64Array(n)
        const bends = new Float64Array(n)
        for (let line = 0; line < n; line++) {
          for (let k = 0; k < n; k++) {
            const next = at((line + 1) % n, k)
            const here = at(line, k)
            steps[line] += Math.abs(next - here)
            bends[line] += Math.abs(at((line + n - 1) % n, k) - 2 * here + next)
          }
        }
        const mean = (v: Float64Array): number => v.reduce((a, b) => a + b, 0) / n
        expect(steps[n - 1] / mean(steps)).toBeLessThan(1.6)
        if (tile === tiles.smooth) {
          expect(Math.max(...bends) / mean(bends)).toBeLessThan(1.9)
        }
      }
    }
  })
})

describe('the ripples are the universe itself', () => {
  const rippleOf = (seed: number, key: number): { alpha: number[]; w: number; h: number } => {
    const show = showOf(key, seed)
    const fb = new Framebuffer(W, H)
    const clouds = new CloudLayer()
    clouds.ensure(W, H)
    clouds.clear()
    show.under(fb, VIEW, 16, false)
    clouds.finish()
    show.soft(clouds)
    return { alpha: Array.from({ length: clouds.width * clouds.height }, (_, i) => clouds.backdrop[i * 4 + 3]), w: clouds.width, h: clouds.height }
  }

  test('they lie on the real gas of their own seed, whatever the draw, and not on that of another', () => {
    for (const [seed, other] of [[7, 42], [42, 2026], [2026, 7]]) {
      for (const key of [FIXED_ROLL, 2]) {
        const { alpha, w, h } = rippleOf(seed, key)
        expect(correlation(alpha, gasOnScreen(seed, w, h))).toBeGreaterThan(0.65)
        expect(Math.abs(correlation(alpha, gasOnScreen(other, w, h)))).toBeLessThan(0.3)
      }
    }
  })

  test('the last fog stands where matter is dense', () => {
    const show = showOf(FIXED_ROLL)
    const fb = new Framebuffer(W, H)
    show.under(fb, VIEW, 10, false)
    const map = matterMap(frameOf(7))
    const n = Math.sqrt(map.length)
    const lit: number[] = []
    const dense: number[] = []
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        lit.push(fb.pixels[y * W + x] === C.void ? 0 : 1)
        const u = (x + 0.5 - VIEW.ox) / VIEW.box
        const v = (y + 0.5 - VIEW.oy) / VIEW.box
        dense.push(map[Math.floor((v - Math.floor(v)) * n) * n + Math.floor((u - Math.floor(u)) * n)])
      }
    }
    expect(correlation(lit, dense)).toBeGreaterThan(0.55)
  })

  test('a view moved by a whole box shows the same picture once space has come to rest', () => {
    const show = showOf(FIXED_ROLL)
    const a = new Framebuffer(W, H)
    const b = new Framebuffer(W, H)
    show.under(a, VIEW, 11.6, false)
    show.under(b, { ...VIEW, ox: VIEW.ox - VIEW.box }, 11.6, false)
    let same = 0
    for (let i = 0; i < a.pixels.length; i++) {
      same += a.pixels[i] === b.pixels[i] ? 1 : 0
    }
    expect(same / a.pixels.length).toBeGreaterThan(0.98)
  })
})

describe('the clock of the event', () => {
  test('a pause stops it, a fast clock hurries it within limits, a slow one does not drag it', () => {
    const clock = new BangClock()
    let wall = 0
    const run = (seconds: number, speed: number, paused = false): number => {
      const from = clock.age
      for (let k = 0; k < seconds * 60; k++) {
        wall += 1 / 60
        clock.step(wall, speed, paused)
      }
      return clock.age - from
    }
    clock.step(0, 1, false)
    expect(run(1, 1)).toBeCloseTo(1, 6)
    expect(run(2, 1, true)).toBe(0)
    expect(run(1, 1.25)).toBeCloseTo(1.25, 6)
    expect(run(1, 64)).toBeCloseTo(BANG_RATE.most, 6)
    expect(run(1, 1e-5)).toBeCloseTo(1, 6)
  })

  test('a pause holds the picture and frames between two worked-out moments match a picture made whole', () => {
    const show = showOf(28)
    const fb = new Framebuffer(WIDE.w, WIDE.h)
    let at = 3
    for (let k = 0; k < 60; k++) {
      at += 1 / 60
      fb.clear(C.void)
      show.under(fb, WIDE, at, false)
    }
    const running = fb.pixels.slice()
    fb.clear(C.void)
    show.under(fb, WIDE, at, false)
    expect(fb.pixels).toEqual(running)
    const whole = new Framebuffer(WIDE.w, WIDE.h)
    showOf(28).under(whole, WIDE, at, false)
    let far = 0
    for (let k = 0; k < running.length; k++) {
      far += Math.abs(linear[running[k]] - linear[whole.pixels[k]])
    }
    expect(far / running.length).toBeLessThan(0.02)
  })

  test('it is over in 10 to 16 seconds at 1x and leaves nothing to draw later', () => {
    for (let key = 0; key < 50; key++) {
      const show = new BangShow(key)
      expect(momentAt(10, show.roll, false).over).toBe(false)
      expect(momentAt(16, show.roll, false).over).toBe(true)
      expect(show.shows(60)).toBe(false)
    }
  })
})
