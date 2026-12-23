import { FIRST_ROOM } from './deathPaint.constants'

/* A cloud that grows with the zoom asks for a little more every frame, so room is made by doubling. */
function roomFor(n: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(FIRST_ROOM, n)))
}

/* Cells in plain arrays that grow by doubling and give back what they no longer need. */
abstract class Cells {
  count = 0
  /* The most cells there was to be room for since the last `trim`. */
  private asked = 0

  abstract get room(): number
  protected abstract resize(room: number): void

  /* Room for `n` cells more than it holds. */
  reserve(n: number): void {
    const all = this.count + n
    this.asked = Math.max(this.asked, all)
    if (this.room < all) {
      this.resize(roomFor(all))
    }
  }

  /* Gives back room that nothing has asked for lately. */
  trim(): void {
    const room = Math.max(this.asked, this.count)
    if (room === 0 ? this.room > 0 : this.room > roomFor(room)) {
      this.resize(room === 0 ? 0 : roomFor(room))
    }
    this.asked = 0
  }
}

/* The lit pixels of a sheet, measured from the cloud's centre: strength 0 to 255 and colour ramp. */
export class SheetCells extends Cells {
  dx = new Int32Array(0)
  dy = new Int32Array(0)
  value = new Uint8Array(0)
  hue = new Uint8Array(0)

  get room(): number {
    return this.dx.length
  }

  /* Keeps the cells within a window. */
  cut(w: SheetWindow): void {
    const { dx, dy, value, hue, count } = this
    let n = 0
    for (let i = 0; i < count; i++) {
      if (dx[i] >= w.x0 && dx[i] <= w.x1 && dy[i] >= w.y0 && dy[i] <= w.y1) {
        dx[n] = dx[i]
        dy[n] = dy[i]
        value[n] = value[i]
        hue[n] = hue[i]
        n++
      }
    }
    this.count = n
  }

  protected resize(room: number): void {
    this.dx = resized(this.dx, new Int32Array(room), this.count)
    this.dy = resized(this.dy, new Int32Array(room), this.count)
    this.value = resized(this.value, new Uint8Array(room), this.count)
    this.hue = resized(this.hue, new Uint8Array(room), this.count)
  }
}

/* Places are counted from the origin plus this, so they fit sixteen bits each way. */
export const PLACE_BIAS = 1 << 15

/* The lit pixels of a large sheet, packed for speed: where each is, row and column from the origin in one number, and its colour ramp, strength and place in the dither in another. */
export class PackedCells extends Cells {
  at = new Int32Array(0)
  key = new Uint16Array(0)
  /* Where the places are counted from, in pixels from the cloud's centre. */
  x0 = 0
  y0 = 0

  get room(): number {
    return this.at.length
  }

  open(x0: number, y0: number): void {
    this.count = 0
    this.x0 = x0
    this.y0 = y0
  }

  cut(w: SheetWindow): void {
    const { at, key, count } = this
    const left = w.x0 - this.x0 + PLACE_BIAS
    const top = w.y0 - this.y0 + PLACE_BIAS
    const across = w.x1 - w.x0
    const down = w.y1 - w.y0
    let n = 0
    for (let i = 0; i < count; i++) {
      if (((at[i] & 0xffff) - left) >>> 0 <= across && ((at[i] >>> 16) - top) >>> 0 <= down) {
        at[n] = at[i]
        key[n] = key[i]
        n++
      }
    }
    this.count = n
  }

  protected resize(room: number): void {
    this.at = resized(this.at, new Int32Array(room), this.count)
    this.key = resized(this.key, new Uint16Array(room), this.count)
  }
}

function resized<T extends Int32Array | Uint16Array | Uint8Array>(from: T, to: T, count: number): T {
  to.set(from.subarray(0, count))
  return to
}

/* A large cloud's light is gathered for every fourth pixel each way, as the bloom reads it. */
export const LAMP_STEP = 4

/* The part of the screen a sheet is made for, in pixels from the cloud's centre, ends included. */
export interface SheetWindow {
  x0: number
  y0: number
  x1: number
  y1: number
}

/* What a view from inside does to the gas: it opens round the dead star by `share`, from `from` to `to` pixels out, and `mist`, 0 to 1, is how far the cloud's hollow fills with faint gas. */
export interface Clearing {
  share: number
  from: number
  to: number
  mist: number
}
