import { Flag, Kind } from '../sim/bodies'
import { MIN_MEMBERS } from '../galaxies/cluster'
import type { Galaxy } from '../galaxies/tracker'
import { ACCRETION } from '../config'
import { CLOUD_FACTOR, type CloudLayer } from './cloudLayer'
import { shiftedTint } from './opening'
import type { Camera } from './camera'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { fillCircle, fillRect, ring } from './raster'
import { drawGiant, drawPulsar, drawQuietNeutron, drawStar, drawWhiteDwarf } from './stars'
import { rotationNow } from '../systems/spin'
import { drawPairDot, drawPairSuns } from './pairs'
import { pairAt } from '../systems/pairDisplay'
import { holeAxis } from '../systems/holeAxis'
import type { MapHoles } from './sceneHoles'
import { fadeSet, focusDimFor, isBrightStar, SYSTEM_PAIR_MIN_ALPHA } from './sceneMath'
import { lodGrow } from './closeup'
import { LOD_TABLES } from './lod'
import { holeShadowPx } from './holeSize'
import type { SceneState } from './sceneState'
import type { BodyView } from './view'

export const GLOW_GAIN = 0.8
export const GLOW_MASS_REF = 200
export const GLOW_MIN_SIGMA_PX = 1.5
export const GLOW_RADIUS_SCALE = 0.5
const FAR_HALO_KEEP = 0.3
const GLOW_CUTOFF_SIGMA = 2
const GLOW_DOT_MAX_SIGMA = 40
const WARM_WHITE: readonly number[] = [1, 0.92, 0.8]
const BLUER_WHITE: readonly number[] = [0.86, 0.93, 1]
const ROGUE_CORE_COLOR = C.ice
const ROGUE_RING_COLOR = C.slate
const ROGUE_RING_DENSITY = 0.5
const ROGUE_RING_INNER_PX = 2.5
const ROGUE_RING_OUTER_PX = 3.5
const ROGUE_DISC_PX = 1.75

function drawRogue(fb: Framebuffer, sx: number, sy: number): void {
  fillRect(fb, Math.round(sx) - 1, Math.round(sy) - 1, 2, 2, ROGUE_CORE_COLOR)
  ring(fb, sx, sy, ROGUE_RING_INNER_PX, ROGUE_RING_OUTER_PX, ROGUE_RING_COLOR, ROGUE_RING_DENSITY)
}

export function drawGlows(fb: Framebuffer, galaxies: readonly Galaxy[], camera: Camera, mix: number, clouds: CloudLayer | null, redshift?: number): void {
  for (let k = 0; k < galaxies.length; k++) {
    const g = galaxies[k]
    if (g.count < MIN_MEMBERS || g.established === false) {
      continue
    }
    const cx = camera.worldToScreenX(g.cx)
    const cy = camera.worldToScreenY(g.cy)
    const sigma = Math.max(GLOW_MIN_SIGMA_PX, g.radius * camera.zoom * GLOW_RADIUS_SCALE)
    const amount = mix * GLOW_GAIN * Math.log1p(g.stellarMass / GLOW_MASS_REF)
    const base = g.morph === 'ELLIPTICAL' ? WARM_WHITE : BLUER_WHITE
    if (clouds !== null) {
      const tint = redshift === undefined ? base : shiftedTint(base, Math.hypot(g.cx - camera.x, g.cy - camera.y), redshift)
      clouds.depositBlob(cx / CLOUD_FACTOR, cy / CLOUD_FACTOR, sigma / CLOUD_FACTOR, tint[0], tint[1], tint[2], amount)
    } else {
      dotGlow(fb, cx, cy, sigma, amount)
    }
  }
}

function dotGlow(fb: Framebuffer, cx: number, cy: number, sigma: number, amount: number): void {
  const s = Math.min(sigma, GLOW_DOT_MAX_SIGMA)
  const reach = GLOW_CUTOFF_SIGMA * s
  const x0 = Math.max(0, Math.floor(cx - reach))
  const x1 = Math.min(fb.width - 1, Math.ceil(cx + reach))
  const y0 = Math.max(0, Math.floor(cy - reach))
  const y1 = Math.min(fb.height - 1, Math.ceil(cy + reach))
  const inv = 1 / (2 * s * s)
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx
      const p = Math.min(1, amount * Math.exp(-(dx * dx + dy * dy) * inv))
      if (p > 0) {
        fadeSet(fb, x, y, C.starPale, p)
      }
    }
  }
}

/* A neutron star beams only while the sim says it is a pulsar (its period under the death line of its field); a view without spin columns keeps the old always-beaming look. */
export function beamsAt(view: BodyView, i: number): boolean {
  if (view.rot === undefined || view.rotAge === undefined || view.mass === undefined || view.age === undefined) {
    return true
  }
  return rotationNow(Kind.NeutronStar, view.mass[i], view.age[i], 0, view.rot[i], view.rotAge[i]).pulsar
}

export function drawBodies(
  fb: Framebuffer,
  view: BodyView,
  camera: Camera,
  state: SceneState,
  starDim: number,
  systemAlpha: number,
  starAlpha: number,
  worldSeed: number,
  tintMarks: number[],
  holes: MapHoles,
): void {
  const realTime = state.realTime
  const focusStarId = state.focusStarId
  const hiddenId = state.close?.self !== undefined ? state.close.starId : undefined
  const grow = lodGrow(camera.zoom)
  const systemTime = state.systemTime ?? 0
  for (let i = 0; i < view.count; i++) {
    const kind = view.kind[i]
    if (kind === Kind.Dust || kind === Kind.DarkMatter || kind === Kind.Probe || kind === Kind.Halo) {
      continue
    }
    if (hiddenId !== undefined && view.id !== undefined && view.id[i] === hiddenId) {
      continue
    }
    const lod = starAlpha < 1 && kind !== Kind.Star ? starAlpha : 1
    if (lod <= 0) {
      continue
    }
    if (lod < 1 && kind !== Kind.Star && lod <= bayer(Math.floor(camera.worldToScreenX(view.x[i])), Math.floor(camera.worldToScreenY(view.y[i])))) {
      continue
    }
    const sx = camera.worldToScreenX(view.x[i])
    const sy = camera.worldToScreenY(view.y[i])
    const size = Math.max(1, view.radius[i] * camera.zoom)
    switch (kind) {
      case Kind.Star: {
        const starId = view.id ? view.id[i] : i
        const dim = focusDimFor(starId, focusStarId) === 1 ? 1 : starDim
        const farMix = starAlpha < 1 && !isBrightStar(view, i) ? 1 - starAlpha : 0
        const pair = pairAt(worldSeed, view, i, starId)
        if (pair !== null && systemAlpha >= SYSTEM_PAIR_MIN_ALPHA) {
          drawPairSuns(fb, sx, sy, camera.zoom, pair, size, realTime, starId, systemTime, dim, grow)
        } else if (pair !== null) {
          drawPairDot(fb, sx, sy, size, pair, realTime, starId, dim)
        } else if (view.flags && view.flags[i] & Flag.Giant) {
          drawGiant(fb, sx, sy, size, view.life ? view.life[i] : 0, realTime, starId, dim, grow)
        } else {
          drawStar(fb, sx, sy, size, view.mass ? view.mass[i] : ACCRETION.starMass, realTime, starId, dim, view.mass ? view.mass[i] : ACCRETION.starMass, grow, dim * (1 - farMix * (1 - FAR_HALO_KEEP)), farMix)
        }
        if (farMix === 0 && state.tint?.has(starId)) {
          tintMarks.push(Math.floor(sx), Math.floor(sy))
        }
        break
      }
      case Kind.WhiteDwarf:
        drawWhiteDwarf(fb, sx, sy)
        if (grow > LOD_TABLES.whiteDwarf.disc) {
          fillCircle(fb, sx, sy, grow, C.white)
        }
        break
      case Kind.NeutronStar:
        if (beamsAt(view, i)) {
          drawPulsar(fb, sx, sy, view.id ? view.id[i] : i, realTime)
        } else {
          drawQuietNeutron(fb, sx, sy)
        }
        if (grow > LOD_TABLES.neutron.disc) {
          fillCircle(fb, sx, sy, grow, C.ice)
        }
        break
      case Kind.Planet:
        if (view.flags && view.flags[i] & Flag.Rogue) {
          const discPx = ROGUE_DISC_PX * grow
          if (discPx < ROGUE_RING_OUTER_PX) {
            drawRogue(fb, sx, sy)
          }
          if (grow > 1) {
            fillCircle(fb, sx, sy, discPx, ROGUE_RING_COLOR)
          }
        } else {
          fillCircle(fb, sx, sy, size, C.ocean)
        }
        break
      case Kind.BlackHole: {
        holes.add(fb, sx, sy, holeShadowPx(view.radius[i], camera.zoom), view.feed ? view.feed[i] : 0, view.holeJet ? view.holeJet[i] === 1 : false, holeAxis(worldSeed, view.id ? view.id[i] : i, state.time))
        break
      }
      case Kind.Comet:
        fillCircle(fb, sx, sy, size, C.ice)
        break
    }
  }
}
