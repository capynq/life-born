import { clamp, hash } from '../../base/math'
import type { Screen } from '../../base/screen'
import { LEGS, PIPE, THING } from './unease.constants'
import { runsAt, type Stirring, type Unease } from './unease'

interface Eyes { calm: boolean; open: number }

/* What stirs, as far as one can make it out. */
export function paintUnease(s: Screen, X: number, Y: number, u: Unease, { calm, open }: Eyes): void {
  const { now } = u
  if (now === null || open < 1) {
    return
  }
  if (now.is === 'thing') {
    creeper(s, X, Y, now, u, calm)
  } else if (now.is === 'pipe') {
    runs(s, X, Y, now, calm ? 1 : PIPE.high)
    blows(s, X, Y, now, calm ? PIPE.a / 2 : PIPE.a)
  }
}

/* It hangs by many jointed legs, its back to the room; one small light in it, while it listens. */
function creeper(s: Screen, X: number, Y: number, { at, t }: Stirring, { seen, way, listens }: Unease, calm: boolean): void {
  const [x, y] = [Math.floor(X + at.x), Math.floor(Y + at.y)]
  const { hangs, long, high: tall } = THING
  const low = y + hangs + (listens ? 1 : 0)
  LEGS.forEach(({ hip, knee, foot }, k) => {
    for (const side of [-1, 1]) {
      const steps = listens || calm ? 0 : Math.round(Math.sin(t * 11 + k * 2.1 + side) * 2)
      const at = { x: x + side * knee.x, y: low + knee.y }
      s.stroke(x + side * hip, low, at.x, at.y, THING.rim, 0.8 * seen)
      s.stroke(at.x, at.y, x + side * foot + steps, y, THING.rim, 0.8 * seen)
    }
  })
  for (let i = -long; i <= long; i++) {
    const high = tall * Math.sqrt(1 - (i / (long + 0.6)) ** 2) * (i * way > 1 ? 0.75 : 1.1)
    const top = Math.round(-high * 0.6)
    for (let j = top; j <= Math.round(high); j++) {
      s.ink(x + i, low + j, j === top ? THING.rim : THING.c, 0.95 * seen)
    }
  }
  if (listens) {
    const eye = x + way * (long - 1)
    s.ink(eye, low + 1, THING.eye, seen)
    s.ink(eye - way, low + 1, THING.eye, 0.8 * seen)
    s.glow(eye, low + 1, 11, THING.eye, 0.5 * seen, 5)
  }
}

/* What runs along inside the pipe lifts it in one place after another. */
function runs(s: Screen, X: number, Y: number, now: Stirring, high: number): void {
  const { rows, room, t } = now
  if (rows === undefined || t > PIPE.comesS) {
    return
  }
  const at = runsAt(now)
  const [top, low] = [Math.floor(Y) + rows.y0 - high, Math.floor(Y) + rows.y1 + high]
  if (top < 1 || low >= s.h - 1) {
    return
  }
  const mid = (top + low) >> 1
  for (let i = -PIPE.half; i <= PIPE.half; i++) {
    const x = Math.floor(X + at) + i
    const by = Math.round(high * Math.cos((i / PIPE.half) * (Math.PI / 2)))
    if (by === 0 || x < 0 || x >= s.w || at + i < room.x0 || at + i > room.x1) {
      continue
    }
    for (let y = top; y <= mid; y++) {
      s.px32[y * s.w + x] = s.px32[Math.min(mid, y + by) * s.w + x]
    }
    for (let y = low; y > mid; y--) {
      s.px32[y * s.w + x] = s.px32[Math.max(mid, y - by) * s.w + x]
    }
  }
}

/* The joint gives way: cloud after cloud of what was in it, away from him as far as the wall lets it, down from a ceiling and up from a floor. */
function blows(s: Screen, X: number, Y: number, { at, t, room, side = 1 }: Stirring, a: number): void {
  const { comesS, blowsS, many, goes, grows, livesS, c } = PIPE
  const down = at.y > 0 ? -1 : 1
  const [least, most] = [room.x0 + grows + 2, room.x1 - grows - 2]
  for (let n = 0; n < many; n++) {
    const f = (t - comesS - (n / many) * blowsS) / livesS
    if (f <= 0 || f >= 1) {
      continue
    }
    const far = goes * (1 - (1 - f) ** 2) * (0.5 + 0.5 * hash(n * 13, 71))
    const lean = (hash(n * 29, 72) - 0.5) * 0.9 + side * 0.22
    const r = 2 + grows * f
    s.oval(X + clamp(at.x + far * lean, least, most), Y + at.y + down * (3 + far * (1 - 0.4 * Math.abs(lean))), r, r * 0.8, 0.3, c, a * (1 - f) ** 1.2)
  }
}
