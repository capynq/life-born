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
import { drawGhosts, strayAt } from './strays'
import type { SwarmStars } from './swarmStars'
import { loneDiscOf } from './birthDisc/loneBook'
import { drawLoneDisc, drawStarlitBall, type LoneAt } from './birthDisc/loneDraw'
import { lostWorldPx } from './smallBodies'
import { starDiscs } from './starDisc'

const FAR_HALO_KEEP = 0.3
/* The share of its glow a star that is not of the lit galaxy gives up. Its disc stays whole: thinned out it would be a grid of holes. */
const STAND_BACK = 0.8

/* The bodies whose stars a close-up keeps on screen where they truly are (LB-136): the scene draws them ahead of a world's close scene, so its worlds pass over them, and leaves them out of the pass after it. A pair is one body here, both its stars drawn or left out together (LB-137). */
export function hostStarsOf(close: SceneState['close']): readonly number[] {
  return close === undefined ? [] : [close.starId]
}

/* Where the body with no star being drawn is; one object, as every star in view passes here each frame. */
const lone: LoneAt = { x: 0, y: 0, r: 0, zoom: 0 }

function placeLone(x: number, y: number, r: number, zoom: number): void {
  lone.x = x
  lone.y = y
  lone.r = r
  lone.zoom = zoom
}

/* A world with no star, placed by `placeLone`, between the halves of its disc. */
function drawLost(fb: Framebuffer, view: BodyView, i: number, id: number, camera: Camera, state: SceneState, worldSeed: number): void {
  drawLoneDisc(fb, id, lone, 'far')
  drawLostWorld(fb, view, i, id, lone.x, lone.y, camera.zoom, worldSeed, ambientAt(view.x[i], view.y[i], state.galaxies ?? [], camera.period))
  drawStarlitBall(fb, id, lone, state.systemTime ?? 0, state.loneRig)
  drawLoneDisc(fb, id, lone, 'near')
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
  standBack: (id: number) => number,
  holes: MapHoles,
  yields: MemberYield,
  swarms: SwarmStars,
  hidden: Set<number>,
  only?: readonly number[],
): void {
  if (only === undefined) {
    hidden.clear()
  }
  const realTime = state.realTime
  const focusStarId = state.focusStarId
  /* A close-up's own stars are not among the rest: a star or remnant draws itself close up, and a world's hosts are drawn alone ahead of the scene (`only`). */
  const closeStars = only === undefined ? hostStarsOf(state.close) : []
  const grow = lodGrow(camera.zoom)
  const systemTime = state.systemTime ?? 0
  const star: MapStar = { seed: worldSeed, id: 0, sx: 0, sy: 0, zoom: camera.zoom, pair: null, dim: 1, haloDim: 1, lift: 0, realTime, systemTime, systemAlpha }
  if (only === undefined && view.pairs?.gone !== undefined) {
    drawGhosts(fb, view.pairs.gone, 0, 0, camera, realTime)
  }
  for (let i = 0; i < view.count; i++) {
    const kind = view.kind[i]
    if (kind === Kind.Dust || kind === Kind.DarkMatter || kind === Kind.Probe || kind === Kind.Halo) {
      continue
    }
    if (view.id !== undefined && closeStars.includes(view.id[i])) {
      continue
    }
    if (only !== undefined && !only.includes(view.id?.[i] ?? -1)) {
      continue
    }
    /* The chosen one stays: a mark never goes round nothing. */
    const lod = starAlpha < 1 && kind !== Kind.Star && view.id?.[i] !== focusStarId ? starAlpha : 1
    if (lod <= 0) {
      continue
    }
    if (lod < 1 && kind !== Kind.Star && lod <= bayer(Math.floor(camera.worldToScreenX(view.x[i])), Math.floor(camera.worldToScreenY(view.y[i])))) {
      continue
    }
    const stray = strayAt(view, i)
    const sx = camera.worldToScreenX(view.x[i] + (stray?.dx ?? 0))
    const sy = camera.worldToScreenY(view.y[i] + (stray?.dy ?? 0))
    if (stray !== undefined && stray.ghosts.length > 0) {
      drawGhosts(fb, stray.ghosts, view.x[i], view.y[i], camera, realTime)
    }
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
        const pair = view.pairs?.of(starId)?.pair ?? pairAt(worldSeed, view, i, starId)
        const haloDim = (1 - farMix * (1 - FAR_HALO_KEEP)) * (1 - standBack(starId) * STAND_BACK)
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
        placeLone(sx, sy, loneDiscOf(starId) === null ? 0 : starDiscs(view, i, camera.zoom, worldSeed, pair).a * grow, camera.zoom)
        drawLoneDisc(fb, starId, lone, 'far', dim)
        drawMapStar(fb, view, i, star)
        drawLoneDisc(fb, starId, lone, 'near', dim)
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
          placeLone(sx, sy, lostWorldPx(view, i, id, worldSeed, camera.zoom), camera.zoom)
          drawLost(fb, view, i, id, camera, state, worldSeed)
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
