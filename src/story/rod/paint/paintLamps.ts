import { clamp, hash, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Here, Standing } from '../../land/here'
import { pool } from '../../land/view/pool'
import type { Metal } from '../answers/metal'
import type { Lamp } from '../storm/site'
import { GLINTS, LAMP, WAKES } from '../storm/storm.constants'
import { STAFF } from '../rod.constants'
import { crawls } from './paintArcs'

/* 0 dead to 1: it flickers as it wakes, and grows dim at the end. */
const shining = ({ lit, seed }: Lamp, t: number): number => clamp(lit / WAKES.dims) * (0.88 + 0.12 * Math.sin(t * 9 + seed))

/* What the lamp shows: a leaning mast with a foot, an arm and a head of glass. */
function inkOf(x: number, y: number, { high, seed }: Pick<Lamp, 'high' | 'seed'>, on: number): RGB | null {
  const lean = (hash(seed, 1) - 0.5) * 0.16
  const i = x - lean * -y
  const up = -y
  const side = seed % 2 === 0 ? 1 : -1
  const u = (i * side)
  const head = Math.max(Math.abs(u - 5) / 2.6, Math.abs(up - high + 4) / 3.1)
  if (head < 1) {
    const pane = Math.abs(u - 5) < 1.7 && Math.abs(up - high + 4) < 2.1
    return pane ? (on > 0.05 ? (Math.hypot(u - 5, up - high + 4) < 1.4 ? LAMP.hot : LAMP.glow) : u < 4.6 ? LAMP.dead : LAMP.shade) : LAMP.shade
  }
  if (up > high - 1.2 && up < high + 0.8 && u > -0.8 && u < 6) {
    return up > high - 0.2 ? LAMP.iron : LAMP.shade
  }
  const foot = up < 3 ? 2.6 : up < 4.5 ? 1.7 : 0.95
  if (up >= -1 && up < high && Math.abs(i) < foot) {
    return hash(Math.floor(up / 2), seed) < 0.24 ? LAMP.rust : i < 0.1 ? LAMP.iron : LAMP.shade
  }
  if (head < 1.32 || (up >= -1.7 && up < high + 1.4 && Math.abs(i) < foot + 0.75)) {
    return STAFF.dark
  }
  return null
}

const headOf = (here: Here, k: Lamp): { x: number; y: number } => ({ x: here.x(k.col) + (k.seed % 2 === 0 ? 5 : -5) + (hash(k.seed, 1) - 0.5) * 0.16 * k.high, y: here.y(k.row, k.col) - k.high + 4 })

/* One lamp, its foot at x, y; `on`: how much it shines. */
export const paintLamp = (p: Screen, x: number, y: number, k: Pick<Lamp, 'high' | 'seed'>, on: number): void => p.spread(x - 11, y - k.high - 3, x + 11, y + 2, 1, (X, Y) => inkOf(X - x, Y - y, k, on))

export function standingLamps(p: Screen, here: Here, lamps: readonly Lamp[], { glints }: Metal, t: number): Standing[] {
  return lamps.filter((k) => here.x(k.col) > -20 && here.x(k.col) < p.w + 20).map((k) => ({
    row: k.row,
    paint: () => {
      const [x, y] = [here.x(k.col), here.y(k.row, k.col)]
      p.spread(x - 6, y - 1, x + 9, y + 3, 0.32, (X, Y) => (((X - x - 2) / 6) ** 2 + ((Y - y - 1) / 1.8) ** 2 < 1 ? STAFF.dark : null))
      paintLamp(p, x, y, k, shining(k, t))
      if (glints.has(k)) {
        crawls(p, x, y - k.high * 0.6, 7, (glints.get(k) ?? 0) / GLINTS.s, t)
      }
    },
  }))
}

/* Their light on the ground, whatever the hour, and what glimmers of other iron. */
export function glowLamps(p: Screen, here: Here, lamps: readonly Lamp[], { glints }: Metal, t: number): void {
  for (const k of lamps.filter((q) => q.lit > 0)) {
    const on = shining(k, t)
    const { x, y } = headOf(here, k)
    pool(p, x, here.y(k.row, k.col) + 4, 46, LAMP.glow, 0.42 * on, 6)
    p.glow(x, y, 15, LAMP.glow, 0.7 * on, 5)
  }
  for (const [at, s] of glints) {
    if (!lamps.some((k) => k === at)) {
      crawls(p, here.x(at.col), here.y(at.row, at.col) - 4, 7, s / GLINTS.s, t)
    }
  }
}

export const lampLights = (here: Here, lamps: readonly Lamp[], t: number): { x: number; y: number; r: number; much: number }[] => lamps.filter((k) => k.lit > 0).map((k) => ({ x: headOf(here, k).x, y: here.y(k.row, k.col), r: 74, much: 0.85 * shining(k, t) }))
