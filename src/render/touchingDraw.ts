import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { GLOW_FULL_PX, HALO_FALL, MAP_W, RIM_PX, STAR_KINDS } from './closeStar.constants'
import { ballTable } from './ballTable'
import { detailOf, StarEdge } from './starEdge'
import { tonesOf } from './starTones'
import { TouchProfile } from './touchingProfile'
import { paintBall, paintNeck, paintPast, type TouchPen } from './touchingRuns'
import type { TouchBody } from './touchingShape'
import type { TouchCoat } from './touchingSkin'

/* Two stars that share one skin, at any size: each half is painted from its own star's map as a close star is, and only the neck between them is worked out by the outline (touchingProfile.ts). */

const TAU = 2 * Math.PI
const profile = new TouchProfile()
const edge = new StarEdge()
const litTo = new Float64Array(16)
const litA = new Float64Array(16)
const litB = new Float64Array(16)

export interface TouchView {
  time: number
  /* What names its rays: A's seed. */
  seed: number
  /* The share of its light that gets out, and of the body over what is drawn already. */
  glow?: number
  share?: number
}

/* A row of one ball: the pixels it covers, and those among them where the neck has begun. */
interface Span {
  from: number
  to: number
  neckFrom: number
  neckTo: number
}

const near: Span = { from: 0, to: -1, neckFrom: 0, neckTo: -1 }
const far: Span = { from: 0, to: -1, neckFrom: 0, neckTo: -1 }

/* `toward` 1 for A, whose neck lies along the line, and -1 for B. */
function spanInto(out: Span, { ux, uy, uz }: TouchBody, cx: number, y: number, r: number, pure: number, toward: number): void {
  const half = Math.sqrt(Math.max(0, r * r - y * y))
  out.from = Math.ceil(cx - half - 0.5)
  out.to = half === 0 ? out.from - 1 : Math.floor(cx + half - 0.5)
  out.neckFrom = out.to + 1
  out.neckTo = out.to
  /* Along the row the way to the other star is a wave of the angle round the ball. */
  const most = half * Math.hypot(ux, uz)
  const cos = (pure - y * uy * toward) / Math.max(1e-6, most)
  if (cos >= 1 || out.to < out.from) {
    return
  }
  const mid = Math.atan2(ux * toward, uz * toward)
  const wide = Math.acos(Math.max(-1, cos))
  const quarter = Math.PI / 2
  const [a, b] = [mid - wide, mid + wide]
  /* The far side of the ball is no part of the row, so a stretch round the back leaves its two ends. */
  if (b > TAU - quarter || a < quarter - TAU) {
    out.neckFrom = out.from
    return
  }
  if (b <= -quarter || a >= quarter) {
    return
  }
  out.neckFrom = Math.max(out.from, Math.floor(cx + half * Math.sin(Math.max(-quarter, a)) - 0.5))
  out.neckTo = Math.min(out.to, Math.ceil(cx + half * Math.sin(Math.min(quarter, b)) - 0.5))
}

/* The next pixel past the end of `run`, or none beyond `to`. */
function paintSpan(pen: TouchPen, span: Span, sun: 0 | 1, py: number, px: number, to: number): number {
  if (px >= span.neckFrom && px <= span.neckTo) {
    const end = Math.min(to, span.neckTo)
    paintNeck(pen, py, px, end)
    return end + 1
  }
  const end = Math.min(to, px < span.neckFrom ? span.neckFrom - 1 : span.to)
  paintBall(pen, sun, py, px, end)
  return end + 1
}

export function drawTouching(fb: Framebuffer, body: TouchBody, { kind, skins }: TouchCoat, { time, seed, glow = 1, share = 1 }: TouchView): void {
  const { ax, ay, bx, by, ra, rb, d, neck } = body
  const most = Math.max(ra, rb)
  const tones = tonesOf(kind)
  tones.prepare(most, time)
  edge.prepare({ kind, seed, spots: 0, oblate: 0 }, time)
  profile.prepare(body)
  const spread = HALO_FALL.plain + HALO_FALL.detail * detailOf(most)
  let reach = 0
  for (let k = 0; k < litTo.length; k++) {
    litTo[k] = Math.max(RIM_PX, most * edge.rayMost * spread * (1 - Math.sqrt((BAYER4[k] * HALO_FALL.thin) / HALO_FALL.steep)))
    litA[k] = (ra + litTo[k] + neck / 4) ** 2
    litB[k] = (rb + litTo[k] + neck / 4) ** 2
    reach = Math.max(reach, litTo[k] + neck / 4)
  }
  const pen: TouchPen = {
    fb, body, look: STAR_KINDS[kind], tones, edge, profile, table: ballTable(), skins, share, spread, litTo, litA, litB,
    turn: Math.round((-body.lon / TAU) * MAP_W) & (MAP_W - 1),
    light: (share < 1 ? 1 : 4) * glow * Math.min(1, GLOW_FULL_PX / most),
  }
  /* The star nearer to the eye hides the other, but for the neck. */
  const first = body.uz > 0 ? 1 : 0
  const [spanA, spanB] = first === 0 ? [near, far] : [far, near]
  const second = first === 0 ? 1 : 0
  const top = Math.max(0, Math.ceil(Math.min(ay - ra, by - rb) - reach - 0.5))
  const bottom = Math.min(fb.height - 1, Math.floor(Math.max(ay + ra, by + rb) + reach - 0.5))
  for (let py = top; py <= bottom; py++) {
    const ya = py + 0.5 - ay
    const yb = py + 0.5 - by
    const wideA = Math.sqrt(Math.max(0, (ra + reach) ** 2 - ya * ya))
    const wideB = Math.sqrt(Math.max(0, (rb + reach) ** 2 - yb * yb))
    const from = Math.max(0, Math.ceil(Math.min(wideA > 0 ? ax - wideA : bx, wideB > 0 ? bx - wideB : ax) - 0.5))
    const to = Math.min(fb.width - 1, Math.floor(Math.max(wideA > 0 ? ax + wideA : bx, wideB > 0 ? bx + wideB : ax) - 0.5))
    spanInto(spanA, body, ax, ya, ra, profile.pureA, 1)
    spanInto(spanB, body, bx, yb, rb, d - profile.pureB, -1)
    for (let px = from; px <= to; ) {
      if (px >= near.from && px <= near.to) {
        px = paintSpan(pen, near, first, py, px, to)
        continue
      }
      const toNear = px < near.from ? Math.min(to, near.from - 1) : to
      if (px >= far.from && px <= far.to) {
        px = paintSpan(pen, far, second, py, px, toNear)
        continue
      }
      const end = px < far.from ? Math.min(toNear, far.from - 1) : toNear
      paintPast(pen, py, px, end)
      px = end + 1
    }
  }
}
