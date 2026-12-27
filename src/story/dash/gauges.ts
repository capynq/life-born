import { bayer, clamp, hash, hex, mix, smooth, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { Needs, Part } from '../flight/needs'
import { DARK, GLASS } from '../paint/ship.constants'
import { deck, hit } from '../paint/shipDeck'
import { cracked, partAt } from '../paint/shipWear'
import { AMBER, DRY, EMBER, FUEL, LEAF, METAL, SILL, SOIL, SOUND, STORES, WELL } from './dash.constants'
import { well } from './well'

const { r: R } = SILL

/* A round flask of glowing gas run liquid; it leans when she is pushed. */
export function fuelGauge(p: Screen, x: number, y: number, left: number, lean: number, wave: number, t: number): void {
  const top = mix(R, -R + 2, left)
  const r = 11
  well(p, x, y, R)
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const d = j - (top + lean * i * 0.42 + Math.sin(i * 0.55 + t * 3.1) * (0.35 + 1.9 * wave))
      if (i * i + j * j > r * r + 5 || d < 0) {
        continue
      }
      const k = d < 1.2 ? 4 : clamp(3.3 - (d / r) * 2.1 - Math.abs(i) * 0.06 + bayer(i + 32, j + 32) * 0.8 + Math.sin(i * 0.4 + j * 0.3 - t * 1.1) * 0.35, 0, 3)
      p.ink(x + i, y + j, FUEL[Math.floor(k)])
    }
  }
  /* Small bubbles go up in it. */
  for (let k = 0; k < 5; k++) {
    const a = (hash(k, 89) - 0.5) * 13
    const b = mix(r - 2, top + 2, (t * 0.22 + hash(k, 88)) % 1)
    if (left > 0.12 && b < Math.sqrt(r * r - a * a) - 1) {
      p.ink(Math.round(x + a), Math.round(y + b), FUEL[4], 0.75)
    }
  }
  p.glow(x, y + 5, R * 1.3, [255, 150, 70], 0.34 * smooth(0, 0.4, left), 5)
}

const LEGS = [[-3, -4, -8, -8], [3, -4, 8, -8], [-3, 7, -7, 10], [3, 7, 7, 10]] as const
const BENT = 2
const WHOLE_BELOW = 0.06
const AMBER_BELOW = 0.34

/* She herself, nose up, on her four legs. What is hurt glows, from amber to red; what is whole stays cool. */
export function hullGauge(p: Screen, x: number, y: number, n: { shown: Record<Part, { x: number }>; side: Needs['side'] }, t: number): void {
  const tall = 10
  const slow = 0.75 + 0.25 * Math.sin(t * 1.9)
  const bad = (k: Part | null): number => (k === null ? 0 : clamp(1 - n.shown[k].x))
  const inks = (k: Part | null): readonly RGB[] => (bad(k) < WHOLE_BELOW ? SOUND : bad(k) < AMBER_BELOW ? AMBER : EMBER)
  const paint = (i: number, j: number, k: Part | null, tone: number): void => {
    const c = inks(k)[clamp(tone, 0, 3)]
    const f = bad(k) < AMBER_BELOW ? 1 : slow
    p.set(x + i, y + j, c[0] * f, c[1] * f, c[2] * f)
  }
  well(p, x, y, R)
  LEGS.forEach(([a, b, c, d], k) => {
    const hurt = k === BENT ? 'legs' : null
    p.stroke(x + a, y + b, x + c, y + d, inks(hurt)[1])
    for (let e = -1; e <= 1; e++) {
      paint(c + e, d, hurt, 2)
    }
  })
  for (let j = -R; j <= R; j++) {
    for (let i = -R; i <= R; i++) {
      const u = -(j - 0.5) / tall
      const v = i / tall
      if (!deck(u, v)) {
        continue
      }
      const part = partAt(u, v, hit.ramp === GLASS)
      const mine = part === 'fins' && Math.sign(v) !== n.side ? null : part
      const shade = hit.nz * 0.5 - hit.nv * 0.35 + bayer(i + 32, j + 32) * 0.3
      if (part === 'window' && cracked(u, v, bad('window'))) {
        p.ink(x + i, y + j, WELL[0])
      } else {
        paint(i, j, mine, hit.ramp === DARK ? 0 : Math.floor(shade * 3.2) + 1)
      }
    }
  }
  const call = (k: Part, i: number, j: number): void => {
    const d = bad(k)
    p.glow(x + i, y + j, 5 + 4 * d, d < AMBER_BELOW ? [255, 180, 80] : [255, 90, 50], 0.55 * slow * smooth(0.05, 0.5, d), 4)
  }
  call('engine', 0, 6)
  call('fins', n.side * 6, 3)
  call('window', 0, -4)
  call('legs', -7, 10)
  p.glow(x, y, R * 1.2, [90, 210, 220], 0.1, 4)
}

/* Its leaves: how high on the stem, to which side, how long. */
const LEAVES = [[0.35, -1, 6], [0.5, 1, 7], [0.72, -1, 6], [0.86, 1, 5]] as const

/* A plant under glass, brought from somewhere long ago: it breathes for the pilot and hangs its leaves when it cannot. */
export function airGauge(p: Screen, x: number, y: number, left: number, t: number): void {
  const up = smooth(0.05, 0.55, left)
  const mist = 1 - smooth(0.08, 0.45, left)
  const sway = Math.sin(t * 0.8) * 0.8
  well(p, x, y, R)
  for (let j = 9; j <= R; j++) {
    for (let i = -R; i <= R; i++) {
      if (i * i + j * j <= R * R + R * 0.6) {
        p.ink(x + i, y + j, SOIL[bayer(i + 32, j + 32) > 0.5 ? 1 : 0])
      }
    }
  }
  p.glow(x, y - 1, R * 1.25, [130, 240, 150], 0.3 * up, 5)
  const tall = mix(9, 15, up)
  const leaf = LEAF.map((a, k): RGB => [mix(DRY[k][0], a[0], up), mix(DRY[k][1], a[1], up), mix(DRY[k][2], a[2], up)])
  const stemX = (f: number): number => x + (sway + (1 - up) * 6) * f * f
  const stemY = (f: number): number => y + 8 - tall * f + (1 - up) * 5 * f * f * f
  for (let k = 0; k <= 16; k++) {
    p.ink(Math.round(stemX(k / 16)), Math.round(stemY(k / 16)), leaf[1])
  }
  for (const [f, side, long] of LEAVES) {
    for (let q = 0; q <= long; q++) {
      const g = q / long
      const i = stemX(f) + side * q
      const j = stemY(f) - Math.sin(g * 2.2) * 3.4 * up + g * g * mix(8, 1.6, up)
      for (let e = 0; e <= Math.round(Math.sin(g * Math.PI) * 1.3); e++) {
        if (Math.hypot(i - x, j + e - y) < R - 1) {
          p.ink(Math.round(i), Math.round(j) + e, leaf[e > 0 ? 1 : g < 0.6 ? 3 : 2])
        }
      }
    }
  }
  if (left > 0.6) {
    p.disc(stemX(1), stemY(1) - 1, 1, [255, 240, 224])
    p.ink(Math.round(stemX(1)), Math.round(stemY(1)) - 1, [255, 190, 90])
  } else {
    p.disc(stemX(1), stemY(1), 1, leaf[2])
  }
  breath(p, x, y, mist)
}

/* Breath on the inside of the glass. */
function breath(p: Screen, x: number, y: number, mist: number): void {
  if (mist < 0.02) {
    return
  }
  for (let j = -R; j <= R; j++) {
    for (let i = -R; i <= R; i++) {
      const d = Math.hypot(i, j)
      if (d <= R && (d / R) * 1.15 - 0.95 + mist * 0.75 > bayer(i + 32, j + 32) * 0.7) {
        p.set(x + i, y + j, 168, 186, 198, 0.55)
      }
    }
  }
}

const PLATE_TOP = hex('#c2cde8')
const HEART = ['..bbb..', '.bhhhb.', 'bhwwhhb', 'bhwwhhb', 'bhhhhhb', '.bhhhb.', '..bbb..'] as const
const KIT = ['..mmm..', '.m...m.', 'ttttttt', 'tckkkct', 'tkkkkkt', 'tckkkct', 'ttttttt'] as const
const STORED: Readonly<Record<string, RGB>> = { b: hex('#8a6a34'), h: hex('#ff9a48'), w: hex('#fff0c4'), m: METAL[5], t: hex('#2c6480'), k: hex('#8fdcff'), c: hex('#e8f8ff') }

/* What she carries for later: plates of iron one over the other, and what a dead station gave that she has no need of yet, shining a little of itself. */
export function stores(p: Screen, cx: number, { hold, spare, lit }: Pick<Needs, 'hold' | 'spare' | 'lit'>, t: number): void {
  const { x, y, wide, high, each, most } = STORES.plates
  for (let n = 0; n < Math.min(most, hold.length); n++) {
    for (let i = 0; i < wide; i++) {
      for (let j = 0; j < high; j++) {
        p.ink(cx + x - wide / 2 + i, y - n * each + j, j === 0 ? PLATE_TOP : METAL[5])
        p.ink(cx + x - wide / 2 + i, y - n * each + j, [255, 216, 130], lit.hull * 0.6)
      }
    }
  }
  for (const [is, rows] of [['heart', HEART], ['kit', KIT]] as const) {
    if (!spare.includes(is)) {
      continue
    }
    const at = STORES[is]
    p.glow(cx + at.x, at.y, 10, STORED[is === 'heart' ? 'h' : 'k'], 0.5 + 0.12 * Math.sin(t * 1.4), 5)
    rows.forEach((row, j) => Array.from(row, (c, i) => c !== '.' && p.ink(cx + at.x - 3 + i, at.y - 3 + j, STORED[c])))
  }
}
