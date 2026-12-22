import { hash32 } from '../../sim/rng'
import { ERA } from '../../systems/world/config'
import { bayer } from '../dither'
import { drawBuilding } from './buildings'
import type { CloserScene } from './draw'
import { valueNoise } from './ground'
import { KIND, type Spec } from './grammar'
import { STATUS, type Layers } from './layers'
import { ROLE } from './palette'
import { dither, dot, inside, pixAt, rect, vline, type Pix } from './sprites'
import { driedBuilding, driedGround, drownedBuilding, icedBuilding, icedGround } from './ruinsLand'
import { BLIGHT_NOW, CAUSE, VIEW_H, VIEW_W, type CloserCity } from './types'

/* Ruins by cause (design 5.2): war leaves rubble and scorch; the Fall snaps the towers and lets the green in; a faded town sinks to low walls under trees; a plague town stands whole and dark, with graves at its edge; a town whose people left stands pristine and empty; famine empties the edge first; an impact buries it in grey ejecta; a drowned town stands in the water; an iced town lies under snow and frost; a dried one is half buried in sand on cracked ground. A ruin ages: growth spreads over its ruin life (wood 50 kyr, stone 5 Myr, concrete 50 Myr, the late eras 500 Myr). */
const RUIN_LIFE = [5e4, 5e4, 5e6, 5e6, 5e7, 5e7, 5e8, 5e8]

export function growthOf(city: CloserCity): number {
  const life = RUIN_LIFE[Math.max(0, Math.min(7, city.eraNow))]
  return Math.min(0.8, 0.08 + (city.ruinAge / life) * 1.5)
}

/* A ruin, a town in a blight's grip or one whose people left: no lights, no smoke, no boats or launches. */
export function isStill(city: CloserCity): boolean {
  return city.cause !== CAUSE.none
}

function rubble(p: Pix, x: number, y: number, w: number, d: number, seed: number, high: number): void {
  for (let j = -high; j < d; j++) {
    for (let i = 0; i < w; i++) {
      const h = hash32(seed, (j + 8) * 16 + i) >>> 24
      if (j < 0 && h > 120 + j * 30) {
        continue
      }
      if (h < 200) {
        dot(p, x + i, y + j, h < 70 ? ROLE.rubbleD : ROLE.rubble)
      }
    }
  }
}

function shell(p: Pix, s: Spec, h: number): void {
  const { x, y, w, d } = s
  rect(p, x, y + d - 1, w, 1, ROLE.stoneD)
  vline(p, x, y + d - 1 - h, y + d - 1, ROLE.stone)
  vline(p, x + w - 1, y + d - h, y + d - 1, ROLE.stoneD)
  rect(p, x, y, w, 1, ROLE.stoneD)
  dot(p, x + 2, y + d - 2, ROLE.rubble)
}

/* The broken top of a tall building: its upper part gone in a ragged line. */
function snap(p: Pix, s: Spec, keep: number): void {
  const cut = s.y + s.d - keep
  for (let i = s.x; i < s.x + s.w; i++) {
    const ragged = cut + (hash32(s.seed, i) % 3)
    for (let j = s.y - s.h - 4; j < ragged; j++) {
      if (inside(p, i, j)) {
        p.data[pixAt(p, i, j)] = 255
      }
    }
    dot(p, i, ragged, ROLE.rubbleD)
  }
}

function dark(s: Spec): Spec {
  return { ...s, lit: 0 }
}

export function drawRuin(p: Pix, s: Spec, city: CloserCity, status: number, k: number, layers: Layers): void {
  const u = (hash32(s.seed, 77) >>> 8) / 16777216
  if (status === STATUS.abandoned) {
    if (city.blight === BLIGHT_NOW.famine || s.era <= ERA.villages) {
      shell(p, s, 2)
    } else {
      drawBuilding(p, dark(s), city.family)
    }
    return
  }
  const cause = city.cause === CAUSE.none ? (city.fallEra >= 0 ? CAUSE.fall : CAUSE.war) : city.cause
  const tall = s.h > 6 && s.kind !== KIND.dome && s.kind !== KIND.canopy
  switch (cause) {
    case CAUSE.war:
      if (u < 0.55 || s.era <= ERA.villages) {
        rubble(p, s.x, s.y, s.w, s.d, s.seed, Math.min(3, Math.ceil(s.h / 4)))
      } else {
        drawBuilding(p, dark(s), city.family)
        snapAndMark(p, s, Math.max(2, Math.round(s.h * (0.15 + 0.3 * u))))
      }
      break
    case CAUSE.fall:
      if (tall) {
        drawBuilding(p, dark(s), city.family)
        snapAndMark(p, s, Math.max(3, Math.round(s.h * (0.25 + 0.35 * u))))
      } else if (u < 0.4) {
        rubble(p, s.x, s.y, s.w, s.d, s.seed, 1)
      } else {
        drawBuilding(p, dark(s), city.family)
      }
      break
    case CAUSE.ended:
      drawBuilding(p, dark(s), city.family)
      dither(p, s.x, s.y - s.h, s.w, s.d, ROLE.dust, 0.25)
      break
    case CAUSE.faded:
      shell(p, s, Math.min(3, Math.max(1, Math.round(s.h / 5))))
      break
    case CAUSE.starved:
      if (k > layers.peak * 0.45) {
        shell(p, s, 1 + (u < 0.5 ? 1 : 0))
      } else {
        drawBuilding(p, dark(s), city.family)
      }
      break
    case CAUSE.plague:
      drawBuilding(p, dark(s), city.family)
      dither(p, s.x, s.y - s.h, s.w, s.d, ROLE.ash, u < 0.3 ? 0.7 : 0.3)
      break
    case CAUSE.iced:
      drawBuilding(p, dark(s), city.family)
      icedBuilding(p, s)
      break
    case CAUSE.dried:
      if (s.era <= ERA.villages || u < 0.3) {
        shell(p, s, 2)
      } else {
        drawBuilding(p, dark(s), city.family)
      }
      driedBuilding(p, s)
      break
    case CAUSE.drowned:
      drawBuilding(p, dark(s), city.family)
      drownedBuilding(p, s)
      break
    case CAUSE.impact:
      if (u < 0.5) {
        rubble(p, s.x, s.y, s.w, s.d, s.seed, 1)
      } else {
        drawBuilding(p, dark(s), city.family)
      }
      break
    default:
      drawBuilding(p, dark(s), city.family)
      break
  }
}

function snapAndMark(p: Pix, s: Spec, keep: number): void {
  snap(p, s, keep)
}

function scorch(p: Pix, cx: number, cy: number, r: number, seed: number): void {
  for (let j = -r; j <= r; j++) {
    for (let i = -r * 2; i <= r * 2; i++) {
      const d = Math.hypot(i / 2, j) / r
      if (d < 1 && bayer(cx + i, cy + j) < (1 - d) * 1.4 && hash32(seed, (j + 64) * 512 + i) % 4 !== 0) {
        const x = cx + i
        const y = cy + j
        if (inside(p, x, y)) {
          const o = pixAt(p, x, y)
          p.data[o] = p.data[o] <= ROLE.path ? ROLE.scorch : p.data[o] === ROLE.rubble ? ROLE.ash : p.data[o]
        }
      }
    }
  }
}

function growthNoise(seed: number, p: Pix): Float32Array {
  const out = new Float32Array(p.data.length)
  for (let y = p.y0, i = 0; y < p.y1; y++) {
    for (let x = p.x0; x < p.x1; x++, i++) {
      out[i] = valueNoise(seed, x / 5, y / 5)
    }
  }
  return out
}

/* The drowned town's water, laid once per scene: the role the risen water gives each pixel it covers, 0 where the land stays dry. */
function floodMask(seed: number, p: Pix): Uint8Array {
  const out = new Uint8Array(p.data.length)
  for (let y = p.y0, i = 0; y < p.y1; y++) {
    for (let x = p.x0; x < p.x1; x++, i++) {
      if (valueNoise(seed, x / 30, y / 30) < 0.75) {
        out[i] = bayer(x, y) < 0.25 ? ROLE.water2 : ROLE.shallow
      }
    }
  }
  return out
}

/* Plague pits at the town's edge: fields of grave markers between the spokes, more for a bigger town. */
function graves(pix: Pix, plan: CloserScene['plan'], kind: Uint8Array, r: number, lots: number): void {
  const fields = Math.min(plan.spokes.length, 1 + Math.floor(lots / 40))
  const rows = Math.min(7, 3 + Math.floor(lots / 60))
  for (let f = 0; f < fields; f++) {
    const a = plan.spokes[f] + 0.5
    const gx = Math.round(plan.cx + Math.cos(a) * (r + 14)) - 9
    const gy = Math.round(plan.cy + (Math.sin(a) * (r + 14)) / 1.3) - rows
    const i0 = Math.max(0, Math.min(VIEW_H - 1, gy)) * VIEW_W + Math.max(0, Math.min(VIEW_W - 1, gx + 9))
    if (kind[i0] <= 2) {
      continue
    }
    rect(pix, gx - 1, gy - 2, 20, rows * 3 + 1, ROLE.mud)
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < 6; i++) {
        const x = gx + i * 3 + (j % 2)
        dot(pix, x, gy + j * 3, ROLE.grave)
        dot(pix, x, gy + j * 3 - 1, ROLE.grave)
        dot(pix, x - 1, gy + j * 3 - 1, ROLE.grave)
        dot(pix, x + 1, gy + j * 3 - 1, ROLE.grave)
      }
    }
  }
}

/* Whole-picture marks of a ruin's cause, laid after the lots: scorch, green growth, graves, ejecta, the risen water. The snapped tops (role 255) are given back to the ground under them. */
export function ruinOverlay(s: CloserScene, city: CloserCity): void {
  const { pix, ground, plan, layers, dist } = s
  const { data, x0, x1, y0, y1 } = pix
  const base = s.base
  for (let i = 0; s.broken && i < data.length; i++) {
    if (data[i] === 255) {
      data[i] = base[i]
    }
  }
  const lots = layers.peak
  const r = layers.peakRadius
  const living = city.cause === CAUSE.none
  if (living && city.damage > 0.05) {
    for (let k = 0; k < layers.now; k += 3) {
      if (hash32(city.seed, k * 3 + 1) / 4294967296 < city.damage * 0.6) {
        scorch(pix, plan.x[k] + 3, plan.y[k] + 2, 3, city.seed + k)
      }
    }
  }
  if (living) {
    return
  }
  const grow = growthOf(city)
  const cause = city.cause
  if (cause === CAUSE.war || (cause === CAUSE.fall && city.eraNow >= ERA.industrial)) {
    for (let k = 0; k < lots; k += 2) {
      if (hash32(city.seed, k * 5) % 3 === 0) {
        scorch(pix, plan.x[k] + 3, plan.y[k] + 2, cause === CAUSE.war ? 5 : 3, city.seed + k)
      }
    }
  }
  const green = cause === CAUSE.faded ? grow + 0.25 : cause === CAUSE.fall ? grow + 0.1 : cause === CAUSE.war ? grow * 0.6 : cause === CAUSE.starved ? grow * 0.5 : 0
  if (green > 0) {
    const noise = s.noise ?? growthNoise(city.seed, pix)
    s.noise = noise
    for (let y = y0, i = 0; y < y1; y++) {
      for (let x = x0; x < x1; x++, i++) {
        if (dist[i] > r + 8 || ground.kind[i] <= 2) {
          continue
        }
        const n = noise[i]
        if (n < green && bayer(x, y) < green * 1.2) {
          data[i] = n < green * 0.45 ? ROLE.treeDark : n < green * 0.75 ? ROLE.vine : ROLE.moss
        }
      }
    }
  }
  if (cause === CAUSE.plague) {
    graves(pix, plan, s.core.kind, r, lots)
    for (let k = 1; k < lots; k += 7) {
      scorch(pix, plan.x[k] + 3, plan.y[k] + 4, 2, city.seed + k)
    }
  }
  if (cause === CAUSE.ended || cause === CAUSE.plague) {
    for (let y = y0, i = 0; y < y1; y++) {
      for (let x = x0; x < x1; x++, i++) {
        const v = data[i]
        if ((v === ROLE.road || v === ROLE.path) && bayer(x, y) < 0.5) {
          data[i] = ROLE.dust
        }
      }
    }
  }
  if (cause === CAUSE.iced || cause === CAUSE.dried) {
    const noise = s.noise ?? growthNoise(city.seed, pix)
    s.noise = noise
    if (cause === CAUSE.iced) {
      icedGround(s, noise)
    } else {
      driedGround(s, noise)
    }
  }
  if (city.cause === CAUSE.impact) {
    const a = (hash32(city.seed, 0x696d70) / 4294967296) * Math.PI * 2
    const cx = plan.cx + Math.cos(a) * r * 0.6
    const cy = plan.cy + Math.sin(a) * r * 0.4
    for (let y = y0, i = 0; y < y1; y++) {
      for (let x = x0; x < x1; x++, i++) {
        const d = Math.hypot(x - cx, (y - cy) * 1.3)
        if (d < 9) {
          data[i] = d < 6 ? ROLE.ash : ROLE.rubbleD
        } else if (bayer(x, y) < Math.max(0, 1.1 - d / (r + 30))) {
          data[i] = ROLE.ejecta
        }
      }
    }
  }
  if (city.cause === CAUSE.drowned) {
    const flood = s.flood ?? floodMask(city.seed + 7, pix)
    s.flood = flood
    for (let i = 0; i < data.length; i++) {
      if (flood[i] !== 0 && data[i] <= ROLE.path) {
        data[i] = flood[i]
      }
    }
  }
}
