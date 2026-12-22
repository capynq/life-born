import { Flag, Kind } from '../sim/bodies'
import { GIANT_TEMP_K, limbDarkeningOf } from '../render/closeStarLook'
import { rampFor } from '../render/closeStar'
import { whiteDwarfTempK } from '../render/closeRemnant'
import { holePictureKey, holePortraitRadius, renderHolePortrait, type HolePicture } from '../render/holePortrait'
import { neutronPictureKey, neutronPortraitRadius, renderNeutronPortrait, type NeutronPicture } from '../render/neutronPortrait'
import { motionTime } from '../render/stars'
import { C } from '../render/palette'
import { colourSuns } from '../systems/star'
import { starTempK } from '../systems/spin'
import { artCanvas, PORTRAIT_ART } from './artUnit'
import { renderCometPortrait } from './cometPortrait'
import type { CometLook } from '../render/cometBody'
import type { PlateLook } from '../render/plateShell'
import { paintPlates, swarmKey } from './swarmPortrait'
import { CORE_SHARE } from '../render/swarmSize.constants'
import { SWARM_COMPANION_MIN, SWARM_FRAME_SHARE, SWARM_PAIR_GAP, SWARM_PAIR_TILT, SWARM_TWIN_FILL } from './swarmPortrait.constants'
import { bayer, paletteRgb, put, rampColour, speckle } from './portraitPaint'

export const STAR_PORTRAIT_ART = 48
/* The info card's portrait (LB-127): the same look at more art pixels, every length scaled from the 48-pixel frame. */
export const CARD_STAR_ART = PORTRAIT_ART
const GRANULE = 4
const GRANULE_DEPTH = 0.16
const DIM = 0.3
const SURFACE_LEVEL = 0.82
const WHITE_DWARF_LEVEL = 0.64
const ROGUE_RAMP = [C.abyss, C.deep, C.slate, C.steel] as const
const ROGUE_LEVEL = 0.7
const ROGUE_LIMB = 0.55
const ROGUE_RADIUS = 12

export type StarPortraitKind = 'star' | 'giant' | 'white' | 'neutron' | 'black' | 'rogue' | 'comet'

export interface StarLook {
  kind: StarPortraitKind
  tempK: number
  radius: number
  /* A black hole's or a neutron star's own picture, as the map and the close-up draw it. */
  hole?: HolePicture
  neutron?: NeutronPicture
  /* A binary's companion (LB-127), drawn beside this star in the same frame at its own size and colour; `close` for a pair in one shared envelope, drawn touching; `inside` for a pair close enough to share one swarm. */
  pair?: { look: StarLook; close: boolean; inside?: boolean }
  /* The plates of its swarm, which the star is drawn inside (swarmPortrait.ts). */
  swarm?: PlateLook
  /* A comet's card picture (LB-129): drawn by drawCometBody, not by this file. */
  comet?: CometLook & { key: number }
}

/* The gap between a pair's two stars and the frame's margin, in art pixels of the 48-pixel frame. */
const PAIR_GAP = 3
const PAIR_MARGIN = 3
const PAIR_TILT = 0.3

const REMNANT_FPS = 12
const REMNANT_START_S = 1.1
const YOUNG_PULSAR: NeutronPicture = { axis: -1.9, shown: { hot: 1, nebula: 0, beam: 1, loops: 1, fan: 0, ring: 0, wings: 0, cool: 2, phase: 2.2 } }

/* The look of a body's card portrait (a hole's and a neutron star's are drawn by their own renderers, small enough that their light fits the frame), from the same temperature and colour ramp its close-up uses: a star's map-dot temperature (a giant's fixed 3,500 K), a white dwarf's cooling by age, a rogue planet's cold night-side globe. */
export function starLook(kind: number, flags: number, mass: number, age = 0, lambda = 0): StarLook {
  if (kind === Kind.Planet) {
    return { kind: 'rogue', tempK: 0, radius: ROGUE_RADIUS }
  }
  if (kind === Kind.WhiteDwarf) {
    return { kind: 'white', tempK: Math.round(whiteDwarfTempK(age)), radius: 3 }
  }
  if (kind === Kind.NeutronStar) {
    return neutronLook(YOUNG_PULSAR)
  }
  if (kind === Kind.BlackHole) {
    return holeLook({ lambda, jet: 0, torn: 0, tornAngle: 0 })
  }
  const suns = colourSuns(mass)
  if ((flags & Flag.Giant) !== 0) {
    return { kind: 'giant', tempK: GIANT_TEMP_K, radius: 16 }
  }
  return { kind: 'star', tempK: Math.round(starTempK(mass)), radius: 9 + 2 * Math.min(suns, 2) }
}

export function holeLook(hole: HolePicture): StarLook {
  return { kind: 'black', tempK: 0, radius: holePortraitRadius(hole), hole }
}

export function neutronLook(neutron: NeutronPicture): StarLook {
  return { kind: 'neutron', tempK: 0, radius: neutronPortraitRadius(neutron), neutron }
}

export function blackbody(tempK: number): [number, number, number] {
  const t = tempK / 100
  const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.133)
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.1 : 288.1 * Math.pow(t - 60, -0.0755)
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305
  return [r, g, b].map((c) => Math.min(255, Math.max(0, Math.round(c)))) as [number, number, number]
}

/* Smooth cell noise in 0..1 over GRANULE-pixel cells: the granulation that a larger portrait has the pixels to show. */
function granule(x: number, y: number): number {
  const gx = x / GRANULE
  const gy = y / GRANULE
  const x0 = Math.floor(gx)
  const y0 = Math.floor(gy)
  const fx = gx - x0
  const fy = gy - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const top = speckle(x0, y0) + (speckle(x0 + 1, y0) - speckle(x0, y0)) * sx
  const bottom = speckle(x0, y0 + 1) + (speckle(x0 + 1, y0 + 1) - speckle(x0, y0 + 1)) * sx
  return top + (bottom - top) * sy
}

/* `art` is the frame's size in pixels; lengths in the look are for a 48-pixel frame and scale with it. A frame larger than 48 adds the granulation and the dwarf's limb, which 48 pixels cannot hold. A binary draws both stars side by side on a slight tilt, the pair shrunk together when it would not fit. */
export function renderStar(look: StarLook, px: Uint8ClampedArray, art: number = STAR_PORTRAIT_ART, time = REMNANT_START_S): void {
  px.fill(0)
  if (look.kind === 'comet' && look.comet !== undefined) {
    renderCometPortrait(look.comet, px, art)
    return
  }
  const k = art / STAR_PORTRAIT_ART
  const centre = art / 2
  if (look.hole !== undefined) {
    renderHolePortrait(px, art, look.radius * k, look.hole, time)
    return
  }
  if (look.neutron !== undefined) {
    renderNeutronPortrait(px, art, look.radius * k, look.neutron, time)
    return
  }
  if (look.swarm !== undefined) {
    renderSwarmed(look, look.swarm, px, art, k)
    return
  }
  const pair = look.pair
  if (pair === undefined) {
    paintBody(look, px, art, centre, centre, look.radius * k, k)
    return
  }
  const rA = look.radius
  const rB = pair.look.radius
  const between = rA + rB + (pair.close ? -0.5 * Math.min(rA, rB) : PAIR_GAP)
  const s = k * Math.min(1, (STAR_PORTRAIT_ART - 2 * PAIR_MARGIN) / (between + rA + rB))
  const offA = ((between + rB - rA) / 2) * s
  const offB = between * s - offA
  const ux = Math.cos(PAIR_TILT)
  const uy = -Math.sin(PAIR_TILT)
  paintBody(pair.look, px, art, centre + ux * offB, centre + uy * offB, rB * s, s)
  paintBody(look, px, art, centre - ux * offA, centre - uy * offA, rA * s, s)
}

/* A swarmed star fills the frame with its plates, as its close-up does; a close companion stands inside them with it, any other outside at its size against the star's. */
function renderSwarmed(look: StarLook, swarm: PlateLook, px: Uint8ClampedArray, art: number, k: number): void {
  const centre = art / 2
  const { pair } = look
  const full = SWARM_FRAME_SHARE * art
  if (pair?.inside === true) {
    const s = (SWARM_TWIN_FILL * full) / (look.radius + pair.look.radius)
    const [offA, offB] = [pair.look.radius * s, look.radius * s]
    const [ux, uy] = [Math.cos(PAIR_TILT), -Math.sin(PAIR_TILT)]
    paintPlates(swarm, px, art, centre, centre, full, look.radius * s, () => {
      paintBody(pair.look, px, art, centre + ux * offB, centre + uy * offB, pair.look.radius * s, k)
      paintBody(look, px, art, centre - ux * offA, centre - uy * offA, look.radius * s, k)
    }, { ax: -ux * offA, ay: -uy * offA, bx: ux * offB, by: uy * offB, r: pair.look.radius * s })
    return
  }
  if (pair === undefined) {
    paintPlates(swarm, px, art, centre, centre, full, full * CORE_SHARE, () => paintBody(look, px, art, centre, centre, full * CORE_SHARE, k))
    return
  }
  const beside = Math.max(SWARM_COMPANION_MIN * k, (full * CORE_SHARE * pair.look.radius) / Math.max(look.radius, pair.look.radius))
  const ux = Math.cos(SWARM_PAIR_TILT)
  const width = full + beside + (full + beside + SWARM_PAIR_GAP * k) * ux
  const s = Math.min(1, (art - 2 * k) / width)
  const [R, r] = [full * s, beside * s]
  const [ax, ay] = [k + R, art - k - R]
  const reach = R + r + SWARM_PAIR_GAP * k * s
  paintBody(pair.look, px, art, ax + ux * reach, ay - ux * reach, r, k)
  paintPlates(swarm, px, art, ax, ay, R, R * CORE_SHARE, () => paintBody(look, px, art, ax, ay, R * CORE_SHARE, k))
}

function paintBody(look: StarLook, px: Uint8ClampedArray, art: number, cx: number, cy: number, radius: number, k: number): void {
  const fine = k > 1
  const ramp = rampFor(look.tempK)
  const giant = look.kind === 'giant'
  const limbU = limbDarkeningOf(look.tempK, giant)
  for (let y = 0; y < art; y++) {
    for (let x = 0; x < art; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const d = Math.hypot(dx, dy)
      const i = (y * art + x) * 4
      if (look.kind === 'star' || look.kind === 'giant') {
        const R = radius
        if (d < R) {
          const mu = Math.sqrt(1 - (d / R) * (d / R))
          const grain = speckle(x, y) > 0.84 ? 0.86 : 1
          const cells = fine ? 1 - GRANULE_DEPTH * (granule(x, y) - 0.5) * (giant ? 2 : 1) : 1
          put(px, i, rampColour(ramp, (1 - limbU * (1 - mu)) * SURFACE_LEVEL * grain * cells, x, y), 1)
        } else if (d < R + 5 * k) {
          const halo = (1 - (d - R) / (5 * k)) ** 2 * DIM * 0.6
          put(px, i, paletteRgb(ramp[ramp.length - 2]), halo * (bayer(x, y) > 0.5 ? 1 : 0.6))
        }
      } else if (look.kind === 'white') {
        const edge = paletteRgb(ramp[ramp.length - 2])
        if (d < radius) {
          const limb = fine ? 1 - 0.25 * (d / radius) ** 2 : 1
          put(px, i, rampColour(ramp, SURFACE_LEVEL * WHITE_DWARF_LEVEL * limb, x, y), 1)
        } else if (d < 9 * k) {
          put(px, i, edge, (1 - (d - radius) / (9 * k - radius)) ** 2 * DIM * 0.7)
        }
      } else if (look.kind === 'rogue') {
        if (d < radius) {
          const mu = Math.sqrt(1 - (d / radius) ** 2)
          const cells = fine ? 1 - GRANULE_DEPTH * (granule(x * 0.7, y * 0.7) - 0.5) * 2 : 1
          put(px, i, rampColour(ROGUE_RAMP, ROGUE_LEVEL * (1 - ROGUE_LIMB * (1 - mu)) * cells, x, y), 1)
        }
      }
    }
  }
}

export class StarPortrait {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly image: ImageData
  private readonly art: number
  private key = ''

  /* `art` is the frame's size in art pixels, shown at the HUD's unit: the card's portrait, or a smaller picture (the Saved list's). */
  constructor(art: number = CARD_STAR_ART) {
    this.art = art
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'star-portrait'
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Star portrait')
    artCanvas(this.canvas, this.art)
    const ctx = this.canvas.getContext('2d')
    if (ctx === null) {
      throw new Error('2d canvas unavailable')
    }
    this.ctx = ctx
    this.image = ctx.createImageData(this.art, this.art)
  }

  /* The next show draws, whatever was drawn before. */
  forget(): void {
    this.key = ''
  }

  /* A black hole or a neutron star moves here as it does on the map, a dozen pictures a second, and stands still when the map does. */
  show(look: StarLook, realTime = REMNANT_START_S): void {
    const time = motionTime(Math.floor(realTime * REMNANT_FPS) / REMNANT_FPS)
    const remnant = look.hole !== undefined ? `${holePictureKey(look.hole)}|${time}` : look.neutron !== undefined ? `${neutronPictureKey(look.neutron)}|${time}` : ''
    const pair = look.pair === undefined ? '' : `${look.pair.look.kind}|${look.pair.look.tempK}|${look.pair.look.radius}|${look.pair.close ? 1 : 0}${look.pair.inside === true ? 1 : 0}`
    const key = `${look.kind}|${look.tempK}|${remnant === '' ? look.radius : ''}|${swarmKey(look.swarm)}|${remnant}|${pair}|${look.comet === undefined ? '' : `${look.comet.key}|${Math.round(look.comet.tailX * 8)}|${Math.round(look.comet.tailY * 8)}|${Math.round(Math.log2(look.comet.rAU + 1) * 8)}`}`
    if (key === this.key) {
      return
    }
    this.key = key
    renderStar(look, this.image.data, this.art, time)
    this.ctx.putImageData(this.image, 0, 0)
  }
}
