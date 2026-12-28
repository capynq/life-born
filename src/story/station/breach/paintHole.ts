import { clamp, hash, mix, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FRAME } from '../look/look.constants'
import type { Dyes } from '../look/yard/inks'
import { PLACES } from '../within/places.constants'
import { FLAME } from '../within/deeds/deeds.constants'
import { HOLE, HOT, PLATE, SCORCH, VOID } from './breach.constants'
import type { Breach } from './breach'

const STARS: readonly RGB[] = [[166, 180, 224], [226, 232, 255], [255, 228, 196]]
const WOOD: readonly RGB[] = [[126, 78, 52], [162, 106, 66], [194, 136, 86]]
const BARE: readonly RGB[] = [[96, 106, 134], [140, 152, 180], [184, 196, 220]]

/* How far its torn edge is from its middle that way: teeth of plate, no two alike. */
export function edgeAt(w: number, salt: number): number {
  const at = ((w / TAU + 1) % 1) * HOLE.teeth
  const n = Math.floor(at)
  const [a, b] = [hash(salt + n, 921), hash(salt + ((n + 1) % HOLE.teeth), 921)]
  return HOLE.r * (0.68 + 0.52 * mix(a, b, at - n) + (n % 2 === 0 ? 0.14 : -0.1) * (1 - Math.abs(2 * (at - n) - 1)))
}

/* The night behind it, the torn lips of the wall, and what cracked about it. */
export function paintHole(s: Screen, X: number, Y: number, salt: number, { t, hot }: { t: number; hot: number }): void {
  const [cx, cy] = [X + HOLE.x, Y + HOLE.y]
  for (let k = 0; k < HOLE.cracks; k++) {
    let w = ((k + hash(salt + k, 922)) / HOLE.cracks) * TAU
    let r = edgeAt(w, salt)
    const long = r + mix(5, 17, hash(salt + k, 923) ** 1.6)
    for (; r < long; r += 1) {
      w += (hash(salt + k * 31 + Math.floor(r), 924) - 0.5) * 0.22
      s.ink(cx + Math.cos(w) * r, cy + Math.sin(w) * r, SCORCH, 0.85 * (1 - (r - HOLE.r) / (long + 3 - HOLE.r)))
    }
  }
  const R = Math.ceil(HOLE.r * 1.9)
  for (let j = -R; j <= R; j++) {
    for (let i = -R; i <= R; i++) {
      const d = Math.hypot(i, j)
      const edge = edgeAt(Math.atan2(j, i), salt)
      if (d < edge - 1.1) {
        s.ink(cx + i, cy + j, VOID)
      } else if (d < edge + 0.9) {
        /* The lip is bent outward: it catches the light on its lower side. */
        s.ink(cx + i, cy + j, j > 0 ? BARE[2] : i > 0 ? BARE[1] : BARE[0])
      } else if (d < edge + 4) {
        s.ink(cx + i, cy + j, SCORCH, 0.6 * (1 - (d - edge) / 4))
      }
    }
  }
  for (let k = 0; k < 20; k++) {
    const [w, r] = [hash(salt + k, 925) * TAU + t * 0.01, HOLE.r * 0.9 * Math.sqrt(hash(salt + k, 926))]
    if (r < edgeAt(w, salt) - 1.8) {
      s.ink(cx + Math.cos(w) * r, cy + Math.sin(w) * r, STARS[k % 3], 0.55 + 0.45 * hash(k, 927))
    }
  }
  if (hot > 0) {
    s.glow(cx, cy, 26, HOT, 0.8 * hot, 5)
  }
}

/* One thing that lies over the hole: the table's top, or a plate of his own. X and Y is its middle. */
function lays(s: Screen, x: number, y: number, tilt: number, wood: boolean): void {
  const [c, n] = [Math.cos(tilt), Math.sin(tilt)]
  const inks = wood ? WOOD : BARE
  const [a, b] = [PLATE.half, wood ? PLATE.high - 1 : PLATE.high]
  const R = Math.ceil(Math.hypot(a, b))
  for (let j = -R; j <= R; j++) {
    for (let i = -R; i <= R; i++) {
      const [u, v] = [i * c + j * n, -i * n + j * c]
      if (Math.abs(u) > a || Math.abs(v) > b || Math.abs(u) + Math.abs(v) > a + b - 2) {
        continue
      }
      const rim = Math.abs(u) > a - 1.2 || Math.abs(v) > b - 1.2
      const plank = wood && Math.abs((v + 20) % 4.4) < 0.9
      const bolt = !wood && Math.abs(Math.abs(u) - a + 3) < 0.7 && Math.abs(Math.abs(v) - b + 3) < 0.7
      s.ink(x + i, y + j, rim ? (v < 0 ? inks[2] : inks[0]) : plank || bolt ? inks[0] : inks[1])
    }
  }
}

/* What he closed it with, and as much of the seam as he has drawn: bright where the flame is, dull for good. */
export function paintPatch(s: Screen, X: number, Y: number, breach: Breach, { t, light, grown, dyes }: { t: number; light: number; grown: boolean; dyes: Dyes }): void {
  const { plate, seam, burns, shutS } = breach
  if (plate === null && seam === 0) {
    return
  }
  /* A plate of his own comes up from his hand as the flame starts. */
  const goes = plate === null ? smooth(0, PLATE.up, seam) : smooth(0, 1, plate)
  const table = plate === null ? { x0: HOLE.x, x1: HOLE.x, y: HOLE.y + PLATE.from } : PLACES.table
  const x = X + mix((table.x0 + table.x1) / 2, HOLE.x, goes)
  const y = Y + mix(table.y, HOLE.y, goes) - Math.sin(goes * Math.PI) * 7
  lays(s, Math.round(x), Math.round(y), mix(-1.4, PLATE.tilt, goes), plate !== null)
  if (light < 1) {
    shades(s, Math.round(x), Math.round(y), 1 - light)
  }
  const [c, n] = [Math.cos(PLATE.tilt), Math.sin(PLATE.tilt)]
  const cools = clamp(1 - shutS / 5)
  const [a, b] = [PLATE.half + 0.4, PLATE.high + 0.2]
  const round = 4 * (a + b)
  for (let k = 0; k < round * seam; k++) {
    const { u, v } = along(k, a, b)
    const hot = Math.max(cools, burns ? clamp(1 - (round * seam - k) / 16) : 0)
    const beads = k % 2 === 0 ? 0 : 34
    const [i, j] = [X + HOLE.x + u * c - v * n, Y + HOLE.y + u * n + v * c]
    s.ink(i, j, [mix(206, 255, hot) - beads, mix(214, 214, hot) - beads, mix(232, 150, hot) - beads])
  }
  if (grown) {
    paints(s, X + HOLE.x, Y + HOLE.y, dyes)
  }
  if (burns) {
    const { u, v } = along(round * seam, a, b)
    const [i, j] = [X + HOLE.x + u * c - v * n, Y + HOLE.y + u * n + v * c]
    s.disc(i, j, 1.6, [255, 255, 255])
    s.glow(i, j, 34, FLAME, 0.75, 5)
    for (let k = 0; k < 16; k++) {
      const q = (t * 2.1 + hash(k, 931)) % 1
      const w = TAU * hash(k + Math.floor(t * 2.1 + hash(k, 931)) * 17, 932)
      s.ink(i + Math.cos(w) * 14 * q, j + Math.sin(w) * 10 * q + 16 * q * q, q < 0.4 ? [255, 250, 220] : [255, 176, 90], 1 - q)
    }
  }
}

/* Round its four sides, from the left end of the upper one. */
function along(k: number, a: number, b: number): { u: number; v: number } {
  const q = k % (4 * (a + b))
  if (q < 2 * a) {
    return { u: q - a, v: -b }
  }
  if (q < 2 * (a + b)) {
    return { u: a, v: q - 2 * a - b }
  }
  return q < 4 * a + 2 * b ? { u: a - (q - 2 * a - 2 * b), v: b } : { u: -a, v: b - (q - 4 * a - 2 * b) }
}

function shades(s: Screen, x: number, y: number, much: number): void {
  const [a, b] = [PLATE.half + 1, Math.ceil(PLATE.high) + 1]
  for (let j = -b; j <= b; j++) {
    for (let i = -a; i <= a; i++) {
      if (Math.abs(i) + Math.abs(j) < a + b - 4) {
        s.ink(x + i, y + j, [14, 14, 34], 0.42 * much)
      }
    }
  }
}

/* The next time he comes, one of them has painted a flower on it. */
function paints(s: Screen, x: number, y: number, dyes: Dyes): void {
  for (let j = 1; j <= 5; j++) {
    s.ink(x + 1, y + j, [92, 164, 84])
  }
  s.ink(x + 2, y + 3, [154, 212, 108])
  s.ink(x + 3, y + 2, [154, 212, 108])
  for (const [i, j] of [[0, -4], [0, 0], [-2, -2], [2, -2], [-1, -3], [1, -3], [-1, -1], [1, -1]]) {
    s.ink(x + 1 + i, y + j, (i + j) % 2 === 0 ? dyes.pale : dyes.fill)
  }
  s.ink(x + 1, y - 2, [255, 236, 150])
}

/* The table has no top while that is on the wall. */
export function paintBareTable(s: Screen, X: number, Y: number): void {
  const { x0, x1, y } = PLACES.table
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    s.ink(X + x, Y + y, FRAME[0])
    s.ink(X + x, Y + y + 1, [22, 20, 34])
  }
}
