import { bayer } from '/Users/capynq/github/life-born/src/render/dither'
import type { Framebuffer } from '/Users/capynq/github/life-born/src/render/framebuffer'
import { C, RAMP } from '/Users/capynq/github/life-born/src/render/palette'
import { edgeInk, fillInk, MAP_INK, routeInk, washInk } from '/Users/capynq/github/life-born/src/render/civInk'
import { hash32 } from '/Users/capynq/github/life-born/src/sim/rng'

export type Kind = 'plates' | 'rings' | 'petals' | 'belts'
export interface Look { kind: Kind; swarm: number; hue: number; seed: number; spin: number; tone: number }
const UNIT = 1 / 4294967296
const TAU = 2 * Math.PI
const h01 = (a: number, b: number): number => hash32(a, b) * UNIT

/* ---- the plate lattice: 92 cells (80 hexagons, 12 pentagons) of a sphere, baked once into one table shared by every swarm ---- */
const LW = 512, LH = 256
type V = [number, number, number]
const norm = (v: V): V => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l] }
function icoCells(f: number): V[] {
  const p = (1 + Math.sqrt(5)) / 2
  const vs = ([[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]] as V[]).map(norm)
  const fs = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  const out: V[] = []
  for (const [a, b, c] of fs) for (let i = 0; i <= f; i++) for (let j = 0; j <= f - i; j++) {
    const k = f - i - j
    const v = norm([0, 1, 2].map((q) => (vs[a][q] * i + vs[b][q] * j + vs[c][q] * k) / f) as V)
    if (!out.some((o) => o[0] * v[0] + o[1] * v[1] + o[2] * v[2] > 0.9999)) out.push(v)
  }
  return out
}
interface Lattice { cells: V[]; id: Uint8Array; edge: Float32Array; ranks: Map<number, Float32Array> }
export let bakeMs = 0
export function bake(f: number): Lattice {
  const t0 = performance.now()
  const cells = icoCells(f)
  const id = new Uint8Array(LW * LH), edge = new Float32Array(LW * LH)
  for (let y = 0; y < LH; y++) {
    const lat = ((y + 0.5) / LH - 0.5) * Math.PI
    for (let x = 0; x < LW; x++) {
      const lon = ((x + 0.5) / LW) * TAU
      const X = Math.cos(lat) * Math.cos(lon), Y = Math.sin(lat), Z = Math.cos(lat) * Math.sin(lon)
      let b = -2, s = -2, at = 0
      for (let k = 0; k < cells.length; k++) {
        const d = cells[k][0] * X + cells[k][1] * Y + cells[k][2] * Z
        if (d > b) { s = b; b = d; at = k } else if (d > s) s = d
      }
      id[y * LW + x] = at
      edge[y * LW + x] = (Math.acos(Math.min(1, s)) - Math.acos(Math.min(1, b))) / 2
    }
  }
  bakeMs += performance.now() - t0
  return { cells, id, edge, ranks: new Map() }
}
export const FINE = bake(3), COARSE = bake(2)
let lat: Lattice = FINE
/* The order the plates are laid in: a girdle round the star first, then toward both poles, with a ragged edge. */
function rankOf(seed: number): Float32Array {
  let r = lat.ranks.get(seed)
  if (r) return r
  const n = lat.cells.length
  const order = lat.cells.map((c, k) => [Math.abs(c[1] + 0.03) + 0.12 * h01(seed + k, 0x91), k]).sort((a, b) => a[0] - b[0])
  r = new Float32Array(n)
  order.forEach(([, k], i) => { r![k] = (i + 0.5) / n })
  lat.ranks.set(seed, r)
  return r
}

/* ---- one hit on the sphere, in the structure's own frame (Y its axis) ---- */
interface Hit { built: boolean; edge: number; id: number; nx: number; ny: number; nz: number; rib: number; frame: boolean }
const hit: Hit = { built: false, edge: 1, id: 0, nx: 0, ny: 0, nz: 1, rib: 1, frame: false }
const PETALS = 8, BELTS = 9

function sample(look: Look, X: number, Y: number, Z: number, spin: number, rank: Float32Array): void {
  const share = Math.min(1, look.swarm)
  const derelict = look.hue < 0
  hit.rib = 1
  hit.frame = false
  if (look.kind === 'plates') {
    let u = (Math.atan2(Z, X) - spin) / TAU
    u -= Math.floor(u)
    const o = Math.min(LH - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, Y))) / Math.PI + 0.5) * LH)) * LW + Math.min(LW - 1, Math.floor(u * LW))
    const id = lat.id[o]
    hit.id = id
    hit.edge = lat.edge[o]
    hit.rib = lat.edge[o]
    hit.built = rank[id] <= share || share >= 0.995
    if (derelict && h01(look.seed + id, 0xdead) < 0.18) hit.built = false
    hit.frame = !hit.built && !derelict && rank[id] <= share + 0.1
    const c = lat.cells[id], cs = Math.cos(spin), sn = Math.sin(spin)
    hit.nx = c[0] * cs - c[2] * sn; hit.ny = c[1]; hit.nz = c[0] * sn + c[2] * cs
    return
  }
  hit.nx = X; hit.ny = Y; hit.nz = Z
  if (look.kind === 'petals') {
    /* Y points down in the frame, so the base of the flower is +Y. */
    const sin = Math.sqrt(Math.max(0, 1 - Y * Y))
    const theta = Math.acos(Math.max(-1, Math.min(1, Y)))
    const full = share >= 0.995
    let best = -1
    for (let layer = 0; layer < 2; layer++) {
      const top = full ? Math.PI : Math.acos(1 - 2 * Math.min(0.97, share * (layer === 0 ? 1.08 : 0.92)))
      let u = ((Math.atan2(Z, X) - spin) / TAU) * PETALS + layer * 0.5
      u -= Math.floor(u / PETALS) * PETALS
      const k = Math.floor(u)
      const off = Math.abs(u - k - 0.5) * 2
      const broken = derelict ? 0.45 + 0.55 * h01(look.seed + k + layer * 40, 0xf1) : 1
      const tip = top * broken
      const t = theta / tip
      if (t >= 1) continue
      const wide = (full ? 1 : layer === 0 ? 0.98 : 0.98) * (t < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2)))
      const e = Math.min(((wide - off) * (TAU / PETALS / 2)) * sin, tip - theta)
      if (full && layer === 1) continue
      if (e > 0 && (layer === 0 || best < 0)) {
        best = e
        hit.id = k + layer * 40
        hit.edge = layer === 0 ? e : e * 0.999
        hit.rib = Math.min(off * (TAU / PETALS / 2) * sin, Math.abs(((theta * 5.5) % 1) - 0.5) / 5.5)
        if (derelict && h01(look.seed + k * 7 + layer * 91 + Math.floor(theta * 5.5) * 13, 0xdead) < 0.2) { best = -1; continue }
        const mid = ((k + 0.5 - layer * 0.5) / PETALS) * TAU + spin
        const m = 0.6
        const cx = Math.cos(mid) * sin, cz = Math.sin(mid) * sin
        hit.nx = cx * m + X * (1 - m); hit.nz = cz * m + Z * (1 - m); hit.ny = Y
        break
      }
    }
    hit.built = best > 0
    if (!hit.built) hit.edge = 1
    return
  }
  /* belts: BELTS strips of equal height (equal area), laid from the equator out, turning against one another */
  const v = ((Y + 1) / 2) * BELTS
  const b = Math.min(BELTS - 1, Math.floor(v))
  const place = Math.abs(b - (BELTS - 1) / 2) * 2 - (b > (BELTS - 1) / 2 ? 1 : 0)
  const fill = Math.max(0, Math.min(1, share * BELTS - place))
  const sin = Math.sqrt(Math.max(1e-6, 1 - Y * Y))
  const panels = Math.max(6, Math.round(18 * sin))
  let u = (Math.atan2(Z, X) - spin * (b % 2 === 0 ? 1 : -0.7)) / TAU + h01(look.seed, b)
  u -= Math.floor(u)
  const p = Math.floor(u * panels)
  hit.id = b * 40 + p
  hit.built = share >= 0.995 || (p + 0.5) / panels < fill
  if (derelict && h01(look.seed + hit.id, 0xdead) < 0.3) hit.built = false
  const eu = (0.5 - Math.abs(u * panels - p - 0.5)) * (TAU / panels) * sin
  const ev = ((0.5 - Math.abs(v - b - 0.5)) * (2 / BELTS)) / sin
  hit.edge = Math.min(eu + 0.012, ev)
  hit.rib = eu
}

function pickRamp(r: readonly number[], t: number, x: number, y: number, soft: number): number {
  const c = Math.max(0, Math.min(0.9999, t)) * (r.length - 1)
  const i = Math.floor(c)
  const f = c - i
  /* `soft` 0: flat steps; 1: the full ordered dither. */
  const g = Math.max(0, Math.min(1, (f - 0.5) / Math.max(0.001, soft) + 0.5))
  return g > bayer(x, y) ? r[i + 1] : r[i]
}

export function outerRamp(hue: number): readonly number[] {
  return hue < 0 ? [C.abyss, C.navy, MAP_INK.ended, C.steel, MAP_INK.endedEdge] : [C.abyss, washInk(hue), fillInk(hue), routeInk(hue), edgeInk(hue)]
}
export function innerRamp(tone: number): readonly number[] {
  const k = Math.round(tone * (RAMP.star.length - 1))
  const at = (i: number): number => RAMP.star[Math.max(0, Math.min(RAMP.star.length - 1, i))]
  return k <= 1 ? [C.void, C.maroon, at(0), at(1), at(2)] : [C.maroon, C.rust, at(k - 2), at(k - 1), at(k)]
}
export function hotInk(tone: number): number {
  return RAMP.star[Math.min(4, Math.round(tone * 6) + 1)]
}

const LX = -0.42, LY = -0.62, LZ = 0.66
const TILT = 0.5, ROLL = 0.22

/* Rings: great hoops, one inside the next, each a broad band with an inside (lit) and an outside (dark). */
const HOOPS = 4
const RING_R = [0.66, 0.765, 0.875, 0.985]
const RING_W = 0.19
interface Hoop { n: V; u: V; v: V; r: number; w: number; from: number; span: number; k: number }
function hoopsOf(look: Look): Hoop[] {
  const share = Math.min(1, look.swarm)
  const out: Hoop[] = []
  const derelict = look.hue < 0
  /* roll on screen, and how far the hoop's axis leans at the viewer */
  const pose: [number, number][] = [[0.3, 0.42], [-1.05, -0.36], [1.0, -0.4], [-0.32, 0.36]]
  for (let k = 0; k < HOOPS; k++) {
    const fill = Math.max(0, Math.min(1, share * HOOPS - k))
    if (fill <= 0) continue
    const [roll, lean] = pose[k]
    const n = norm([Math.sin(roll) * Math.cos(lean), -Math.cos(roll) * Math.cos(lean), Math.sin(lean)])
    const u = norm([-n[1], n[0], 0])
    const v: V = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]
    out.push({ n, u, v, r: RING_R[k], w: RING_R[k] * RING_W, from: h01(look.seed, k) * TAU * 0 + 0.4 + k * 1.3 + look.spin * (k % 2 ? -1 : 1), span: TAU * fill, k })
    if (derelict) out[out.length - 1].r += (h01(look.seed, k + 50) - 0.5) * 0.12
  }
  return out
}

export interface DrawOpts { starR: number; sunInto?: (x: number, y: number) => boolean }

/* Draws the swarm's far half, then calls `sun`, then its near half. Returns pixels written. */
export function drawSwarm(fb: Framebuffer, cx: number, cy: number, R: number, starR: number, look: Look, sun: (() => void) | null, glow = 1): number {
  const ox = Math.round(cx), oy = Math.round(cy)
  const reach = Math.ceil(R)
  const x0 = Math.max(-reach, -ox), x1 = Math.min(reach, fb.width - 1 - ox)
  const y0 = Math.max(-reach, -oy), y1 = Math.min(reach, fb.height - 1 - oy)
  const outer = outerRamp(look.hue), inner = innerRamp(look.tone), hot = hotInk(look.tone)
  const seam = Math.max(0.5, Math.min(1.5, R / 48)) / R
  const fine = R >= 40
  const soft = fine ? 0.85 : 0.35
  const share = Math.min(1, look.swarm)
  let n = 0
  const put = (x: number, y: number, ink: number): void => { fb.pixels[y * fb.width + x] = ink; n++ }
  const ct = Math.cos(TILT), st = Math.sin(TILT), cr = Math.cos(ROLL), sr = Math.sin(ROLL)
  lat = R < 11 ? COARSE : FINE
  const rank = rankOf(look.seed)
  const hoops = look.kind === 'rings' ? hoopsOf(look) : []
  const derelict = look.hue < 0
  /* what a line of sight finds on hoops: nearest hit on the wanted half */
  let hz = 0, hf = 0, hs = 0, ha = 0, hk = 0, hh: Hoop | null = null
  const hoopHit = (px: number, py: number, near: boolean): boolean => {
    hh = null
    let bz = -9
    for (const h of hoops) {
      const on = px * h.n[0] + py * h.n[1]
      const ax = px - on * h.n[0], ay = py - on * h.n[1], az = -on * h.n[2]
      const dx = -h.n[2] * h.n[0], dy = -h.n[2] * h.n[1], dz = 1 - h.n[2] * h.n[2]
      const a = dx * dx + dy * dy + dz * dz, b = ax * dx + ay * dy + az * dz, c = ax * ax + ay * ay + az * az - h.r * h.r
      const D = b * b - a * c
      if (D < 0) continue
      const q = Math.sqrt(D)
      for (let e = 0; e < 2; e++) {
        const z = (-b + (e === 0 ? q : -q)) / a
        if (near !== z > 0 || z <= bz) continue
        const s = on + z * h.n[2]
        if (Math.abs(s) > h.w) continue
        const qx = ax + z * dx, qy = ay + z * dy, qz = az + z * dz
        let t = Math.atan2(qx * h.v[0] + qy * h.v[1] + qz * h.v[2], qx * h.u[0] + qy * h.u[1] + qz * h.u[2]) - h.from
        t -= Math.floor(t / TAU) * TAU
        if (t > h.span) continue
        if (derelict && h01(look.seed + h.k * 97 + Math.floor((t / TAU) * 24), 0xdead) < 0.38) continue
        bz = z; hz = z; hf = e; hs = Math.abs(s) / h.w; ha = t; hk = h.k; hh = h
      }
    }
    return hh !== null
  }
  for (const near of [false, true]) {
    if (near && sun !== null) sun()
    for (let j = y0; j <= y1; j++) {
      const py = (j + 0.5) / R
      const y = oy + j
      for (let i = x0; i <= x1; i++) {
        const px = (i + 0.5) / R
        const d2 = px * px + py * py
        if (d2 >= 1) continue
        const x = ox + i
        const rho = Math.sqrt(d2) * R
        if (look.kind === 'rings') {
          if (!hoopHit(px, py, near)) continue
          const h = hh as unknown as Hoop
          const ribs = 24
          const rib = Math.abs((((ha / TAU) * ribs) % 1) - 0.5)
          const ribLine = fine ? rib > 0.46 : false
          const head = share < 0.995 && !derelict && h.span < TAU - 0.01 && h.span - ha < (fine ? 0.05 : 0.14)
          const rail = (1 - hs) * h.w * R < (fine ? 2.2 : 1)
          if (hf === 0) {
            /* outside */
            const on = px * h.n[0] + py * h.n[1] + hz * h.n[2]
            const ex = (px - on * h.n[0]) / h.r, ey = (py - on * h.n[1]) / h.r, ez = (hz - on * h.n[2]) / h.r
            const lam = Math.max(0, ex * LX + ey * LY + ez * LZ)
            const panel = Math.floor((ha / TAU) * ribs)
            let lv = 0.3 + 0.42 * lam + 0.1 * (h01(look.seed + hk * 31, panel) - 0.5) 
            if (rail) lv += 0.27
            if (ribLine) lv -= 0.24
            put(x, y, head ? C.white : pickRamp(outer, lv, x, y, soft))
            if (head) fb.emit(x, y, hot, 0.5 * glow)
          } else {
            const lit = 0.88 - 0.35 * (rho / R) - (rail ? 0.3 : 0) - (ribLine ? 0.25 : 0) - hk * -0.02
            const ink = derelict ? pickRamp(inner, lit - 0.3, x, y, soft) : pickRamp(inner, lit, x, y, soft)
            put(x, y, ink)
            if (!rail) fb.emit(x, y, ink, 0.12 * glow)
          }
          continue
        }
        const z = (near ? 1 : -1) * Math.sqrt(1 - d2)
        /* view to structure: undo roll, then the lean of the axis toward the viewer */
        const rx = px * cr + py * sr, ry = -px * sr + py * cr
        const Y = ry * ct - z * st, Z = ry * st + z * ct
        sample(look, rx, Y, Z, look.spin, rank)
        if (near) {
          if (!hit.built) {
            if (hit.frame && fine && hit.edge < seam * 1.1) put(x, y, outer[2])
            continue
          }
          if (hit.edge < seam) {
            /* a gap: the star itself behind it, or the lit inside of the far wall */
            if (rho < starR * 1.15) { put(x, y, hot); fb.emit(x, y, hot, 0.55 * glow) }
            else {
              const behind = share > 0.5
              const ink = derelict ? C.void : behind ? pickRamp(inner, 0.95 - 0.62 * (rho / R), x, y, 1) : outer[1]
              put(x, y, ink)
              if (!derelict && behind) fb.emit(x, y, ink, 0.32 * glow * (1.1 - rho / R))
            }
            continue
          }
          /* back to the view frame for the light */
          const ny = hit.ny * ct + hit.nz * st, nz = -hit.ny * st + hit.nz * ct
          const vx = hit.nx * cr - ny * sr, vy = hit.nx * sr + ny * cr
          const lam = Math.max(0, vx * LX + vy * LY + nz * LZ)
          let lv = 0.26 + 0.46 * lam + 0.13 * (h01(look.seed + hit.id, 0x3c) - 0.5)
          if (fine) {
            if (hit.edge < seam * 1.9 && !derelict) { put(x, y, rho < starR * 1.4 ? inner[3] : inner[1]); continue }
            const bevel = hit.edge * R
            if (look.kind === 'plates') {
              if (bevel < 5) lv += 0.14
              else if (bevel < 6.2) lv -= 0.2
              else if (bevel > 14 && bevel < 15.2) lv -= 0.16
              else if (bevel > 20 && h01(look.seed + hit.id, 0x77) < 0.3) { put(x, y, derelict ? C.void : outer[4]); continue }
            } else {
              if (bevel < 4) lv += 0.14
              else if (hit.rib * R < 0.8) lv -= 0.2
            }
          } else if (look.kind === 'petals' && hit.edge < seam * 2.6) lv += 0.16
          put(x, y, pickRamp(outer, lv, x, y, soft))
          continue
        }
        if (!hit.built) {
          if (hit.frame && fine && hit.edge < seam) put(x, y, outer[1])
          continue
        }
        const lit = hit.edge < seam * 1.2 ? 0.22 : 0.86 - 0.42 * (rho / R) + 0.12 * (h01(look.seed + hit.id, 0x3d) - 0.5) - (fine && (look.kind === 'plates' ? hit.edge * R > 5 && hit.edge * R < 6.2 : hit.rib * R < 0.8) ? 0.14 : 0)
        const ink = pickRamp(inner, derelict ? lit - 0.32 : lit, x, y, soft)
        put(x, y, ink)
        fb.emit(x, y, ink, (derelict ? 0.04 : 0.1) * glow)
      }
    }
  }
  if (derelict) n += drawDebris(fb, ox, oy, R, look)
  return n
}

/* A derelict's torn-off plates, adrift just outside the shell. */
function drawDebris(fb: Framebuffer, cx: number, cy: number, R: number, look: Look): number {
  let n = 0
  const count = 16
  for (let k = 0; k < count; k++) {
    const a = h01(look.seed + k, 0xd1) * TAU + look.spin * 0.2
    const r = R * (1.04 + 0.42 * h01(look.seed + k, 0xd2) ** 1.6)
    const s = Math.max(1, (R / 24) * (0.8 + 1.7 * h01(look.seed + k, 0xd3)))
    const x = Math.round(cx + r * Math.cos(a)), y = Math.round(cy + r * Math.sin(a) * 0.9)
    const ink = [C.steel, MAP_INK.ended, MAP_INK.endedEdge][k % 3]
    for (let q = 0; q < s; q++) for (let p = 0; p < s; p++) {
      if (p + q < s * 1.3) { fb.set(x + p, y + q, p + q === 0 ? MAP_INK.endedEdge : ink); n++ }
    }
  }
  return n
}
