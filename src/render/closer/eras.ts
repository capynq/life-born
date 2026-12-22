import { hash32 } from '../../sim/rng'
import { ERA, PURPOSE } from '../../systems/world/config'
import { bayer } from '../dither'
import type { CloserScene } from './draw'
import { GROUND } from './ground'
import { ROLE } from './palette'
import { dot, inside, line, pixAt, rect, vline } from './sprites'
import { CAUSE, FAMILY, VIEW_H, VIEW_W, type CloserCity } from './types'

/* What each era adds to the whole town (design 5.2, "signature at a glance"): windmills and bastions (E3), rail and smog (E4), highways and a launch pad (E5), sky bridges and rising ships (E6), the elevator (E6, E7). Ground marks go under the lots, sky marks over them. Roads and rails run on to the picture's edge; what stands in one place (mills, the launch pad) stands in the core. */
function onLand(s: CloserScene, x: number, y: number): boolean {
  if (!inside(s.pix, x, y)) {
    return false
  }
  const g = s.ground.kind[pixAt(s.pix, x, y)]
  return g >= GROUND.land && g !== GROUND.river
}

const inCore = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < VIEW_W && y < VIEW_H

/* How far a road runs out from the centre: past every edge of the picture. */
const roadEnd = (s: CloserScene): number => 200 + s.frame.w - VIEW_W + s.frame.h - VIEW_H

function ray(s: CloserScene, a: number, from: number, to: number, each: (x: number, y: number, t: number) => void): void {
  for (let t = from; t < to; t++) {
    const x = Math.round(s.plan.cx + Math.cos(a) * t)
    const y = Math.round(s.plan.cy + (Math.sin(a) * t) / 1.3)
    if (!inside(s.pix, x, y)) {
      return
    }
    each(x, y, t)
  }
}

function windmill(s: CloserScene, x: number, y: number, time: number, still: boolean): void {
  const p = s.pix
  rect(p, x, y - 4, 2, 5, ROLE.wallL)
  dot(p, x + 1, y - 4, ROLE.wall)
  dot(p, x, y - 5, ROLE.roofD)
  const turn = still ? 0 : Math.floor(time * 2) % 2
  const c = [x, y - 4]
  const arms = turn === 0 ? [[-2, -2], [2, 2], [-2, 2], [2, -2]] : [[0, -3], [0, 2], [-3, 0], [3, 0]]
  for (const [dx, dy] of arms) {
    line(p, c[0], c[1], c[0] + dx, c[1] + dy, ROLE.timber)
  }
}

function rail(s: CloserScene, a: number, from: number, role: number, tie: number): void {
  ray(s, a + 0.35, from, roadEnd(s), (x, y, t) => {
    if (!onLand(s, x, y)) {
      return
    }
    s.pix.data[pixAt(s.pix, x, y)] = role
    if (tie >= 0 && t % 2 === 0) {
      dot(s.pix, x, y + 1, tie)
    }
  })
}

export function eraGround(s: CloserScene, city: CloserCity, era: number, time: number): void {
  const { layers, plan, pix } = s
  const dead = city.cause !== CAUSE.none
  const r = dead ? layers.peakRadius : layers.radius
  if (layers.peak === 0 || city.family === FAMILY.tidewright) {
    return
  }
  if (era === ERA.earlyModern && city.family !== FAMILY.sandcourt) {
    const n = 3 + (city.seed % 3)
    for (let k = 0; k < n; k++) {
      const a = plan.spokes[0] + ((k + 0.5) * Math.PI * 2) / n
      const x = Math.round(plan.cx + Math.cos(a) * (r + 9))
      const y = Math.round(plan.cy + (Math.sin(a) * (r + 9)) / 1.3)
      if (inCore(x, y) && inCore(x + 1, y - 4) && onLand(s, x, y) && onLand(s, x + 1, y - 4)) {
        windmill(s, x, y, time, dead)
      }
    }
  }
  if (era === ERA.industrial || era === ERA.space) {
    for (let k = 0; k < Math.min(2, plan.spokes.length); k++) {
      rail(s, plan.spokes[k], r * 0.3, ROLE.rail, era === ERA.industrial ? ROLE.timberD : -1)
    }
  }
  if (era >= ERA.space && !dead) {
    for (let k = 0; k < plan.spokes.length; k++) {
      ray(s, plan.spokes[k], r * 0.5, roadEnd(s), (x, y, t) => {
        if (onLand(s, x, y)) {
          rect(pix, x, y, 1, 3, ROLE.road)
          if (t % 3 === 0) {
            dot(pix, x, y + 1, ROLE.roadLine)
          }
        }
      })
    }
    const ringR = r + 3
    for (let k = 0; k < ringR * 7; k++) {
      const a = (k / (ringR * 7)) * Math.PI * 2
      const x = Math.round(plan.cx + Math.cos(a) * ringR)
      const y = Math.round(plan.cy + (Math.sin(a) * ringR) / 1.3)
      if (onLand(s, x, y)) {
        pix.data[pixAt(pix, x, y)] = ROLE.road
        dot(pix, x, y + 1, ROLE.road)
      }
    }
  }
  if (era >= ERA.interstellar && !dead) {
    rail(s, plan.spokes[0], 4, ROLE.glowD, -1)
  }
}

/* The one launch pad of a big town from the space age, and its ship. */
function townPad(s: CloserScene, city: CloserCity, time: number): void {
  const { plan, layers, pix } = s
  if (city.purpose === PURPOSE.spaceport || layers.now < 120) {
    return
  }
  const a = layers.dir + Math.PI
  const r = layers.radius + 8
  const x = Math.round(plan.cx + Math.cos(a) * r)
  const y = Math.round(plan.cy + (Math.sin(a) * r) / 1.3)
  if (!inCore(x - 4, y) || !inCore(x + 4, y + 2) || !onLand(s, x - 4, y) || !onLand(s, x + 4, y + 2)) {
    return
  }
  for (let j = -2; j <= 2; j++) {
    for (let i = -4; i <= 4; i++) {
      if ((i * i) / 16 + (j * j) / 4 <= 1) {
        dot(pix, x + i, y + j, i * i + j * j <= 1 ? ROLE.padMark : ROLE.pad)
      }
    }
  }
  const t = (time * 0.1 + (city.seed % 97) / 97) % 1
  const rise = t < 0.7 ? 0 : Math.round((t - 0.7) * 300)
  vline(pix, x, y - 5 - rise, y - rise, ROLE.wallL)
  if (rise > 0) {
    dot(pix, x, y + 1 - rise, ROLE.flame)
  }
}

export function eraSky(s: CloserScene, city: CloserCity, era: number, time: number): void {
  if (city.cause !== CAUSE.none || city.family === FAMILY.deepglow) {
    return
  }
  if (era >= ERA.space) {
    townPad(s, city, time)
  }
  const { pix, plan, layers } = s
  if (era >= ERA.interstellar) {
    const tops = s.tops
    for (let i = 0; i + 1 < tops.length; i += 3) {
      const [x0, y0] = [tops[i], tops[i + 1]]
      for (let j = i + 3; j + 1 < tops.length; j += 3) {
        const [x1, y1] = [tops[j], tops[j + 1]]
        if (x1 > x0 + 6 && x1 - x0 < 26 && Math.abs(y1 - y0) < 6 && hash32(city.seed, i * 64 + j) % 3 === 0) {
          const y = Math.round((y0 + y1) / 2) + 3
          line(pix, x0 + 6, y, x1, y, ROLE.metalL)
          break
        }
      }
    }
    for (let k = 0; k < 3; k++) {
      const t = (time * 0.07 + k / 3 + (city.seed % 31) / 31) % 1
      const sx = Math.round(plan.cx + Math.cos(plan.spokes[k % plan.spokes.length]) * (layers.radius + 10) * (1 - t))
      const sy = Math.round(plan.cy - t * 90)
      if (sy > pix.y0 + 1) {
        dot(pix, sx, sy, ROLE.wallL)
        dot(pix, sx, sy + 1, ROLE.flame)
        if (bayer(sx, sy + 2) < 0.6) {
          dot(pix, sx, sy + 2, ROLE.smoke)
        }
      }
    }
  }
}
