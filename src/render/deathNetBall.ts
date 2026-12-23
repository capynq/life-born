import { BALL_NET } from './death.constants'
import { LAMP_STEP } from './deathCells'
import type { FlashLook } from './deathFlash'
import { noise3 } from './deathNoise'
import { strandRow, strandsAt } from './deathStrands'
import { BALL, BALL_EMIT, BALL_REACH, BOIL, LIT_SHARE, STRAND_COVER, STRAND_HEAT } from './deathPaint.constants'
import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'

const POINTS = BALL_NET + 1
const FIXED = 65536
/* Points off the ball count as no farther than this, to keep the sums small. */
const EDGE_MOST = 8
/* Per point of the net: how far out it lies on the torn ball, and how much hotter or cooler it boils. */
const edge = new Float32Array(POINTS * POINTS)
const boil = new Float32Array(POINTS * POINTS)
const edgeRow = new Float64Array(POINTS)
const heatRow = new Float64Array(POINTS)
const grids = new Int32Array(4)
const ramp = Uint8Array.from(BALL)
let strands = new Int32Array(0)

function boilNet(seed: number, time: number, heat: number): void {
  for (let j = 0; j < POINTS; j++) {
    const y = (j / BALL_NET - 0.5) * 2 * BALL_REACH
    for (let i = 0; i < POINTS; i++) {
      const x = (i / BALL_NET - 0.5) * 2 * BALL_REACH
      const q = Math.sqrt(x * x + y * y)
      const inv = q > 0 ? BOIL.edgeScale / q : 0
      const e = q / (1 + BOIL.torn * (noise3(x * inv, y * inv, time * BOIL.edgeRate, seed) - BOIL.tornAt))
      const wide = noise3(x * BOIL.wide, y * BOIL.wide, time, seed >>> BOIL.wideSeed) - BOIL.middle
      const fine = noise3(x * BOIL.fine, y * BOIL.fine, time, seed >>> BOIL.fineSeed) - BOIL.middle
      const at = j * POINTS + i
      edge[at] = e
      boil[at] = BOIL.coolest + heat * BOIL.hottest * (1 - BOIL.limb * e * e) + (wide * BOIL.wideDepth + fine * BOIL.fineDepth) * (BOIL.calm + (1 - BOIL.calm) * e)
    }
  }
}

/* The net at one row of the screen: where on the ball and how hot, at each of its points across. */
function netRow(y: number, toNet: number, lift: number): void {
  const v = Math.min(BALL_NET - 0.001, Math.max(0, y * toNet + BALL_NET / 2))
  const line = Math.floor(v) * POINTS
  const fy = v - Math.floor(v)
  for (let i = 0; i < POINTS; i++) {
    const at = line + i
    edgeRow[i] = FIXED * Math.min(EDGE_MOST, edge[at] + (edge[at + POINTS] - edge[at]) * fy)
    heatRow[i] = FIXED * (boil[at] + (boil[at + POINTS] - boil[at]) * fy + lift)
  }
}

/* The fireball close up: the same ball as drawBall, its boiling worked out on a net and read between the net's points, in whole numbers, so a ball that fills the view costs no more than a small one's. Every pixel is worked out and `gone` keeps what was there: that is quicker than a branch no processor can guess. */
export function drawNetBall(fb: Framebuffer, cx: number, cy: number, look: FlashLook, seed: number, time: number, gain: number): void {
  const { radius: r, heat, cooler } = look
  const cover = Math.min(1, look.cover)
  boilNet(seed, time, heat)
  const reach = Math.ceil(r * BALL_REACH)
  const top = (BALL.length - 1) * FIXED - 1
  const toNet = BALL_NET / (2 * BALL_REACH * r)
  const x0 = Math.max(-reach, -cx)
  const x1 = Math.min(reach, fb.width - 1 - cx)
  if (x1 < x0) {
    return
  }
  const { octaves, share } = strandsAt(r, seed)
  if (strands.length < fb.width) {
    strands = new Int32Array(fb.width)
  }
  const base = cover >= 1 ? FIXED : Math.round(cover * STRAND_COVER * FIXED)
  const along = Math.round(cover * (1 - STRAND_COVER) * 256)
  const heatAlong = Math.round(STRAND_HEAT * 256)
  const fray = Math.round(BOIL.fray)
  const firstCell = netCell(x0 * toNet + BALL_NET / 2)
  const lastCell = netCell(x1 * toNet + BALL_NET / 2)
  const y1 = Math.min(reach, fb.height - 1 - cy)
  const { pixels } = fb
  for (let y = Math.max(-reach, -cy); y <= y1; y++) {
    netRow(y, toNet, -cooler - STRAND_HEAT)
    strandRow(strands, octaves, share, x0, y, x1 - x0 + 1)
    for (let k = 0; k < 4; k++) {
      grids[k] = Math.round(BAYER4[(y & 3) * 4 + k] * FIXED)
    }
    const out = (y + cy) * fb.width + cx
    for (let cell = firstCell; cell <= lastCell; cell++) {
      if (edgeRow[cell] > FIXED && edgeRow[cell + 1] > FIXED) {
        continue
      }
      const start = (cell - BALL_NET / 2) / toNet
      const from = Math.max(x0, Math.ceil(start))
      const to = Math.min(x1, Math.ceil(start + 1 / toNet) - 1)
      const eStep = Math.round((edgeRow[cell + 1] - edgeRow[cell]) * toNet)
      const hStep = Math.round((heatRow[cell + 1] - heatRow[cell]) * toNet)
      let e = Math.round(edgeRow[cell] + (from - start) * eStep)
      let hot = Math.round(heatRow[cell] + (from - start) * hStep)
      for (let x = from; x <= to; x++, e += eStep, hot += hStep) {
        const grid = grids[x & 3]
        const strand = strands[x - x0] >> 8
        const gone = ((base + along * strand - grid) | ((FIXED - e) * fray - grid)) >> 31
        const t = Math.min(top, Math.max(0, hot + heatAlong * strand))
        const colour = ramp[(t >> 16) + ((grid - (t & (FIXED - 1))) >>> 31)]
        pixels[out + x] = (pixels[out + x] & gone) | (colour & ~gone)
      }
    }
  }
  lightBall(fb, cx, cy, r, toNet, LAMP_STEP * LAMP_STEP * LIT_SHARE * BALL_EMIT * heat * gain * cover)
}

function netCell(u: number): number {
  return Math.min(BALL_NET - 1, Math.max(0, Math.floor(u)))
}

/* The ball's light, one lamp for sixteen pixels. */
function lightBall(fb: Framebuffer, cx: number, cy: number, r: number, toNet: number, lit: number): void {
  const reach = Math.ceil(r * BALL_REACH)
  for (let y = Math.max(0, cy - reach) & -LAMP_STEP; y <= Math.min(fb.height - 1, cy + reach); y += LAMP_STEP) {
    const row = netCell((y - cy) * toNet + BALL_NET / 2) * POINTS
    for (let x = Math.max(0, cx - reach) & -LAMP_STEP; x <= Math.min(fb.width - 1, cx + reach); x += LAMP_STEP) {
      if (edge[row + netCell((x - cx) * toNet + BALL_NET / 2)] <= 1) {
        fb.emit(x, y, C.starYellow, lit)
      }
    }
  }
}
