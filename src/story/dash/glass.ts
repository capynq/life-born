import { bayer, clamp, hash, mix } from '../base/math'
import type { Screen } from '../base/screen'
import { BrokenPane } from './brokenPane'

const FROST = [120, 150, 178] as const
const MIST_STEPS = 24

/* Her window from inside: breath freezes on it from the corners when the air grows thin, and it is broken in the upper corner where a stone hit. The frost is worked out once and kept until it changes. */
export class Glass {
  private frost = new Int32Array(0)
  private frostA = new Uint8Array(0)
  private frosts = 0
  private frostKey = ''
  private readonly broken = new BrokenPane()

  /* `felt` thins the frost and `seen` all of the pane, without laying it anew. */
  paint(p: Screen, mist: number, whole: number, felt = 1, seen = 1): void {
    this.paintMist(p, mist, felt * seen)
    this.broken.paint(p, 1 - whole, seen)
  }

  private paintMist(p: Screen, mist: number, shown: number): void {
    const step = Math.round(mist * MIST_STEPS)
    if (step === 0 || shown <= 0) {
      return
    }
    const key = `${p.w}x${p.h}:${step}`
    if (key !== this.frostKey) {
      this.frostKey = key
      this.layMist(p.w, p.h, step / MIST_STEPS)
    }
    const { px } = p
    for (let k = 0; k < this.frosts; k++) {
      const o = this.frost[k]
      const a = this.frostA[k] * shown
      px[o] += ((FROST[0] - px[o]) * a) >> 8
      px[o + 1] += ((FROST[1] - px[o + 1]) * a) >> 8
      px[o + 2] += ((FROST[2] - px[o + 2]) * a) >> 8
    }
  }

  private layMist(w: number, h: number, mist: number): void {
    if (this.frost.length < w * h) {
      this.frost = new Int32Array(w * h)
      this.frostA = new Uint8Array(w * h)
    }
    const grow = mix(1.15, 0.8, mist)
    let n = 0
    for (let j = 0; j < h; j++) {
      const b = ((j + 0.5 - h / 2) / (h / 2)) ** 4
      for (let i = 0; i < w; i++) {
        const e = (Math.sqrt(((i + 0.5 - w / 2) / (w / 2)) ** 4 + b) - grow) * 1.9 + (hash((i >> 2) * 131 + (j >> 2) * 7, 93) - 0.5) * 0.22
        if (e > bayer(i, j)) {
          this.frost[n] = (j * w + i) * 4
          this.frostA[n++] = Math.round(256 * (0.12 + 0.2 * mist * clamp(e)))
        }
      }
    }
    this.frosts = n
  }
}
