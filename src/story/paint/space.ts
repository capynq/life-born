import { clamp, hex, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { FarLights } from '../view/farLights'
import type { PlanetClass } from '../../systems'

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
    if (!e.shown || (far.drawn !== null && e.world === far.drawn)) {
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
