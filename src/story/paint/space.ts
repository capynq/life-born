import { clamp, hash, hex, wrap, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { Camera } from '../view/camera'
import type { FarLights } from '../view/farLights'
import type { Lens } from '../view/lens'
import type { PlanetClass } from '../../systems'

const MOTES = { all: 130, front: 26, tile: 900, longest: 34 }

/* Dust that hangs in the space one flies through: it tells the speed. At rest one hardly sees it, in flight it draws lines. */
export function paintDust(s: Screen, c: Camera, l: Lens, vx: number, vy: number, front: boolean, share = 1): void {
  if (share <= 0) {
    return
  }
  const v = Math.hypot(vx, vy)
  const ex = v > 1 ? vx / v : 0
  const ey = v > 1 ? vy / v : 0
  const tile = MOTES.tile * (front ? 1.6 : 1)
  const a = ((front ? 0.16 : 0.2) + Math.min(0.34, v / 1300)) * share
  const base = Math.max(l.z, (0.76 * l.h) / 450)
  for (let k = front ? 0 : MOTES.front; k < (front ? MOTES.front : MOTES.all); k++) {
    const z = base * (front ? 1.35 + hash(k, 13) * 0.5 : 0.45 + hash(k, 13) * 0.6)
    const x = l.w / 2 + (wrap(hash(k, 11) * tile - c.x, tile) - tile / 2) * z
    const y = l.h / 2 + (wrap(hash(k, 12) * tile - c.y, tile) - tile / 2) * z
    if (x < -60 || y < -60 || x > l.w + 60 || y > l.h + 60) {
      continue
    }
    const n = Math.max(1, Math.round(Math.min(MOTES.longest, v * z * 0.026)))
    for (let q = 0; q < n; q++) {
      s.add(x + ex * q, y + ey * q, 150, 170, 215, a * (1 - q / (n + 1)))
    }
  }
}

/* The light each kind of world sends from afar. */
export const FAR_INK: Record<PlanetClass, RGB> = {
  lava: hex('#ff9a5a'),
  desert: hex('#e0a070'),
  ocean: hex('#7ab8ff'),
  temperate: hex('#8fd0ff'),
  frozen: hex('#d6ecff'),
  'super-earth': hex('#9ad0c0'),
  'gas-giant': hex('#f0d0a0'),
  'ice-giant': hex('#8fd8e8'),
  barren: hex('#c8bcb0'),
  greenhouse: hex('#f0dc98'),
  'sub-neptune': hex('#a8c8f0'),
  'hot-jupiter': hex('#ff9a80'),
  'icy-ocean': hex('#b0dcf8'),
}

const WHITE: RGB = [255, 252, 240]

/* Four rays round a point of light, longest at its own strength. */
export function rays(s: Screen, x: number, y: number, long: number, c: RGB, a: number): void {
  for (let n = 1; n <= long; n++) {
    const b = a * (1 - n / (long + 1))
    s.add(x + n, y, c[0], c[1], c[2], b)
    s.add(x - n, y, c[0], c[1], c[2], b)
    s.add(x, y + n, c[0], c[1], c[2], b)
    s.add(x, y - n, c[0], c[1], c[2], b)
  }
}

/* A moon's light is so much of a planet's; what she looks for is never fainter than `sought`. */
const MOON = { a: 0.75, glow: 0.6, rays: 1, sought: 0.9 }
/* Dark about a light, so that it is seen before a bright world too. */
const ROUND = { r: 6, a: 0.75, c: [6, 8, 16] as RGB }

function dusk(s: Screen, x: number, y: number, a: number): void {
  for (let j = -ROUND.r; j <= ROUND.r; j++) {
    for (let i = -ROUND.r; i <= ROUND.r; i++) {
      s.ink(x + i, y + j, ROUND.c, ROUND.a * a * a * clamp(1.2 * (1 - Math.hypot(i, j) / ROUND.r)))
    }
  }
}

export function paintFar(s: Screen, far: FarLights, sun: RGB, t: number, share = 1): void {
  far.all.forEach((e, k) => {
    if (!e.shown) {
      return
    }
    const c = e.world === null ? sun : FAR_INK[e.world.cls]
    const moon = e.by !== null
    const sought = e.world !== null && far.sought.includes(e.world)
    const near = sought ? MOON.sought : clamp(1.15 - e.far / 3600, 0.3, 1) * (moon ? MOON.a : 1)
    const a = share * near * (0.88 + 0.12 * Math.sin(t * 1.3 + k * 2)) * e.a
    dusk(s, e.x, e.y, a)
    s.glow(e.x, e.y, (5 + a * 9) * (moon ? MOON.glow : 1), c, 0.5 * a, 4)
    rays(s, e.x, e.y, moon && !sought ? MOON.rays : 2 + Math.round(a * 3), c, a)
    s.ink(e.x, e.y, WHITE, a)
  })
}
