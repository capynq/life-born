import { bayer } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { SmoothNoise } from '../starField'
import { CROWN, CROWN_INKS } from './rare.constants'

/* The polar lights of a brown dwarf: a thin crown of dim rays on each pole, shifting slowly with the stars' own clock. */

const noises = new Map<number, SmoothNoise>()

function noiseOf(seed: number): SmoothNoise {
  let kept = noises.get(seed)
  if (kept === undefined) {
    noises.clear()
    kept = new SmoothNoise(seed + CROWN.salt)
    noises.set(seed, kept)
  }
  return kept
}

export function drawCrowns(fb: Framebuffer, cx: number, cy: number, r: number, seed: number, time: number): void {
  if (r < CROWN.fromPx) {
    return
  }
  const noise = noiseOf(seed)
  const x0 = Math.max(0, Math.ceil(cx - 0.5 - CROWN.half * r))
  const x1 = Math.min(fb.width - 1, Math.floor(cx - 0.5 + CROWN.half * r))
  const tall = CROWN.arc + CROWN.least + CROWN.more
  for (const pole of [-1, 1]) {
    for (let px = x0; px <= x1; px++) {
      const u = (px + 0.5 - cx) / r
      const wide = 1 - (u / CROWN.half) ** 2
      if (wide <= 0) {
        continue
      }
      const foot = CROWN.foot + CROWN.arc * Math.sqrt(wide)
      const ray = CROWN.least + CROWN.more * noise.at(u * CROWN.waves / CROWN.half, pole * 9, time * CROWN.pace)
      const share = CROWN.strength * wide ** CROWN.fall
      const near = cy + pole * foot * r
      const far = cy + pole * (CROWN.foot + tall) * r
      const top = Math.max(0, Math.floor(Math.min(near, far)))
      const bottom = Math.min(fb.height - 1, Math.ceil(Math.max(near, far)))
      for (let py = top; py <= bottom; py++) {
        const up = (((py + 0.5 - cy) * pole) / r - foot) / ray
        const lit = up < 0 || up > 1 ? 0 : (1 - up) * share
        if (lit > bayer(px, py)) {
          fb.pixels[py * fb.width + px] = CROWN_INKS[lit > CROWN.hot ? 2 : lit > CROWN.warm ? 1 : 0]
        }
      }
    }
  }
}
