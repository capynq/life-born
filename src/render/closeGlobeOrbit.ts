import { orbitAngle, orbitSample, orbitVisibility, type OrbitSample, type OrbitSprite } from '../surface/overlay'
import type { Framebuffer } from './framebuffer'

const ORBIT_ARC_MAX = 512
const ORBIT_GLOW = 0.6
const CROSS_OFFSETS = [1, 0, -1, 0, 0, 1, 0, -1]
const ORBIT_SCRATCH: OrbitSample = { u: 0, v: 0, depth: 0 }
/* The dots a civilisation keeps on a low orbit (LB-9 C6): single pixels that cast no light, and small crosses once the globe is big enough to carry them; none below ORBIT_MIN_R, where there is no room. */
export const ORBIT_MIN_R = 12
const CROSS_FROM_R = 60
const crossed = new WeakMap<readonly OrbitSprite[], readonly OrbitSprite[]>()

export function stationPass(fb: Framebuffer, orbits: readonly OrbitSprite[], cx: number, cy: number, R: number, time: number, pass: number): void {
  if (R < ORBIT_MIN_R) {
    return
  }
  let sprites = orbits
  if (R >= CROSS_FROM_R) {
    let hit = crossed.get(orbits)
    if (hit === undefined) {
      hit = orbits.map((sprite) => (sprite.glyph === 'arc' ? sprite : { ...sprite, glyph: 'cross' as const }))
      crossed.set(orbits, hit)
    }
    sprites = hit
  }
  orbitPass(fb, sprites, cx, cy, R, time, pass, 0)
}

export function orbitPass(fb: Framebuffer, orbits: readonly OrbitSprite[], cx: number, cy: number, R: number, time: number, pass: number, glow: number): void {
  for (const sprite of orbits) {
    const angle = orbitAngle(sprite, time)
    if (sprite.glyph === 'arc') {
      const span = sprite.arc ?? 0
      const steps = Math.min(ORBIT_ARC_MAX, Math.ceil(Math.abs(span) * sprite.a * R))
      for (let i = 0; i <= steps; i++) {
        orbitGlyph(fb, cx, cy, R, sprite, angle - span * (i / Math.max(1, steps)), pass, glow, false)
      }
    } else {
      orbitGlyph(fb, cx, cy, R, sprite, angle, pass, glow, sprite.glyph === 'cross')
    }
  }
}

function orbitGlyph(fb: Framebuffer, cx: number, cy: number, R: number, sprite: OrbitSprite, angle: number, pass: number, glow: number, cross: boolean): void {
  const sample = orbitSample(sprite, angle, ORBIT_SCRATCH)
  if (orbitVisibility(sample) !== pass) {
    return
  }
  const x = Math.floor(cx + sample.u * R)
  const y = Math.floor(cy - sample.v * R)
  fb.set(x, y, sprite.color)
  fb.emit(x, y, sprite.color, glow * ORBIT_GLOW)
  if (cross) {
    for (let k = 0; k < CROSS_OFFSETS.length; k += 2) {
      const gx = x + CROSS_OFFSETS[k]
      const gy = y + CROSS_OFFSETS[k + 1]
      fb.set(gx, gy, sprite.color)
      fb.emit(gx, gy, sprite.color, glow * ORBIT_GLOW)
    }
  }
}
