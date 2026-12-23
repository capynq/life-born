import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { ENVELOPE, ENVELOPE_BAKE, ENVELOPE_DEEP, ENVELOPE_GLOW, ENVELOPE_INKS, TURN_N } from './pairPath.constants'
import type { PairReach } from './pairMotion'
import type { PairPoints } from './pairs'
import { emitDisc } from './raster'
import { turnOf } from './turnOf'

/* The one cloud of a common envelope (LB-137). What a pixel of it is depends only on how the two discs and the way between them compare, so that is baked once, in slices, in the pair's own frame: B to the right of A, the cloud's middle in the middle. Only its rags are made new each frame, a small table. */

const TAU = 2 * Math.PI
const { size: SIZE, rows: ROWS, kept: KEPT, step: STEP, cellMost: CELL_MOST } = ENVELOPE_BAKE
const HALF = SIZE / 2
const DEEP_FROM = ENVELOPE_DEEP.from
const DEEP_BYTE = ENVELOPE_DEEP.steps / (1 - DEEP_FROM)
/* The rags are read at one bearing in this many. */
const RAG_STEP = 4

interface Bake {
  /* The lengths it is made for, in steps of the greater disc. */
  key: string
  /* A share of the reach: both middles along the axis, both discs. */
  ax: number
  bx: number
  da: number
  db: number
  reachOf: number
  row: number
  deep: Uint8Array
  veil: Uint8Array
  turn: Uint16Array
}

const shelf: Bake[] = []

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/* The gas in front of a disc: none at its middle, thicker toward its limb, whole past it. */
function veilOf(far: number, disc: number): number {
  return far >= disc ? 1 : ENVELOPE.veil * smooth((far / disc - ENVELOPE.veilFrom) / (1 - ENVELOPE.veilFrom))
}

/* A cloud for discs of `a` and `b`, `apart` from middle to middle, all as shares of the greater disc. */
function newBake(key: string, a: number, b: number, apart: number): Bake {
  const off = ENVELOPE.off
  const [ra, rb] = [a + off, b + off]
  const middle = (apart * ra) / (ra + rb)
  const reachOf = Math.max(middle + ra, apart - middle + rb) * (1 + ENVELOPE.edge)
  const n = SIZE * SIZE
  return { key, ax: -middle / reachOf, bx: (apart - middle) / reachOf, da: a / reachOf, db: b / reachOf, reachOf, row: 0, deep: new Uint8Array(n), veil: new Uint8Array(n), turn: new Uint16Array(n) }
}

function bakeRows(bake: Bake, rows: number): void {
  const { ax, bx, da, db, reachOf, deep, veil, turn } = bake
  const off = ENVELOPE.off / reachOf
  const holdA = (da + off) ** 2 * ENVELOPE.waist
  const holdB = (db + off) ** 2 * ENVELOPE.waist
  const to = Math.min(SIZE, bake.row + rows)
  for (let j = bake.row; j < to; j++) {
    const v = (j + 0.5 - HALF) / HALF
    for (let i = 0; i < SIZE; i++) {
      const u = (i + 0.5 - HALF) / HALF
      const a = Math.hypot(u - ax, v)
      const b = Math.hypot(u - bx, v)
      /* The two fields melt into one: 1 on the edge of the cloud, more inside. */
      const field = holdA / Math.max(1e-6, a * a) + holdB / Math.max(1e-6, b * b)
      const at = j * SIZE + i
      const depth = 1 - 1 / Math.sqrt(field)
      deep[at] = depth <= DEEP_FROM ? 0 : 1 + Math.round((depth - DEEP_FROM) * DEEP_BYTE)
      veil[at] = Math.round(255 * Math.min(veilOf(a, da), veilOf(b, db)))
      turn[at] = (turnOf(u, v) * TURN_N) & (TURN_N - 1)
    }
  }
  bake.row = to
}

function bakeFor(a: number, b: number, apart: number): Bake {
  const most = Math.max(a, b)
  const [ka, kb, kd] = [a, b, apart].map((v) => Math.round((v / most) * STEP))
  const key = `${ka},${kb},${kd}`
  const k = shelf.findIndex((x) => x.key === key)
  const bake = k < 0 ? newBake(key, ka / STEP, kb / STEP, kd / STEP) : shelf.splice(k, 1)[0]
  shelf.unshift(bake)
  shelf.length = Math.min(shelf.length, KEPT)
  return bake
}

const ragged = new Float32Array(TURN_N / RAG_STEP)
/* How far the arms are wound by the square of the distance from the middle. */
const wound = Float32Array.from({ length: TURN_N }, (_, k) => (TURN_N * ENVELOPE.arms * ENVELOPE.wind * 0.5 * Math.log(Math.max(0.0025, k / TURN_N))) / TAU)
const wave = Float32Array.from({ length: TURN_N }, (_, k) => Math.sin((TAU * k) / TURN_N))
/* The gas's cover by its depth. */
const cover = Float32Array.from({ length: 256 }, (_, k) => smooth(k / 255 / ENVELOPE.edge))

/* The edge's rags by bearing, for this moment. */
function prepareRags(turn: number): void {
  for (let k = 0; k < ragged.length; k++) {
    const angle = (TAU * k) / ragged.length
    ragged[k] = ENVELOPE.ragged * (Math.sin(5 * angle + 2 * Math.sin(3 * angle - turn / 3)) + 0.6 * Math.sin(11 * angle + turn / 2))
  }
}

/* The gas both stars of a common envelope have sunk into, laid over them at `share` of itself. While its picture is made the last whole one stands in, and before any there is the glow alone. */
export function drawPairEnvelope(fb: Framebuffer, p: PairPoints, discs: PairReach, time: number, share = 1): void {
  if (share <= 0) {
    return
  }
  const dx = p.bx - p.ax
  const dy = p.by - p.ay
  const apart = Math.hypot(dx, dy)
  const own = bakeFor(discs.a, discs.b, apart)
  if (own.row < SIZE) {
    bakeRows(own, ROWS)
  }
  const bake = own.row < SIZE ? (shelf.find((x) => x.row >= SIZE) ?? own) : own
  const most = Math.max(discs.a, discs.b)
  const reach = bake.reachOf * most
  const [ux, uy] = apart > 0 ? [dx / apart, dy / apart] : [1, 0]
  const mx = p.ax - ux * bake.ax * reach
  const my = p.ay - uy * bake.ax * reach
  if (bake.row >= SIZE) {
    layEnvelope(fb, bake, mx, my, ux, uy, reach, time, share)
  }
  const { fullPx, goneBy, strength } = ENVELOPE_GLOW
  const glow = strength * Math.min(1, fullPx / reach, Math.max(0, (goneBy - reach) / fullPx)) * share
  if (glow > 0) {
    emitDisc(fb, mx, my, reach * ENVELOPE_GLOW.reach, C.starRed, glow)
  }
}

/* The gas pixel by pixel; large on the screen it is worked out once for a few pixels together, no coarser than its picture, and only the dither is each pixel's own. */
function layEnvelope(fb: Framebuffer, { deep, veil, turn }: Bake, mx: number, my: number, ux: number, uy: number, reach: number, time: number, share: number): void {
  prepareRags((TAU * time) / ENVELOPE.armS)
  const turned = TURN_N * (1 - ((time / ENVELOPE.armS) % 1))
  const swell = ENVELOPE.breath * Math.sin((TAU * time) / ENVELOPE.breathS)
  const bearing = Math.round(turnOf(ux, uy) * TURN_N)
  const { pixels, width, height } = fb
  const k = HALF / reach
  const [cu, su] = [ux * k, uy * k]
  const cell = Math.min(CELL_MOST, Math.max(1, Math.ceil(reach / HALF)))
  const mid = cell / 2
  const square = reach * reach
  const perSquare = TURN_N / square
  const last = ENVELOPE_INKS.length - 1
  for (let y = Math.max(0, Math.floor(my - reach)); y < Math.min(height, my + reach); y += cell) {
    const oy = y + mid - my
    const half = Math.sqrt(Math.max(0, square - oy * oy))
    const x1 = Math.min(width, mx + half - mid)
    const yTo = Math.min(height, y + cell)
    for (let x = Math.max(0, Math.ceil(mx - half - mid)); x < x1; x += cell) {
      const ox = x + mid - mx
      const at = ((oy * cu - ox * su + HALF) | 0) * SIZE + ((ox * cu + oy * su + HALF) | 0)
      const byte = deep[at]
      const front = veil[at]
      if (byte === 0 || front === 0) {
        continue
      }
      const angle = (turn[at] + bearing) & (TURN_N - 1)
      const bare = (byte - 1) / DEEP_BYTE + DEEP_FROM
      const depth = bare + swell * (1 - bare) + ragged[(angle / RAG_STEP) | 0]
      if (depth <= 0) {
        continue
      }
      const thick = cover[Math.min(255, (depth * 255) | 0)]
      const hidden = (front < thick * 255 ? front / 255 : thick) * share
      const arm = wave[(angle * ENVELOPE.arms + wound[((ox * ox + oy * oy) * perSquare) & (TURN_N - 1)] + turned) & (TURN_N - 1)]
      const tone = Math.min(0.99, Math.max(0, depth * 1.5 + ENVELOPE.arm * arm)) * last
      const ink = tone | 0
      const [low, high, over] = [ENVELOPE_INKS[ink], ENVELOPE_INKS[ink + 1], tone - ink]
      const xTo = Math.min(width, x + cell)
      for (let py = y; py < yTo; py++) {
        const row = (py & 3) * 4
        const inkRow = ((py + 2) & 3) * 4
        for (let px = x; px < xTo; px++) {
          if (hidden > BAYER4[row + (px & 3)]) {
            pixels[py * width + px] = over > BAYER4[inkRow + ((px + 1) & 3)] ? high : low
          }
        }
      }
    }
  }
}
