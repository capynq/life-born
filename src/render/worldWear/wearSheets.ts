import { hash32 } from '../../sim/rng'
import { noise3 } from '../deathNoise'
import { workWithin } from '../relief/bakeBudget'
import { BALL_SHEET, CORE_BALL, CURL, PUFF_BALL, TAIL, TAIL_SHEET, type TailKind, type TailLook } from './wear.constants'

/* Shades of a ball from here on are its cracks' own inks. */
export const HOT = 200

/* The kept sheets the worn worlds are drawn from. Each lies as its star does, so that one sheet serves every place on an orbit: its first axis runs from the star's side outwards. */

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (from: number, to: number, v: number): number => {
  const t = clamp((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}

function cloudy(x: number, y: number, z: number, octaves: number, salt: number): number {
  let sum = 0
  let weight = 0.5
  let total = 0
  let scale = 1
  for (let k = 0; k < octaves; k++) {
    sum += weight * noise3(x * scale, y * scale, z * scale, salt + k * 977)
    total += weight
    weight /= 2
    scale *= 2
  }
  return sum / total
}

let curls: Uint8Array | null = null

/* Curls of gas, 0 to 255, that join at both ends. */
export function curlSheet(): Uint8Array {
  if (curls === null) {
    curls = new Uint8Array(CURL.w * CURL.h)
    for (let v = 0; v < CURL.h; v++) {
      for (let u = 0; u < CURL.w; u++) {
        curls[v * CURL.w + u] = 255 * smooth(0.25, 0.75, cloudy((u * CURL.cells) / CURL.w, (v * CURL.cells) / CURL.w, 0.5, CURL.octaves, CURL.seed))
      }
    }
  }
  return curls
}

/* Less gas than this is not drawn. */
export const GAS_LEAST = 6

export interface TailSheet {
  w: number
  h: number
  /* How much gas there is, 0 to 255, and the lines and columns between which there is any to be seen. */
  data: Uint8Array
  top: number
  foot: number
  start: number
  end: number
}

const tails = new Map<TailKind, TailSheet>()

function gasAt(look: TailLook, s: number, w: number): number {
  const d = Math.hypot(s, w)
  const bow = look.bow * Math.exp(-Math.max(0, d - 1) * 4) * (s < 0 ? 1 : Math.exp(-s))
  if (s < 0) {
    return bow
  }
  const across = (w - look.bend * s * s) / (look.wide + look.opens * s)
  const end = 1 - smooth(0.7, 1, s / look.long)
  return Math.max(bow, look.root * Math.exp(-across * across * 1.7) * Math.exp(-Math.max(0, s - 1) / look.fades) * end)
}

export function tailSheet(kind: TailKind): TailSheet {
  let sheet = tails.get(kind)
  if (sheet === undefined) {
    const look = TAIL[kind]
    const w = Math.ceil((look.long + TAIL_SHEET.from) * TAIL_SHEET.along)
    const h = 2 * TAIL_SHEET.half * TAIL_SHEET.across
    sheet = { w, h, data: new Uint8Array(w * h), top: h, foot: 0, start: w, end: 0 }
    for (let v = 0; v < h; v++) {
      for (let u = 0; u < w; u++) {
        const gas = 255 * clamp(gasAt(look, (u + 0.5) / TAIL_SHEET.along - TAIL_SHEET.from, (v + 0.5) / TAIL_SHEET.across - TAIL_SHEET.half))
        sheet.data[v * w + u] = gas
        if (gas > GAS_LEAST) {
          sheet.top = Math.min(sheet.top, v)
          sheet.foot = Math.max(sheet.foot, v + 1)
          sheet.start = Math.min(sheet.start, u)
          sheet.end = Math.max(sheet.end, u + 1)
        }
      }
    }
    tails.set(kind, sheet)
  }
  return sheet
}

export interface BallSheet {
  /* Points from side to side. */
  size: number
  /* How bright each point is, from `HOT` on a glowing crack; and how much of it is there. 0 to 255. */
  shade: Uint8Array
  cover: Uint8Array
}
export type BallKind = 'puff' | 'core'

type Point = [shade: number, cover: number]
type Paint = (x: number, y: number, z: number, d: number, out: Point) => void

const point: Point = [0, 0]
const SLOPE = 0.03

function paintRow({ size, shade, cover }: BallSheet, paint: Paint, v: number): void {
  const y = (2 * (v + 0.5)) / size - 1
  for (let u = 0; u < size; u++) {
    const x = (2 * (u + 0.5)) / size - 1
    const d = Math.hypot(x, y)
    if (d < 1) {
      paint(x, y, Math.sqrt(1 - d * d), d, point)
      shade[v * size + u] = point[0]
      cover[v * size + u] = 255 * point[1]
    }
  }
}

/* A ball of thin air: soft at its edge, in soft billows, brightest towards its star. */
const puffPaint = (salt: number): Paint => (x, y, z, d, out) => {
  const thick = clamp((1 - d) / (1 - PUFF_BALL.solid))
  const swirl = cloudy(x * 1.7 + 5, y * 1.7 + 5, z * 1.7 + 5, 4, salt) - 0.5
  const lit = smooth(-0.6, 1.15, 0.5 * z - 0.84 * x)
  out[0] = (HOT - 1) * clamp(lit * (0.9 + PUFF_BALL.billows * swirl) * (0.72 + 0.28 * thick))
  out[1] = Math.pow(thick, 0.8)
}

/* A ball of bare rock and metal: worn plains and broken heights, lit from its star, cracked and glowing where it is hottest. */
const corePaint = (salt: number): Paint => {
  const height = (x: number, y: number, z: number): number => cloudy(x * 1.9 + 5, y * 1.9 + 5, z * 1.9 + 5, 5, salt)
  return (x, y, z, d, out) => {
    const h = height(x, y, z)
    const slope = (height(x + SLOPE, y, z) - h) / SLOPE
    const lit = 0.42 * z - 0.86 * x
    const heat = CORE_BALL.crack * (lit - 0.1)
    const crack = lit > 0.25 ? Math.abs(cloudy(x * 1.3 + 11, y * 1.3 + 11, z * 1.3 + 11, 4, salt + 31) - 0.5) : 1
    out[0] = crack < heat ? HOT + 55 * clamp(1 - crack / heat) : (HOT - 1) * clamp(smooth(-0.2, 1.1, lit + 0.2 * slope) * (0.5 + 0.8 * h))
    out[1] = clamp((1 - d) * 60)
  }
}
interface Ball {
  small: BallSheet
  fine: BallSheet | null
  rows: number
  paint: Paint
}
const balls = new Map<string, Ball>()
const sheetOf = (size: number): BallSheet => ({ size, shade: new Uint8Array(size * size), cover: new Uint8Array(size * size) })

/* The ball of a world for one drawn `r` px wide from its middle: the same picture in few points until the fine one is done. */
export function ballSheet(kind: BallKind, m0: number, r: number): BallSheet {
  const key = `${kind}${m0}`
  let ball = balls.get(key)
  if (ball === undefined) {
    if (balls.size >= BALL_SHEET.most) {
      balls.delete(balls.keys().next().value ?? '')
    }
    const salt = hash32(Math.floor(m0 * 1e8), 0x62616c6c) >>> 0
    ball = { small: sheetOf(BALL_SHEET.small), fine: null, rows: 0, paint: kind === 'puff' ? puffPaint(salt) : corePaint(salt) }
    for (let v = 0; v < BALL_SHEET.small; v++) {
      paintRow(ball.small, ball.paint, v)
    }
    balls.set(key, ball)
  }
  if (r <= BALL_SHEET.finePx) {
    return ball.small
  }
  const made = ball
  const fine = (made.fine ??= sheetOf(BALL_SHEET.fine))
  if (made.rows < fine.size) {
    workWithin(() => {
      paintRow(fine, made.paint, made.rows++)
      return made.rows < fine.size
    })
  }
  return made.rows < fine.size ? made.small : fine
}
