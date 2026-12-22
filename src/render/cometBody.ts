import { moonBasePx } from './closeup'
import { cometActivity, drawCometHead, dustSide, headTailPx } from './cometHead'
import { drawCometTails } from './cometTails'
import { drawNucleus, nucleusShapeOf, type NucleusShape } from './cometNucleus'
import type { Framebuffer } from './framebuffer'
import { ditherPick } from './dither'
import { C } from './palette'
import { put } from './planetPrimitives'
import { planetRadiusPx } from './planetGeometry'
import { emitDisc } from './raster'

/* What the sim knows about a comet that the picture may use: `shape` the nucleus' 32-bit seed, `sizeKm` its diameter, `rAU` its distance from the star now, (`tailX`, `tailY`) the unit vector away from the star, `tier` 3 (a big comet) or 4 (a giant one). */
export interface CometLook {
  shape: number
  sizeKm: number
  rAU: number
  tailX: number
  tailY: number
  tier: number
}

export interface CometLight {
  x: number
  y: number
}

const EARTH_RADIUS_KM = 6371
const HEAD_ONLY_PX = 1.2
const CORE_GONE_PX = 6
const COMA_BASE = 1.4
const COMA_GROW = 2.6
const COMA_ALPHA = 0.8
const COMA_SHIFT = 0.35
const COMA_GLOW = 0.2
const TAIL_GROW = 26
const GAS_WIDTH = 0.12
const TAIL_ROOT = 0.6
const TAIL_CAP_SCREENS = 1.2
const JET_FROM = 0.45
const JET_MIN_PX = 6
const JET_SPREAD = 1.4
const JET_ALPHA = 0.8

/* The comet's size on the map at Z0, by the moons' rule: the radius in Earths against an Earth-sized planet's dot, so a 300 km nucleus is as small as a small moon and the close-up grows it past Z0 like any body. */
export function cometBasePx(sizeKm: number): number {
  return moonBasePx(planetRadiusPx(1), sizeKm / 2 / EARTH_RADIUS_KM, 1)
}

let cachedSeed = -1
let cachedShape: NucleusShape | null = null

function shapeOf(seed: number): NucleusShape {
  if (cachedShape === null || cachedSeed !== seed) {
    cachedShape = nucleusShapeOf(seed)
    cachedSeed = seed
  }
  return cachedShape
}

/* A level from 0 to 1 on a ramp of dark-to-bright palette steps, dithered between neighbours; the lowest step is dithered over what is already there, so a faint glow never paints a box. */
function rampPut(fb: Framebuffer, x: number, y: number, ramp: readonly number[], level: number): void {
  if (level <= 0) {
    return
  }
  const v = Math.min(1, level) * ramp.length
  const i = Math.floor(v)
  const t = v - i
  if (i === 0) {
    put(fb, x, y, ramp[0], t)
  } else if (i >= ramp.length) {
    fb.set(x, y, ramp[ramp.length - 1])
  } else {
    fb.set(x, y, ditherPick(ramp[i - 1], ramp[i], t, x, y))
  }
}

const COMA_RAMP = [C.navy, C.teal, C.cyan, C.ice] as const

/* The coma: a soft dithered glow round the nucleus, pushed a little down the tail, ice at the middle to navy at the edge, grown with the activity and absent on a frozen comet. */
function drawComa(fb: Framebuffer, cx: number, cy: number, tx: number, ty: number, coma: number, act: number): void {
  if (act <= 0 || coma < 1) {
    return
  }
  const mx = cx + tx * coma * COMA_SHIFT
  const my = cy + ty * coma * COMA_SHIFT
  const reach = Math.ceil(coma) + 1
  const x0 = Math.max(0, Math.round(mx) - reach)
  const x1 = Math.min(fb.width - 1, Math.round(mx) + reach)
  const y0 = Math.max(0, Math.round(my) - reach)
  const y1 = Math.min(fb.height - 1, Math.round(my) + reach)
  const strength = COMA_ALPHA * Math.pow(act, 0.7)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - mx, y + 0.5 - my) / coma
      if (d < 1) {
        rampPut(fb, x, y, COMA_RAMP, strength * (1 - d) * (1 - d))
      }
    }
  }
  emitDisc(fb, cx, cy, coma * 0.7, C.ice, COMA_GLOW * act)
}

/* Jets: a few short bright streaks off the lit side, at seeded angles round the star's direction, once the comet is awake and the nucleus big enough to show them. */
function drawJets(fb: Framebuffer, cx: number, cy: number, r: number, lx: number, ly: number, act: number, shape: NucleusShape): void {
  if (act < JET_FROM || r < JET_MIN_PX) {
    return
  }
  const on = (act - JET_FROM) / (1 - JET_FROM)
  const base = Math.atan2(ly, lx)
  const length = r * (0.35 + 0.45 * on)
  for (const j of shape.jets) {
    const a = base + j * JET_SPREAD
    const ux = Math.cos(a)
    const uy = Math.sin(a)
    for (let s = r * 0.85; s < r * 0.85 + length; s += 0.7) {
      const f = (s - r * 0.85) / length
      put(fb, cx + ux * s, cy + uy * s, f < 0.3 ? C.ice : C.cyan, JET_ALPHA * on * (1 - f))
    }
  }
}

/* The one place a comet's inside is drawn (LB-129 P2), by the same size rule as every body: under HEAD_ONLY_PX the system view's head; then a nucleus that grows from a lit disc to a seeded, pitted, two-lobed body (cometNucleus.ts), inside a coma that grows as `rAU` falls, with a dust fan and, near the star, an ion streak away from it and jets off the lit side. The head's bright cross (without its tail) is laid over the growing nucleus and fades out by CORE_GONE_PX, so there is no pop in size or brightness. `radiusPx` is the nucleus' mean radius, `light` the unit vector toward the star. */
export function drawCometBody(fb: Framebuffer, cx: number, cy: number, radiusPx: number, look: CometLook, light: CometLight): void {
  const act = cometActivity(look.rAU)
  const least = headTailPx(look.rAU, look.tier)
  const tails = { tx: look.tailX, ty: look.tailY, act, side: dustSide(look.shape) }
  if (radiusPx < HEAD_ONLY_PX) {
    drawCometTails(fb, Math.round(cx), Math.round(cy), { ...tails, length: least, root: 0, gas: 0 })
    drawCometHead(fb, cx, cy, look.tier, look.rAU, 1)
    return
  }
  const grown = Math.min(1, (radiusPx - HEAD_ONLY_PX) / (CORE_GONE_PX - HEAD_ONLY_PX))
  const shape = shapeOf(look.shape)
  const coma = radiusPx * (COMA_BASE + COMA_GROW * act) + 1
  const length = Math.min(TAIL_CAP_SCREENS * Math.max(fb.width, fb.height), Math.max(least, radiusPx * TAIL_GROW * act))
  drawCometTails(fb, Math.round(cx), Math.round(cy), { ...tails, length, root: coma * TAIL_ROOT * grown, gas: radiusPx * GAS_WIDTH })
  drawComa(fb, cx, cy, look.tailX, look.tailY, coma, act * grown)
  drawNucleus(fb, cx, cy, radiusPx, shape, light.x, light.y)
  drawJets(fb, cx, cy, radiusPx, light.x, light.y, act, shape)
  if (radiusPx < CORE_GONE_PX) {
    drawCometHead(fb, cx, cy, look.tier, look.rAU, 1 - grown)
  }
}
