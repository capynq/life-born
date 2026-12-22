import { Flag, Kind } from '../sim/bodies'
import { ACCRETION } from '../config'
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
import { focusDimFor, isBrightStar, SYSTEM_PAIR_MIN_ALPHA } from './sceneMath'
import { lodGrow } from './closeup'
import { LOD_TABLES } from './lod'
import { holeShadowPx } from './holeSize'
import type { SceneState } from './sceneState'
import type { BodyView } from './view'
import type { MemberYield } from './memberYield'
import { SWARM_KEEP } from './swarmSize.constants'
import type { SwarmStars } from './swarmStars'

const FAR_HALO_KEEP = 0.3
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
  yields: MemberYield,
  swarms: SwarmStars,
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
        const starMass = view.mass ? view.mass[i] : ACCRETION.starMass
        if (swarms.drew(starId)) {
          break
        }
        const swarm = swarms.of(starId)
        const yielded = swarm >= SWARM_KEEP ? 0 : yields.modeOf(starId, sx, sy, starMass)
        if (yielded !== 0) {
          if (yielded === 1) {
            yields.drawDim(fb, sx, sy, starMass)
          }
          break
        }
        const dim = focusDimFor(starId, focusStarId) === 1 ? 1 : starDim
        const farMix = starAlpha < 1 && !isBrightStar(view, i) ? 1 - starAlpha : 0
        const pair = pairAt(worldSeed, view, i, starId)
        const haloDim = 1 - farMix * (1 - FAR_HALO_KEEP)
        const plated = swarm > 0 && swarms.draw(fb, view, i, starId, sx, sy, camera.zoom, state, systemAlpha, dim, haloDim)
        if (plated) {
          break
        }
        if (pair !== null && systemAlpha >= SYSTEM_PAIR_MIN_ALPHA) {
          drawPairSuns(fb, sx, sy, camera.zoom, pair, size, realTime, starId, systemTime, dim, grow)
        } else if (pair !== null) {
          drawPairDot(fb, sx, sy, size, pair, realTime, starId, dim)
        } else if (view.flags && view.flags[i] & Flag.Giant) {
          drawGiant(fb, sx, sy, size, view.life ? view.life[i] : 0, realTime, starId, dim, grow)
        } else {
          drawStar(fb, sx, sy, size, view.mass ? view.mass[i] : ACCRETION.starMass, realTime, starId, dim, view.mass ? view.mass[i] : ACCRETION.starMass, grow, dim * haloDim, farMix)
        }
        if (farMix === 0 && state.tint?.has(starId)) {
          tintMarks.push(Math.floor(sx), Math.floor(sy))
        }
        break
      }
      case Kind.WhiteDwarf: {
        const id = view.id ? view.id[i] : i
        if (swarms.drew(id) || (swarms.of(id) > 0 && swarms.draw(fb, view, i, id, sx, sy, camera.zoom, state, systemAlpha, focusDimFor(id, focusStarId) === 1 ? 1 : starDim))) {
          break
        }
        drawWhiteDwarf(fb, sx, sy)
        if (grow > LOD_TABLES.whiteDwarf.disc) {
          fillCircle(fb, sx, sy, grow, C.white)
        }
        break
      }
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
