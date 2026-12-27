import { bayer } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { emitDisc } from '../raster'
import type { TouchPose } from './touchScene'
import { SPARK } from './touchScene.constants'

const TAU = Math.PI * 2

/* 0 to 1: how bright the spark is; for calm eyes it does not beat. */
export function sparkOf({ dark, calm }: Pick<TouchPose, 'dark' | 'calm'>): number {
  const { comesS, hz, rest } = SPARK
  const beat = calm ? 1 : Math.pow(0.5 + 0.5 * Math.cos((dark - comesS) * hz * TAU), 2)
  return Math.min(1, dark / comesS) * (rest + (1 - rest) * beat)
}

/* What became of all the light: it lives on at the tip of his finger until the burst. */
export function drawSpark(fb: Framebuffer, x: number, y: number, p: Pick<TouchPose, 'dark' | 'calm'>): void {
  if (p.dark <= 0) {
    return
  }
  const { inks, glow, strong, grows, growsS, core } = SPARK
  const much = sparkOf(p)
  emitDisc(fb, x, y, glow + grows * Math.min(1, p.dark / growsS), inks[1], much * strong)
  if (!p.calm) {
    ring(fb, x, y, p.dark)
  }
  const long = Math.round(core * much)
  for (let k = 1; k <= long; k++) {
    for (const [i, j] of [[k, 0], [-k, 0], [0, k], [0, -k]]) {
      fb.set(x + i, y + j, inks[Math.min(k - 1, inks.length - 1)])
    }
  }
  fb.set(x, y, inks[0])
}

function ring(fb: Framebuffer, x: number, y: number, dark: number): void {
  const { comesS, hz, ring: far, dim } = SPARK
  const beats = (dark - comesS) * hz
  if (beats < 0) {
    return
  }
  const t = beats % 1
  const r = 3 + (far - 3) * Math.sqrt(t)
  const steps = Math.ceil(r * TAU)
  for (let k = 0; k < steps; k++) {
    const px = Math.round(x + Math.cos((k / steps) * TAU) * r)
    const py = Math.round(y + Math.sin((k / steps) * TAU) * r)
    if (dim * (1 - t) > bayer(px, py)) {
      fb.set(px, py, SPARK.inks[2])
    }
  }
}
