import { clamp, hash, mix, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FRAME, RAIL } from '../look/look.constants'
import type { Dyes } from '../look/yard/inks'
import { LIVING, PORTHOLE } from '../plans/yardRooms.constants'
import { LEAVES } from '../within/deeds/deeds.constants'
import { ALARM, DOOR, FLUNG, HOLE, HOT, JET, LID, MIST, RAILS, RED, ROCK } from './breach.constants'
import type { Breach } from './breach'
import type { Flung, Flying } from './flung'

const PAGE: RGB = [232, 230, 222]
const WARN: RGB = [240, 190, 66]

/* The air on its way out, from all over the room: slow far away, a hard white jet at the hole. */
export function paintJet(s: Screen, X: number, Y: number, { leak, t }: Breach, calm: boolean): void {
  if (leak < 0.02) {
    return
  }
  const [cx, cy] = [X + HOLE.x, Y + HOLE.y]
  const pace = calm ? JET.calm : JET.pace
  for (let k = 0; k < JET.many * (0.35 + 0.65 * leak); k++) {
    const q0 = t * pace * mix(0.7, 1.25, hash(k, 941)) + hash(k, 942)
    const n = k + Math.floor(q0) * 61
    const q = q0 % 1
    const x = mix(LIVING.x0 + 6, LIVING.x1 - 4, hash(n, 943))
    const y = mix(LIVING.y0 + 4, LIVING.y1 - 2, hash(n, 944))
    const [dx, dy] = [x - HOLE.x, y - HOLE.y]
    /* They end at its edge: inside it is the night. */
    const edge = (HOLE.r * 0.85) / Math.max(HOLE.r, Math.hypot(dx, dy))
    const near = Math.max(edge, 1 - q * q * q)
    const tail = Math.min(1, near + JET.tail * (0.25 + q * q * 2.4))
    /* They come round a little, all to the same side, as water does over a drain. */
    const bend = 0.5 * near * (1 - near)
    const [ax, ay] = [cx + dx * near - dy * bend, cy + dy * near + dx * bend]
    const b2 = 0.5 * tail * (1 - tail)
    const [bx, by] = [cx + dx * tail - dy * b2, cy + dy * tail + dx * b2]
    s.stroke(ax, ay, bx, by, MIST[k % 3], leak * smooth(0, 0.25, q) * mix(0.16, 0.75, q * q))
  }
  for (let k = 0; k < 18; k++) {
    const q = (t * pace * 3.2 * mix(0.7, 1.3, hash(k, 945)) + hash(k, 946)) % 1
    const w = hash(k, 947) * TAU
    const r = HOLE.r * mix(2.6, 1.05, q)
    s.stroke(cx + Math.cos(w) * r, cy + Math.sin(w) * r, cx + Math.cos(w + 0.12) * (r + 5), cy + Math.sin(w + 0.12) * (r + 5), MIST[0], 0.6 * q * leak)
  }
}

/* Two red lamps that turn: their light goes round the room, over the wall and out of it again. For calm eyes they stand still. */
export function paintAlarm(s: Screen, X: number, Y: number, { red, t }: Breach, calm: boolean): void {
  if (red < 0.02) {
    return
  }
  ALARM.lamps.forEach(({ x, y }, n) => {
    const w = calm ? 0.5 : (t / ALARM.turnS + n * 0.37) * TAU
    const to = calm ? 1 : clamp(0.2 + Math.cos(w))
    const at = X + x + (calm ? 0 : Math.sin(w) * ALARM.wide)
    if (to > 0) {
      s.glow(at, Y + y + ALARM.down, ALARM.r, RED, 0.42 * red * to, 6)
      for (let k = -1; k <= 1; k++) {
        s.stroke(X + x, Y + y + 3, at + k * 9, Y + y + ALARM.down, RED, 0.16 * red * to)
      }
    }
    for (let i = -4; i <= 4; i++) {
      s.ink(X + x + i, Y + y - 2, FRAME[1])
      s.ink(X + x + i, Y + y - 1, FRAME[0])
    }
    for (let j = 0; j < 4; j++) {
      for (let i = -3 + (j >> 1); i <= 3 - (j >> 1); i++) {
        s.ink(X + x + i, Y + y + j, Math.abs(i - Math.sin(w) * 2) < 1.2 && to > 0.2 ? [255, 206, 180] : RED, mix(0.55, 1, red))
      }
    }
    s.glow(X + x, Y + y + 2, 12, RED, 0.7 * red, 3)
  })
}

/* The flash as it comes through (none for calm eyes), its way over the room, and the stone that lies there and cools. */
export function paintRock(s: Screen, X: number, Y: number, { t }: Breach, calm: boolean): void {
  const { to, flies, cools, flashS } = ROCK
  const q = clamp(t / flies)
  const [x, y] = [mix(HOLE.x, to.x, q), mix(HOLE.y, to.y, q)]
  if (t < flashS && !calm) {
    const f = 1 - t / flashS
    s.stroke(X + HOLE.x, Y + HOLE.y, X + x, Y + y, [255, 244, 214], f)
    s.stroke(X + HOLE.x, Y + HOLE.y + 1, X + x, Y + y + 1, HOT, f)
    s.glow(X + HOLE.x, Y + HOLE.y, 88, [255, 240, 214], 0.95 * f * f, 6)
  }
  if (t < 1.1) {
    for (let k = 0; k < 34; k++) {
      const w = hash(k, 951) * TAU
      const d = mix(18, 74, hash(k, 952)) * (1 - (1 - t / 1.1) ** 2)
      s.ink(X + HOLE.x + Math.cos(w) * d, Y + HOLE.y + Math.sin(w) * d * 0.8 + 22 * t * t, k % 3 === 0 ? [255, 244, 214] : HOT, 1 - t / 1.1)
    }
  }
  if (q === 1) {
    const hot = clamp(1 - t / cools)
    for (const [i, j] of [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, -1], [0, -1], [1, -1], [2, -1], [0, -2], [1, -2]]) {
      const c = 58 + 22 * hash(i * 7 + j, 953)
      s.ink(X + x + i, Y + y + j + 1, [mix(c, 255, hot), mix(c - 4, 150, hot), mix(c + 8, 80, hot)])
    }
    if (hot > 0) {
      s.glow(X + x, Y + y, 15, HOT, 0.6 * hot, 3)
      for (let e = 0; e < 5; e++) {
        const u = (t * 0.6 + e / 5) % 1
        s.ink(X + x + Math.sin(u * 5 + e) * 2, Y + y - 3 - u * 12, [200, 196, 206], 0.4 * hot * Math.sin(u * Math.PI))
      }
    }
  }
}

/* The iron lid over the round window comes round its edge from one side, and stays until there is air again. */
export function paintLid(s: Screen, X: number, Y: number, { door }: Breach): void {
  if (door <= 0) {
    return
  }
  const [cx, cy, r] = [X + PORTHOLE.x, Y + PORTHOLE.y, LID.r]
  const to = cx - r + 2 * r * door
  for (let j = -r; j <= r; j++) {
    const half = Math.sqrt(r * r - j * j)
    for (let x = Math.ceil(cx - half); x <= cx + half && x <= to; x++) {
      const rim = Math.hypot(x - cx, j) > r - 1.6 || to - x < 1
      s.ink(x, cy + j, rim ? FRAME[2] : (j + r) % LID.ribs === 0 ? FRAME[0] : FRAME[1])
    }
  }
}

/* The door to the well comes down from the lintel. `red`: what its little lamp says. */
export function paintDoor(s: Screen, X: number, Y: number, { door, phase }: Breach): void {
  if (door <= 0) {
    return
  }
  const { x0, x1, top, foot } = DOOR
  const down = Math.round((foot - top + 1) * door)
  for (let j = 0; j < down; j++) {
    const edge = down - j
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      const side = x < x0 ? 1 : x > x1 ? 0 : 2
      const slant = (x + edge + 60) % 6 < 3
      s.ink(X + x, Y + top + j, edge < 8 && edge > 1 ? (slant ? WARN : FRAME[0]) : j % 9 === 4 ? FRAME[0] : FRAME[side])
    }
  }
  const ok = phase === 'shut'
  s.disc(X + (x0 + x1) / 2, Y + top - 4, 1.4, ok ? [120, 232, 150] : RED)
  s.glow(X + (x0 + x1) / 2, Y + top - 4, 10, ok ? [120, 232, 150] : RED, 0.6, 3)
}

/* What one can hold on to: a bar on two feet, and it takes the light of the red lamps. */
export function paintRails(s: Screen, X: number, Y: number, { red }: Breach): void {
  RAILS.forEach(({ x, y }, n) => {
    const flat = n < 2
    for (let k = -6; k <= 6; k++) {
      const [i, j] = flat ? [k, 0] : [0, k]
      s.ink(X + x + i, Y + y + j, Math.abs(k) === 6 ? FRAME[1] : WARN)
      s.ink(X + x + i + (flat ? 0 : 1), Y + y + j + (flat ? 1 : 0), Math.abs(k) === 6 ? FRAME[0] : [176, 126, 42])
    }
    for (const k of [-6, 6]) {
      const [i, j] = flat ? [k, -1] : [2, k]
      s.ink(X + x + i, Y + y + j, RAIL)
    }
    if (red > 0.02) {
      s.glow(X + x, Y + y, 11, WARN, 0.4 * red, 3)
    }
  })
}

/* All that flies about, and the blanket. */
export function paintFlung(s: Screen, X: number, Y: number, flung: Flung, dyes: Dyes): void {
  if (!flung.flies) {
    return
  }
  const { cloth, all } = flung
  for (let n = cloth.length - 1; n > flung.out; n--) {
    band(s, X, Y, cloth[n], cloth[n - 1], n, dyes)
  }
  for (const k of all) {
    if (!k.gone && k.waits <= 0) {
      flake(s, X + k.x, Y + k.y, k, dyes)
    }
  }
}

function band(s: Screen, X: number, Y: number, a: { x: number; y: number }, b: { x: number; y: number }, n: number, dyes: Dyes): void {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const d = Math.hypot(dx, dy) || 1
  const wide = Math.min(FLUNG.wide, 1.4 + n * 1.1)
  for (let e = 0; e <= d; e += 0.6) {
    for (let v = -wide; v <= wide; v += 0.7) {
      const c = Math.abs(v) > wide - 1 ? dyes.deep : n % 3 === 1 ? dyes.pale : v < 0 ? dyes.fill : dyes.mid
      s.ink(X + a.x + (dx / d) * e - (dy / d) * v, Y + a.y + (dy / d) * e + (dx / d) * v, c)
    }
  }
}

function flake(s: Screen, x: number, y: number, k: Flying, dyes: Dyes): void {
  const [c, n] = [Math.cos(k.turn), Math.sin(k.turn)]
  if (k.is === 'leaf') {
    for (let e = -1.5; e <= 1.5; e += 0.75) {
      s.ink(x + c * e, y + n * e, LEAVES[e < 0 ? 1 : 2])
    }
    return
  }
  const [a, b] = k.is === 'page' ? [2.4, 1.8 * Math.abs(n) + 0.5] : [2.2, 1]
  for (let v = -b; v <= b; v += 0.8) {
    for (let u = -a; u <= a; u += 0.8) {
      s.ink(x + u * c - v * n, y + u * n + v * c, k.is === 'page' ? PAGE : u < 0 ? dyes.fill : dyes.pale)
    }
  }
}

/* Over the head of one who has thanked him. */
export function paintHearts(s: Screen, x: number, y: number, left: number, dyes: Dyes, calm: boolean): void {
  if (left <= 0) {
    return
  }
  const rise = calm ? 0 : Math.sin(left * 4) * 1.2
  const a = Math.min(1, left * 2)
  for (const [i, j] of [[-2, -1], [-1, -2], [0, -1], [1, -2], [2, -1], [-2, 0], [-1, -1], [1, -1], [2, 0], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]) {
    s.ink(x + i, y + j + rise, i < 0 && j < 0 ? [255, 206, 216] : [255, 104, 132], a)
  }
  s.glow(x, y + rise, 11, dyes.pale, 0.45 * a, 3)
}
