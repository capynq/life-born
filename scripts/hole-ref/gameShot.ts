import { writeFileSync } from 'node:fs'
import { Bloom } from '../../src/render/bloom'
import { CloseHole } from '../../src/render/closeHole'
import { CloudLayer } from '../../src/render/cloudLayer'
import { composeRGBA } from '../../src/render/compose'
import { bayer } from '../../src/render/dither'
import { Framebuffer } from '../../src/render/framebuffer'
import { C } from '../../src/render/palette'
import { encodePNG } from '../../src/render/png'
import { hash32 } from '../../src/sim/rng'
import type { ShotCase, Star } from './refShade'

export interface Frame {
  w: number
  h: number
  cx: number
  cy: number
  size: number
}

export interface GameOptions {
  axis?: number
  inclination?: number
  fill?: boolean
  time: number
  wind?: number
}

export function testStars(f: Frame, seed: number): Star[] {
  const stars: Star[] = []
  const n = Math.floor((f.w * f.h) / 260)
  for (let k = 0; k < n; k++) {
    const roll = hash32(seed, k + 7) % 10
    stars.push({ x: hash32(seed, k) % f.w, y: hash32(seed, k + 99991) % f.h, color: roll < 5 ? C.steel : roll < 8 ? C.mist : C.white })
  }
  for (const [dx, dy] of [[1, -3], [-14, 9], [33, 5], [-2, 44], [52, -20], [-40, -30]]) {
    stars.push({ x: f.cx + dx, y: f.cy + dy, color: C.white })
  }
  return stars
}

function paintFill(fb: Framebuffer, f: Frame): void {
  for (let y = 0; y < f.h; y++) {
    for (let x = 0; x < f.w; x++) {
      const d = Math.hypot(x - f.w * 0.4, y - f.h * 0.62) / f.w
      const t = Math.max(0, 0.6 - d) * 1.5
      fb.pixels[y * f.w + x] = t > bayer(x, y) + 0.3 ? C.deep : t > bayer(x + 1, y + 2) ? C.abyss : C.void
    }
  }
}

export function renderGame(hole: CloseHole, f: Frame, c: ShotCase, stars: readonly Star[], o: GameOptions, scaleUp: number): Uint8Array {
  const fb = new Framebuffer(f.w, f.h)
  fb.clear(C.void)
  if (o.fill === true) {
    paintFill(fb, f)
  }
  const look = { cx: f.cx, cy: f.cy, shadowPx: f.size, lambda: c.lambda, jet: c.jet, time: o.time, axis: o.axis, wind: o.wind, inclination: o.inclination }
  hole.view(look)
  for (const s of stars) {
    hole.plotStar(fb, s.x, s.y, s.color)
  }
  const clouds = new CloudLayer()
  clouds.ensure(f.w, f.h)
  clouds.clear()
  hole.draw(fb, clouds, look)
  clouds.finish()
  const bloom = new Bloom()
  bloom.process(fb)
  return composeRGBA(fb, bloom, scaleUp, clouds)
}

export function sideBySide(left: Uint8Array, right: Uint8Array, w: number, h: number): { rgba: Uint8Array; w: number; h: number } {
  const gap = 6
  const W = 2 * w + gap
  const out = new Uint8Array(W * h * 4)
  for (let y = 0; y < h; y++) {
    out.set(left.subarray(y * w * 4, (y + 1) * w * 4), y * W * 4)
    out.set(right.subarray(y * w * 4, (y + 1) * w * 4), (y * W + w + gap) * 4)
    for (let x = w; x < w + gap; x++) {
      const k = (y * W + x) * 4
      out[k] = out[k + 1] = out[k + 2] = 90
      out[k + 3] = 255
    }
  }
  return { rgba: out, w: W, h }
}

export function cropZoom(src: Uint8Array, w: number, x0: number, y0: number, cw: number, ch: number, k: number): Uint8Array {
  const out = new Uint8Array(cw * k * ch * k * 4)
  for (let y = 0; y < ch * k; y++) {
    for (let x = 0; x < cw * k; x++) {
      const s = ((y0 + Math.floor(y / k)) * w + x0 + Math.floor(x / k)) * 4
      const d = (y * cw * k + x) * 4
      out[d] = src[s]
      out[d + 1] = src[s + 1]
      out[d + 2] = src[s + 2]
      out[d + 3] = 255
    }
  }
  return out
}

export function savePng(path: string, w: number, h: number, rgba: Uint8Array): void {
  writeFileSync(path, encodePNG(w, h, rgba))
}
