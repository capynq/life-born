import { CLOUD_FACTOR, type CloudLayer } from './cloudLayer'
import { B_CRIT, INCLINATION } from './closeHoleOrbit'
import { ARC_MIN, blankBent, bendInto, buildLens, type BentPoint, type HoleLens } from './closeHoleLens'
import { drawJet } from './closeHoleJet'
import { holeLadder, LENS_BAND, rungIndexFor, type HoleLadder } from './closeHoleLadder'
import { discTone, drawCore, shadeDisc } from './closeHoleShade'
import { buildHoleTable, type HoleTable } from './closeHoleTable'
import type { Framebuffer } from './framebuffer'
import { blankGas, setGas } from './holeGas'
import { drawFarLight, drawFarStars, drawSmallArcs, type SkyFrame } from './holeSky'
import { blankTorn, drawTails, planeAngle, setTorn } from './holeTorn'
import { RAMP } from './palette'
import { ease01 } from './remnantPaint'

/* One black hole renderer for the map, the close-up and the card portrait, drawn at its true radius in pixels (holeSize). The shadow and photon ring are analytic at any radius, at least a pixel, and are the whole look of a small or crowded-out hole; the disc and jets keep the true radius, under a pixel too. From LENS_BAND[0] the lens look dithers in: the lensed disc, sampled from the next rung of the shared size ladder, the jets and a torn star's gas. A quiet hole shows the bent sky instead: arcs round the rim while it is small, and from SKY_BAND the far light and stars that sky() draws under everything.
   view() (or draw()) is called each frame before bending point sources, then draw(): a torn star's tails, the shadow and photon ring, the back jet, the lensed disc, the front jet, and the dim haze of a wind. */

export const DEFAULT_AXIS = -Math.PI / 2
const HAZE_BAND: readonly [number, number] = [6, 12]
/* Shadow radii over which the arcs of a small quiet hole give way to the sky bent round a big one. */
export const SKY_BAND: readonly [number, number] = [6, 11]
const CACHE_SIZES = 8
const MIN_SHADOW_PX = 0.05
const LENS_STEP = 0.25
const WIND = { gain: 0.22, sigmaM: 18, tint: [0.55, 0.62, 1] as const }
const DIM_STEP = 1.6
const DIM_FLOOR = 1
const DIM_KEEP = 0.3

export interface HoleView {
  cx: number
  cy: number
  shadowPx: number
  inclination?: number
}

function bandShare(radiusPx: number, band: readonly [number, number]): number {
  return Math.min(1, Math.max(0, (radiusPx - band[0]) / (band[1] - band[0])))
}

/* shadowPx: shadow radius in art pixels (b_crit = 3 sqrt 3 M; the close-up frames it at 24). lambda: signed Eddington
   ratio, FrameData.feed: |lambda| sets brightness, the sign the sense (+: counter-clockwise seen from the +axis end, so
   with the axis up the left side approaches). axis: screen angle (radians, y down) of the +axis end, the one tipped
   toward the viewer; default up. jet, torn, wind: 0..1; tornAngle: the screen angle the torn star came from. time: wall seconds. */
export interface HoleLook extends HoleView {
  lambda: number
  time: number
  axis?: number
  jet?: number
  wind?: number
  torn?: number
  tornAngle?: number
  lens?: boolean
}

interface SizeEntry {
  size: number
  inclination: number
  table: HoleTable
  lens: HoleLens
}

interface LensEntry {
  size: number
  lens: HoleLens
}

export class CloseHole {
  readonly stats = holeLadder.stats
  readonly ladder: HoleLadder = holeLadder
  private readonly bent: BentPoint = blankBent()
  private readonly entries: SizeEntry[] = []
  private readonly lenses: LensEntry[] = []
  private readonly gas = blankGas()
  private readonly arm = blankTorn()
  private current: HoleLens | null = null
  private lensRadius = 0
  private cx = 0
  private cy = 0

  view(v: HoleView): void {
    this.cx = Math.round(v.cx)
    this.cy = Math.round(v.cy)
    this.lensRadius = v.shadowPx
    this.current = null
  }

  tableFor(shadowPx: number, inclination = INCLINATION): HoleTable {
    return this.exactEntry(Math.max(1, Math.round(shadowPx)), inclination).table
  }

  lensFor(shadowPx: number): HoleLens {
    return this.lensAt(shadowPx)
  }

  bendPoint(x: number, y: number): BentPoint {
    const b = this.bent
    if (this.current === null && this.lensRadius > 0) {
      this.current = this.lensAt(this.lensRadius)
    }
    if (this.current === null) {
      b.count = 1
      b.x0 = x
      b.y0 = y
      b.arc0 = 0
      b.gain0 = 1
      b.dim0 = 1
      return b
    }
    bendInto(this.current, x - this.cx, y - this.cy, b)
    b.x0 += this.cx
    b.y0 += this.cy
    b.x1 += this.cx
    b.y1 += this.cy
    return b
  }

  plotStar(fb: Framebuffer, x: number, y: number, color: number): void {
    const b = this.bendPoint(Math.floor(x) + 0.5, Math.floor(y) + 0.5)
    const c0 = dimmed(color, b.dim0)
    if (c0 >= 0) {
      plotArc(fb, this.cx, this.cy, b.x0, b.y0, b.arc0, c0)
    }
    const c1 = b.count > 1 ? dimmed(color, b.dim1) : -1
    if (c1 >= 0) {
      plotArc(fb, this.cx, this.cy, b.x1, b.y1, b.arc1, c1)
    }
  }

  /* The bent sky of a quiet hole, drawn right after the starfield and under everything else. */
  sky(fb: Framebuffer, look: HoleLook): void {
    const share = ease01(SKY_BAND[0], SKY_BAND[1], look.shadowPx) * (1 - discTone(look.lambda).share)
    if (share <= 0) {
      return
    }
    this.view(look)
    const f = this.skyFrame(look, share)
    drawFarLight(fb, f)
    drawFarStars(fb, this.lensAt(look.shadowPx), f)
  }

  draw(fb: Framebuffer, haze: CloudLayer | null, look: HoleLook): void {
    this.view(look)
    const { cx, cy } = this
    const r = Math.max(MIN_SHADOW_PX, look.shadowPx)
    const core = Math.max(1, r)
    const inclination = look.inclination ?? INCLINATION
    const axis = look.axis ?? DEFAULT_AXIS
    const cos = Math.cos(axis - DEFAULT_AXIS)
    const sin = Math.sin(axis - DEFAULT_AXIS)
    const sense = look.lambda < 0 ? -1 : 1
    const tone = discTone(look.lambda)
    const sinI = Math.sin(inclination)
    const scale = r / B_CRIT
    const share = look.lens === false ? 0 : bandShare(r, LENS_BAND)
    const torn = share * Math.min(1, look.torn ?? 0)
    const jet = share * Math.min(1, Math.max(0, look.jet ?? 0))
    const tornAngle = torn > 0 ? planeAngle(look.tornAngle ?? 0, axis - DEFAULT_AXIS) : 0
    if (torn > 0) {
      setTorn(this.arm, tornAngle, look.time)
      drawTails(fb, { cx, cy, shadowPx: r, cos, sin, sense, angle: tornAngle, time: look.time, strength: torn })
    }
    drawCore(fb, core, { cx, cy, cos, sin, sense, scale: core / B_CRIT, sinI, tone, time: look.time })
    const beam = { cx, cy, ux: Math.cos(axis), uy: Math.sin(axis), scale, shadowPx: r, strength: jet, time: look.time }
    if (jet > 0) {
      drawJet(fb, beam, false)
    }
    if (tone.on && share > 0) {
      setGas(this.gas, look.time, sense, r, tone)
      shadeDisc(fb, this.discFor(r, inclination), { cx, cy, cos, sin, sense, tone, gas: this.gas, shadowPx: r, share, torn: torn > 0 ? this.arm : null, tornShare: torn })
    }
    if (jet > 0) {
      drawJet(fb, beam, true)
    }
    const arcs = (1 - ease01(SKY_BAND[0], SKY_BAND[1], r)) * (1 - tone.share)
    if (arcs > 0) {
      drawSmallArcs(fb, this.skyFrame(look, arcs))
    }
    const windShare = bandShare(core, HAZE_BAND) * Math.min(1, look.wind ?? 0)
    if (haze !== null && windShare > 0) {
      haze.depositBlob(cx / CLOUD_FACTOR, cy / CLOUD_FACTOR, (WIND.sigmaM * scale) / CLOUD_FACTOR, WIND.tint[0], WIND.tint[1], WIND.tint[2], WIND.gain * windShare)
    }
  }

  private skyFrame(look: HoleLook, share: number): SkyFrame {
    return { cx: this.cx, cy: this.cy, shadowPx: look.shadowPx, axis: look.axis ?? DEFAULT_AXIS, time: look.time, share }
  }

  /* The disc table a hole of this radius samples: the next rung of the shared ladder (the nearest built one while a deferred ladder is still filling), or a table of its own size for an off-default inclination. */
  private discFor(r: number, inclination: number): HoleTable {
    if (inclination !== INCLINATION) {
      return this.exactEntry(Math.max(1, Math.round(r)), inclination).table
    }
    const index = rungIndexFor(r)
    this.ladder.want(index + 1)
    return this.ladder.best(index).table
  }

  private lensAt(shadowPx: number): HoleLens {
    const size = Math.max(1, Math.round(shadowPx / LENS_STEP) * LENS_STEP)
    const hit = this.lenses.findIndex((x) => x.size === size)
    if (hit >= 0) {
      const found = this.lenses[hit]
      this.lenses.splice(hit, 1)
      this.lenses.push(found)
      return found.lens
    }
    const entry = { size, lens: buildLens(size) }
    this.lenses.push(entry)
    if (this.lenses.length > CACHE_SIZES) {
      this.lenses.shift()
    }
    return entry.lens
  }

  private exactEntry(size: number, inclination: number): SizeEntry {
    const hit = this.entries.findIndex((x) => x.size === size && x.inclination === inclination)
    if (hit >= 0) {
      const found = this.entries[hit]
      this.entries.splice(hit, 1)
      this.entries.push(found)
      return found
    }
    const t0 = performance.now()
    const entry = { size, inclination, table: buildHoleTable(size, inclination), lens: buildLens(size) }
    this.stats.lastBuildMs = performance.now() - t0
    this.stats.builds++
    this.entries.push(entry)
    if (this.entries.length > CACHE_SIZES) {
      this.entries.shift()
    }
    return entry
  }
}

/* One step down the space ramp per factor DIM_STEP of lost light; an image pushed below the ramp's DIM_FLOOR is dropped.
   Colours off the space ramp keep their index while the image keeps at least DIM_KEEP of its light. */
function dimmed(color: number, dim: number): number {
  const steps = dim >= 1 ? 0 : Math.round(Math.log(1 / dim) / Math.log(DIM_STEP))
  if (steps === 0) {
    return color
  }
  const at = RAMP.space.indexOf(color as (typeof RAMP.space)[number])
  if (at < 0) {
    return dim >= DIM_KEEP ? color : -1
  }
  return at - steps >= DIM_FLOOR ? RAMP.space[at - steps] : -1
}

function plotArc(fb: Framebuffer, cx: number, cy: number, x: number, y: number, arc: number, color: number): void {
  if (arc < ARC_MIN) {
    fb.set(x, y, color)
    return
  }
  const dx = x - cx
  const dy = y - cy
  const rho = Math.hypot(dx, dy)
  const psi = Math.atan2(dy, dx)
  const steps = Math.ceil(2 * arc)
  for (let k = 0; k <= steps; k++) {
    const a = psi + ((k / steps) * 2 - 1) * (arc / rho)
    fb.set(cx + rho * Math.cos(a), cy + rho * Math.sin(a), color)
  }
}
