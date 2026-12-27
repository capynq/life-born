import { hash, packed, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FORE } from '../../land/ground/ground.constants'
import type { Here, Standing } from '../../land/here'
import type { NearScreen } from '../../land/near/nearScreen'
import { longOf, type Held } from '../keep/course'
import { lastsAt, seepOf, type Seep } from '../keep/trail'
import type { Brush } from '../run/brush'
import type { Tarn } from '../run/tarn'
import { BIRD, BIRDS, FOAM, GLEAM, GLINTS, SEEP, SEEPS, SHADE } from './paint.constants'

/* What tells from afar of a lake that is held back: a thread of water that seeps down from it, glints on its face, and birds that wheel over it where life is. */
export class Signs {
  private readonly drip: Seep

  constructor(private readonly here: Here, private readonly lake: Held, private readonly tarn: Tarn, private readonly seed: number) {
    this.drip = seepOf(longOf(lake.trail))
  }

  paint(p: Screen, t: number): void {
    this.seep(p, t)
    this.glint(p, t)
  }

  /* As wide as a cell, or as a thread of one from near; light runs down along it. */
  private seep(p: Screen, t: number): void {
    const { here, drip } = this
    const trail = drip.way
    const near = p.fine > 1 ? (p as NearScreen) : null
    const parts = near === null ? 1 : Math.ceil(p.fine / 2)
    for (let k = 0; k + 1 < trail.length; k++) {
      const a = trail[k]
      const x = here.x(a.col)
      const y = here.y(a.row, a.col)
      if (x < 0 || y < 0 || x >= p.w || y >= p.h || here.wet(a.col, a.row) > 0 || here.hides(Math.round(x), Math.round(y), a.row)) {
        continue
      }
      const b = trail[k + 1]
      const next = here.y(b.row, b.col)
      for (let q = 0; q < parts; q++) {
        const f = q / parts
        const run = Math.max(0, Math.sin((k + f) * SEEPS.every - t * SEEPS.pace)) ** 3
        const show = (SEEPS.least + (1 - SEEPS.least) * run) * Math.sqrt(lastsAt(k, drip))
        const c = run > 0.5 ? GLEAM : SEEP
        if (near === null) {
          p.ink(x, y, c, show)
          continue
        }
        const wide = Math.max(1, Math.round(near.fine * (0.35 + 0.35 * lastsAt(k, drip))))
        near.block(Math.round(near.across(x + (b.col - a.col) * f + 0.5)), Math.round(near.down(y + (next - y) * f + 0.5) - wide / 2), Math.ceil(near.fine / parts), wide, packed(c[0], c[1], c[2]), show)
      }
    }
  }

  private glint(p: Screen, t: number): void {
    const { here, tarn: { cells }, seed } = this
    const w = here.ground?.w ?? 1
    for (let k = 0; k < GLINTS.many; k++) {
      const at = t / GLINTS.lasts + hash(seed + k, 511)
      const o = cells[Math.floor(hash(seed + k + Math.floor(at) * 17, 512) * cells.length)] ?? 0
      const x = here.x(o % w)
      const y = here.y(Math.floor(o / w), o % w)
      const a = Math.sin((at % 1) * Math.PI) ** 2
      const r = GLINTS.r * a
      if (!here.hides(Math.round(x), Math.round(y), Math.floor(o / w))) {
        p.stroke(x - r, y, x + r, y, FOAM, a)
        p.stroke(x, y - r * 0.6, x, y + r * 0.6, FOAM, a * 0.7)
        p.glow(x, y, GLINTS.glow, GLEAM, a * 0.4)
      }
    }
  }

  birds(p: Screen, t: number, brush: Brush): Standing[] {
    const { here, lake, seed } = this
    const w = here.ground?.w ?? 1
    if (!brush.bears(Math.round(lake.mouth.row) * w + Math.round(lake.mouth.col))) {
      return []
    }
    return Array.from({ length: BIRDS.many }, (_, k) => {
      const [n, m] = [hash(seed + k, 513), hash(seed + k, 514)]
      const a = n * TAU + (t * TAU) / (BIRDS.round * (0.8 + 0.5 * m))
      const r = BIRDS.r * (0.6 + 0.8 * m + 0.15 * Math.sin(t * 0.7 + n * 9))
      const col = lake.col + Math.cos(a) * r
      const row = lake.row + Math.sin(a) * r * FORE
      const high = BIRDS.high * (0.75 + 0.5 * n) + 3 * Math.sin(t * 0.9 + m * 9)
      const glides = Math.sin(t * 0.8 + n * 20) > 0.2
      return { row, paint: () => bird(p, here.x(col), here.y(row, col), high, Math.sin(a) < 0 ? 1 : -1, glides ? 0.25 : Math.sin(t * BIRDS.flaps + n * 9)) }
    })
  }
}

/* `beat`: its wings, -1 down to 1 up. */
function bird(p: Screen, x: number, ground: number, high: number, way: number, beat: number): void {
  const y = ground - high
  const { wing } = BIRDS
  p.oval(x, ground, 2, 1, 0.4, SHADE, 0.3)
  for (const side of [-1, 1]) {
    p.stroke(x, y, x + side * wing * 0.55, y - 1 - beat * 1.2, BIRD)
    p.stroke(x + side * wing * 0.55, y - 1 - beat * 1.2, x + side * wing, y + 0.4 - beat * 2.4, BIRD, 0.85)
  }
  p.stroke(x - way, y + 0.3, x + way * 1.6, y, BIRD)
}
