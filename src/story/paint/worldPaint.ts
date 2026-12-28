import { clamp, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { Lens } from '../view/lens'
import type { GlobeClient, Sheet } from '../globes/globeClient'
import { LIGHT } from '../globes/globes.constants'
import { globeTime, type StorySystem, type World } from '../system/storySystem'
import { FAR_INK } from './space'

/* Below this radius a world is a coloured speck. */
const SPECK_PX = 2.6

const NIGHT: RGB = [6, 8, 16]

const AIRLESS = new Set(['barren', 'lava', 'desert'])

/* How bright the glow of its air is; a moon has none. */
export const glowOf = ({ moon, cls }: World): number => (moon >= 0 ? 0 : AIRLESS.has(cls) && cls !== 'lava' ? 0.16 : 0.32)

/* Lays a sheet on the picture with its body `r` cells large at a cell; the sheet may be a little older and of another size. */
function lay(s: Screen, sheet: Sheet, x: number, y: number, r: number): void {
  const { cells, size } = sheet
  const { px32, px, w, h } = s
  const back = sheet.r / r
  const half = Math.ceil(size / 2 / back)
  const cx = Math.round(x)
  const cy = Math.round(y)
  const left = Math.max(-half, -cx)
  const right = Math.min(half - 1, w - 1 - cx)
  for (let j = Math.max(-half, -cy); j < half && cy + j < h; j++) {
    const row = Math.floor((j + 0.5) * back + size / 2)
    if (row < 0 || row >= size) {
      continue
    }
    const to = (cy + j) * w + cx
    for (let i = left; i <= right; i++) {
      const column = Math.floor((i + 0.5) * back + size / 2)
      const c = column < 0 || column >= size ? 0 : cells[row * size + column]
      if (c >>> 24 === LIGHT) {
        const o = (to + i) * 4
        px[o] = 255 - (((255 - px[o]) * (255 - (((c & 255) * 205) >> 8))) >> 8)
        px[o + 1] = 255 - (((255 - px[o + 1]) * (255 - ((((c >> 8) & 255) * 205) >> 8))) >> 8)
        px[o + 2] = 255 - (((255 - px[o + 2]) * (255 - ((((c >> 16) & 255) * 205) >> 8))) >> 8)
      } else if (c !== 0) {
        px32[to + i] = c
      }
    }
  }
}

/* A world as the game paints it, on the picture; from very far a coloured speck. */
export class WorldPaint {
  constructor(private readonly globes: GlobeClient, private readonly system: StorySystem, private readonly from: number) {}

  /* The game's own time for the worlds' turning and their clouds, at story time `t`. */
  timeAt(t: number): number {
    return globeTime(this.from, t)
  }

  /* Those from the `from`th on and before the `to`th: the later lie before the earlier. */
  paint(s: Screen, l: Lens, t: number, nowS: number, from = 0, to = Infinity): void {
    for (const w of this.system.worlds.slice(from, to)) {
      if (l.has(w, 2.6, 4)) {
        this.world(s, l, w, l.wr(w), t, nowS)
      }
    }
  }

  /* The same world small at the edge of the picture, on dark ground. */
  small(s: Screen, { world: w, x, y, r }: { world: World; x: number; y: number; r: number }, t: number, nowS: number): void {
    s.disc(x, y, r + 2, NIGHT)
    this.at(s, w, x, y, r, t, nowS)
  }

  private world(s: Screen, l: Lens, w: World, r: number, t: number, nowS: number): void {
    this.at(s, w, l.wx(w), l.wy(w), r, t, nowS)
  }

  private at(s: Screen, w: World, x: number, y: number, r: number, t: number, nowS: number): void {
    const c = FAR_INK[w.cls]
    if (r < SPECK_PX) {
      speck(s, x, y, r, c)
      return
    }
    const glow = glowOf(w)
    if (glow > 0) {
      s.glow(x, y, r * 1.32 + 3, c, glow, 6)
    }
    const sheet = this.globes.world(w.id, r, Math.atan2(-w.y, -w.x), this.timeAt(t), nowS)
    if (sheet === null) {
      s.disc(x, y, r, [c[0] * 0.45, c[1] * 0.45, c[2] * 0.5])
      return
    }
    lay(s, sheet, x, y, r)
  }

  sun(s: Screen, l: Lens, t: number, nowS: number): void {
    const r = this.system.sunR * l.sun * l.z
    const x = l.x(0)
    const y = l.y(0)
    if (r < 7 || !l.sees(0, 0, this.system.sunR * l.sun * 1.4)) {
      return
    }
    const sheet = this.globes.sun(r, t * 0.02, t, nowS)
    if (sheet !== null) {
      lay(s, sheet, x, y, r)
    }
  }
}

function speck(s: Screen, fx: number, fy: number, r: number, c: RGB): void {
  const x = Math.round(fx)
  const y = Math.round(fy)
  s.ink(x, y, c, clamp(r * 2.5, 0.25))
  if (r > 0.7) {
    s.ink(x + 1, y, c, 0.7)
    s.ink(x, y + 1, c, 0.7)
  }
  if (r > 1.8) {
    s.ink(x + 1, y + 1, c, 0.4)
  }
}
