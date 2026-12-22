import { hash32 } from '../../sim/rng'
import { bayer } from '../dither'
import { CORE_FRAME, type CloserFrame } from './frame'
import { ROLE } from './palette'
import { sinkSpecks } from './specks'
import { FAMILY, PATCH_COLS, PATCH_ROWS, VIEW_H, VIEW_W, type CloserSite } from './types'

/* The ground under a city (design 3.3): the world's own cells around the site, read at a finer grain. Water, rough ground and rivers come from the patch by bilinear reading plus a small keyed noise for the coastline, so a port sits on its real coast and a mine looks at its real hills. Built once per site (cold); the draw only copies it. Every reading is keyed by the pixel's place from the core, so a larger picture shows the same land with more of it round the edges. */
export const GROUND = { deep: 0, sea: 1, shallow: 2, land: 3, hill: 4, rock: 5, river: 6, shore: 7 } as const

export interface Ground {
  key: number
  family: number
  frame: CloserFrame
  kind: Uint8Array
  /* The core's kinds before the specks, the river and the shore, for a larger picture to start from. */
  raw: Uint8Array
  /* Unit vectors from the core's centre toward open water and toward the highest ground in it (0, 0 when there is none). */
  toWater: [number, number]
  toHill: [number, number]
  /* Share of the core under water, and whether a river runs within reach of the centre. */
  wet: number
  river: boolean
}

export const CELL_PX = 48

function lattice(seed: number, x: number, y: number): number {
  return hash32(hash32(seed, x), y) / 4294967296
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}

/* A 2D value noise in 0..1 on an integer lattice keyed by seed. */
export function valueNoise(seed: number, x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = smooth(x - ix)
  const fy = smooth(y - iy)
  const a = lattice(seed, ix, iy)
  const b = lattice(seed, ix + 1, iy)
  const c = lattice(seed, ix, iy + 1)
  const d = lattice(seed, ix + 1, iy + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}

function fbm(seed: number, x: number, y: number): number {
  return 0.55 * valueNoise(seed, x, y) + 0.3 * valueNoise(seed + 1, x * 2.1, y * 2.1) + 0.15 * valueNoise(seed + 2, x * 4.3, y * 4.3)
}

function bilinear(field: Float32Array, u: number, v: number): number {
  const x = Math.max(0, Math.min(PATCH_COLS - 1.001, u - 0.5))
  const y = Math.max(0, Math.min(PATCH_ROWS - 1.001, v - 0.5))
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const o = iy * PATCH_COLS + ix
  const a = field[o]
  const b = field[o + 1]
  const c = field[o + PATCH_COLS]
  const d = field[o + PATCH_COLS + 1]
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}

function patchU(x: number): number {
  return PATCH_COLS / 2 + (x + 0.5 - VIEW_W / 2) / CELL_PX
}

function patchV(y: number): number {
  return PATCH_ROWS / 2 + (y + 0.5 - VIEW_H / 2) / CELL_PX
}

function carveRiver(site: CloserSite, kind: Uint8Array, seed: number, f: CloserFrame): boolean {
  let near = false
  for (let c = 0; c < site.river.length; c++) {
    const to = site.down[c]
    if (site.river[c] === 0 || to < 0) {
      continue
    }
    const x0 = ((c % PATCH_COLS) + 0.5 - PATCH_COLS / 2) * CELL_PX + VIEW_W / 2
    const y0 = (Math.floor(c / PATCH_COLS) + 0.5 - PATCH_ROWS / 2) * CELL_PX + VIEW_H / 2
    const x1 = ((to % PATCH_COLS) + 0.5 - PATCH_COLS / 2) * CELL_PX + VIEW_W / 2
    const y1 = (Math.floor(to / PATCH_COLS) + 0.5 - PATCH_ROWS / 2) * CELL_PX + VIEW_H / 2
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0))
    const nx = -(y1 - y0) / Math.max(1, n)
    const ny = (x1 - x0) / Math.max(1, n)
    for (let k = 0; k <= n; k++) {
      const t = k / n
      const wob = (valueNoise(seed + 9, (x0 + (x1 - x0) * t) / 14, (y0 + (y1 - y0) * t) / 14) - 0.5) * 18 * Math.sin(Math.PI * t)
      const cx = x0 + (x1 - x0) * t + nx * wob
      const cy = y0 + (y1 - y0) * t + ny * wob
      if (Math.hypot(cx - VIEW_W / 2, cy - VIEW_H / 2) < 40) {
        near = true
      }
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const px = Math.round(cx + dx * 0.7) + f.ox
          const py = Math.round(cy + dy * 0.7) + f.oy
          if (px >= 0 && py >= 0 && px < f.w && py < f.h) {
            const i = py * f.w + px
            if (kind[i] >= GROUND.land) {
              kind[i] = GROUND.river
            }
          }
        }
      }
    }
  }
  return near
}

function landRole(family: number, g: number, x: number, y: number, n: number, cold: number, sandy: number): number {
  if (g === GROUND.rock) {
    return n > 0.58 || (n > 0.52 && bayer(x, y) < 0.5) ? ROLE.hillDark : ROLE.rock
  }
  if (g === GROUND.hill) {
    return n > 0.64 || (n > 0.58 && bayer(x, y) < 0.5) ? ROLE.hillDark : ROLE.hill
  }
  if (cold > 0.55 && family !== FAMILY.frostholm) {
    return bayer(x, y) < 0.25 ? ROLE.land2 : ROLE.snow
  }
  if (sandy > 0.6 && family === FAMILY.riverstone) {
    return ROLE.sand
  }
  const t = n * 2.4 - 0.7
  return t > bayer(x, y) + 0.5 ? ROLE.land2 : t < bayer(x, y) - 0.4 ? ROLE.land1 : ROLE.land0
}

const seedOf = (site: CloserSite): number => hash32(site.key, 0x67726e64)

/* What lies at a pixel before the specks, the river and the shore. */
function kindOf(site: CloserSite, shelf: boolean, seed: number, x: number, y: number): number {
  const u = patchU(x)
  const v = patchV(y)
  const noise = fbm(seed, x / 26, y / 26)
  if (shelf) {
    const bar = bilinear(site.shallow, u, v) * 0.4 + noise
    return bar > 0.78 ? GROUND.land : bar > 0.42 ? GROUND.shallow : bar > 0.3 ? GROUND.sea : GROUND.deep
  }
  const keep = 0.7 * Math.max(0, 1 - Math.hypot((x - VIEW_W / 2) / 1.2, y - VIEW_H / 2) / 34)
  const water = bilinear(site.water, u, v) + 0.36 * (noise - 0.5) - keep
  if (water > 0.5) {
    return water > 0.86 ? GROUND.deep : water > 0.62 ? GROUND.sea : GROUND.shallow
  }
  const rough = bilinear(site.rough, u, v) + 0.5 * (fbm(seed + 5, x / 20, y / 20) - 0.5) - 0.5 * keep
  return rough > 0.84 ? GROUND.rock : rough > 0.62 ? GROUND.hill : GROUND.land
}

/* Sinks the specks, carves the rivers and lays the shore; true when a river runs near the centre. */
function finishKinds(site: CloserSite, shelf: boolean, kind: Uint8Array, f: CloserFrame): boolean {
  const { w, h } = f
  if (!shelf) {
    sinkSpecks(kind, w, h, GROUND.sea, GROUND.deep)
  }
  const river = shelf ? false : carveRiver(site, kind, seedOf(site), f)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const g = kind[i]
      if (g >= GROUND.land && g !== GROUND.river) {
        const nearWater = (x > 0 && kind[i - 1] <= GROUND.shallow) || (x < w - 1 && kind[i + 1] <= GROUND.shallow) || (y > 0 && kind[i - w] <= GROUND.shallow) || (y < h - 1 && kind[i + w] <= GROUND.shallow)
        if (nearWater) {
          kind[i] = GROUND.shore
        }
      }
    }
  }
  return river
}

/* The ground of the core: the town's plan and its docks read only this, so they never depend on the window. */
export function buildGround(site: CloserSite, family: number): Ground {
  const shelf = family === FAMILY.tidewright
  const seed = seedOf(site)
  const raw = new Uint8Array(VIEW_W * VIEW_H)
  let wx = 0
  let wy = 0
  let hx = 0
  let hy = 0
  let wet = 0
  for (let y = 0, i = 0; y < VIEW_H; y++) {
    for (let x = 0; x < VIEW_W; x++, i++) {
      const g = kindOf(site, shelf, seed, x, y)
      raw[i] = g
      if (g <= GROUND.shallow) {
        wet++
        wx += x - VIEW_W / 2
        wy += y - VIEW_H / 2
      }
      if (g === GROUND.hill || g === GROUND.rock) {
        hx += x - VIEW_W / 2
        hy += y - VIEW_H / 2
      }
    }
  }
  const kind = raw.slice()
  const river = finishKinds(site, shelf, kind, CORE_FRAME)
  const wl = Math.hypot(wx, wy)
  const hl = Math.hypot(hx, hy)
  return { key: site.key, family, frame: CORE_FRAME, kind, raw, toWater: wl > 0 ? [wx / wl, wy / wl] : [0, 0], toHill: hl > 0 ? [hx / hl, hy / hl] : [0, 0], wet: wet / (VIEW_W * VIEW_H), river }
}

/* The same ground over a larger picture: the core as it was read, and the land round it read on. */
export function extendGround(core: Ground, site: CloserSite, f: CloserFrame): Ground {
  const shelf = core.family === FAMILY.tidewright
  const seed = seedOf(site)
  const kind = new Uint8Array(f.w * f.h)
  for (let y = 0 - f.oy, i = 0; y < f.h - f.oy; y++) {
    const across = y >= 0 && y < VIEW_H
    for (let x = 0 - f.ox; x < f.w - f.ox; x++, i++) {
      kind[i] = across && x >= 0 && x < VIEW_W ? core.raw[y * VIEW_W + x] : kindOf(site, shelf, seed, x, y)
    }
  }
  finishKinds(site, shelf, kind, f)
  return { ...core, frame: f, kind }
}

/* The roles of the bare ground, one per pixel of its picture. */
export function paintGround(site: CloserSite, ground: Ground): Uint8Array {
  const { frame: f, kind, family } = ground
  const seed = seedOf(site)
  const base = new Uint8Array(f.w * f.h)
  for (let y = 0 - f.oy, i = 0; y < f.h - f.oy; y++) {
    const v = patchV(y)
    for (let x = 0 - f.ox; x < f.w - f.ox; x++, i++) {
      const g = kind[i]
      if (g === GROUND.deep) {
        base[i] = bayer(x, y) < 0.2 ? ROLE.sea : ROLE.deep
      } else if (g === GROUND.sea) {
        base[i] = bayer(x, y) < 0.4 && valueNoise(seed + 3, x / 7, y / 7) > 0.7 ? ROLE.water2 : ROLE.sea
      } else if (g === GROUND.shallow) {
        base[i] = bayer(x, y) < 0.3 ? ROLE.water2 : ROLE.shallow
      } else if (g === GROUND.river) {
        base[i] = ROLE.river
      } else if (g === GROUND.shore) {
        base[i] = ROLE.sand
      } else {
        const u = patchU(x)
        base[i] = landRole(family, g, x, y, valueNoise(seed + 3, x / 7, y / 7), bilinear(site.cold, u, v), bilinear(site.sand, u, v))
      }
    }
  }
  return base
}

/* A site with no land data: a coast to the south-east, a river through the centre and hills to the north-west. Tests and the contact sheets use it, so a purpose or an era is judged on one fixed ground. */
export function sampleSite(key: number, kind: 'coast' | 'inland' | 'shelf' = 'coast'): CloserSite {
  const n = PATCH_COLS * PATCH_ROWS
  const site: CloserSite = { key, water: new Float32Array(n), rough: new Float32Array(n), river: new Uint8Array(n), cold: new Float32Array(n), sand: new Float32Array(n), shallow: new Float32Array(n), down: new Int16Array(n).fill(-1) }
  for (let r = 0; r < PATCH_ROWS; r++) {
    for (let c = 0; c < PATCH_COLS; c++) {
      const i = r * PATCH_COLS + c
      const [dc, dr] = [c - (PATCH_COLS >> 1), r - (PATCH_ROWS >> 1)]
      const se = dc * 0.55 + dr * 0.8
      site.water[i] = kind === 'coast' ? Math.max(0, Math.min(1, (se - 0.35) * 0.9)) : kind === 'shelf' ? 1 : 0
      site.rough[i] = kind === 'shelf' ? 0 : Math.max(0, Math.min(1, -se * 0.55 - 0.15))
      site.shallow[i] = kind === 'shelf' ? 0.5 + 0.5 * Math.cos(dc + 3 + (dr + 2) * 1.7) : 0
    }
  }
  if (kind !== 'shelf') {
    for (let k = -(PATCH_ROWS >> 1); k < 2; k++) {
      const i = ((PATCH_ROWS >> 1) + k) * PATCH_COLS + (PATCH_COLS >> 1) + k
      site.river[i] = 1
      site.down[i] = i + PATCH_COLS + 1
    }
  }
  return site
}
