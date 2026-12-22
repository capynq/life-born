import { hash32 } from '../../sim/rng'
import { ERA, PURPOSE } from '../../systems/world/config'
import { bayer } from '../dither'
import type { CloserScene } from './draw'
import { PIER_MARGIN, PIER_REACH } from './edges.constants'
import { GROUND } from './ground'
import { ROLE } from './palette'
import { ASPECT } from './plan'
import { dot, inside, pixAt, rect, vline, type Pix } from './sprites'
import { CAUSE, EDGE_COLS, EDGE_ROWS, FAMILY, VIEW_H, VIEW_W, type CloserCity } from './types'

/* The districts at a town's edge (design 5.4): docks and boats toward the water, pits and slag toward the hills. Piers grow from timber jetties to stone moles to container quays; boats from dugouts to tall ships to freighters. */
const wetAt = (s: CloserScene, x: number, y: number): boolean => s.core.kind[y * VIEW_W + x] <= GROUND.shallow
const inCore = (x: number, y: number): boolean => x >= PIER_MARGIN && y >= PIER_MARGIN && x < VIEW_W - PIER_MARGIN && y < VIEW_H - PIER_MARGIN

/* The first water on a ray from the centre, looked for from `from` out; when `from` is already past the shore (a wide town on a small island) from the last land before it, so the docks stand at the shore and not out at sea; null with no land that way. A shelf town stands in the water: its docks start at `from`. */
function shoreAlong(s: CloserScene, a: number, from: number): [number, number] | null {
  const { plan, ground } = s
  const at = (t: number): [number, number] => [Math.round(plan.cx + Math.cos(a) * t), Math.round(plan.cy + (Math.sin(a) * t) / ASPECT)]
  const dry = (t: number): boolean => {
    const [x, y] = at(t)
    return inCore(x, y) && !wetAt(s, x, y)
  }
  let t = from
  if (ground.family !== FAMILY.tidewright) {
    while (t > 0 && !dry(t)) {
      t--
    }
    if (!dry(t)) {
      return null
    }
  }
  for (; t < VIEW_W; t++) {
    const [x, y] = at(t)
    if (!inCore(x, y)) {
      return null
    }
    if (wetAt(s, x, y)) {
      return [x, y]
    }
  }
  return null
}

/* Where one pier of a row leaves the land: the shore nearest its place in the row along the way out, null when there is none within PIER_REACH (all water or all land) or its tip would leave the core. */
function pierFoot(s: CloserScene, x: number, y: number, dx: number, dy: number, len: number): [number, number] | null {
  const at = (t: number): [number, number] => [Math.round(x + dx * t), Math.round(y + dy * t)]
  const wet = (t: number): boolean => {
    const [px, py] = at(t)
    return inCore(px, py) && wetAt(s, px, py)
  }
  let t = 0
  if (s.ground.family !== FAMILY.tidewright) {
    while (t > -PIER_REACH && wet(t)) {
      t--
    }
    while (t < PIER_REACH && !wet(t)) {
      t++
    }
    const [bx, by] = at(t - 1)
    if (!wet(t) || wet(t - 1) || !inCore(bx, by)) {
      return null
    }
  }
  const [ex, ey] = at(t + len)
  return ex >= EDGE_COLS && ey >= EDGE_ROWS && ex < VIEW_W - EDGE_COLS && ey < VIEW_H - EDGE_ROWS ? at(t) : null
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

interface Docks {
  port: boolean
  /* The shore the row is set round, the way out over the water, and how many piers the row holds. */
  sx: number
  sy: number
  dx: number
  dy: number
  n: number
  len: number
  /* Where each pier that found its shore leaves the land. */
  feet: [number, number][]
}

export function docksOf(s: CloserScene, city: CloserCity, era: number): Docks | null {
  const { core, layers } = s
  if (core.wet < 0.02 || era < ERA.villages || layers.peak === 0) {
    return null
  }
  const port = city.purpose === PURPOSE.port || city.purpose === PURPOSE.industry
  const out = port || city.purpose === PURPOSE.spaceport ? layers.dir : Math.atan2(core.toWater[1] * 1.3, core.toWater[0])
  const shore = shoreAlong(s, out, Math.max(3, Math.round(layers.radius * 0.4)))
  if (shore === null) {
    return null
  }
  const [sx, sy] = shore
  const n = port ? Math.min(7, 2 + Math.floor(era * 0.8)) : 1 + Math.floor(era / 3)
  const dx = Math.cos(out)
  const dy = Math.sin(out) / 1.3
  const len = era >= ERA.industrial ? 12 : era >= ERA.kingdoms ? 8 : 5
  const feet: [number, number][] = []
  for (let k = 0; k < n; k++) {
    const off = (k - (n - 1) / 2) * (era >= ERA.industrial ? 9 : 6)
    const foot = pierFoot(s, sx - dy * off, sy + dx * off, dx, dy, len)
    if (foot !== null) {
      feet.push(foot)
    }
  }
  return { port, sx, sy, dx, dy, n, len, feet }
}

function drawDocks(s: CloserScene, city: CloserCity, era: number, time: number): void {
  const { ground, pix } = s
  const docks = docksOf(s, city, era)
  if (docks === null) {
    return
  }
  const { port, sx, sy, dx, dy, n, len, feet } = docks
  for (const [x, y] of feet) {
    pier(pix, x, y, dx, dy, len, era)
  }
  if (city.cause !== CAUSE.none) {
    return
  }
  const boats = port ? n + 2 : 1
  const lanes = 90 + s.frame.w - VIEW_W + s.frame.h - VIEW_H
  for (let k = 0; k < boats; k++) {
    const speed = ((0.02 + (hash32(city.seed, 300 + k) % 100) / 2500) * 90) / lanes
    const t = (time * speed + (hash32(city.seed, 400 + k) % 1000) / 1000) % 1
    const lane = (k - boats / 2) * 7
    const reach = 20 + t * lanes
    const bx = Math.round(sx + dx * reach - dy * lane)
    const by = Math.round(sy + dy * reach + dx * lane)
    if (bx > pix.x0 + 2 && by > pix.y0 + 4 && bx < pix.x1 - 10 && by < pix.y1 - 2 && ground.kind[pixAt(pix, bx, by)] <= GROUND.sea) {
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
      if (d >= 1 || !inside(pix, x, y) || ground.kind[pixAt(pix, x, y)] <= GROUND.shallow) {
        continue
      }
      const ring = Math.floor(d * (era >= ERA.industrial ? 5 : 3))
      pix.data[pixAt(pix, x, y)] = d < 0.2 ? ROLE.mud : ring % 2 === 0 ? ROLE.rock : bayer(x, y) < 0.5 ? ROLE.hillDark : ROLE.rubbleD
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
