import { hash32 } from '../sim/rng'
import { BakedTable } from './bakedTable'
import type { Framebuffer } from './framebuffer'
import { COS_T, poleOf, SIN_T, SMALL_PX, type NsFrame } from './neutronFrame'
import { C } from './palette'
import { COOL_CRUST, HOT_CRUST, MAGNETAR_CRUST, POLE_GLOW } from './remnant.constants'
import type { NeutronParts } from './remnantLook'
import { band, lit, litAt, TAU, thr } from './remnantPaint'

/* The star itself: a white-hot ball while it is young, a cracked glowing crust on a magnetar, and a grey ball of plates whose poles glow through the cracks as it cools, dimmer the older it is. Its crust is a map of plates by longitude and latitude, baked once, that turns with the star. */

const PLATES = 26
const MAP_W = 256
const MAP_H = 128
const CRACK_MAX = 0.12
const HALO = { reach: 1.75, light: 0.95, emit: 0.3 }
const HOT_LIGHT = 0.45
const POLE_CAP = 0.93
const MAGNETAR_CRACK = 0.075
const LIGHT_FROM = { x: -0.6, y: -0.7, z: 0.3 }
const TINY = {
  hot: { core: C.white, edge: C.starWhiteBlue, corner: C.starBlue },
  magnetar: { core: C.white, edge: C.orchid, corner: C.violet },
  warm: { core: C.mist, edge: C.steel, corner: C.slate },
  cold: { core: C.steel, edge: C.navy, corner: C.deep },
} as const
const TINY_COLD_AT = 0.5
const TINY_CROSS_R = 1.5
const NONE = -1

interface Crust {
  /* Distance to the nearest plate edge (0 to 255 over CRACK_MAX), the plate's own shade and the edge's own depth. */
  crack: Uint8Array
  plate: Uint8Array
  edge: Uint8Array
}

const unit = (a: number, b: number): number => hash32(a, b) / 4294967296

function* bakeCrust(): Generator<void, Crust> {
  const seeds = Array.from({ length: PLATES }, (_, i) => {
    const z = Math.max(-0.99, Math.min(0.99, 1 - (2 * i + 1) / PLATES + 0.16 * (unit(90, i) - 0.5)))
    const a = i * 2.39996 + 1.5 * unit(91, i)
    const r = Math.sqrt(1 - z * z)
    return [r * Math.cos(a), r * Math.sin(a), z] as const
  })
  const made = { crack: new Uint8Array(MAP_W * MAP_H), plate: new Uint8Array(MAP_W * MAP_H), edge: new Uint8Array(MAP_W * MAP_H) }
  for (let j = 0; j < MAP_H; j++) {
    const lat = ((j + 0.5) / MAP_H - 0.5) * Math.PI
    const z = Math.sin(lat)
    for (let i = 0; i < MAP_W; i++) {
      const lon = ((i + 0.5) / MAP_W) * TAU
      const x = Math.cos(lat) * Math.cos(lon)
      const y = Math.cos(lat) * Math.sin(lon)
      let best = -2
      let next = -2
      let a = 0
      let b = 0
      for (let s = 0; s < PLATES; s++) {
        const d = seeds[s][0] * x + seeds[s][1] * y + seeds[s][2] * z
        if (d > best) {
          next = best
          b = a
          best = d
          a = s
        } else if (d > next) {
          next = d
          b = s
        }
      }
      const o = j * MAP_W + i
      made.crack[o] = Math.min(255, ((Math.acos(Math.min(1, next)) - Math.acos(Math.min(1, best))) / CRACK_MAX) * 255)
      made.plate[o] = 255 * unit(92, a)
      made.edge[o] = 255 * unit(93, Math.min(a, b) * 40 + Math.max(a, b))
    }
    yield
  }
  return made
}

export const CRUST = new BakedTable(bakeCrust)

/* A star too small for a surface: three pixels across, a bright one square, a cold one a small cross, with one warm pixel where its hot pole comes round. */
function drawTiny(fb: Framebuffer, f: NsFrame, p: NeutronParts): void {
  const cx = Math.floor(f.cx)
  const cy = Math.floor(f.cy)
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const x = cx + i
      const y = cy + j
      const hot = p.hot > thr(x, y)
      const look = hot ? (p.wings > thr(x + 1, y + 2) ? TINY.magnetar : TINY.hot) : p.cool > TINY_COLD_AT ? TINY.warm : TINY.cold
      const ink = i === 0 && j === 0 ? look.core : i === 0 || j === 0 ? look.edge : hot || f.R > TINY_CROSS_R ? look.corner : NONE
      if (ink !== NONE) {
        lit(fb, x, y, ink, hot ? HOT_LIGHT : 0.06)
      }
    }
  }
  if (p.hot < 0.5 && p.cool > TINY_COLD_AT && Math.cos(f.phase) > 0) {
    lit(fb, cx + Math.round(Math.sin(f.phase)), cy, C.ember, 0.06)
  }
}

function drawHalo(fb: Framebuffer, f: NsFrame, p: NeutronParts): void {
  const G = f.R * HALO.reach
  for (let y = Math.floor(f.cy - G); y <= f.cy + G; y++) {
    for (let x = Math.floor(f.cx - G); x <= f.cx + G; x++) {
      const d = Math.hypot(x + 0.5 - f.cx, y + 0.5 - f.cy)
      if (d < f.R || d > G) {
        continue
      }
      const v = 1 - (d - f.R) / (G - f.R)
      if (v * v * HALO.light * p.hot > thr(x, y)) {
        const violet = p.wings > thr(x + 1, y + 2)
        lit(fb, x, y, v > 0.6 ? (violet ? C.orchid : C.starBlue) : violet ? C.violet : C.ocean, HALO.emit * v)
      }
    }
  }
}

export function drawNeutronBall(fb: Framebuffer, f: NsFrame, p: NeutronParts): void {
  if (f.R < SMALL_PX) {
    drawTiny(fb, f, p)
    return
  }
  if (p.hot > 0) {
    drawHalo(fb, f, p)
  }
  const { R } = f
  const map = CRUST.get()
  const [mx, my, mz] = poleOf(f)
  const turn = (f.phase / TAU) * MAP_W
  const squash = 1 / (1 - 0.1 * p.fan)
  const cool = Math.min(2, Math.max(0, p.cool))
  const seam = R > 7 ? 1 : 0
  for (let y = Math.max(0, Math.floor(f.cy - R)); y <= Math.min(fb.height - 1, f.cy + R); y++) {
    for (let x = Math.max(0, Math.floor(f.cx - R)); x <= Math.min(fb.width - 1, f.cx + R); x++) {
      const dx = (x + 0.5 - f.cx) / R
      const dy = (y + 0.5 - f.cy) / R
      const u = dx * f.cos + dy * f.sin
      const v = (dy * f.cos - dx * f.sin) * squash
      const d2 = u * u + v * v
      if (d2 > 1) {
        continue
      }
      const mu = Math.sqrt(1 - d2)
      const by = v * SIN_T + mu * COS_T
      const bz = mu * SIN_T - v * COS_T
      const pole = Math.abs(u * mx + by * my + bz * mz)
      const lat = Math.asin(Math.max(-1, Math.min(1, bz)))
      const lon = Math.floor((Math.atan2(by, u) / TAU) * MAP_W - turn) & (MAP_W - 1)
      const o = Math.min(MAP_H - 1, Math.floor((lat / Math.PI + 0.5) * MAP_H)) * MAP_W + lon
      const q = thr(x, y)
      const at = y * fb.width + x
      const crack = (map.crack[o] / 255) * CRACK_MAX
      if (p.hot > q) {
        if (p.wings > thr(x + 1, y + 2)) {
          const ink = pole > POLE_CAP ? C.white : crack < MAGNETAR_CRACK ? (mu < 0.45 ? C.plum : C.violet) : band(MAGNETAR_CRUST, 0.3 + 0.6 * mu, x, y)
          litAt(fb, at, ink, HOT_LIGHT)
        } else {
          const light = pole > POLE_CAP && p.fan < 0.5 ? 1 : 0.42 + 0.5 * mu + 0.16 * p.fan * Math.cos(lat * 9)
          litAt(fb, at, band(HOT_CRUST, light, x, y), HOT_LIGHT)
        }
        continue
      }
      /* The two nearest stages of cooling, dithered. */
      const stage = Math.min(2, Math.floor(cool) + (cool - Math.floor(cool) > thr(x + 2, y + 1) ? 1 : 0))
      const edge = map.edge[o] / 255
      const near = Math.max(0, (pole - 0.45) / 0.55)
      const core = Math.max(0, (pole - 0.9) / 0.1)
      const day = 0.14 + 0.8 * mu * (0.7 + LIGHT_FROM.z * (dx * LIGHT_FROM.x + dy * LIGHT_FROM.y + 0.3))
      const grain = unit((lon >> 3) * 31 + 5, Math.floor(lat * 7 + 100))
      let ink = band(COOL_CRUST[stage], day + (map.plate[o] / 255 - 0.5) * 0.34 + (grain - 0.5) * 0.2, x, y, 0.8)
      let glow = 0
      if (edge > 0.3 && crack < seam * 0.05 + 0.03 * edge * seam) {
        const seen = near * near * (0.5 + 0.35 * stage) > 0.12 + 0.3 * q
        ink = seen ? band(POLE_GLOW[stage], 0.15 + 0.75 * near * mu, x, y) : stage > 0 ? C.deep : C.abyss
        glow = near * 0.2
      }
      const heat = core > 0 ? 0.35 + 0.65 * core : Math.pow(near, 5) * 0.9
      if (heat * (0.55 + 0.25 * stage) > 0.16 + 0.5 * q) {
        ink = band(POLE_GLOW[stage], heat * (0.45 + 0.55 * mu), x, y)
        glow = 0.12 * heat * stage
      }
      litAt(fb, at, ink, 0.03 + glow)
    }
  }
}
