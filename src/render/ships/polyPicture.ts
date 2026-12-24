import { putCraftPixel } from '../craftDraw'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import type { Family } from './family'
import { LAMP_GLOW, TURNS } from './ships.constants'
import { ROLE, tonesOf } from './inks'

/* Pictures cut from outlines (LB-143): the scaffolds of a yard and the odd hulls no blueprint can make. Points are in shares of a length, x from a ship's nose (0) to its tail (1), y to the right of its spine. */

export interface Piece {
  role: number
  /* x, y, x, y, … A pair of points is a line one pixel wide, a single one a dot. */
  at: readonly number[]
  /* Drawn on the other side of the spine as well. */
  both: boolean
  /* The least drawn length in pixels it shows from. */
  from: number
}

export interface Picture {
  /* Each pixel's place from the middle of the ship, and its ink. */
  x: Int16Array
  y: Int16Array
  ink: Uint8Array
  /* Which of them glow. */
  lamps: readonly number[]
  /* The farthest any of them lies from the middle. */
  reach: number
}

const TAU = 2 * Math.PI

export const piece = (role: number, at: readonly number[], both = false, from = 0): Piece => ({ role, at, both, from })

/* A round of `n` corners about (x, y), `rx` along the ship and `ry` across it. */
export function round(x: number, y: number, rx: number, ry: number, n = 14, turn = 0): number[] {
  const out: number[] = []
  for (let k = 0; k < n; k++) {
    const a = TAU * (k / n + turn)
    out.push(x + rx * Math.cos(a), y + ry * Math.sin(a))
  }
  return out
}

export const box = (x0: number, x1: number, y0: number, y1: number): number[] => [x0, y0, x1, y0, x1, y1, x0, y1]

export const stepOf = (angle: number, steps: number): number => ((Math.round((angle / TAU) * steps) % steps) + steps) % steps

/* The sheet the pictures are cut on: each pixel's ink, NONE for clear, LAMP added where it glows. */
const NONE = -1
const LAMP = 256
let sheet = new Int16Array(0)
let half = 0
let size = 0
let turnX = 1
let turnY = 0
const corners: number[] = []
const cuts: number[] = []

function put(x: number, y: number, ink: number): void {
  if (Math.abs(x) <= half && Math.abs(y) <= half) {
    sheet[(y + half) * size + x + half] = ink
  }
}

/* Paints one piece, or its other half with `side` -1: row by row between its edges. */
function paint({ role, at }: Piece, side: number, len: number, across: number, f: Family): void {
  const tones = tonesOf(role, f.metal, f.hue)
  const lamp = role === ROLE.lamp ? LAMP : 0
  let [y0, y1, low, high] = [Infinity, -Infinity, Infinity, -Infinity]
  corners.length = 0
  for (let k = 0; k < at.length; k += 2) {
    const x = (0.5 - at[k]) * len
    const y = side * at[k + 1]
    const py = x * turnY + y * len * turnX
    corners.push(x * turnX - y * len * turnY, py)
    y0 = Math.min(y0, py)
    y1 = Math.max(y1, py)
    low = Math.min(low, y)
    high = Math.max(high, y)
  }
  if (at.length <= 4) {
    const [ax, ay, bx = ax, by = ay] = corners
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))))
    for (let k = 0; k <= n; k++) {
      put(Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n), tones[1] + lamp)
    }
    return
  }
  const deep = Math.max(1e-6, high - low)
  for (let j = Math.floor(y0); j <= Math.ceil(y1); j++) {
    cuts.length = 0
    for (let k = 0, m = corners.length - 2; k < corners.length; m = k, k += 2) {
      if (corners[k + 1] > j !== corners[m + 1] > j) {
        cuts.push(corners[k] + ((corners[m] - corners[k]) * (j - corners[k + 1])) / (corners[m + 1] - corners[k + 1]))
      }
    }
    cuts.sort((a, b) => a - b)
    for (let c = 0; c + 1 < cuts.length; c += 2) {
      for (let i = Math.ceil(cuts[c]); i < cuts[c + 1]; i++) {
        const lit = 0.5 + 0.5 * across * ((2 * ((j * turnX - i * turnY) / len - low)) / deep - 1)
        put(i, j, tones[lit > 0.84 ? 0 : lit > 0.5 ? 1 : lit > 0.18 ? 2 : 3] + lamp)
      }
    }
  }
}

/* The picture of `pieces`, the last on top, `len` long at a step of TURNS, lit from a step of `suns`. */
export function cutPieces(pieces: readonly Piece[], len: number, turn: number, sun: number, suns: number, f: Family): Picture {
  turnX = Math.cos((turn * TAU) / TURNS)
  turnY = Math.sin((turn * TAU) / TURNS)
  let far = 0
  for (const { at } of pieces) {
    for (let k = 0; k < at.length; k += 2) {
      far = Math.max(far, Math.hypot(0.5 - at[k], at[k + 1]))
    }
  }
  half = Math.ceil(far * len) + 1
  size = 2 * half + 1
  if (sheet.length < size * size) {
    sheet = new Int16Array(size * size)
  }
  sheet.fill(NONE, 0, size * size)
  const across = Math.sin((sun * TAU) / suns) * turnX - Math.cos((sun * TAU) / suns) * turnY
  for (const p of pieces) {
    if (len < p.from) {
      continue
    }
    paint(p, 1, len, across, f)
    if (p.both) {
      paint(p, -1, len, across, f)
    }
  }
  const all: { x: number; y: number; ink: number }[] = []
  const lamps: number[] = []
  for (let k = 0; k < size * size; k++) {
    if (sheet[k] === NONE) {
      continue
    }
    if (sheet[k] >= LAMP) {
      lamps.push(all.length)
    }
    all.push({ x: (k % size) - half, y: Math.floor(k / size) - half, ink: sheet[k] % LAMP })
  }
  return { ...laid(all), lamps }
}

/* A picture of single pixels, none of them a lamp. */
export function laid(all: readonly { x: number; y: number; ink: number }[]): Picture {
  return {
    x: Int16Array.from(all, (p) => p.x),
    y: Int16Array.from(all, (p) => p.y),
    ink: Uint8Array.from(all, (p) => p.ink),
    lamps: [],
    reach: all.reduce((most, p) => Math.max(most, Math.hypot(p.x, p.y)), 0),
  }
}

/* Puts a picture with its middle at (x, y), off every disc but the one craft pass over. Returns the pixels written. */
export function putPieces(fb: Framebuffer, p: Picture, x: number, y: number, glow = LAMP_GLOW): number {
  const ox = Math.floor(x)
  const oy = Math.floor(y)
  const far = p.reach + 1
  if (ox < -far || oy < -far || ox > fb.width + far || oy > fb.height + far) {
    return 0
  }
  let n = 0
  for (let k = 0; k < p.ink.length; k++) {
    n += putCraftPixel(fb, ox + p.x[k], oy + p.y[k], p.ink[k])
  }
  for (const k of p.lamps) {
    if (putCraftPixel(fb, ox + p.x[k], oy + p.y[k], p.ink[k]) > 0) {
      fb.emit(ox + p.x[k], oy + p.y[k], C.starYellow, glow)
    }
  }
  return n
}

/* The pictures cut in this draw. */
let cutNow = 0

/* A new draw may cut pictures again. */
export function cutsBegin(): void {
  cutNow = 0
}

/* Pictures by a key, the one longest unused let go first. When its star has moved on a step everything wants a new picture at once, so one is cut a draw and the rest stay a step behind until their turn. */
export class Shelf {
  private readonly last = new Map<string, Picture>()
  private readonly kept = new Map<string, Picture>()

  constructor(private readonly most: number) {}

  /* The picture of `thing` at its `step` of heading and light. */
  get(thing: string, step: string, make: () => Picture): Picture {
    const key = `${thing}|${step}`
    let p = this.kept.get(key)
    if (p === undefined) {
      const old = this.last.get(thing)
      if (old !== undefined && cutNow > 0) {
        return old
      }
      /* A picture made from another one takes that as it should be now. */
      cutNow = 0
      p = make()
      cutNow = 1
      if (this.kept.size >= this.most) {
        this.kept.delete(this.kept.keys().next().value as string)
      }
    } else {
      this.kept.delete(key)
    }
    this.kept.set(key, p)
    if (this.last.size >= this.most) {
      this.last.clear()
    }
    this.last.set(thing, p)
    return p
  }

  clear(): void {
    this.kept.clear()
    this.last.clear()
  }
}
