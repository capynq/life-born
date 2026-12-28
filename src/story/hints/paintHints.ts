import { clamp, TAU } from '../base/math'
import { ringOf } from '../land/near/rings'
import type { Screen } from '../base/screen'
import { clearOfAll, type Box } from './near/clear'
import type { Cue, Place } from './cue'
import { INK, LEAVE_RING, LINE, LINES, REEL_SIGN, SIGNS, SMALL, TOGETHER, type Key, type Sign, type Told, type Way } from './hints.constants'
import { paintKey, roomOf, rowsAt } from './keycap'

/* Seconds of one press, one hold and one stroke, and how far the hand goes in it. */
const BEAT = { press: 1.3, hold: 2.1, move: 2.2, pull: 1.9, down: 0.42, held: 0.78, far: 9, aims: 2.4 } as const
const GAP = 6
const RIM = 5
const RING = { r: 4, dots: 24 } as const
const OVER = 7
/* How far the soft dark reaches beyond what stands on it. */
const BACK = { x: 9, y: 8 } as const
const NONE: ReadonlySet<Key> = new Set()

export const wideOf = (word: string): number => [...word].reduce((n, c) => n + SMALL[c][0].length + 1, 0)

/* A small word. */
export function smallWord(p: Screen, word: string, x: number, y: number, a: number): void {
  let at = x
  for (const c of word) {
    const rows = SMALL[c]
    rowsAt(p, rows, at + 1, y + 1, INK.dark, a * 0.7)
    rowsAt(p, rows, at, y, INK.letter, a)
    at += rows[0].length + 1
  }
}

/* The one that is pressed of a key, or of several that are drawn as one. */
const partOf = (key: Key, pressed: ReadonlySet<Key>): Key | null => (pressed.has(key) ? key : TOGETHER[key]?.find((k) => pressed.has(k)) ?? null)

/* What stands beside the keys: the mouse's buttons where it is on, and the tool in hand. */
export interface Beside {
  line?: readonly Told[]
  mouse?: boolean
  tool?: Sign
  /* How much of that picture is there, from below, and how far it is shaken aside. */
  full?: number
  aside?: number
}

/* The keys of a place, small and quiet, on one line; on snow as on the dark. Those the moving picture shows make room by `gone`; a `pressed` one lights up. */
export function paintLine(p: Screen, place: Place, share: number, shown: ReadonlySet<Key> = NONE, gone = 0, pressed: ReadonlySet<Key> = NONE, { line = LINES[place], mouse = false, tool = 'spark', full = 1, aside = 0 }: Beside = {}): void {
  const low = LINE.y + roomOf('wasd', 'small').h
  let x: number = LINE.x
  for (const { key, word, mouse: button } of line) {
    const { w, h } = roomOf(key, 'small')
    const too = mouse && button !== undefined ? button : null
    const sign = key === 'f' && word === '' ? SIGNS[tool] : null
    const caps = w + (too === null ? 0 : 1 + roomOf(too, 'small').w) + (sign === null ? 0 : LINE.word + sign.rows[0].length)
    const wide = caps + (word === '' ? 0 : LINE.word + wideOf(word))
    const left = shown.has(key) ? 1 - gone : 1
    const down = partOf(key, pressed)
    const a = (down === null ? LINE.a : 1) * share * left ** 2
    const at = Math.round(x)
    if (left > 0.03) {
      paintBack(p, at + wide / 2, low - h / 2, wide / 2 + LINE.back, h / 2 + LINE.back, share * left)
      paintKey(p, key, 'small', { x: at, y: low - h, a, down: down !== null, only: down ?? undefined })
      if (too !== null) {
        paintKey(p, too, 'small', { x: at + w + 1, y: low - roomOf(too, 'small').h, a, down: false })
      }
      if (sign !== null) {
        paintSign(p, sign, at + w + LINE.word + aside, low - sign.rows.length - 1, a, full)
      }
      smallWord(p, word, at + caps + LINE.word, low - 9, a)
    }
    x += (wide + LINE.gap) * left
  }
}

/* What the drawn hand does now: whether it presses, how far a hold has come, and where it has moved to. */
function beat(how: Way['how'], t: number): { down: boolean; full: number; dx: number } {
  const f = (t / BEAT[how]) % 1
  if (how === 'press') {
    return { down: f < BEAT.down, full: 0, dx: 0 }
  }
  const down = f < BEAT.held
  if (how === 'pull') {
    return { down, full: 0, dx: Math.round((down ? f / BEAT.held : (1 - f) / (1 - BEAT.held)) * BEAT.far * 1.6) }
  }
  return { down, full: down && how === 'hold' ? f / BEAT.held : 0, dx: how === 'move' && down ? Math.round((f / BEAT.held - 0.5) * 2 * BEAT.far) : how === 'move' ? Math.round((1 - (2 * (f - BEAT.held)) / (1 - BEAT.held)) * BEAT.far) : 0 }
}

/* A dotted line down to the spot it is about, and a small ring there, each with a shade of its own: they are seen on bright metal as on the dark. */
function tether(p: Screen, x: number, y: number, to: { x: number; y: number }, a: number): void {
  const long = Math.hypot(to.x - x, to.y - y) - RING.r
  for (let k = 0; k < long; k += 3) {
    const f = k / (long + RING.r)
    const [i, j] = [Math.round(x + (to.x - x) * f), Math.round(y + (to.y - y) * f)]
    p.ink(i + 1, j, INK.dark, a * 0.6)
    p.ink(i, j + 1, INK.dark, a * 0.6)
    p.ink(i, j, INK.lit, a)
  }
  for (let i = 0; i < RING.dots; i++) {
    const turn = (i / RING.dots) * Math.PI * 2
    p.ink(Math.round(to.x + Math.cos(turn) * RING.r), Math.round(to.y + Math.sin(turn) * RING.r), INK.lit, a)
  }
}

/* A band that is drawn out while the button is down, and gone when it is let go. */
function pulled(p: Screen, x: number, y: number, dx: number, down: boolean, a: number): void {
  p.ink(x, y, INK.lit, a)
  p.ink(x, y - 1, INK.lit, a)
  for (let i = 1; i <= dx && down; i++) {
    p.ink(x + i, y, INK.lit, a * (i % 3 === 0 ? 0.4 : 0.9))
  }
}

/* A second cap after the first, level with its middle. */
function paintBeside(p: Screen, key: Key | undefined, size: 'small' | 'large', { x, y, high, a, down }: { x: number; y: number; high: number; a: number; down: boolean }): void {
  if (key !== undefined) {
    paintKey(p, key, size, { x, y: y + Math.round((high - roomOf(key, size).h) / 2), a, down })
  }
}

function paintSign(p: Screen, { rows, c }: (typeof SIGNS)[Sign], x: number, y: number, a: number, full = 1): void {
  rowsAt(p, rows, x + 1, y + 1, INK.dark, a * 0.8)
  if (full >= 1) {
    rowsAt(p, rows, x, y, c, a)
    return
  }
  const from = Math.round(rows.length * (1 - full))
  rowsAt(p, rows.slice(0, from), x, y, c, a * REEL_SIGN.dim)
  rowsAt(p, rows.slice(from), x, y + from, INK.letter, a)
}

/* The room of a key with what stands beside it and the dark about them, where it hides nobody. */
export function boxOf(p: Pick<Screen, 'w' | 'h'>, { x, y, clear = [] }: Pick<Cue, 'x' | 'y' | 'clear'>, { key, and, or }: Pick<Way, 'key' | 'and' | 'or'>, sign: Sign | undefined): Box {
  const room = roomOf(key, 'large')
  const wide = [and === undefined ? 0 : roomOf(and, 'small').w, or === undefined ? 0 : roomOf(or, 'large').w, sign === undefined ? 0 : SIGNS[sign].rows[0].length].reduce((n, w) => n + (w === 0 ? 0 : GAP + w), room.w)
  const own = { x: Math.round(clamp(x - wide / 2, RIM + BEAT.far, p.w - wide - RIM - BEAT.far)) - BACK.x, y: Math.round(clamp(y - OVER - room.h, RIM + 30, p.h - room.h - RIM)) - BACK.y, w: wide + BACK.x * 2, h: room.h + BACK.y * 2 }
  return { ...own, ...clearOfAll(p, own, clear) }
}

/* The key, how it is used, and a little picture of what comes of it, over the thing it is about. */
export function paintHint(p: Screen, cue: Cue, { key, how, and, or }: Way, sign: Sign | undefined, a: number, t: number): void {
  const { x, to, far = false, toward } = cue
  const room = roomOf(key, 'large')
  const mark = sign === undefined ? null : SIGNS[sign]
  const lead = and === undefined ? null : roomOf(and, 'small')
  const second = room.w + (lead === null ? 0 : GAP + lead.w)
  const at = boxOf(p, cue, { key, and, or }, sign)
  const [x0, y0, wide] = [at.x + BACK.x, at.y + BACK.y, at.w - BACK.x * 2]
  const { down, full, dx } = beat(how, t)
  if (to !== undefined) {
    tether(p, Math.round(x), y0 + room.h + RIM, to, a)
  }
  paintBack(p, x0 + wide / 2, y0 + room.h / 2, wide / 2 + BACK.x, room.h / 2 + BACK.y, a)
  if (how === 'move') {
    for (let i = -BEAT.far; i <= BEAT.far; i += 3) {
      p.ink(x0 + Math.floor(room.w / 2) + i, y0 + room.h + 3, i <= dx && down ? INK.lit : INK.edge, a * (i <= dx && down ? 1 : 0.4))
    }
  }
  if (how === 'pull') {
    pulled(p, x0 + Math.floor(room.w / 2), y0 + room.h + 3, dx, down, a)
  }
  paintKey(p, key, 'large', { x: x0 + dx, y: y0, a, down, only: far ? toward : undefined })
  if (how === 'hold') {
    for (let i = 0; i < room.w; i++) {
      p.ink(x0 + i, y0 + room.h + 2, i < full * room.w ? INK.lit : INK.side, a)
      p.ink(x0 + i, y0 + room.h + 3, i < full * room.w ? INK.lit : INK.side, a)
    }
  }
  paintBeside(p, and, 'small', { x: x0 + room.w + GAP + (and === 'aim' ? Math.round(Math.sin(t * BEAT.aims)) : 0), y: y0, high: room.h, a, down })
  paintBeside(p, or, 'large', { x: x0 + second + GAP, y: y0, high: room.h, a, down })
  if (mark !== null) {
    paintSign(p, mark, x0 + wide - mark.rows[0].length + (how === 'move' || how === 'pull' ? BEAT.far : 0), y0 + Math.round((room.h - mark.rows.length) / 2), a)
  }
}

/* A soft dark behind it, so that it is read on any ground. */
export function paintBack(p: Screen, x: number, y: number, rx: number, ry: number, a: number): void {
  for (let j = -Math.ceil(ry); j <= ry; j++) {
    for (let i = -Math.ceil(rx); i <= rx; i++) {
      const d = 1 - (i / rx) ** 4 - (j / ry) ** 4
      if (d > 0) {
        p.ink(x + i, y + j, INK.dark, Math.min(0.42, d) * a)
      }
    }
  }
}

/* The ring about her that fills while Shift is held; `half` is half her length in the picture. */
export function paintLeave(p: Screen, x: number, y: number, half: number, share: number, pulse = 0): void {
  if (share <= 0 && pulse <= 0) {
    return
  }
  const { out, thick, ink, dim, lit } = LEAVE_RING
  for (let n = 0; n < thick; n++) {
    const r = half + out + n
    ringOf(p, { x, y, rx: r, ry: r }, ink, share > 0 ? dim : lit * pulse)
    ringOf(p, { x, y, rx: r, ry: r, dashes: 1, much: share, turned: -TAU / 4 }, ink, lit)
  }
}
