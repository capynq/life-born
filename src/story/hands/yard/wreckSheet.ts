import { bayer, clamp, hash, type RGB } from '../../base/math'
import { DARK, GLASS } from '../../paint/ship.constants'
import type { Ground } from '../../land/ground/ground'
import { FORE } from '../../land/ground/ground.constants'
import { coarse } from '../../land/view/ship/landerTable'
import { TABLE } from '../../land/view/ship/lander.constants'
import { GREY, INSIDE, PALE, RED, RIM, SAND_LIGHT, SHARD, SHEET } from './wreck.constants'

const { n: N, half: HALF, thick: THICK, lean: LEAN } = SHEET
const { inks, nu, nv, nz, up } = coarse
const MID = N / 2

/* A picture of N by N cells: colours, and how solid each is. */
export type Sheet = Float32Array

interface Light {
  c: number
  n: number
  sun: { x: number; y: number }
  sand: readonly RGB[]
}

function put(px: Sheet, i: number, j: number, q: RGB, a = 1): void {
  const o = ((j + MID) * N + i + MID) * 4
  px[o] = q[0]
  px[o + 1] = q[1]
  px[o + 2] = q[2]
  px[o + 3] = Math.max(px[o + 3], a)
}

/* Where her skin is torn open: the panes, a hole in her back and one in a pod. */
function isOpen(u: number, v: number, ramp: readonly RGB[]): boolean {
  if (ramp === GLASS) {
    return true
  }
  const ragged = (hash(Math.floor(u * 22) * 3 + Math.floor(v * 22) * 77, 8) - 0.5) * 0.3
  return ramp !== DARK && (Math.hypot((u + 0.2) / 0.2, (v + 0.12) / 0.17) + ragged < 1 || (v > 0.45 && u < -0.5))
}

/* What is left of her paint: rust in broad stains, more of it toward her tail. */
function skin(u: number, v: number, ramp: readonly RGB[], rib: boolean): readonly RGB[] {
  if (rib || ramp === DARK) {
    return GREY
  }
  const stain = Math.sin(u * 9 + 1.3) * Math.sin(v * 8 + u * 5) + Math.sin(u * 17 - v * 11) * 0.35
  return ramp[4][2] < 160 || stain > 0.62 - 0.5 * clamp(-u) ? RED : PALE
}

/* One place of her at layer `z`, or null where she is not. */
function cellAt(i: number, j: number, z: number, light: Light): RGB | null {
  const { c, n, sun, sand } = light
  const y = (j + z) / FORE
  const at = coarse.placeAt((i * c + y * n) / HALF, (-i * n + y * c) / HALF)
  if (at < 0 || up[at] < 0) {
    return null
  }
  const u = coarse.uOf(at % TABLE.u)
  const v = coarse.vOf(Math.floor(at / TABLE.u))
  /* Her nose stands up out of the sand, her tail and one side lie deep in it. */
  const lift = u * 6 - v * 7 - 1
  const high = up[at] * THICK + lift
  if (high < z - 0.5 || lift - up[at] * THICK * 0.5 > z) {
    return null
  }
  const ramp = inks[at]
  const side = z < high - 1.6
  const rib = ramp !== GLASS && Math.abs((((u * 8) % 1) + 1) % 1 - 0.5) < 0.11
  const wx = nu[at] * c - (nv[at] - LEAN) * n
  const wy = nu[at] * n + (nv[at] - LEAN) * c
  const k = side ? 0.12 + (z / 20) * 0.3 : (wx * sun.x + wy * sun.y) * 0.7 + nz[at] * 0.45
  if (isOpen(u, v, ramp) && !rib && !side) {
    const kept = ramp === GLASS && hash(Math.floor(u * 5 + 40) * 41 + Math.floor(v * 4 + 90), 17) > 0.35
    return kept && (i + j * 2 + 400) % 11 < 4 ? SHARD : INSIDE[clamp(Math.floor(k * 3), 0, 2)]
  }
  const tone = clamp(Math.floor(k * 4.2 + 0.35), 0, 4)
  const drift = clamp((9 - z) / 7) * 0.9
  if (drift > bayer(i + 64, j + 64) + 0.25 * hash(i * 3 + j * 131, 4)) {
    return sand[Math.min(tone, 2)]
  }
  return skin(u, v, ramp, rib)[tone]
}

function layHull(px: Sheet, light: Light): void {
  for (let j = 2 - MID; j < MID - 2; j++) {
    for (let i = 2 - MID; i < MID - 2; i++) {
      for (let z = SHEET.top; z >= SHEET.foot; z--) {
        const ink = cellAt(i, j, z, light)
        if (ink !== null) {
          put(px, i, j, ink)
          break
        }
      }
    }
  }
}

/* The colour most of the cells about one have: its place in the sheet. */
function commonest(was: Sheet, o: number): number {
  const seen = new Map<number, { n: number; o: number }>()
  let best = { n: 0, o }
  for (let b = -1; b <= 1; b++) {
    for (let a = -1; a <= 1; a++) {
      const q = o + (b * N + a) * 4
      if (was[q + 3] === 0) {
        continue
      }
      const id = Math.round(was[q]) * 65536 + Math.round(was[q + 1]) * 256 + Math.round(was[q + 2])
      const k = seen.get(id) ?? { n: 0, o: q }
      k.n++
      seen.set(id, k)
      best = k.n > best.n ? k : best
    }
  }
  return best.o
}

/* Every cell takes the colour most of its neighbours have: broad planes and no grit. */
function calm(px: Sheet): void {
  const was = px.slice()
  for (let j = 2; j < N - 2; j++) {
    for (let i = 2; i < N - 2; i++) {
      const o = (j * N + i) * 4
      if (was[o + 3] > 0) {
        const q = commonest(was, o)
        px.set(was.subarray(q, q + 3), o)
      }
    }
  }
}

const solid = (px: Sheet, i: number, j: number): boolean => px[((j + MID) * N + i + MID) * 4 + 3] === 1

function outline(px: Sheet): void {
  for (let j = 3 - MID; j < MID - 3; j++) {
    for (let i = 3 - MID; i < MID - 3; i++) {
      if (px[((j + MID) * N + i + MID) * 4 + 3] === 0 && (solid(px, i - 1, j) || solid(px, i + 1, j) || solid(px, i, j + 1))) {
        put(px, i, j, RIM, 0.7)
      }
    }
  }
}

/* Sand blown up against her on the near side. */
function driftUp(px: Sheet, sand: readonly RGB[]): void {
  for (let i = -44; i <= 40; i++) {
    let foot = MID - 3
    while (foot > -MID + 2 && !solid(px, i, foot)) {
      foot--
    }
    if (foot <= -MID + 2) {
      continue
    }
    const deep = 2 + 5 * hash(Math.floor((i + 60) / 7), 23) * (0.5 + 0.5 * Math.sin(i * 0.21))
    for (let q = -deep; q <= 2; q++) {
      if (q < 1 || bayer(i + 64, Math.round(q) + 64) > 0.5) {
        put(px, i, Math.min(MID - 1, foot + Math.round(q)), sand[q < 1.5 - deep ? 2 : 1])
      }
    }
  }
}

/* Somebody came down here long ago, in a ship of the same make. */
export function wreckSheet(heading: number, g: Pick<Ground, 'sun' | 'dust'>): Sheet {
  const px = new Float32Array(N * N * 4)
  const sand = SAND_LIGHT.map((k): RGB => [g.dust[0] * k, g.dust[1] * k, g.dust[2] * k])
  layHull(px, { c: Math.cos(heading), n: Math.sin(heading), sun: g.sun, sand })
  calm(px)
  calm(px)
  outline(px)
  driftUp(px, sand)
  return px
}
