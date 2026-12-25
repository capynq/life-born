import type { Plate } from '../bake/plate'
import { smoothstep } from '../land/noise'
import { M } from '../mats.constants'
import type { Brush } from './brush'
import { DROPS, FALLS_FROM, FLOCK, FLOCKS, PLUME, PUFFS, VENT } from './life.constants'

const part = (v: number): number => v - Math.floor(v)
/* A draw for a small number, the same each time. */
const keyed = (k: number): number => part(Math.sin(k * 127.1 + 11.7) * 43758.5453)

/* How thick smoke rises now: hearths in the evening, the morning and the cold; works by day and less at night. */
function thick(kind: number, up: number, winter: number): number {
  if (kind === VENT.works) {
    return 0.55 + 0.45 * smoothstep(-0.1, 0.3, up)
  }
  return Math.max(winter * 0.8, 0.75 * (1 - smoothstep(0.2, 0.55, up)) * smoothstep(-0.7, -0.2, up))
}

/* Smoke from the chimneys the baker found: each puff climbs, drifts with the wind of the clouds and thins out. It is reckoned from the time alone. */
export function drawSmoke(plate: Plate, brush: Brush, time: number, up: number, winter: number): void {
  const { vents, ventCount, frame } = plate
  for (let v = 0; v < ventCount; v++) {
    const [i, j, kind] = [vents[v * 3], vents[v * 3 + 1], vents[v * 3 + 2]]
    if (i < 0 || i >= frame.w) {
      continue
    }
    const much = thick(kind, up, winter)
    const big = kind === VENT.hearth ? 0.5 : 1
    const puffs = Math.round(PUFFS * much * (kind === VENT.hearth ? 0.7 : 1))
    for (let n = 0; n < puffs; n++) {
      const t = part(time / PLUME.life + n / puffs + keyed(v))
      const x = i + Math.round(PLUME.drift * big * t * (0.3 + 0.7 * t) + Math.sin(t * 5 + v) * 0.7)
      const y = j - 1 - Math.round(PLUME.up * big * t * (1.4 - 0.4 * t))
      puff(brush, x, y, Math.round((0.2 + t * 2.4) * big), M.canvas, t > 0.16)
    }
  }
}

/* A round puff `r` pixels about its middle. */
export function puff(brush: Brush, x: number, y: number, r: number, mat: number, thin: boolean): void {
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (i * i + j * j <= r * r + 0.5) {
        brush.veil(x + i, y + j, mat, thin)
      }
    }
  }
}

/* A few birds by day, or a shoal in the sea of the people under the ice: they wheel over the town, each at its own beat. */
export function drawFlocks(brush: Brush, time: number, up: number, cx: number, cy: number, deep: boolean): void {
  if (!deep && up < 0.05) {
    return
  }
  for (let f = 0; f < FLOCKS; f++) {
    const a = time * (0.055 + f * 0.017) + f * 2.4
    const x = cx + Math.cos(a) * (118 + f * 46) + Math.sin(a * 2.3) * 26
    const y = cy + Math.sin(a * 0.83 + f) * (64 + f * 20)
    for (let k = 0; k < FLOCK; k++) {
      const [u, w] = [keyed(k + f * 31), keyed(k + 77 + f * 31)]
      const bx = x - Math.cos(a) * (k * 1.5) + (u - 0.5) * 22 + Math.sin(time * 0.6 + u * 6) * 2
      const by = y + (w - 0.5) * 20 + Math.cos(time * 0.5 + w * 6) * 2
      const beat = part(time * (1.3 + u * 0.5) + w) < 0.5
      const mat = deep ? M.glowSoft : f === 0 ? M.bone : M.dark
      brush.dot(bx, by, 26, mat)
      brush.dot(bx, by, beat ? 27 : 26, mat, 1)
      brush.dot(bx, by, beat ? 27 : 26, mat, -1)
    }
  }
}

/* Rain, or snow where it is cold, over the whole picture. */
export function drawFall(plate: Plate, brush: Brush, time: number, clouds: number, cold: boolean): void {
  const { w, h } = plate.frame
  const n = Math.round(DROPS * Math.min(1, (clouds - FALLS_FROM) * 7) * ((w * h) / 150000))
  for (let k = 0; k < n; k++) {
    const [u, v] = [keyed(k), keyed(k + 900)]
    if (cold) {
      const i = Math.floor(part(u + (time * (5 + v * 4)) / w + Math.sin(time * 0.7 + k) * 0.004) * w)
      brush.veil(i, Math.floor(part(v + (time * (13 + u * 9)) / h) * h), M.canvas, (k & 1) === 0)
      continue
    }
    const fall = part(v + (time * (120 + u * 40)) / h)
    const i = Math.floor(part(u + fall * 0.1) * w)
    const j = Math.floor(fall * h)
    brush.veil(i, j, M.canvas, true)
    brush.veil(i, j - 1, M.canvas, true)
    brush.veil(i - 1, j - 2, M.canvas, true)
  }
}

