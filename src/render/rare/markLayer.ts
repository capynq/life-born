import type { Framebuffer } from '../framebuffer'
import { PALETTE_RGB } from '../palette'
import type { MarkPlace } from './markPlace'
import { MARK_LAYER } from './rare.constants'

/* Part of the screen with one step of a brush a pixel, 0 for none. */
export interface MarkCells {
  left: number
  top: number
  width: number
  height: number
  data: Uint8Array
}

/* One look of a rare star: by step its ink, the light it adds and the share of the light behind it that it lets through; how far it reaches from the star's middle, in radii; and its painter, which fills the rows from `from` up to `to`. `job` is what else it is painted from. */
export interface MarkBrush<Job> {
  slot: number
  inks: readonly number[]
  light: (step: number) => number
  through: (step: number) => number
  wide: number
  tall: number
  /* The share of that it reaches from afar. */
  least: number
  /* It draws in along its length alone. */
  keepsTall?: true
  /* How fast its fastest part goes, in radii a second. */
  pace: number
  paint(cells: MarkCells, from: number, to: number, at: MarkPlace, job: Job, time: number): void
  /* Laid over the whole once its rows are painted. */
  finish?(cells: MarkCells, at: MarkPlace, job: Job, time: number): void
}

interface Sheet {
  cells: MarkCells
  /* Its painted cells alone, row by row, each its column and its step in the lowest byte; `ends` says where each row ends. */
  spots: Uint32Array
  ends: Uint32Array
  at: MarkPlace
  time: number
  screen: number
}

interface Held {
  shown: Sheet
  next: Sheet
  /* The rows of the next sheet that are painted, or none begun. */
  row: number
  used: number
}

const emptySheet = (): Sheet => ({ cells: { left: 0, top: 0, width: 0, height: 0, data: new Uint8Array(0) }, spots: new Uint32Array(0), ends: new Uint32Array(0), at: { x: 0, y: 0, r: 0, id: 0, dim: 0, open: 1 }, time: Number.NaN, screen: 0 })

const scratch = emptySheet()
const placed = emptySheet().at
const shelf = new Map<number, Held>()
let frames = 0

/* Once a frame: a sheet no star has asked for in a while is let go. */
export function restMarkLayer(): void {
  frames++
  if (frames % MARK_LAYER.rest === 0) {
    for (const [key, held] of shelf) {
      if (frames - held.used > MARK_LAYER.rest) {
        shelf.delete(key)
      }
    }
  }
}

export const keptMarks = (): number => shelf.size

/* One radius of its star as a mark measures it (px). */
const unitOf = (at: MarkPlace): number => at.r * at.open

/* The part of the screen a mark can cover, and a little past its edges, so that it may slide before it is painted anew. */
function lay(sheet: Sheet, fb: Framebuffer, brush: { wide: number; tall: number; keepsTall?: true }, at: MarkPlace, time: number): number {
  const wide = brush.wide * unitOf(at)
  const tall = brush.tall * (brush.keepsTall ? at.r : unitOf(at))
  const { cells } = sheet
  const { pad } = MARK_LAYER
  cells.left = Math.max(-pad, Math.floor(at.x - wide))
  cells.top = Math.max(-pad, Math.floor(at.y - tall))
  cells.width = (Math.max(0, Math.min(fb.width + pad, Math.ceil(at.x + wide) + 1) - cells.left) + 3) & ~3
  cells.height = Math.max(0, Math.min(fb.height + pad, Math.ceil(at.y + tall) + 1) - cells.top)
  const size = cells.width * cells.height
  if (cells.data.length < size) {
    cells.data = new Uint8Array(size)
    sheet.spots = new Uint32Array(size)
  } else {
    cells.data.fill(0, 0, size)
  }
  if (sheet.ends.length < cells.height) {
    sheet.ends = new Uint32Array(cells.height)
  }
  Object.assign(sheet.at, at)
  sheet.time = time
  sheet.screen = fb.pixels.length
  return size
}

/* Lays the finishing touch, and notes which cells are painted. */
function finish<Job>({ cells, spots, ends, at, time }: Sheet, brush: MarkBrush<Job>, job: Job): void {
  brush.finish?.(cells, at, job, time)
  let n = 0
  for (let y = 0, i = 0; y < cells.height; y++) {
    for (let x = 0; x < cells.width; x++, i++) {
      if (cells.data[i] !== 0) {
        spots[n++] = (x << 8) | cells.data[i]
      }
    }
    ends[y] = n
  }
}

function paintWhole<Job>(sheet: Sheet, brush: MarkBrush<Job>, job: Job): void {
  brush.paint(sheet.cells, 0, sheet.cells.height, sheet.at, job, sheet.time)
  finish(sheet, brush, job)
}

/* What a brush does to the light, by step: what it lets through and the red, green and blue it adds. */
const tables = new Map<number, Float32Array>()

function tableOf<Job>(brush: MarkBrush<Job>): Float32Array {
  let table = tables.get(brush.slot)
  if (table === undefined) {
    table = Float32Array.from(brush.inks.flatMap((ink, k) => [brush.through(k), ...[0, 1, 2].map((c) => (PALETTE_RGB[ink * 3 + c] / 255) * brush.light(k))]))
    tables.set(brush.slot, table)
  }
  return table
}

function stamp<Job>(fb: Framebuffer, { cells, spots, ends, at }: Sheet, brush: MarkBrush<Job>, to: MarkPlace): void {
  const left = cells.left + Math.round(to.x - at.x)
  const top = cells.top + Math.round(to.y - at.y)
  const table = tableOf(brush)
  const lights = table.some((v, k) => v !== (k % 4 === 0 ? 1 : 0))
  const { inks } = brush
  const { pixels, emissive, width } = fb
  for (let y = Math.max(0, -top); y < Math.min(cells.height, fb.height - top); y++) {
    const out = (y + top) * width
    for (let n = y === 0 ? 0 : ends[y - 1]; n < ends[y]; n++) {
      const x = left + (spots[n] >> 8)
      if (x < 0 || x >= width) {
        continue
      }
      const step = spots[n] & 255
      pixels[out + x] = inks[step - 1]
      if (!lights) {
        continue
      }
      const t = step * 4 - 4
      const kept = table[t]
      const e = (out + x) * 3
      emissive[e] = emissive[e] * kept + table[t + 1]
      emissive[e + 1] = emissive[e + 1] * kept + table[t + 2]
      emissive[e + 2] = emissive[e + 2] * kept + table[t + 3]
    }
  }
}

/* Whether a sheet still stands for a star there: it may slide a few pixels, but not grow or change its strength by what is seen. */
function fits(sheet: Sheet, fb: Framebuffer, at: MarkPlace, reach: number): boolean {
  const { at: was } = sheet
  return sheet.screen === fb.pixels.length && Math.abs(unitOf(at) - unitOf(was)) * reach < MARK_LAYER.grown && Math.abs(at.dim - was.dim) < MARK_LAYER.dimmed && Math.abs(at.x - was.x) <= MARK_LAYER.pad && Math.abs(at.y - was.y) <= MARK_LAYER.pad
}

/* Whether what is seen has moved on enough to be painted anew. */
function aged({ at: was, time: then }: Sheet, at: MarkPlace, brush: { wide: number; pace: number }, time: number): boolean {
  const gone = Math.abs(time - then) * brush.pace * unitOf(at) + Math.abs(unitOf(at) - unitOf(was)) * brush.wide + (Math.abs(at.x - was.x) + Math.abs(at.y - was.y)) / MARK_LAYER.pad
  return gone > MARK_LAYER.moved || Math.abs(at.dim - was.dim) > MARK_LAYER.dimmed / 2
}

/* The sheets of a mark; none for one that is new when there are as many as may be kept. */
function heldOf(key: number): Held | null {
  let held = shelf.get(key)
  if (held === undefined) {
    if (shelf.size >= MARK_LAYER.kept) {
      return null
    }
    held = { shown: emptySheet(), next: emptySheet(), row: -1, used: 0 }
    shelf.set(key, held)
  }
  held.used = frames
  return held
}

/* Draws a mark. A small one, and one more than are kept, is painted each frame; a wide one is kept, and painted anew, a few rows a frame, once it has moved on, so that near a star it costs a frame little. */
export function drawMark<Job>(fb: Framebuffer, brush: MarkBrush<Job>, where: MarkPlace, job: Job, time: number): void {
  const at = Object.assign(placed, where)
  at.open = Math.max(brush.least, where.open)
  const small = Math.min(fb.width, 2 * brush.wide * unitOf(at)) * Math.min(fb.height, 2 * brush.tall * unitOf(at)) < MARK_LAYER.fromPx
  const held = small ? null : heldOf(at.id * MARK_LAYER.slots + brush.slot)
  if (held === null) {
    if (lay(scratch, fb, brush, at, time) > 0) {
      paintWhole(scratch, brush, job)
      stamp(fb, scratch, brush, at)
    }
    return
  }
  if (Number.isNaN(held.shown.time) || held.shown.time > time || !fits(held.shown, fb, at, Math.max(brush.wide, brush.tall))) {
    lay(held.shown, fb, brush, at, time)
    paintWhole(held.shown, brush, job)
    held.row = -1
  } else {
    if (held.row < 0 && aged(held.shown, at, brush, time)) {
      lay(held.next, fb, brush, at, time)
      held.row = 0
    }
    if (held.row >= 0) {
      const { next } = held
      const to = Math.min(next.cells.height, held.row + Math.ceil(next.cells.height / MARK_LAYER.frames))
      brush.paint(next.cells, held.row, to, next.at, job, next.time)
      held.row = to
      if (to >= next.cells.height) {
        finish(next, brush, job)
        held.next = held.shown
        held.shown = next
        held.row = -1
      }
    }
  }
  stamp(fb, held.shown, brush, at)
}
