import { ACCRETION, ART_SCALE } from '../config'
import { Flag } from '../sim/bodies'
import { systemOfStar, type SystemSpec } from '../systems'
import { livingIsB, pairAt } from '../systems/pairDisplay'
import { WD_BASE_PX } from './closeRemnant'
import { systemViewAlpha, type Camera } from './camera'
import { lodGrow } from './closeup'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { drawPairStars } from './pairDraw'
import { emptyPlaces } from '../systems/pairOrbit'
import { pairNowOf, pairStarsOf, placeDiscs } from './pairNow'
import type { PairReach } from './pairMotion'
import { hasLayout, layoutOf } from './plateLattice'
import { drawPlates, type PlateLook } from './plateShell'
import { LAYOUTS_A_DRAW, NEAR_PUMP_MS, SPECS_KEPT } from './plates.constants'
import { PLATE_TABLES } from './plateTables'
import { fillCircle, rampCircle } from './raster'
import { focusDimFor, otherStarDim, SYSTEM_PAIR_MIN_ALPHA } from './sceneMath'
import type { ActiveSystem, BodyMarker, SceneState, SystemRoster } from './sceneState'
import { giantMostPx } from './starSize'
import { drawGiant, drawStar, drawWhiteDwarf, starCorePx } from './stars'
import { DERELICT_FLUX_CUT, PLATED_FROM, SWARM_FLUX_CUT } from './swarmSize.constants'
import { swarmBasePx, swarmCorePx, swarmedDiscs, swarmRadiusPx, swarmTone } from './swarmSize'
import { strayAt } from './strays'
import type { CivScene, SwarmLook } from './territoryScene'
import type { BodyView } from './view'

const NONE: ReadonlyMap<number, SwarmLook> = new Map()
const places = emptyPlaces()
const reach: PairReach = { a: 0, b: 0 }

/* The share of a star's halo that gets past its plates. */
export function swarmGlow(look: Pick<PlateLook, 'swarm' | 'hue'>): number {
  return 1 - (look.hue < 0 ? DERELICT_FLUX_CUT : SWARM_FLUX_CUT) * Math.min(1, look.swarm)
}

/* The plates of a star's swarm as a scene shows them: in its holder's hue, a derelict's grey, laid out from the star's own body id and turned by the civ clock. */
export function plateLookOf(civ: Pick<CivScene, 'swarmHue' | 'swarmSpin'>, starId: number, swarm: SwarmLook, tone: number): PlateLook {
  return { swarm: swarm.swarm, hue: swarm.civ < 0 ? -1 : (civ.swarmHue.get(swarm.civ) ?? 0), seed: starId, spin: civ.swarmSpin, tone }
}

function offScreen(fb: Framebuffer, sx: number, sy: number, r: number): boolean {
  return sx + r < 0 || sy + r < 0 || sx - r > fb.width || sy - r > fb.height
}

/* The plates' radius round a drawn system's star: what the shell, the close-up and the craft that fly to it share. */
export function shellRadiusPx(sys: Pick<ActiveSystem, 'radius' | 'base' | 'full' | 'pair'>, zoom: number): number {
  return swarmRadiusPx({ radius: sys.radius, base: sys.base, spec: sys.full, pair: sys.pair }, zoom, systemViewAlpha(zoom * ART_SCALE))
}

/* The swarmed stars of one draw (LB-133): the scene's swarms by host body id, each drawn as its plates with the star inside, once: in the system view before the worlds, so they pass in front, elsewhere among the other stars. */
export class SwarmStars {
  /* The pixels the last draw's plates wrote, and how many swarms it drew, for the budget test. */
  pixels = 0
  count = 0
  private civ: CivScene | undefined
  private swarms: ReadonlyMap<number, SwarmLook> = NONE
  /* The plates of the last draw by star id, each with its radius on screen. */
  readonly drawn = new Map<number, BodyMarker>()
  private readonly specs = new Map<number, SystemSpec>()
  private layouts = LAYOUTS_A_DRAW
  private readonly worldSeed: number

  constructor(worldSeed: number) {
    this.worldSeed = worldSeed
  }

  begin(civ: CivScene | undefined, alpha = 0): void {
    this.civ = civ
    this.swarms = civ?.swarms ?? NONE
    this.drawn.clear()
    this.layouts = LAYOUTS_A_DRAW
    this.pixels = 0
    this.count = 0
    if (this.swarms.size > 0 && !PLATE_TABLES.ready) {
      PLATE_TABLES.pump(() => performance.now(), alpha > 0 ? NEAR_PUMP_MS : undefined)
    }
  }

  of(starId: number): number {
    return this.swarms.size === 0 ? 0 : (this.swarms.get(starId)?.swarm ?? 0)
  }

  drew(starId: number): boolean {
    return this.drawn.has(starId)
  }

  private specOf(sysId: number): SystemSpec {
    const had = this.specs.get(sysId)
    if (had !== undefined) {
      return had
    }
    if (this.specs.size >= SPECS_KEPT) {
      this.specs.clear()
    }
    const made = systemOfStar(this.worldSeed, sysId)
    this.specs.set(sysId, made)
    return made
  }

  /* The swarmed stars of the drawn systems, before their worlds; the one the close-up shows is left to it. */
  drawSystems(fb: Framebuffer, view: BodyView, roster: SystemRoster, camera: Camera, state: SceneState, alpha: number): void {
    if (this.swarms.size === 0 || alpha <= 0) {
      return
    }
    const closeId = state.close?.self === undefined ? -1 : state.close.starId
    for (let k = 0; k < roster.count; k++) {
      const sys = roster.slots[k]
      if (sys.id !== closeId && this.of(sys.id) > 0) {
        const dim = focusDimFor(sys.id, state.focusStarId) === 1 ? 1 : otherStarDim(alpha)
        this.draw(fb, view, sys.index, sys.id, sys.sx, sys.sy, camera.zoom, state, alpha, dim, 1, sys)
      }
    }
  }

  /* Room to lay out one more star's plates this draw; a star laid out before needs none. */
  private admits(starId: number): boolean {
    if (hasLayout(starId)) {
      return true
    }
    if (this.layouts <= 0) {
      return false
    }
    this.layouts--
    layoutOf(starId)
    return true
  }

  /* One swarmed star of the map, its halo thinned to `haloDim` as a plain star's is; `sys` its drawn system, when it has one. False when it has no swarm, the plate tables are not built yet or this draw has laid out its fill of new stars (one off screen takes no place in it): it is then drawn as a plain star. */
  draw(fb: Framebuffer, view: BodyView, i: number, starId: number, sx: number, sy: number, zoom: number, state: SceneState, alpha: number, dim: number, haloDim = 1, sys: ActiveSystem | null = null): boolean {
    const swarm = this.swarms.get(starId)
    const { civ } = this
    if (swarm === undefined || civ === undefined || !PLATE_TABLES.ready) {
      return false
    }
    const pair = pairAt(this.worldSeed, view, i, starId)
    const life = view.life?.[i] ?? 1
    const base = swarmBasePx(view.kind[i], view.flags?.[i] ?? 0, pair, life)
    const radius = view.radius[i]
    /* Worlds only narrow the plates, so a star off screen without them is off screen with them: its system is not asked for. More stars than SPECS_KEPT asked for in every draw would empty the cache each time. */
    if (offScreen(fb, sx, sy, swarmRadiusPx({ radius, base, spec: null, pair }, zoom, alpha))) {
      return true
    }
    const spec = sys !== null ? sys.full : alpha > 0 ? this.specOf(view.sysId !== undefined && view.sysId[i] >= 0 ? view.sysId[i] : starId) : null
    const R = swarmRadiusPx({ radius, base, spec, pair }, zoom, alpha)
    if (offScreen(fb, sx, sy, R)) {
      return true
    }
    if (!this.admits(starId)) {
      return false
    }
    this.drawn.set(starId, { x: view.x[i], y: view.y[i], r: 0, px: R })
    const dwarf = base === WD_BASE_PX
    const giant = ((view.flags?.[i] ?? 0) & Flag.Giant) !== 0
    /* From afar a pair with a dead primary is its living star, as it is without plates. */
    const living = pair !== null && livingIsB(pair)
    const mass = pair !== null ? (living ? pair.mB : pair.mA) : (view.mass?.[i] ?? ACCRETION.starMass)
    const look = plateLookOf(civ, starId, swarm, swarmTone(dwarf, giant, mass))
    const size = Math.max(1, view.radius[i] * zoom)
    const own = dwarf && !living ? 1 : giant && pair === null ? Math.max(1, Math.min(base, giantMostPx(size, life))) : starCorePx(size)
    const grow = lodGrow(zoom)
    const core = swarmCorePx(R, own, alpha)
    const glow = swarmGlow(look) * haloDim
    if (civ.view && swarm.swarm < PLATED_FROM) {
      /* A plate or two: the glass runs on behind them. */
    } else if (dim >= 1) {
      fillCircle(fb, sx, sy, R + 1, C.void)
    } else {
      rampCircle(fb, sx, sy, R + 1, [C.void], 0, dim)
    }
    const discs = pair === null ? null : swarmedDiscs(pair, zoom, size, giant)
    const now = pair === null || alpha < SYSTEM_PAIR_MIN_ALPHA ? null : pairNowOf(view, i, starId, zoom, this.worldSeed, state.systemTime ?? 0)
    if (now !== null && discs !== null) {
      placeDiscs(now, zoom, discs, reach, places)
    }
    const twin = now !== null && now.pair.regime === 'close' ? { ax: places.ax * zoom, ay: places.ay * zoom, bx: places.bx * zoom, by: places.by * zoom, r: reach.b } : null
    /* The plates stay with the worlds while the star left of a pair is on its way to them. */
    const stray = sys === null ? undefined : strayAt(view, i)
    const ox = sx + (stray?.dx ?? 0) * zoom
    const oy = sy + (stray?.dy ?? 0) * zoom
    this.count++
    this.pixels += drawPlates(fb, sx, sy, R, core * grow, look, dim, () => {
      if (now !== null && discs !== null) {
        drawPairStars(fb, { id: starId, pair: now.pair, motion: now.motion, places, discs, cx: sx - places.cx * zoom, cy: sy - places.cy * zoom, ppw: zoom, stars: pairStarsOf(view, i, now.pair), realTime: state.realTime, dim, glow })
      } else if (dwarf && !living) {
        drawWhiteDwarf(fb, ox, oy, view.age?.[i], grow)
      } else if (giant) {
        drawGiant(fb, ox, oy, core, state.realTime, starId, dim, grow, glow)
      } else {
        drawStar(fb, ox, oy, core, mass, state.realTime, starId, dim, mass, grow, dim, 0, glow)
      }
    }, twin)
    return true
  }

  /* A marker round a swarmed star stands outside its plates. */
  around(marker: BodyMarker, camera: Camera): BodyMarker {
    const own = marker.px ?? marker.r * camera.zoom
    for (const at of this.drawn.values()) {
      const px = at.px ?? 0
      if (px > own && Math.abs(at.x - marker.x) * camera.zoom < 1 && Math.abs(at.y - marker.y) * camera.zoom < 1) {
        return { ...marker, px }
      }
    }
    return marker
  }

  /* The plates of the star a close-up is built on, for its own close-up: all but the star's tone, which the close-up knows; null for none. */
  closeLook(starId: number): PlateLook | null {
    const swarm = this.swarms.get(starId)
    return this.civ === undefined || swarm === undefined || !PLATE_TABLES.ready ? null : plateLookOf(this.civ, starId, swarm, 0)
  }
}
