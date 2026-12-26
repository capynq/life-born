import { hash, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FORE } from '../../land/ground/ground.constants'
import type { Here } from '../../land/here'
import type { NearScreen } from '../../land/near/nearScreen'
import type { Bend, Stream } from '../run/stream'
import { nearGleam } from './near/nearGleam'
import { FOAM, FOAMS, GLEAM, GLEAMS } from './paint.constants'

/* The running of a stream: gleams that go with it, white where it falls, and foam about the head of one that still finds its way. */
export function paintStream(p: Screen, here: Here, way: readonly Bend[], s: Stream | null, t: number): void {
  const n = way.length
  const live = s === null ? 0.55 : 1
  for (let k = 0; k * GLEAMS.every < n; k++) {
    const at = (hash(k, 91) * n + t * GLEAMS.pace * (0.8 + 0.5 * hash(k, 92))) % n
    const i = Math.floor(at)
    const bend = way[i]
    if (!isSeen(p, here, bend)) {
      continue
    }
    const side = (hash(k, 93) - 0.5) * GLEAMS.side * (0.6 + i / 200)
    const white = Math.min(1, bend.fall / 1.5)
    const gleam = { at, side, long: GLEAMS.long + white * 3, c: white > 0.4 ? FOAM : GLEAM, a: (0.34 + 0.5 * white) * live }
    if (p.fine > 1) {
      nearGleam(p as NearScreen, here, way, gleam)
      continue
    }
    for (let q = 0; q < gleam.long && i - q >= 0; q++) {
      const b = way[i - q]
      const col = b.col + side * 0.4
      const row = b.row + side
      const x = here.x(col)
      const y = here.y(row, col)
      if (here.wet(col, row) > 0 && !here.hides(x, y, row)) {
        p.ink(x, y, gleam.c, gleam.a * (1 - q / gleam.long))
      }
    }
  }
  if (s !== null && s.hollow === null) {
    paintHead(p, here, s, t)
  }
}

function isSeen(p: Screen, here: Here, { col, row }: Bend): boolean {
  const x = here.x(col)
  const y = here.y(row, col)
  return x > -GLEAMS.rim && y > -GLEAMS.rim && x < p.w + GLEAMS.rim && y < p.h + GLEAMS.rim
}

/* Balls of foam that come up before the head and fall back beside it, each for as long as it lives. */
function paintHead(p: Screen, here: Here, { head, speed, vx, vy }: Stream, t: number): void {
  const r = FOAMS.r + speed / FOAMS.by
  const x = here.x(head.col)
  const y = here.y(head.row, head.col)
  if (here.hides(Math.round(x), Math.round(y), head.row)) {
    return
  }
  for (let k = 0; k < FOAMS.many; k++) {
    const f = (t / FOAMS.lasts + hash(k, 94)) % 1
    const a = hash(k + Math.floor(t / FOAMS.lasts + hash(k, 94)) * 31, 95) * TAU
    const out = r * (0.35 + 0.65 * f)
    const i = Math.cos(a) * out + vx * r * (0.5 - f)
    const j = (Math.sin(a) * out + vy * r * (0.5 - f)) * FORE
    const size = Math.sin(f * Math.PI) * (FOAMS.ball + hash(k, 96))
    p.oval(x + i, y + j, size, size * 0.8, 0.6, FOAM, 0.85)
  }
}
