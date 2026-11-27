import { hash32 } from '../../sim/rng'
import { ERA, PURPOSE } from '../../systems/world/config'
import { bayer } from '../dither'
import type { CloserScene } from './draw'
import { GROUND } from './ground'
import { ROLE } from './palette'
import { dot, rect, vline, type Pix } from './sprites'
import { CAUSE, VIEW_H, VIEW_W, type CloserCity } from './types'

/* The districts at a town's edge (design 5.4): docks and boats toward the water, pits and slag toward the hills. Piers grow from timber jetties to stone moles to container quays; boats from dugouts to tall ships to freighters. */
function shoreAlong(s: CloserScene, a: number, from: number): [number, number] | null {
  const { plan, ground } = s
  for (let t = from; t < 140; t++) {
    const x = Math.round(plan.cx + Math.cos(a) * t)
    const y = Math.round(plan.cy + (Math.sin(a) * t) / 1.3)
    if (x < 0 || y < 0 || x >= VIEW_W || y >= VIEW_H) {
      return null
    }
    if (ground.kind[y * VIEW_W + x] <= GROUND.shallow) {
      return [x, y]
    }
  }
  return null
}

function pier(p: Pix, x: number, y: number, dx: number, dy: number, len: number, era: number): void {
  const role = era >= ERA.industrial ? ROLE.concrete : era >= ERA.kingdoms ? ROLE.stone : ROLE.timber
  const wide = era >= ERA.industrial ? 3 : era >= ERA.kingdoms ? 2 : 1
  for (let t = 0; t < len; t++) {
    const px = Math.round(x + dx * t)
    const py = Math.round(y + dy * t)
    for (let w = 0; w < wide; w++) {
      dot(p, px + (Math.abs(dy) > Math.abs(dx) ? w : 0), py + (Math.abs(dy) > Math.abs(dx) ? 0 : w), role)
    }
  }
  if (era >= ERA.industrial) {
    const ex = Math.round(x + dx * (len - 1))
    const ey = Math.round(y + dy * (len - 1))
    vline(p, ex, ey - 6, ey, ROLE.accent)
    dot(p, ex + 1, ey - 6, ROLE.accent)
    dot(p, ex + 2, ey - 6, ROLE.accent)
    rect(p, ex - 3, ey - 1, 2, 2, ROLE.accentD)
  }
}

function boat(p: Pix, x: number, y: number, era: number): void {
  if (era <= ERA.villages) {
    dot(p, x, y, ROLE.hull)
    dot(p, x + 1, y, ROLE.hull)
    return
  }
  if (era <= ERA.earlyModern) {
    rect(p, x, y, era === ERA.earlyModern ? 5 : 3, 1, ROLE.hull)
    vline(p, x + 1, y - 3, y - 1, ROLE.sail)
    if (era === ERA.earlyModern) {
      vline(p, x + 3, y - 3, y - 1, ROLE.sail)
    }
    return
  }
  const len = era >= ERA.space ? 9 : 7
  rect(p, x, y, len, 2, era >= ERA.space ? ROLE.wallL : ROLE.fireD)
  rect(p, x + 1, y - 1, len - 3, 1, ROLE.accent)
  dot(p, x + len - 2, y - 2, ROLE.wall)
}

function drawDocks(s: CloserScene, city: CloserCity, era: number, time: number): void {
  const { ground, pix, layers } = s
  const port = city.purpose === PURPOSE.port || city.purpose === PURPOSE.industry
  if (ground.wet < 0.02 || era < ERA.villages || layers.peak === 0) {
    return
  }
  const a = layers.dir
  const toWater = port || city.purpose === PURPOSE.spaceport ? a : Math.atan2(ground.toWater[1] * 1.3, ground.toWater[0])
  const at = shoreAlong(s, toWater, Math.max(3, Math.round(layers.radius * 0.4)))
  if (at === null) {
    return
  }
  const [sx, sy] = at
  const n = port ? Math.min(7, 2 + Math.floor(era * 0.8)) : 1 + Math.floor(era / 3)
  const dx = Math.cos(toWater)
  const dy = Math.sin(toWater) / 1.3
  const len = era >= ERA.industrial ? 12 : era >= ERA.kingdoms ? 8 : 5
  for (let k = 0; k < n; k++) {
    const off = (k - (n - 1) / 2) * (era >= ERA.industrial ? 9 : 6)
    pier(pix, sx - dy * off, sy + dx * off, dx, dy, len, era)
  }
  if (city.cause !== CAUSE.none) {
    return
  }
  const boats = port ? n + 2 : 1
  for (let k = 0; k < boats; k++) {
    const speed = 0.02 + (hash32(city.seed, 300 + k) % 100) / 2500
    const t = (time * speed + (hash32(city.seed, 400 + k) % 1000) / 1000) % 1
    const lane = (k - boats / 2) * 7
    const reach = 20 + t * 90
    const bx = Math.round(sx + dx * reach - dy * lane)
    const by = Math.round(sy + dy * reach + dx * lane)
    if (bx > 2 && by > 4 && bx < VIEW_W - 10 && by < VIEW_H - 2 && ground.kind[by * VIEW_W + bx] <= GROUND.sea) {
      boat(pix, bx, by, era)
    }
  }
}

function drawPits(s: CloserScene, city: CloserCity, era: number): void {
  if (city.purpose !== PURPOSE.mining || era < ERA.kingdoms) {
    return
  }
  const { pix, layers, ground } = s
  const cx0 = s.plan.cx
  const cy0 = s.plan.cy
  const a = layers.dir
  const r = layers.radius + (era >= ERA.industrial ? 14 : 9)
  const cx = Math.round(cx0 + Math.cos(a) * r)
  const cy = Math.round(cy0 + (Math.sin(a) * r) / 1.3)
  const size = era >= ERA.industrial ? 13 : 8
  for (let j = -size; j <= size; j++) {
    for (let i = -size * 2; i <= size * 2; i++) {
      const d = Math.hypot(i / 2, j * 1.3) / size
      const x = cx + i
      const y = cy + j
      if (d >= 1 || x < 0 || y < 0 || x >= VIEW_W || y >= VIEW_H || ground.kind[y * VIEW_W + x] <= GROUND.shallow) {
        continue
      }
      const ring = Math.floor(d * (era >= ERA.industrial ? 5 : 3))
      pix[y * VIEW_W + x] = d < 0.2 ? ROLE.mud : ring % 2 === 0 ? ROLE.rock : bayer(x, y) < 0.5 ? ROLE.hillDark : ROLE.rubbleD
    }
  }
  for (let k = 0; k < 3; k++) {
    const hx = cx + (k - 1) * size * 2
    const hy = cy + size + 2
    for (let j = 0; j < 3; j++) {
      rect(pix, hx - 2 + j, hy - j, 5 - 2 * j, 1, j === 2 ? ROLE.ash : ROLE.rubbleD)
    }
  }
}

export function drawEdges(s: CloserScene, city: CloserCity, era: number, time: number): void {
  drawDocks(s, city, era, time)
  drawPits(s, city, era)
}
