import { hash, mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { SunWay } from '../../land/ground/ground'
import type { Cell, Here, Standing } from '../../land/here'
import { offBy } from '../../village/lay/lie'
import type { Pack } from '../ways/pack'
import { MOUND, ROCK, TRAIL } from './paint.constants'

/* The mark of one paw: its ball, and the toes before it. */
function paw(p: Screen, here: Here, at: Cell, yaw: number, much: number): void {
  if (here.wet(at.col, at.row) > 0) {
    return
  }
  const [x, y] = [here.x(at.col), here.y(at.row, at.col)]
  const [c, s] = [Math.cos(yaw), Math.sin(yaw) * 0.75]
  p.spread(x - 2, y - 1.6, x + 2, y + 1.6, much, (X, Y) => {
    const along = (X - x) * c + (Y - y) * s
    const over = (Y - y) * c - (X - x) * s
    return along ** 2 + (over * 1.3) ** 2 < 0.8 || ((along - 1.4) ** 2 < 0.3 && Math.abs(Math.abs(over) - 0.65) < 0.4) ? TRAIL.ink : null
  })
}

/* Old prints that lead out from the den, and those they leave as they go. */
export function paintPaws(p: Screen, here: Here, { den, seed, prints }: Pack, fades: number): void {
  let yaw = 0.5 + hash(seed, 421) * 2.1
  let at = offBy(den, 0, MOUND.ry)
  for (let k = 0; k < TRAIL.n; k++) {
    yaw += (hash(seed + k, 431) - 0.5) * TRAIL.bends * 8
    at = offBy(at, Math.cos(yaw) * TRAIL.step, Math.sin(yaw) * TRAIL.step)
    const side = k % 2 === 0 ? TRAIL.side : -TRAIL.side
    paw(p, here, offBy(at, -Math.sin(yaw) * side, Math.cos(yaw) * side), yaw, TRAIL.much * (1 - (k / TRAIL.n) * 0.8))
  }
  prints.forEach((k, n) => {
    const side = n % 2 === 0 ? TRAIL.side : -TRAIL.side
    paw(p, here, offBy(k.at, -Math.sin(k.yaw) * side, Math.cos(k.yaw) * side), k.yaw, TRAIL.much * (1 - k.s / fades))
  })
}

/* A mound of old stone, and the dark way in under it. */
export function standingDen(p: Screen, here: Here, { den, seed }: Pack, dust: RGB, sun: SunWay): Standing[] {
  const [x, y] = [here.x(den.col), here.y(den.row, den.col)]
  const { rx, ry, rough, mx, my } = MOUND
  if (x < -rx * 2 || y < -ry || x > p.w + rx * 2 || y > p.h + ry * 2) {
    return []
  }
  const rim = (a: number): number => 1 + ((Math.sin(a * 3 + seed) + Math.sin(a * 5 + seed * 1.7)) * rough) / rx / 1.4
  const tone = (c: RGB): RGB => [mix(c[0], dust[0], 0.3), mix(c[1], dust[1], 0.3), mix(c[2], dust[2], 0.3)]
  const [dark, mid, light, moss] = [ROCK.dark, ROCK.mid, ROCK.light, ROCK.moss].map(tone)
  return [{
    row: den.row,
    paint: () => {
      p.oval(x - sun.x * 4, y + 1, rx + 3, 4.5, 0.6, ROCK.mouth, MOUND.shade)
      p.spread(x - rx - 2, y - ry - 3, x + rx + 2, y + 3, 1, (X, Y, grain) => {
        const [u, v] = [(X - x) / rx, (y - Y) / ry]
        const a = Math.atan2(v, u)
        const d = Math.hypot(u, v < 0 ? v * 3.6 : v) / rim(a)
        if (d >= 1) {
          return null
        }
        const [m, n] = [(X - x - 1) / mx, (y + 1 - Y) / my]
        const mouth = Math.hypot(m, Math.max(0, n)) * (1 + 0.07 * Math.sin(m * 6 + seed))
        if (n > -0.35 && mouth < 1) {
          return ROCK.mouth
        }
        if (n > -0.35 && mouth < 1.24) {
          return dark
        }
        /* Three stones lie over one another, each with its own light side. */
        const crack = Math.abs(u * 1.2 + 0.32 * Math.sin(v * 3 + seed) - (hash(seed, 433) - 0.5)) < 0.05 && v > 0.3
        const lit = v * 0.75 + u * sun.x * 0.55 + (grain - 0.5) * 0.22 + 0.1 * Math.sin(u * 7 + seed)
        return crack ? dark : lit > 0.72 ? (hash(seed, 439) < 0.6 ? moss : light) : lit > 0.42 ? light : lit > 0.12 ? mid : dark
      })
    },
  }]
}
