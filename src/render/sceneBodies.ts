import { Flag, Kind } from '../sim/bodies'
import { ACCRETION } from '../config'
import type { Camera } from './camera'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { fillCircle } from './raster'
import { drawWhiteDwarf, motionTime } from './stars'
import { ambientAt } from './ambient'
import { drawLostWorld, drawMapStar, type MapStar } from './mapStar'
import { drawNeutronStar, neutronAxis, neutronPhase } from './neutronStar'
import { remnantBook } from './remnantBook'
import { neutronVersion } from './remnantLook'
import { holeFactsOf, neutronFactsOf } from './remnantFacts'
import { pairAt } from '../systems/pairDisplay'
import { holeAxis } from '../systems/holeAxis'
import type { MapHoles } from './sceneHoles'
import { focusDimFor, isBrightStar } from './sceneMath'
import { lodGrow } from './closeup'
import { discTone } from './closeHoleShade'
import { holeShadowPx } from './holeSize'
import type { SceneState } from './sceneState'
import type { BodyView } from './view'
import type { MemberYield } from './memberYield'
import { SWARM_KEEP } from './swarmSize.constants'
import type { SwarmStars } from './swarmStars'

const FAR_HALO_KEEP = 0.3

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
  hidden: Set<number>,
): void {
  hidden.clear()
  const realTime = state.realTime
  const focusStarId = state.focusStarId
  const hiddenId = state.close?.self !== undefined ? state.close.starId : undefined
  const grow = lodGrow(camera.zoom)
  const systemTime = state.systemTime ?? 0
  const star: MapStar = { seed: worldSeed, id: 0, sx: 0, sy: 0, zoom: camera.zoom, pair: null, dim: 1, haloDim: 1, lift: 0, realTime, systemTime, systemAlpha }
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
        star.id = starId
        star.sx = sx
        star.sy = sy
        star.pair = pair
        star.dim = dim
        star.haloDim = haloDim
        star.lift = farMix
        drawMapStar(fb, view, i, star)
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
        if (yields.hidesRemnant(id, sx, sy)) {
          hidden.add(id)
          break
        }
        drawWhiteDwarf(fb, sx, sy, view.age?.[i], grow)
        break
      }
      case Kind.NeutronStar: {
        const id = view.id ? view.id[i] : i
        const facts = neutronFactsOf(view, i)
        if (neutronVersion(facts) === 'quiet' && yields.hidesRemnant(id, sx, sy)) {
          hidden.add(id)
          break
        }
        drawNeutronStar(fb, sx, sy, grow, neutronAxis(id), remnantBook.neutron(id, facts, realTime, neutronPhase(id)), motionTime(realTime))
        break
      }
      case Kind.Planet:
        if (view.flags && view.flags[i] & Flag.Rogue) {
          const id = view.id ? view.id[i] : i
          if (yields.hidesLost(id, sx, sy)) {
            hidden.add(id)
            break
          }
          drawLostWorld(fb, view, i, id, sx, sy, camera.zoom, worldSeed, ambientAt(view.x[i], view.y[i], state.galaxies ?? [], camera.period))
        } else {
          fillCircle(fb, sx, sy, size, C.ocean)
        }
        break
      case Kind.BlackHole: {
        const id = view.id ? view.id[i] : i
        const shown = remnantBook.hole(id, holeFactsOf(view, i, holeAxis(worldSeed, id, state.time)), realTime)
        if (shown.jet > 0 || shown.torn > 0 || discTone(shown.lambda).on || !yields.hidesRemnant(id, sx, sy)) {
          holes.add(fb, sx, sy, holeShadowPx(view.radius[i], camera.zoom), shown)
        } else {
          hidden.add(id)
        }
        break
      }
      case Kind.Comet:
        fillCircle(fb, sx, sy, size, C.ice)
        break
    }
  }
}
