import { bodyRadiusPx } from '../render/closeup'
import type { Camera } from '../render/camera'
import type { CloseScene } from '../render/closeScene'
import { pickWithClose, type PickHit, type PickView } from '../render/pick'
import { MOON_DOT_PX, moonAnchorInto, moonBoundPx, moonDrawPx, moonOrbitsBlendPx, planetAnchorInto, planetRadiusPx, type Point } from '../render/planets'
import { clampedRadiusPx, type BodyMarker } from '../render/scene'
import type { BodyView } from '../render/view'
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
  private readonly moonOrbits: number[] = []
  private readonly d: MarkersDeps

  constructor(deps: MarkersDeps) {
    this.d = deps
  }

  private readonly drawnPlanetPx = (planet: PlanetSpec): number => bodyRadiusPx(planetRadiusPx(planet.radiusEarth), this.d.camera.zoom)

  readonly hitAt = (view: BodyView, frame: FrameData, ax: number, ay: number, at: number, time: number, touch = false): PickHit | null =>
    pickWithClose(
      {
        count: frame.count,
        id: frame.id,
        kind: frame.kind,
        x: view.x,
        y: view.y,
        radius: frame.radius,
        flags: frame.flags,
        sysId: frame.sysId,
        sysMask: frame.sysMask,
        sysCut: frame.sysCut,
        sysForming: frame.sysForming,
        selectGas: this.d.selectGas(),
        plates: this.plates,
      },
      this.d.camera,
      ax,
      ay,
      time,
      this.d.seed,
      at / 1000,
      touch,
      this.d.shownClose(),
      this.d.comets?.() ?? null,
    )

  readonly pickDrawn = (ax: number, ay: number, touch: boolean): PickHit | null => {
    const drawn = this.d.intake.drawn
    return drawn === null ? null : pickWithClose({ ...drawn.pick, plates: this.plates }, this.d.camera, ax, ay, drawn.systemTime, this.d.seed, drawn.at / 1000, touch, this.d.shownClose(), this.d.comets?.() ?? null)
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
    const radiusPx = this.drawnPlanetPx(planet)
    const moon = moonIndex === null ? undefined : planet.moons[moonIndex]
    if (moon !== undefined && moonIndex !== null) {
      const orbit = moonOrbitsBlendPx(radiusPx, planet, moonBoundPx(host, planetIndex, camera.zoom), camera.zoom, this.moonOrbits)[moonIndex]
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

  readonly bodyMarker = (view: BodyView, index: number, realTime: number): BodyMarker => {
    const size = Math.max(1, view.radius[index] * this.d.camera.zoom)
    const flags = view.flags ? view.flags[index] : 0
    return {
      x: view.x[index],
      y: view.y[index],
      r: view.radius[index],
      px: clampedRadiusPx(view.kind[index], flags, size, realTime, this.d.camera.zoom),
    }
  }
}
