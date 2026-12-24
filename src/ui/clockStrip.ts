import { PALETTE_RGB } from '../render/palette'
import { BANDS, DEFAULT_SPEED, SPEED_LADDER } from '../speedLadder'
import { artCanvas, ART_UNIT } from './artUnit'
import { BAND_PICTURES } from './clockStripArt'
import { OVER_SHARE, PICTURE_BOTTOM, PICTURE_TOP, REST_BLUE, REST_SHARE, STOP_INSET, STOP_ROW, STRIP_H, STRIP_INK, STRIP_MIN_W, STRIP_W } from './clockStrip.constants'
import { element } from './dom'

const LAST = SPEED_LADDER.length - 1
const USUAL = SPEED_LADDER.indexOf(DEFAULT_SPEED)
const FRAME_ROWS = PICTURE_BOTTOM + 2

/* What the strip shows: the picked stop, the band the clock runs in, the band pointed at or focused, and the places (0 to 1) of a held rate and of what the machine really runs. */
export interface StripLook {
  pick: number
  band: number
  over: number
  held: number | null
  lag: number | null
}

/* The art column of a place on the track, 0 at the first stop and 1 at the last. */
export function columnOf(fraction: number, w: number): number {
  return STOP_INSET + Math.round(Math.min(1, Math.max(0, fraction)) * (w - 2 * STOP_INSET))
}

/* Each band's columns: its picture from `from` up to `to`, with one column of frame on either side. */
export function bandSpans(w: number): readonly { from: number; to: number }[] {
  const edge = (index: number): number => STOP_INSET + Math.round((index / LAST) * (w - 2 * STOP_INSET))
  return BANDS.map((band, i) => ({ from: i === 0 ? 1 : edge(band.first - 0.5), to: (i === BANDS.length - 1 ? w - 1 : edge(band.last + 0.5)) - 1 }))
}

const pictures = new Map<number, Uint8Array>()

/* The four pictures side by side as palette inks, painted once a width. */
export function stripPictures(w: number): Uint8Array {
  let art = pictures.get(w)
  if (art === undefined) {
    const made = new Uint8Array(w * STRIP_H)
    bandSpans(w).forEach(({ from, to }, i) => {
      BAND_PICTURES[BANDS[i].id]((x, y, ink) => {
        if (x >= 0 && x < to - from && y >= PICTURE_TOP && y <= PICTURE_BOTTOM) {
          made[y * w + from + x] = ink
        }
      }, to - from)
    })
    pictures.set(w, made)
    art = made
  }
  return art
}

/* The whole strip as RGBA: pictures, frames, the row of stops, then the marks over them. */
export function paintStrip(w: number, look: StripLook, out: Uint8ClampedArray): void {
  const art = stripPictures(w)
  const spans = bandSpans(w)
  const put = (x: number, y: number, ink: number, share = 1): void => {
    if (x < 0 || x >= w || y < 0 || y >= STRIP_H) {
      return
    }
    const o = (y * w + x) * 4
    const lift = share < 1 ? REST_BLUE : 0
    out[o] = PALETTE_RGB[ink * 3] * share
    out[o + 1] = PALETTE_RGB[ink * 3 + 1] * share
    out[o + 2] = PALETTE_RGB[ink * 3 + 2] * share + lift
    out[o + 3] = 255
  }
  for (let y = 0; y < STRIP_H; y++) {
    for (let x = 0; x < w; x++) {
      put(x, y, STRIP_INK.frame)
    }
  }
  const frame = (band: number, ink: number): void => {
    const { from, to } = spans[band]
    for (let y = 0; y < FRAME_ROWS; y++) {
      put(from - 1, y, ink)
      put(to, y, ink)
    }
    for (let x = from; x < to; x++) {
      put(x, 0, ink)
      put(x, FRAME_ROWS - 1, ink)
      put(x, STOP_ROW, ink)
    }
  }
  if (look.band >= 0) {
    frame(look.band, STRIP_INK.current)
  }
  if (look.over >= 0) {
    frame(look.over, STRIP_INK.over)
  }
  spans.forEach(({ from, to }, i) => {
    const share = i === look.band ? 1 : i === look.over ? OVER_SHARE : REST_SHARE
    for (let y = PICTURE_TOP; y <= PICTURE_BOTTOM; y++) {
      for (let x = from; x < to; x++) {
        put(x, y, art[y * w + x], share)
      }
    }
  })
  for (let stop = 0; stop <= LAST; stop++) {
    put(columnOf(stop / LAST, w), STOP_ROW, stop === USUAL ? STRIP_INK.usual : STRIP_INK.stop)
  }
  const knob = columnOf(look.pick / LAST, w)
  put(knob, STOP_ROW, STRIP_INK.picked)
  const held = look.held !== null
  const ink = held ? STRIP_INK.knobHeld : STRIP_INK.knob
  const edge = held ? STRIP_INK.knobHeldEdge : STRIP_INK.knobEdge
  for (let y = 0; y < FRAME_ROWS; y++) {
    const wide = Math.max(0, 2 - Math.min(y, FRAME_ROWS - 1 - y))
    for (let q = -wide; q <= wide; q++) {
      put(knob + q, y, q > 0 ? edge : ink)
    }
  }
  if (look.held !== null) {
    const at = columnOf(look.held, w)
    for (let y = 0; y < FRAME_ROWS; y++) {
      put(at, y, STRIP_INK.held)
      put(at + 1, y, STRIP_INK.heldEdge)
    }
  }
  if (look.lag !== null) {
    const at = columnOf(look.lag, w)
    for (let q = -2; q <= 2; q++) {
      put(at + q, 4, STRIP_INK.lag)
      put(at + q, 8, STRIP_INK.lag)
      put(at - 2, 6 + q, STRIP_INK.lag)
      put(at + 2, 6 + q, STRIP_INK.lag)
    }
  }
}

/* The strip on the page: one canvas, painted when its look or its width changes and never otherwise. Beside an open card the track shrinks; the strip then keeps as many whole art pixels as fit and tells the dock, which lays the slider and the band buttons over them. */
export class ClockStrip {
  readonly canvas: HTMLCanvasElement
  look: StripLook = { pick: USUAL, band: -1, over: -1, held: null, lag: null }
  private w = STRIP_W

  constructor(private readonly track: HTMLElement, private readonly onWidth: () => void) {
    this.canvas = element('canvas', 'speed-strip')
    this.canvas.setAttribute('aria-hidden', 'true')
    artCanvas(this.canvas, STRIP_W, STRIP_H)
    this.track.append(this.canvas)
    this.paint()
    /* A canvas the browser lost comes back blank, and nothing else would paint a strip that has not changed. */
    this.canvas.addEventListener('contextrestored', () => this.paint())
    if (typeof ResizeObserver !== 'undefined') {
      const watch = new ResizeObserver(() => this.fit())
      watch.observe(this.track)
      watch.observe(this.canvas)
    }
  }

  /* Its width now, in art pixels. */
  get columns(): number {
    return this.w
  }

  show(change: Partial<StripLook>): void {
    const next = { ...this.look, ...change }
    if ((Object.keys(next) as (keyof StripLook)[]).every((key) => next[key] === this.look[key])) {
      return
    }
    this.look = next
    this.paint()
  }

  private fit(): void {
    const unit = Number.parseFloat(getComputedStyle(this.track).getPropertyValue('--unit')) || ART_UNIT
    const w = Math.min(STRIP_W, Math.max(STRIP_MIN_W, Math.floor(this.track.getBoundingClientRect().width / unit + 1e-3)))
    if (w !== this.w) {
      this.w = w
      artCanvas(this.canvas, w, STRIP_H)
      this.onWidth()
      this.paint()
    }
  }

  private paint(): void {
    const ctx = typeof this.canvas.getContext === 'function' ? this.canvas.getContext('2d') : null
    if (ctx === null) {
      return
    }
    const image = ctx.createImageData(this.w, STRIP_H)
    paintStrip(this.w, this.look, image.data)
    ctx.putImageData(image, 0, 0)
  }
}
