import { Flag, Kind } from '../sim/bodies'
import { dwarfSurfaceLook, starSurfaceLook } from '../render/closeStarLook'
import { whiteDwarfTempK } from '../render/closeRemnant'
import type { DiscPhase } from '../render/closeSelfTypes'
import { holePictureKey, holePortraitRadius, renderHolePortrait, type HolePicture } from '../render/holePortrait'
import { neutronPictureKey, neutronPortraitRadius, renderNeutronPortrait, type NeutronPicture } from '../render/neutronPortrait'
import { motionStill, motionTime } from '../render/stars'
import type { RogueKind } from '../render/smallBodies'
import { gatheredOf, starSizePx } from '../render/starSize'
import { STAR_SIZE } from '../render/star.constants'
import { artCanvas, PORTRAIT_ART } from './artUnit'
import { renderCometPortrait } from './cometPortrait'
import { renderGasPortrait } from './gasPortrait'
import type { CometLook } from '../render/cometBody'
import type { PlateLook } from '../render/plateShell'
import { paintPairPaths, pairSpotsOf, pairWayOf, type PairTurn } from './pairPortrait'
import { paintTouchPicture, touchKey, touchReady, touchRoom, type TouchPicture } from './touchingPortrait'
import { paintPlates, swarmKey } from './swarmPortrait'
import { CORE_SHARE } from '../render/swarmSize.constants'
import { SWARM_COMPANION_MIN, SWARM_FRAME_SHARE, SWARM_PAIR_GAP, SWARM_PAIR_TILT, SWARM_TWIN_FILL } from './swarmPortrait.constants'
import type { StarMarks } from '../render/rare/markBook'
import { markedRadius, marksKey } from './markedStar'
import { loneOf, paintDisced, paintLostWorld, paintPairSoot, paintStar, type StarFace } from './starFace'

export const STAR_PORTRAIT_ART = 48
/* The info card's portrait (LB-127): the same look at more art pixels, every length scaled from the 48-pixel frame. */
export const CARD_STAR_ART = PORTRAIT_ART
/* Radii in the 48-pixel frame: a star's by its mass as on the map, a giant's, a dead star's, a lost world's, and a young star's with the disc round it in view. */
const STAR_RADIUS = { least: 7, perPx: 2.2 } as const
const GIANT_RADIUS = 16
const DWARF_RADIUS = 5
const ROGUE_RADIUS = 11
const YOUNG_RADIUS = 4.4

export type StarPortraitKind = 'star' | 'giant' | 'white' | 'neutron' | 'black' | 'rogue' | 'comet' | 'gas'

export interface StarLook {
  kind: StarPortraitKind
  radius: number
  /* A star's or a white dwarf's face, as its close-up draws it. */
  face?: StarFace
  /* What a lost world is made of. */
  rogue?: RogueKind
  /* A black hole's or a neutron star's own picture, as the map and the close-up draw it. */
  hole?: HolePicture
  neutron?: NeutronPicture
  /* A binary's companion (LB-127), drawn beside this star in the same frame at its own size and colour; `close` for a pair in one shared envelope, drawn touching; `inside` for a pair close enough to share one swarm; with `turn` both stand where they are on their paths; with `touch` they are one body that shares a skin. */
  pair?: { look: StarLook; close: boolean; inside?: boolean; turn?: PairTurn; touch?: TouchPicture | undefined }
  /* The plates of its swarm, which the star is drawn inside (swarmPortrait.ts). */
  swarm?: PlateLook
  /* A comet's card picture (LB-129): drawn by drawCometBody, not by this file. */
  comet?: CometLook & { key: number }
  /* A gas cloud's id, which its shape comes from (gasPortrait.ts). */
  gas?: number
}

/* The gap between a pair's two stars and the frame's margin, in art pixels of the 48-pixel frame. */
const PAIR_GAP = 5
const PAIR_MARGIN = 3
const PAIR_TILT = 0.3

const REMNANT_FPS = 12
const REMNANT_START_S = 1.1
const YOUNG_PULSAR: NeutronPicture = { axis: -1.9, shown: { hot: 1, nebula: 0, beam: 1, loops: 1, fan: 0, ring: 0, wings: 0, cool: 2, phase: 2.2 } }

export interface StarFacts {
  id: number
  omega: number
  disc: DiscPhase | null
  marks?: StarMarks | undefined
}

const PLAIN: StarFacts = { id: 0, omega: 0, disc: null }

/* The look of a body's card portrait (a hole's and a neutron star's are drawn by their own renderers, small enough that their light fits the frame): the surface, spots and flattening its close-up has, a star's size by its mass, a white dwarf's colour by its cooling. Without an age a star is grown. */
export function starLook(kind: number, flags: number, mass: number, age?: number, lambda = 0, facts: StarFacts = PLAIN): StarLook {
  const { id, omega, disc, marks } = facts
  if (kind === Kind.Dust) {
    return { kind: 'gas', radius: 0, gas: id }
  }
  if (kind === Kind.Planet) {
    return { kind: 'rogue', radius: ROGUE_RADIUS, rogue: 'rock' }
  }
  if (kind === Kind.WhiteDwarf) {
    return { kind: 'white', radius: DWARF_RADIUS, face: { surface: dwarfSurfaceLook(id, whiteDwarfTempK(age ?? 0)), mass, disc: null, gathered: 1 } }
  }
  if (kind === Kind.NeutronStar) {
    return neutronLook(YOUNG_PULSAR)
  }
  if (kind === Kind.BlackHole) {
    return holeLook({ lambda, jet: 0, torn: 0, tornAngle: 0 })
  }
  const giant = (flags & Flag.Giant) !== 0
  const surface = starSurfaceLook({ id, mass, giant, omega, age, carbon: marks !== undefined && marks.soot > 0.5 })
  const face = { surface, lone: loneOf(id, surface), mass, disc: giant ? null : disc, gathered: gatheredOf(age ?? Infinity), marks }
  if (giant) {
    return { kind: 'giant', radius: GIANT_RADIUS, face }
  }
  const own = STAR_RADIUS.least + STAR_RADIUS.perPx * (starSizePx(mass) - STAR_SIZE.least)
  const young = face.disc === null ? own : YOUNG_RADIUS
  return { kind: 'star', radius: young + (own - young) * face.gathered, face }
}

export function holeLook(hole: HolePicture): StarLook {
  return { kind: 'black', radius: holePortraitRadius(hole), hole }
}

export function neutronLook(neutron: NeutronPicture): StarLook {
  return { kind: 'neutron', radius: neutronPortraitRadius(neutron), neutron }
}

/* `art` is the frame's size in pixels; lengths in the look are for a 48-pixel frame and scale with it. A binary draws both stars side by side on a slight tilt, the pair shrunk together when it would not fit. */
export function renderStar(look: StarLook, px: Uint8ClampedArray, art: number = STAR_PORTRAIT_ART, time = REMNANT_START_S): void {
  px.fill(0)
  if (look.kind === 'comet' && look.comet !== undefined) {
    renderCometPortrait(look.comet, px, art)
    return
  }
  if (look.gas !== undefined) {
    renderGasPortrait(look.gas, px, art)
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
  const lone = look.face?.lone ?? null
  if (pair === undefined && look.face !== undefined && lone !== null) {
    paintDisced(look.face, lone, px, art, look.radius * k)
    return
  }
  if (pair === undefined) {
    paintBody(look, px, art, centre, centre, markedRadius(look.radius, look.face?.marks, k) * k)
    return
  }
  const rA = look.radius
  const rB = pair.look.radius
  if (pair.touch !== undefined) {
    paintTouchPicture(pair.touch, rA, rB, wayOf(pair), px, art, touchRoom(art, k))
    return
  }
  if (pair.turn !== undefined) {
    const at = pairSpotsOf(pair.turn, rA, rB, art, k)
    paintPairPaths(pair.turn, rA, rB, px, art, k)
    if (look.face !== undefined) {
      paintPairSoot(look.face, px, art, at.ax, at.ay, at.ra, { dx: at.bx - at.ax, dy: at.by - at.ay })
    }
    if (pair.look.face !== undefined) {
      paintPairSoot(pair.look.face, px, art, at.bx, at.by, at.rb, { dx: at.ax - at.bx, dy: at.ay - at.by })
    }
    paintBody(pair.look, px, art, at.bx, at.by, at.rb, false)
    paintBody(look, px, art, at.ax, at.ay, at.ra, false)
    return
  }
  const between = rA + rB + (pair.close ? -0.5 * Math.min(rA, rB) : PAIR_GAP)
  const s = k * Math.min(1, (STAR_PORTRAIT_ART - 2 * PAIR_MARGIN) / (between + rA + rB))
  const offA = ((between + rB - rA) / 2) * s
  const offB = between * s - offA
  const ux = Math.cos(PAIR_TILT)
  const uy = -Math.sin(PAIR_TILT)
  paintBody(pair.look, px, art, centre + ux * offB, centre + uy * offB, rB * s)
  paintBody(look, px, art, centre - ux * offA, centre - uy * offA, rA * s)
}

/* A swarmed star fills the frame with its plates, as its close-up does; a close companion stands inside them with it, any other outside at its size against the star's. */
function renderSwarmed(look: StarLook, swarm: PlateLook, px: Uint8ClampedArray, art: number, k: number): void {
  const centre = art / 2
  const { pair } = look
  const full = SWARM_FRAME_SHARE * art
  if (pair?.inside === true && pair.touch !== undefined) {
    const { touch, look: b } = pair
    paintPlates(swarm, px, art, centre, centre, full, (SWARM_TWIN_FILL * full) / 2, () => paintTouchPicture(touch, look.radius, b.radius, wayOf(pair), px, art, SWARM_TWIN_FILL * full))
    return
  }
  if (pair?.inside === true) {
    const s = (SWARM_TWIN_FILL * full) / (look.radius + pair.look.radius)
    const [offA, offB] = [pair.look.radius * s, look.radius * s]
    const way = pair.turn === undefined ? -PAIR_TILT : pairWayOf(pair.turn)
    const [ux, uy] = [Math.cos(way), Math.sin(way)]
    paintPlates(swarm, px, art, centre, centre, full, look.radius * s, () => {
      paintBody(pair.look, px, art, centre + ux * offB, centre + uy * offB, pair.look.radius * s)
      paintBody(look, px, art, centre - ux * offA, centre - uy * offA, look.radius * s)
    }, { ax: -ux * offA, ay: -uy * offA, bx: ux * offB, by: uy * offB, r: pair.look.radius * s })
    return
  }
  if (pair === undefined) {
    paintPlates(swarm, px, art, centre, centre, full, full * CORE_SHARE, () => paintBody(look, px, art, centre, centre, full * CORE_SHARE))
    return
  }
  const beside = Math.max(SWARM_COMPANION_MIN * k, (full * CORE_SHARE * pair.look.radius) / Math.max(look.radius, pair.look.radius))
  const ux = Math.cos(SWARM_PAIR_TILT)
  const width = full + beside + (full + beside + SWARM_PAIR_GAP * k) * ux
  const s = Math.min(1, (art - 2 * k) / width)
  const [R, r] = [full * s, beside * s]
  const [ax, ay] = [k + R, art - k - R]
  const reach = R + r + SWARM_PAIR_GAP * k * s
  paintBody(pair.look, px, art, ax + ux * reach, ay - ux * reach, r)
  paintPlates(swarm, px, art, ax, ay, R, R * CORE_SHARE, () => paintBody(look, px, art, ax, ay, R * CORE_SHARE))
}

function paintBody(look: StarLook, px: Uint8ClampedArray, art: number, cx: number, cy: number, radius: number, soot = true): void {
  if (look.rogue !== undefined) {
    paintLostWorld(look.rogue, px, art, radius)
  } else if (look.face !== undefined) {
    paintStar(look.face, px, art, cx, cy, radius, soot)
  }
}

const wayOf = ({ turn }: NonNullable<StarLook['pair']>): number | undefined => (turn === undefined ? undefined : pairWayOf(turn))

/* A pair is drawn anew when one of its stars has moved by a pixel. */
function turnKey(look: StarLook, art: number): string {
  const { pair } = look
  if (pair?.touch !== undefined) {
    return `|${touchKey(pair.touch, wayOf(pair) ?? 0)}`
  }
  if (pair?.turn === undefined) {
    return ''
  }
  if (look.swarm !== undefined) {
    return pair.inside === true ? `|${pairWayOf(pair.turn)}` : ''
  }
  const at = pairSpotsOf(pair.turn, look.radius, pair.look.radius, art, art / STAR_PORTRAIT_ART)
  return `|${at.ax},${at.ay},${at.bx},${at.by}${pair.turn.flow ? 'f' : ''}`
}

function faceKey({ face, rogue, radius }: StarLook): string {
  return face === undefined ? `${rogue ?? ''}` : `${face.surface.kind}|${face.surface.seed}|${face.surface.spots}|${Math.round(face.surface.oblate * 64)}|${face.disc ?? ''}|${Math.round(radius * 4)}|${marksKey(face.marks)}|${face.lone?.step ?? ''}${face.shared === true ? 's' : ''}`
}

export class StarPortrait {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly image: ImageData
  private readonly art: number
  private key = ''
  /* The pair drawn last as one body, by its id. */
  private joined = -1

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
    this.canvas.addEventListener('contextrestored', () => this.ctx.putImageData(this.image, 0, 0))
  }

  /* The next show draws, whatever was drawn before. */
  forget(): void {
    this.key = ''
    this.joined = -1
  }

  /* False while it is still being made, a slice each time it is asked: two that share a skin stand side by side until that skin is there, and one body keeps the skin it had. */
  show(look: StarLook, realTime?: number): boolean {
    const { pair } = look
    const touch = pair?.touch
    if (pair === undefined || touch === undefined || touchReady(touch)) {
      this.joined = touch?.id ?? -1
      this.paint(look, realTime)
      return true
    }
    if (touch.id !== this.joined) {
      this.paint({ ...look, pair: { ...pair, touch: undefined } }, realTime)
    }
    return false
  }

  /* A black hole or a neutron star moves here as it does on the map, a dozen pictures a second, and stands still when the map does. */
  private paint(look: StarLook, realTime: number | undefined): void {
    const at = realTime === undefined ? REMNANT_START_S : motionTime(realTime)
    const time = motionStill() ? motionTime(at) : Math.floor(at * REMNANT_FPS) / REMNANT_FPS
    const remnant = look.hole !== undefined ? `${holePictureKey(look.hole)}|${time}` : look.neutron !== undefined ? `${neutronPictureKey(look.neutron)}|${time}` : ''
    const pair = look.pair === undefined ? '' : `${faceKey(look.pair.look)}|${look.pair.close ? 1 : 0}${look.pair.inside === true ? 1 : 0}${turnKey(look, this.art)}`
    const key = `${look.kind}${look.gas ?? ''}|${remnant === '' ? faceKey(look) : ''}|${swarmKey(look.swarm)}|${remnant}|${pair}|${look.comet === undefined ? '' : `${look.comet.key}|${Math.round(look.comet.tailX * 8)}|${Math.round(look.comet.tailY * 8)}|${Math.round(Math.log2(look.comet.rAU + 1) * 8)}`}`
    if (key === this.key) {
      return
    }
    this.key = key
    renderStar(look, this.image.data, this.art, time)
    this.ctx.putImageData(this.image, 0, 0)
  }
}
