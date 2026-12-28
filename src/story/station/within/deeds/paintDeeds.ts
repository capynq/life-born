import { clamp, hash, mix, smooth, TAU, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { BRASS, FRAME, RAIL } from '../../look/look.constants'
import type { Dyes } from '../../look/yard/inks'
import type { Spot } from '../../plans/plan'
import { paintFruit } from '../folk/paintFolk'
import { PLACES } from '../places.constants'
import { cupStands } from '../../ball/paintBall'
import { CUPS, type Knocks } from '../../ball/knocks'
import { HOLE } from '../../breach/breach.constants'
import type { Deeds } from './deeds'
import { FLAME, GARDEN, GLOWS, LANTERNS, LEAK, LEAVES, PETALS, SWITCHES, WET } from './deeds.constants'

/* All that is his to do in the rooms, as it is now. */
export interface Lit { living: number; bridge: number; t: number; dyes: Dyes }

const dim = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * (0.25 + 0.75 * k)]

/* Up from the bed, a leaf to each side and then the next, all of it swaying a little. */
export function paintGarden(s: Screen, X: number, Y: number, { grown, pours, kept, breach }: Deeds, { living, t }: Lit): void {
  /* The wind has them, or they hang since. */
  const [blown, limp] = [breach?.leak ?? 0, kept.breach?.limp === true && blownOut(breach) ? 1 : 0]
  const lit = 0.62 + 0.38 * living
  GARDEN.stems.forEach((x, k) => {
    const own = clamp((grown + 0.7 - hash(k, 21) * 0.6) / (GARDEN.steps + 0.4))
    const tall = 3 + own * (18 + 7 * hash(k, 22))
    for (let j = 0; j < tall; j++) {
      const up = j / 26
      const i = Math.sin(t * 0.9 + k * 1.7 + up * 2) * up * up * 4 + (hash(k, 23) - 0.5) * j * 0.3 + leansBy(x, up, k, blown, limp, t)
      const [px, py] = [X + x + i, Y + GARDEN.y - 1 - j + limp * up * up * 9]
      s.ink(px, py, dim(LEAVES[0], lit))
      if (j > 2 && j % 5 === (k * 3) % 5) {
        leaves(s, px, py, Math.min(3.4 + (k & 1), (tall - j) * 0.3 + 1.5), lit)
      }
    }
    const top = Math.sin(t * 0.9 + k * 1.7 + (tall / 26) * 2) * (tall / 26) ** 2 * 4 + (hash(k, 23) - 0.5) * tall * 0.3 + leansBy(x, tall / 26, k, blown, limp, t)
    const low = GARDEN.y + limp * (tall / 26) ** 2 * 9
    const blooms = smooth(1.6, 2.8, grown + hash(k, 24) * 0.5)
    if (blooms > 0) {
      s.disc(X + x + top, Y + low - tall - 1, 0.6 + blooms * 1.6, dim(PETALS[k % 3], lit))
      s.ink(X + x + top, Y + low - tall - 1, [255, 246, 200])
    }
    const ripe = smooth(GARDEN.steps - 0.7, GARDEN.steps, grown + (k & 1) * 0.1)
    if (ripe > 0.3 && k % 2 === 0) {
      paintFruit(s, X + x + Math.round(top * 0.6) + 3, Y + GARDEN.y - Math.round(tall * 0.6), ripe)
      s.glow(X + x + top * 0.6 + 3, Y + GARDEN.y - tall * 0.6, 9, GLOWS[0], 0.35 * ripe, 3)
    }
  })
  can(s, X, Y, pours, kept.grown < GARDEN.steps ? 0.5 + 0.5 * Math.sin(t * 2.4) : 0)
}

const blownOut = (breach: Deeds['breach']): boolean => breach !== null && breach.phase !== 'none' && breach.leak < 0.5

/* How far a stem goes over to the hole, and beats there; and how it hangs when all is over. */
function leansBy(x: number, up: number, k: number, blown: number, limp: number, t: number): number {
  const to = Math.sign(HOLE.x - x) * up * up
  return to * blown * (13 + 2.5 * Math.sin(t * 19 + k * 2)) + (k % 2 === 0 ? 1 : -1) * limp * up * up * 7
}

/* A pair of them, broad in the middle and bright at the tips. */
function leaves(s: Screen, x: number, y: number, long: number, lit: number): void {
  for (const side of [-1, 1]) {
    for (let e = 1; e <= long; e++) {
      const up = Math.round(e * 0.6 - (e * e) / 14) + (side > 0 ? 1 : 0)
      s.ink(x + side * e, y - up, dim(LEAVES[e > long - 1.5 ? 2 : 1], lit))
      if (e < long - 0.5) {
        s.ink(x + side * e, y - up - 1, dim(LEAVES[side < 0 ? 2 : 1], lit))
        s.ink(x + side * e, y - up + 1, dim(LEAVES[0], lit))
      }
    }
  }
}

/* What stands on the table before the two who eat, and steams. */
export function paintTable(s: Screen, X: number, Y: number, { t, dyes }: Lit, knocks: Knocks): void {
  const { y } = PLACES.table
  for (const [k, x] of CUPS.entries()) {
    if (!cupStands(x, knocks)) {
      continue
    }
    for (let i = -2; i <= 2; i++) {
      s.ink(X + x + i, Y + y - 2, i < 0 ? dyes.pale : dyes.fill)
      s.ink(X + x + i, Y + y - 3, [150, 92, 58])
      if (Math.abs(i) < 2) {
        s.ink(X + x + i, Y + y - 1, dyes.mid)
      }
    }
    for (let e = 0; e < 7; e++) {
      const q = (t * 0.5 + e / 7 + k * 0.3) % 1
      s.ink(X + x + Math.sin(q * 6 + k * 2 + t) * 1.4, Y + y - 4 - q * 11, [236, 232, 240], 0.5 * Math.sin(q * Math.PI))
    }
  }
}

/* The can hangs over the bed and tips by itself while it is watered. */
function can(s: Screen, X: number, Y: number, pours: number, asks: number): void {
  const { can: at, pourS } = GARDEN
  const tip = Math.sin(clamp(Math.min(pours, pourS - pours) * 3) * (Math.PI / 2)) * 0.75
  const [c, n] = [Math.cos(tip), Math.sin(tip)]
  const slides = pours > 0 ? Math.sin((1 - pours / pourS) * Math.PI) * 9 : 0
  const dot = (u: number, v: number, ink: RGB): void => s.ink(X + at.x + slides + u * c - v * n, Y + at.y + u * n + v * c, ink)
  s.stroke(X + at.x + slides, Y - 1, X + at.x + slides, Y + at.y - 4, FRAME[3])
  for (let v = -3; v <= 3; v += 0.5) {
    for (let u = -3; u <= 3; u += 0.5) {
      dot(u, v, u < -1.5 ? BRASS[3] : u > 1.5 ? BRASS[1] : BRASS[2])
    }
  }
  for (let e = 0; e < 6; e += 0.5) {
    dot(3 + e, 1 - e * 0.6, BRASS[3])
  }
  s.glow(X + at.x + slides, Y + at.y, 10, WET, 0.3 * asks, 3)
  if (tip > 0.4) {
    const [nx, ny] = [X + at.x + slides + 8 * c + 2 * n, Y + at.y + 8 * n - 2 * c]
    for (let k = 0; k < 16; k++) {
      const q = (pours * 2.2 + hash(k, 41)) % 1
      const fall = 1 - q
      s.ink(nx + (hash(k, 42) - 0.3) * 9 * fall, ny + fall * fall * 22, WET, 0.9 * tip)
      s.ink(nx + (hash(k, 42) - 0.3) * 9 * fall, ny + fall * fall * 22 - 1, WET, 0.5 * tip)
    }
  }
}

/* One lantern more for each thing he gave: they burn also with the lamps out. */
export function paintLanterns(s: Screen, X: number, Y: number, { lanterns, hung, ball: { knocks }, breach }: Deeds, { t }: Lit): void {
  const { from, to, sags, most, comesS } = LANTERNS
  const at = (q: number): Spot => ({ x: X + mix(from.x, to.x, q), y: Y + from.y + 4 * sags * q * (1 - q) })
  let was = at(0)
  for (let k = 1; k <= 24; k++) {
    const next = at(k / 24)
    s.stroke(was.x, was.y, next.x, next.y, FRAME[1])
    was = next
  }
  for (let k = 0; k < lanterns; k++) {
    /* From the middle outward, so that a few of them do not hang to one side. */
    const place = (most - 1) / 2 + ((k & 1) === 0 ? 1 : -1) * Math.ceil(k / 2)
    const { x, y } = at((place + 0.5) / most)
    const comes = k === lanterns - 1 ? clamp(hung / comesS) : 1
    const pops = comes < 1 ? comes * (1 + 0.5 * Math.sin(comes * Math.PI)) : 1
    const c = GLOWS[k % GLOWS.length]
    const wind = (breach?.leak ?? 0) * Math.sign(HOLE.x - x + X) * (4.5 + 1.5 * Math.sin(t * 15 + k * 2))
    const i = Math.round(Math.sin(t * 1.1 + k * 1.3) * 0.9 + wind + knocks.swing(x - X))
    const r = 2.6 * pops
    s.disc(x + i, y + 4, r, c)
    s.ink(x + i, y + 1, FRAME[0])
    s.ink(x + i, y + 7, FRAME[0])
    s.ink(x + i - 1, y + 3, [255, 246, 214], pops)
    s.glow(x + i, y + 4, 15, c, 0.36 * pops, 4)
  }
}

/* A little box with a lever: up while the lamps burn. */
export function paintSwitches(s: Screen, X: number, Y: number, { living, bridge, t }: Lit, front: number): void {
  for (const { room, x, y } of SWITCHES) {
    if (front < x + 20) {
      continue
    }
    const on = room === 'living' ? living : bridge
    for (let j = -4; j <= 4; j++) {
      for (let i = -3; i <= 3; i++) {
        const edge = Math.abs(i) === 3 || Math.abs(j) === 4
        s.ink(X + x + i, Y + y + j, edge ? FRAME[1] : FRAME[3])
      }
    }
    const up = Math.round(mix(1, -3, smooth(0, 1, on)))
    for (let j = 0; j < 3; j++) {
      for (let i = -1; i <= 1; i++) {
        s.ink(X + x + i, Y + y + up + j, on > 0.5 ? [255, 226 - j * 24, 140 - j * 30] : [196 - j * 30, 74, 66])
      }
    }
    s.glow(X + x, Y + y, 8, on > 0.5 ? GLOWS[1] : GLOWS[2], 0.3 + (on > 0.5 ? 0 : 0.25 * Math.sin(t * 2)), 3)
  }
}

export function paintWheel(s: Screen, X: number, Y: number, { wheel }: Deeds): void {
  const { x, y } = PLACES.wheel
  const [cx, cy] = [X + x, Y + y - 2]
  for (let k = 0; k < 40; k++) {
    const w = (k / 40) * TAU
    s.ink(cx + Math.cos(w) * 7.4, cy + Math.sin(w) * 7.4, BRASS[k % 10 < 5 ? 2 : 3])
    s.ink(cx + Math.cos(w) * 6.4, cy + Math.sin(w) * 6.4, BRASS[1])
  }
  for (let k = 0; k < 3; k++) {
    const w = wheel + (k / 3) * Math.PI
    const [i, j] = [Math.cos(w), Math.sin(w)]
    s.stroke(cx - i * 9.5, cy - j * 9.5, cx + i * 9.5, cy + j * 9.5, RAIL)
    s.disc(cx + i * 9.5, cy + j * 9.5, 1, BRASS[3])
    s.disc(cx - i * 9.5, cy - j * 9.5, 1, BRASS[3])
  }
  s.disc(cx, cy, 2, BRASS[3])
}

/* Steam from the pipe, less the further it is closed; a flame on it, and its light. */
export function paintLeak(s: Screen, X: number, Y: number, { shut, burns }: Deeds, { t }: Lit, him: Spot | null): void {
  const [x, y] = [X + LEAK.x + 3, Y + LEAK.y]
  const open = 1 - shut
  s.stroke(x - 6, y - 1, x + 1, y - 1, open > 0 ? FRAME[0] : [214, 222, 236])
  s.stroke(x - 6, y, x + 1, y, open > 0 ? [24, 26, 38] : [178, 190, 212])
  const grains = Math.ceil(LEAK.grains * (open > 0 ? 0.35 + 0.65 * open : 0))
  for (let k = 0; k < grains; k++) {
    const q = (t * (0.9 + hash(k, 51) * 0.5) + hash(k, 52)) % 1
    const out = LEAK.far * q * (0.5 + 0.5 * open)
    const [i, j] = [x + out, y - out * (0.15 + 0.5 * hash(k, 53)) - q * q * 9 + Math.sin(t * 5 + k) * q * 1.5]
    const a = 0.55 * (1 - q)
    s.ink(i, j, [222, 232, 246], a)
    s.ink(i + 1, j, [222, 232, 246], a * 0.8)
    s.ink(i, j + 1, [198, 212, 236], a * 0.7)
  }
  if (!burns) {
    return
  }
  if (him !== null) {
    const side = Math.sign(LEAK.x - him.x) || 1
    s.stroke(X + him.x + side * 5, Y + him.y + 1, x - 2 - side * 2, y, FLAME)
  }
  s.disc(x - 2, y, 2, [255, 255, 255])
  s.glow(x - 2, y, 30, FLAME, 0.8, 5)
  for (let k = 0; k < 18; k++) {
    const q = (t * 2.1 + hash(k, 61)) % 1
    const w = -Math.PI * hash(k + Math.floor(t * 2.1 + hash(k, 61)) * 17, 62)
    s.ink(x - 2 + Math.cos(w) * 15 * q, y + Math.sin(w) * 11 * q + 18 * q * q, q < 0.4 ? [255, 250, 220] : [255, 176, 90], 1 - q)
  }
}

/* What the glasses over the desk show: a course round a world, a wave, and bars that go up and down. */
export function paintGlasses(s: Screen, X: number, Y: number, { t, dyes }: Lit): void {
  const green: RGB = [122, 232, 196]
  const [ox, oy] = [X + 401, Y + 13]
  for (let k = 0; k < 30; k++) {
    const w = (k / 30) * TAU
    s.ink(ox + Math.cos(w) * 7, oy + Math.sin(w) * 4.4, green, 0.35)
  }
  s.disc(ox, oy, 1.6, dyes.pale)
  s.ink(ox + Math.cos(t * 0.8) * 7, oy + Math.sin(t * 0.8) * 4.4, [255, 255, 255])
  for (let k = 0; k < 11; k++) {
    s.ink(X + 380 + k, Y - 9 + Math.sin(t * 2.4 + k * 0.8) * 3 * (0.6 + 0.4 * Math.sin(t * 0.7)), green, 0.9)
  }
  for (let k = 0; k < 4; k++) {
    const high = 2 + 7 * (0.5 + 0.5 * Math.sin(t * (0.5 + k * 0.17) + k * 2))
    s.stroke(X + 398 + k * 3, Y - 6, X + 398 + k * 3, Y - 6 - high, k === 2 ? dyes.fill : green, 0.8)
    s.stroke(X + 399 + k * 3, Y - 6, X + 399 + k * 3, Y - 6 - high, k === 2 ? dyes.fill : green, 0.5)
  }
}
