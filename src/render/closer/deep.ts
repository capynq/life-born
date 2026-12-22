import { hash32 } from '../../sim/rng'
import { ERA, PURPOSE } from '../../systems/world/config'
import { bayer } from '../dither'
import type { CloserScene } from './draw'
import { valueNoise } from './ground'
import { LIT_SHARE } from './grammar'
import { layLots, STATUS } from './layers'
import { lightRole, ROLE } from './palette'
import { dome, dot, makePix, rect, vline, windows, type Pix } from './sprites'
import { CAUSE, EDGE_ROWS, VIEW_W, type CloserCity } from './types'

/* Deepglow (design 5.1, owner question 4): a people under an ice shell, seen as a cut-away. Sky, the shell, the dark sea and the floor with its vents. Camps glow at the vents; villages farm kelp and build shell huts on the floor; kingdoms hang reef towns from the underside of the shell; the industrial age fires vent foundries; the space age cuts shafts through the ice; launch towers breach it; ring stations stand above it. Height becomes depth: the towers hang. Each column of the cut-away takes the lot layers of the town's plan, one column every STRIDE lots, so a town grows and layers its eras as on the surface. */
const TOP = EDGE_ROWS
const SKY = TOP + 9
const ICE = TOP + 30
const FLOOR = TOP + 112
const STRIDE = 9
const COL_W = 7
const MAX_COLS = 32

/* Hanging depth by era (design 5.2 heights, as depth). */
const DEPTH = [0, 0, 8, 12, 14, 22, 30, 40]

function floorAt(city: CloserCity, x: number): number {
  return FLOOR + Math.round(valueNoise(city.seed + 3, x / 18, 0) * 6)
}

function background(p: Pix, city: CloserCity): void {
  const seed = city.seed
  const out = p.data
  const floor = Array.from({ length: p.w }, (_, i) => floorAt(city, i + p.x0))
  for (let y = p.y0, o = 0; y < p.y1; y++) {
    for (let x = p.x0; x < p.x1; x++, o++) {
      const n = y < SKY ? 0 : valueNoise(seed, x / 12, y / 6)
      if (y < SKY) {
        out[o] = hash32(seed, y * VIEW_W + x) % 97 === 0 ? ROLE.iceL : ROLE.skyD
      } else if (y < ICE) {
        const t = (y - SKY) / (ICE - SKY)
        out[o] = t < 0.15 ? ROLE.iceL : n > 0.78 && bayer(x, y) < 0.6 ? ROLE.iceCrack : t > 0.8 ? ROLE.iceD : n < 0.35 + t * 0.4 ? ROLE.ice : ROLE.iceL
      } else if (y < floor[x - p.x0]) {
        const t = (y - ICE) / (FLOOR - ICE)
        out[o] = t * 1.3 > bayer(x, y) + 0.15 ? ROLE.deep : ROLE.sea
      } else {
        out[o] = n > 0.6 ? ROLE.hillDark : bayer(x, y) < 0.5 ? ROLE.rock : ROLE.hill
      }
    }
  }
}

function vent(p: Pix, x: number, y: number, time: number, still: boolean): void {
  rect(p, x - 1, y - 2, 3, 2, ROLE.rock)
  dot(p, x, y - 3, ROLE.vent)
  if (!still) {
    for (let k = 0; k < 3; k++) {
      const t = (time * 0.4 + k / 3) % 1
      dot(p, x + Math.round(Math.sin(t * 9) * 1.2), y - 4 - Math.round(t * 16), ROLE.iceD)
    }
  }
}

function kelp(p: Pix, x: number, y: number, h: number, time: number): void {
  for (let j = 0; j < h; j++) {
    const sway = Math.round(Math.sin(j * 0.4 + time * 0.8 + x) * 0.8)
    dot(p, x + sway, y - j, j % 3 === 0 ? ROLE.kelpD : ROLE.kelp)
  }
}

/* A town hanging from the underside of the shell: a stem, a body that widens then tapers, windows, and a glow at its tip. A broken one has lost its lower part. */
function hanging(p: Pix, x: number, depth: number, era: number, w: number, seed: number, lit: number, broken: number): void {
  const top = ICE
  const len = Math.max(3, Math.round(depth * (1 - broken)))
  const mat = era >= ERA.interstellar ? [ROLE.metalL, ROLE.metal, ROLE.metalD] : era >= ERA.industrial ? [ROLE.wallL, ROLE.metal, ROLE.metalD] : [ROLE.wallL, ROLE.wall, ROLE.wallD]
  for (let j = 0; j < len; j++) {
    const t = j / Math.max(1, depth)
    const half = Math.max(0, Math.round((w / 2) * (t < 0.2 ? 0.6 + 2 * t : t > 0.8 ? (1 - t) * 4 : 1)))
    for (let i = -half; i <= half; i++) {
      dot(p, x + i, top + j, i < 0 ? mat[0] : i > half - 1 ? mat[2] : mat[1])
    }
  }
  if (era <= ERA.earlyModern) {
    for (let j = 2; j < len; j += 4) {
      dot(p, x - Math.round(w / 2) - 1, top + j, ROLE.kelp)
    }
  }
  windows(p, x - Math.floor(w / 2), top + 1, w, len - 2, 2, 3, lightRole(era), lit, seed)
  if (broken === 0) {
    dot(p, x, top + len, era >= ERA.interstellar ? ROLE.glow : ROLE.kelp)
  }
}

function shaft(p: Pix, x: number): void {
  vline(p, x, SKY - 2, ICE, ROLE.iceCrack)
  vline(p, x + 1, SKY, ICE, ROLE.skyD)
}

function launchTower(p: Pix, x: number, time: number): void {
  rect(p, x - 1, TOP + 2, 3, ICE - TOP - 2, ROLE.metal)
  vline(p, x + 1, TOP + 2, ICE, ROLE.metalD)
  dot(p, x, TOP + 1, ROLE.fireD)
  const t = (time * 0.15) % 1
  if (t > 0.7) {
    const y = Math.round(SKY - (t - 0.7) * 30)
    dot(p, x + 4, y, ROLE.wallL)
    dot(p, x + 4, y + 1, ROLE.flame)
  }
}

function ring(p: Pix, cx: number): void {
  for (let x = p.x0; x < p.x1; x++) {
    if (x % 3 !== 0) {
      dot(p, x, TOP + 3, ROLE.ringLine)
    }
  }
  for (const dx of [-60, 0, 60]) {
    rect(p, cx + dx - 3, TOP + 2, 7, 3, ROLE.metal)
    dot(p, cx + dx, TOP + 2, ROLE.glow)
  }
}

function hut(p: Pix, x: number, y: number, era: number, lit: number): void {
  dome(p, x, y - 1, era >= ERA.kingdoms ? 3 : 2, ROLE.wallL, ROLE.wall, ROLE.wallD)
  dot(p, x, y - 2, lit > 0 ? ROLE.lit0 : ROLE.winDark)
}

function foundry(p: Pix, x: number, y: number, time: number, still: boolean): void {
  rect(p, x - 3, y - 5, 7, 5, ROLE.metal)
  rect(p, x - 3, y - 5, 7, 1, ROLE.metalL)
  dot(p, x - 1, y - 3, ROLE.vent)
  dot(p, x + 1, y - 3, ROLE.vent)
  if (!still) {
    for (let k = 0; k < 4; k++) {
      const t = (time * 0.5 + k / 4) % 1
      dot(p, x + 2, y - 6 - Math.round(t * 30), ROLE.iceD)
    }
  }
}

/* The purpose landmark under the shell: the capital's crowned spire, a shrine's great shell, a fortress's shield, a science dome, a port's submarines, a farm town's kelp beds, a mine's pit, foundries, a launch tower. */
function deepMark(p: Pix, city: CloserCity, x: number, era: number, time: number): void {
  const fy = floorAt(city, x)
  switch (city.purpose) {
    case PURPOSE.capital: {
      const depth = Math.round(Math.max(14, DEPTH[era] * 1.3) * city.gravity)
      hanging(p, x, depth, era, 7, city.seed, LIT_SHARE[era], 0)
      dot(p, x - 1, ICE + 1, ROLE.accent)
      dot(p, x + 1, ICE + 1, ROLE.accent)
      dot(p, x, ICE + depth + 1, ROLE.beacon)
      break
    }
    case PURPOSE.holy:
      dome(p, x, fy - 1, 9, ROLE.wallL, ROLE.wall, ROLE.wallD)
      dot(p, x, fy - 11, ROLE.accent)
      break
    case PURPOSE.fortress:
      dome(p, x, fy - 1, 12, ROLE.glowD, ROLE.metalD, ROLE.metalD)
      break
    case PURPOSE.science:
      dome(p, x + 20, fy - 1, 5, ROLE.glassL, ROLE.glass, ROLE.glassD)
      break
    case PURPOSE.port:
      for (let k = 0; k < 3; k++) {
        const t = ((time * 0.05 * VIEW_W) / p.w + k / 3) % 1
        const sx = p.x0 + Math.round(t * p.w)
        rect(p, sx, TOP + 70 + k * 12, 6, 2, ROLE.metal)
        dot(p, sx + 5, TOP + 70 + k * 12, ROLE.lit2)
      }
      break
    case PURPOSE.farming:
      for (let i = -40; i <= 40; i += 3) {
        kelp(p, x + i, floorAt(city, x + i), 10 + (Math.abs(i) % 7), time)
      }
      break
    case PURPOSE.mining:
      rect(p, x + 24, fy, 14, 6, ROLE.mud)
      vline(p, x + 30, ICE, fy, ROLE.metalD)
      break
    case PURPOSE.industry:
      foundry(p, x + 22, fy, time, false)
      foundry(p, x - 22, fy, time, false)
      break
    case PURPOSE.spaceport:
      launchTower(p, x, time)
      break
  }
}

function deepRuin(p: Pix, city: CloserCity): void {
  const green = Math.min(0.7, 0.1 + city.ruinAge / 5e6)
  const cause = city.cause
  const grows = cause === CAUSE.faded || cause === CAUSE.fall || cause === CAUSE.starved
  if (!grows) {
    return
  }
  const { data } = p
  for (let y = p.y0, i = 0; y < p.y1; y++) {
    for (let x = p.x0; x < p.x1; x++, i++) {
      if (y > ICE && (data[i] === ROLE.wall || data[i] === ROLE.metal || data[i] === ROLE.wallL) && bayer(x, y) < green) {
        data[i] = ROLE.kelpD
      }
    }
  }
}

export function drawDeep(s: CloserScene, city: CloserCity, time: number): void {
  const p = s.pix
  const layers = layLots(city, s.plan, s.core, s.layers)
  const dead = city.cause !== CAUSE.none
  const era = city.eraNow
  if (s.back === null) {
    const back = makePix(s.frame)
    background(back, city)
    s.back = back.data
  }
  p.data.set(s.back)
  const total = layers.peak
  const cols = Math.min(MAX_COLS, Math.max(1, Math.ceil(total / STRIDE)))
  const cx = VIEW_W / 2
  for (let c = 0; c < cols && total > 0; c++) {
    const k = Math.min(total - 1, c * STRIDE)
    const status = layers.status[k]
    if (status === STATUS.empty) {
      continue
    }
    const e = layers.era[k]
    const side = c % 2 === 0 ? 1 : -1
    const x = Math.round(cx + side * (Math.ceil(c / 2) * COL_W) + ((hash32(city.seed, c) % 3) - 1))
    const fy = floorAt(city, x)
    const ruin = status !== STATUS.built
    const lit = ruin ? 0 : LIT_SHARE[e]
    const u = (hash32(city.seed, c * 7 + 3) >>> 8) / 16777216
    if (e <= ERA.villages || u < 0.35) {
      if (e === ERA.camps) {
        vent(p, x, fy, time, ruin)
        dot(p, x - 2, fy - 1, ROLE.glow)
        dot(p, x + 2, fy - 2, ROLE.glowD)
      } else if (e >= ERA.industrial && u < 0.2 && !ruin) {
        foundry(p, x, fy, time, ruin)
      } else {
        hut(p, x, fy, e, lit)
        if (!ruin || city.cause === CAUSE.faded) {
          kelp(p, x + 3, fy, 6 + (c % 4) * 3, time)
        }
      }
    }
    if (e >= ERA.kingdoms) {
      const broken = ruin && (city.cause === CAUSE.war || city.cause === CAUSE.fall || city.cause === CAUSE.impact) ? 0.4 + 0.4 * u : 0
      const closeness = 1 - c / Math.max(1, cols)
      const depth = DEPTH[e] * city.gravity * (0.5 + 0.5 * closeness) * (0.7 + 0.3 * u)
      hanging(p, x, depth, e, e >= ERA.space ? 5 : 4, hash32(city.seed, c), lit, broken)
      if (broken > 0) {
        rect(p, x - 2, fy - 2, 5, 2, ROLE.rubbleD)
      }
      if (e >= ERA.earlyModern && e <= ERA.industrial && c % 3 === 1) {
        vline(p, x, ICE + Math.round(depth) + 1, fy - 3, ROLE.metalD)
      }
    }
    if (e >= ERA.space && c % 4 === 2 && !ruin) {
      shaft(p, x)
    }
  }
  if (!dead && era >= ERA.villages) {
    deepMark(p, city, Math.round(cx), era, time)
  }
  if (!dead && era >= ERA.interstellar && city.purpose !== PURPOSE.spaceport) {
    launchTower(p, Math.round(cx + 3 * COL_W + 3), time)
  }
  if (!dead && era >= ERA.mega) {
    ring(p, Math.round(cx))
  }
  if (dead) {
    deepRuin(p, city)
  }
}
