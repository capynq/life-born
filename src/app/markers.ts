import type { Camera } from '../render/camera'
import type { CloseScene } from '../render/closeScene'
import { pickWithClose, type PickHit, type PickView } from '../render/pick'
import { moonPathsPx } from '../render/moonLayout'
import { MOON_DOT_PX, moonAnchorInto, moonDrawPx, planetAnchorInto, planetRadiusPx, type Point } from '../render/planets'
import { shownPlanetPx } from '../render/worldWear/wornSize'
import { discPlaceOf, discSeenPx } from '../render/birthDisc/discPlace'
import { loneSeenPx } from '../render/birthDisc/loneDraw'
import type { BodyMarker } from '../render/scene'
import { bodyDiscPx } from '../render/starDisc'
import type { BodyView } from '../render/view'
import type { PairNow } from '../render/pairNow'
import { bodyPlaceInto } from '../render/strays'
import { drawnSunInto, sunsParted } from '../render/pairPlace'
import type { SunIndex } from '../systems/pairStars'
import type { PlanetSpec } from '../systems'
import type { FrameData } from '../worker/protocol'
import type { FrameIntake } from './frameIntake'
import type { ImpactDrawSet } from '../render/impactTypes'
import type { WorldLookup } from './worldLookup'

export interface MarkersDeps {
  seed: number
  camera: Camera
  lookup: WorldLookup
  intake: Pick<FrameIntake, 'drawn'>
  selectGas: () => boolean
  shownClose: () => CloseScene | null
  /* The watched host's impactors, or null before the impact wiring exists. */
  comets?: () => ImpactDrawSet | null
}

/* Screen markers for bodies and planets, and the two pick queries: one over a given view (hover) and one over the last drawn snapshot (clicks). */
export class Markers {
  readonly anchor: Point = { x: 0, y: 0 }
  /* The plates the last frame drew round swarmed stars (SceneRenderer.plates), so a click on them picks their star. */
  plates: PickView['plates']
  /* The bodies the last frame did not draw (SceneRenderer.hidden). */
  hidden: PickView['hidden']
  private readonly moonOrbits: number[] = []
  private readonly d: MarkersDeps

  constructor(deps: MarkersDeps) {
    this.d = deps
  }

  readonly hitAt = (view: BodyView, frame: FrameData, ax: number, ay: number, time: number, touch = false): PickHit | null =>
    pickWithClose(
      {
        count: frame.count,
        id: frame.id,
        kind: frame.kind,
        x: view.x,
        y: view.y,
        radius: frame.radius,
        flags: frame.flags,
        mass: frame.mass,
        age: frame.age,
        life: frame.life,
        pairStage: frame.pairStage,
        pairMassA: frame.pairMassA,
        pairMassB: frame.pairMassB,
        pairSep: frame.pairSep,
        sysId: frame.sysId,
        sysMask: frame.sysMask,
        sysCut: frame.sysCut,
        sysForming: frame.sysForming,
        selectGas: this.d.selectGas(),
        rogueIdx: frame.rogueIdx,
        pairs: view.pairs,
        hidden: this.hidden,
        plates: this.plates,
      },
      this.d.camera,
      ax,
      ay,
      time,
      this.d.seed,
      touch,
      this.d.shownClose(),
      this.d.comets?.() ?? null,
    )

  readonly pickDrawn = (ax: number, ay: number, touch: boolean): PickHit | null => {
    const drawn = this.d.intake.drawn
    return drawn === null ? null : pickWithClose({ ...drawn.pick, hidden: this.hidden, plates: this.plates }, this.d.camera, ax, ay, drawn.systemTime, this.d.seed, touch, this.d.shownClose(), this.d.comets?.() ?? null)
  }

  readonly planetMarker = (
    view: BodyView,
    starIndex: number,
    starId: number,
    planetIndex: number,
    t: number,
    moonIndex: number | null = null,
  ): { marker: BodyMarker; planet: PlanetSpec; name: string } => {
    const camera = this.d.camera
    const planetAnchor = this.anchor
    const host = this.d.lookup.hostSpecOf(starId, view.id ? view.id[starIndex] : undefined)
    const planet = host.planets[planetIndex]
    const sx = camera.worldToScreenX(view.x[starIndex])
    const sy = camera.worldToScreenY(view.y[starIndex])
    planetAnchorInto(planetAnchor, sx, sy, camera.zoom, planet, t)
    const radiusPx = Math.max(shownPlanetPx(host, planet, camera.zoom), discSeenPx(discPlaceOf(host, planet, camera.zoom)))
    const moon = moonIndex === null ? undefined : planet.moons[moonIndex]
    if (moon !== undefined && moonIndex !== null) {
      const orbit = moonPathsPx(host, planet, camera.zoom, this.moonOrbits)[moonIndex]
      moonAnchorInto(planetAnchor, planetAnchor.x, planetAnchor.y, orbit, moon, t)
      const moonPx = Math.max(MOON_DOT_PX, moonDrawPx(planetRadiusPx(planet.radiusEarth), moon, planet.radiusEarth, camera.zoom))
      return {
        marker: { x: camera.screenToWorldX(planetAnchor.x), y: camera.screenToWorldY(planetAnchor.y), r: moonPx / camera.zoom, px: moonPx },
        planet,
        name: moon.name,
      }
    }
    return {
      marker: {
        x: camera.screenToWorldX(planetAnchor.x),
        y: camera.screenToWorldY(planetAnchor.y),
        r: radiusPx / camera.zoom,
        px: radiusPx,
      },
      planet,
      name: planet.name,
    }
  }

  /* Round a body, one star of a pair, or a pair as a whole: round both its stars where they stand far apart. */
  readonly bodyMarker = (view: BodyView, index: number, sun: SunIndex | null = null): BodyMarker => {
    const { zoom } = this.d.camera
    const now = view.id === undefined ? undefined : view.pairs?.of(view.id[index])
    if (sunsParted(now, view, index, zoom) && (sun !== null || now.pair.regime !== 'close')) {
      return sun !== null ? sunMarker(view, index, now, zoom, sun) : { ...sunMarker(view, index, now, zoom, 0), twin: sunMarker(view, index, now, zoom, 1) }
    }
    const px = bodyDiscPx(view, index, zoom, this.d.seed)
    return {
      ...bodyPlaceInto({ x: 0, y: 0 }, view, index),
      r: view.radius[index],
      px: Math.max(px, view.id === undefined ? 0 : loneSeenPx(view.id[index], px, zoom)),
    }
  }
}

function sunMarker(view: BodyView, index: number, now: PairNow, zoom: number, sun: SunIndex): BodyMarker {
  const px = sun === 0 ? now.reach.a : now.reach.b
  return { ...drawnSunInto({ x: 0, y: 0 }, now, view, index, zoom, sun), r: px / zoom, px }
}
